# Backend plan

Status: plan only. No Supabase project, migration or function exists yet.

## Summary

- **Five tables, as named in the contract.** The invite lives on `cases`, so there is no
  sixth table.
- **Clients can only read.** Row level security (RLS) limits reads to the two parties.
  Browser roles have no insert, update or delete rights on any table.
- **Six small Edge Functions.** Five writes each call one Postgres function, so each
  write is one transaction. The sixth is a read for the signed-out invite page.
- **Claims only go down.** After sending, a landlord can hold or lower an amount, never
  raise it or add items. The deposit cap then can't be broken after sending.

I ran the SQL below in a throwaway in-memory Postgres (PGlite) with stand-ins for
Supabase's roles and `auth` schema: 57 checks passed. That run found and fixed one bug, a
landlord withdrawing an item before the tenant had joined. It did not cover hosted
Supabase, the Edge Functions or two requests at once. Section 7 covers those.

## 1. Migration

One file: `supabase/migrations/<timestamp>_init.sql`.

```sql
-- 1. Tables ------------------------------------------------------------------
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null check (char_length(full_name) between 1 and 100),
  created_at timestamptz not null default now()
);

create table public.cases (
  id                uuid primary key default gen_random_uuid(),
  landlord_id       uuid not null references public.profiles (id),
  tenant_id         uuid references public.profiles (id),      -- null until the invite is claimed
  tenant_email      text not null check (tenant_email = lower(tenant_email)
                                         and tenant_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  property_address  text not null check (char_length(property_address) between 1 and 300),
  tenancy_start     date not null,
  tenancy_end       date not null,
  deposit_pence     integer not null check (deposit_pence > 0),
  scheme            text not null check (scheme in ('dps', 'mydeposits', 'tds', 'other')),
  scheme_reference  text not null check (char_length(scheme_reference) between 1 and 100),
  status            text not null default 'draft' check (status in ('draft', 'open', 'settled')),
  invite_token_hash text unique,                               -- sha256 hex, never the token
  invite_expires_at timestamptz,
  created_at        timestamptz not null default now(),
  sent_at           timestamptz,
  settled_at        timestamptz,
  check (tenancy_end >= tenancy_start),
  check (tenant_id is null or (tenant_id <> landlord_id and status <> 'draft')),
  check ((status = 'draft') = (sent_at is null)),
  check ((status = 'settled') = (settled_at is not null))
);
create index on public.cases (landlord_id);
create index on public.cases (tenant_id);

create table public.deductions (
  id                    uuid primary key default gen_random_uuid(),
  case_id               uuid not null references public.cases (id) on delete cascade,
  position              integer not null,
  category              text not null check (category in
                          ('cleaning', 'damage', 'missing_items', 'rent_arrears', 'gardening', 'other')),
  title                 text not null check (char_length(title) between 1 and 120),
  reason                text not null check (char_length(reason) between 1 and 2000),
  original_amount_pence integer not null check (original_amount_pence > 0),
  amount_pence          integer not null,                      -- the landlord's current claim
  tenant_amount_pence   integer,                               -- live answer: 0 = full dispute, else a lower offer
  status                text not null default 'proposed'
                          check (status in ('proposed', 'disputed', 'agreed', 'withdrawn')),
  version               integer not null default 1,
  unique (case_id, position),
  check (amount_pence between 1 and original_amount_pence),    -- a claim can only go down
  check ((status = 'disputed') = (tenant_amount_pence is not null)),
  check (tenant_amount_pence >= 0 and tenant_amount_pence < amount_pence)
);

create table public.messages (
  id         bigint generated always as identity primary key,
  case_id    uuid not null references public.cases (id) on delete cascade,
  sender_id  uuid not null references public.profiles (id),
  body       text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index on public.messages (case_id, id);

create table public.events (
  id           bigint generated always as identity primary key,
  case_id      uuid not null references public.cases (id) on delete cascade,
  deduction_id uuid references public.deductions (id) on delete cascade,
  actor_id     uuid not null references public.profiles (id),
  type         text not null check (type in ('send', 'renew_invite', 'join', 'settle',
                 'accept', 'dispute', 'counter', 'revise', 'withdraw')),
  amount_pence integer check (amount_pence >= 0),
  note         text check (char_length(note) <= 2000),
  created_at   timestamptz not null default now()
);
create index on public.events (case_id, id);

-- 2. Profile on sign-up ------------------------------------------------------
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 'Unnamed user'), 100));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3. Row level security: reads only ------------------------------------------
alter table public.profiles   enable row level security;
alter table public.cases      enable row level security;
alter table public.deductions enable row level security;
alter table public.messages   enable row level security;
alter table public.events     enable row level security;

create policy "parties read cases" on public.cases for select to authenticated
  using (landlord_id = (select auth.uid())
         or (tenant_id = (select auth.uid()) and status <> 'draft'));

-- The subqueries below run under the policy above, so access is defined once.
create policy "parties read deductions" on public.deductions for select to authenticated
  using (case_id in (select id from public.cases));
create policy "parties read messages" on public.messages for select to authenticated
  using (case_id in (select id from public.cases));
create policy "parties read events" on public.events for select to authenticated
  using (case_id in (select id from public.cases));
create policy "read own and counterpart profile" on public.profiles for select to authenticated
  using (id = (select auth.uid())
         or exists (select 1 from public.cases c where profiles.id in (c.landlord_id, c.tenant_id)));

-- 4. Write functions: called only by Edge Functions, as service_role ---------
create function public.save_case(
  p_actor uuid, p_actor_email text, p_case_id uuid, p_case jsonb, p_deductions jsonb
) returns uuid language plpgsql set search_path = '' as $$
declare
  r        public.cases := jsonb_populate_record(null::public.cases, p_case);
  v_id     uuid := p_case_id;
  v_status text;
begin
  r.tenant_email := lower(trim(r.tenant_email));
  if r.tenant_email = lower(p_actor_email) then
    raise exception 'invalid_input' using detail = 'The tenant email can''t be your own.';
  end if;

  if v_id is null then
    insert into public.cases (landlord_id, tenant_email, property_address, tenancy_start,
                              tenancy_end, deposit_pence, scheme, scheme_reference)
    values (p_actor, r.tenant_email, trim(r.property_address), r.tenancy_start,
            r.tenancy_end, r.deposit_pence, r.scheme, trim(r.scheme_reference))
    returning id into v_id;
  else
    select status into v_status from public.cases
      where id = v_id and landlord_id = p_actor for update;
    if not found then raise exception 'not_found'; end if;
    if v_status <> 'draft' then
      raise exception 'locked' using detail = 'This case has been sent and can''t be edited.';
    end if;
    update public.cases set
      tenant_email = r.tenant_email, property_address = trim(r.property_address),
      tenancy_start = r.tenancy_start, tenancy_end = r.tenancy_end,
      deposit_pence = r.deposit_pence, scheme = r.scheme,
      scheme_reference = trim(r.scheme_reference)
    where id = v_id;
    delete from public.deductions where case_id = v_id;
  end if;

  insert into public.deductions
    (case_id, position, category, title, reason, original_amount_pence, amount_pence)
  select v_id, n, item ->> 'category', trim(item ->> 'title'), trim(item ->> 'reason'),
         (item ->> 'amount_pence')::integer, (item ->> 'amount_pence')::integer
  from jsonb_array_elements(coalesce(p_deductions, '[]')) with ordinality as d (item, n);

  if (select coalesce(sum(amount_pence), 0) from public.deductions where case_id = v_id)
     > r.deposit_pence then
    raise exception 'over_deposit' using detail = 'Deductions add up to more than the deposit.';
  end if;
  return v_id;
end $$;

create function public.send_case(
  p_actor uuid, p_case_id uuid, p_token_hash text
) returns timestamptz language plpgsql set search_path = '' as $$
declare
  c         public.cases;
  v_expires timestamptz := now() + interval '14 days';
begin
  select * into c from public.cases where id = p_case_id and landlord_id = p_actor for update;
  if not found then raise exception 'not_found'; end if;
  if c.tenant_id is not null then
    raise exception 'locked' using detail = 'The tenant has already joined this case.';
  end if;
  if not exists (select 1 from public.deductions where case_id = c.id) then
    raise exception 'no_deductions' using detail = 'Add at least one deduction before sending.';
  end if;

  update public.cases set
    status            = case when status = 'draft' then 'open' else status end,
    sent_at           = coalesce(sent_at, now()),
    invite_token_hash = p_token_hash,
    invite_expires_at = v_expires
  where id = c.id;
  insert into public.events (case_id, actor_id, type)
  values (c.id, p_actor, case when c.status = 'draft' then 'send' else 'renew_invite' end);
  return v_expires;
end $$;

create function public.claim_invite(p_actor uuid, p_actor_email text, p_token_hash text)
returns uuid language plpgsql set search_path = '' as $$
declare c public.cases;
begin
  select * into c from public.cases where invite_token_hash = p_token_hash for update;
  if not found then raise exception 'invite_invalid'; end if;
  if c.landlord_id = p_actor then
    raise exception 'own_invite' using detail = 'This is your own invite link. Send it to your tenant.';
  end if;
  if c.tenant_id = p_actor then return c.id; end if;           -- reopening the link is fine
  if c.tenant_id is not null then raise exception 'invite_used'; end if;
  if c.invite_expires_at < now() then raise exception 'invite_expired'; end if;

  update public.cases set tenant_id = p_actor where id = c.id;
  insert into public.events (case_id, actor_id, type, note)
  values (c.id, p_actor, 'join', case when c.tenant_email is distinct from lower(p_actor_email)
          then 'Joined with a different email address from the one invited.' end);
  return c.id;
end $$;

create function public.act_on_deduction(
  p_actor uuid, p_deduction_id uuid, p_version integer,
  p_action text, p_amount_pence integer, p_note text
) returns jsonb language plpgsql set search_path = '' as $$
declare
  c        public.cases;
  d        public.deductions;
  v_tenant boolean;
  v_note   text := nullif(trim(p_note), '');
  v_amount integer;                                            -- amount shown in the history
begin
  -- Locking the case makes every action on it run one at a time.
  select cs.* into c from public.cases cs join public.deductions de on de.case_id = cs.id
    where de.id = p_deduction_id and p_actor in (cs.landlord_id, cs.tenant_id)
    for update of cs;
  if not found then raise exception 'not_found'; end if;
  if c.status <> 'open' then raise exception 'locked'; end if;

  select * into d from public.deductions where id = p_deduction_id;
  if d.version is distinct from p_version then
    raise exception 'stale' using detail = 'This item changed since you loaded it.';
  end if;
  if p_action in ('dispute', 'revise') and v_note is null then
    raise exception 'invalid_input' using detail = 'Give a reason.';
  end if;
  v_tenant := p_actor <> c.landlord_id;                         -- tenant_id is null before the claim

  if v_tenant and d.status = 'proposed' and p_action = 'accept' then
    d.status := 'agreed';
    v_amount := d.amount_pence;

  elsif v_tenant and d.status = 'proposed' and p_action = 'dispute' then
    d.status := 'disputed';
    d.tenant_amount_pence := 0;

  elsif v_tenant and d.status = 'proposed' and p_action = 'counter' then
    if p_amount_pence is null or p_amount_pence < 1 or p_amount_pence >= d.amount_pence then
      raise exception 'invalid_input' using detail = 'Offer less than the amount claimed.';
    end if;
    d.status := 'disputed';
    d.tenant_amount_pence := p_amount_pence;
    v_amount := p_amount_pence;

  elsif not v_tenant and d.status = 'disputed' and p_action = 'accept'
        and d.tenant_amount_pence > 0 then
    d.status := 'agreed';
    d.amount_pence := d.tenant_amount_pence;
    d.tenant_amount_pence := null;
    v_amount := d.amount_pence;

  elsif not v_tenant and d.status = 'disputed' and p_action = 'revise' then
    if p_amount_pence is null or p_amount_pence > d.amount_pence
       or p_amount_pence <= d.tenant_amount_pence then
      raise exception 'invalid_input'
        using detail = 'Enter more than the tenant offered and no more than your current claim.';
    end if;
    d.status := 'proposed';
    d.amount_pence := p_amount_pence;
    d.tenant_amount_pence := null;
    v_amount := p_amount_pence;

  elsif not v_tenant and d.status in ('proposed', 'disputed') and p_action = 'withdraw' then
    d.status := 'withdrawn';
    d.tenant_amount_pence := null;

  else
    raise exception 'not_your_turn' using detail = 'You can''t do that to this item now.';
  end if;

  update public.deductions set status = d.status, amount_pence = d.amount_pence,
    tenant_amount_pence = d.tenant_amount_pence, version = version + 1
    where id = d.id;
  insert into public.events (case_id, deduction_id, actor_id, type, amount_pence, note)
  values (c.id, d.id, p_actor, p_action, v_amount, v_note);

  if not exists (select 1 from public.deductions
                 where case_id = c.id and status in ('proposed', 'disputed')) then
    c.status := 'settled';
    update public.cases set status = 'settled', settled_at = now() where id = c.id;
    insert into public.events (case_id, actor_id, type, amount_pence)  -- amount back to the tenant
    select c.id, p_actor, 'settle', c.deposit_pence - coalesce(sum(amount_pence), 0)
    from public.deductions where case_id = c.id and status = 'agreed';
  end if;

  return jsonb_build_object('case_status', c.status, 'deduction_status', d.status,
                            'amount_pence', d.amount_pence, 'version', d.version + 1);
end $$;

create function public.send_message(p_actor uuid, p_case_id uuid, p_body text)
returns bigint language plpgsql set search_path = '' as $$
declare v_id bigint;
begin
  if not exists (select 1 from public.cases where id = p_case_id and status <> 'draft'
                 and p_actor in (landlord_id, tenant_id)) then
    raise exception 'not_found';
  end if;
  insert into public.messages (case_id, sender_id, body)
  values (p_case_id, p_actor, trim(p_body)) returning id into v_id;
  return v_id;
end $$;

-- 5. Grants. Explicit both ways, so project defaults don't matter ------------
revoke all on public.profiles, public.cases, public.deductions, public.messages, public.events
  from anon, authenticated;
grant select on public.profiles, public.cases, public.deductions, public.messages, public.events
  to authenticated;
grant select, insert, update, delete
  on public.profiles, public.cases, public.deductions, public.messages, public.events
  to service_role;

-- These trust p_actor, so a signed-in user must never reach them through /rest/v1/rpc.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
```

Design notes:

- **No `security definer` on the write functions.** They run as `service_role`, which only
  the Edge Functions can use. If a revoke were ever missed, a signed-in caller would still
  fail, because they have no write rights on the tables. The only `security definer`
  function is the sign-up trigger, which can't be called as an API.
- **Explicit grants are required.** Since 2026 Supabase no longer exposes new tables to
  its API automatically, so without section 5 of the migration every read would fail.
- **A later migration that adds a function must repeat the last two lines.** Postgres lets
  everyone execute new functions by default.
- **`invite_token_hash` is readable by both parties.** It is a hash of 32 random bytes, so
  it can't be reversed. Both parties have held the token anyway.

## 2. Deduction state machine

The tenant acts on `proposed` and the landlord acts on `disputed`. Every successful action
adds 1 to `version` and adds an event with the actor, amount and reason.

| Current | Actor | Action | Next | What changes |
| --- | --- | --- | --- | --- |
| `proposed` | tenant | `accept` | `agreed` | Nothing else; `amount_pence` is final |
| `proposed` | tenant | `dispute` (reason required) | `disputed` | `tenant_amount_pence` = 0 |
| `proposed` | tenant | `counter` (amount from 1p to claim minus 1p) | `disputed` | `tenant_amount_pence` = offer |
| `disputed`, offer above 0 | landlord | `accept` | `agreed` | `amount_pence` = offer, offer cleared |
| `disputed` | landlord | `revise` (reason required; above the offer, up to the current claim) | `proposed` | `amount_pence` = new amount, offer cleared |
| `proposed` or `disputed` | landlord | `withdraw` | `withdrawn` | Offer cleared; item counts as £0 |
| `agreed`, `withdrawn` | anyone | any | refused | Final |

- To hold firm, the landlord sends `revise` with the same amount and a reason.
- Accepting a full dispute is the same as withdrawing, so only `withdraw` is allowed there.
- When no item is `proposed` or `disputed`, the same transaction marks the case `settled`
  and adds a `settle` event holding the amount that goes back to the tenant.

Case status: `draft` to `open` on send, `open` to `settled` on the last answer. Neither
goes back.

**Split shown in the UI:** deductions = sum of `amount_pence` where `agreed`; back to the
tenant = `deposit_pence` minus that. It is derived, so there is no stored total to drift.

## 3. Edge Functions

All are `POST` with JSON. The user functions need a signed-in user's access token.

| Function | Who | Input | Output |
| --- | --- | --- | --- |
| `save-case` | Any signed-in user to create; the landlord, in draft, to edit | `{ case_id?, case: { tenant_email, property_address, tenancy_start, tenancy_end, deposit_pence, scheme, scheme_reference }, deductions: [{ category, title, reason, amount_pence }] }` | `{ case_id }` |
| `send-case` | Landlord, until the tenant joins | `{ case_id }` | `{ invite_token, expires_at }` |
| `get-invite` | Anyone holding the token | `{ token }` | `{ state: "ready", landlord_name, property_address, tenant_email }` or `{ state: "claimed" \| "expired" \| "invalid" }` |
| `claim-invite` | Any signed-in user except the landlord | `{ token }` | `{ case_id }` |
| `act-on-deduction` | Either party, on their turn | `{ deduction_id, version, action, amount_pence?, note? }` | `{ case_status, deduction_status, amount_pence, version }` |
| `send-message` | Either party, once sent | `{ case_id, body }` | `{ message_id }` |

`save-case` replaces the whole draft. To add, edit or remove one item, send the full list
again. Deduction ids change on each draft save, so use list position while in draft.

### Errors

Non-2xx with `{ "error": { "code", "message" } }`. A 401 comes from Supabase itself with a
different body, so treat any 401 as `unauthenticated`.

| Code | Status | From |
| --- | --- | --- |
| `invalid_input` | 400 | Any: missing or badly typed field, bad amount, missing reason, own email |
| `over_deposit` | 400 | `save-case` |
| `no_deductions` | 400 | `send-case` |
| `own_invite` | 403 | `claim-invite` by the landlord |
| `not_found` | 404 | Any. Also returned when you aren't a party, so nothing leaks |
| `invite_invalid` | 404 | `claim-invite` |
| `not_your_turn` | 409 | `act-on-deduction`: action not allowed for this role and status |
| `stale` | 409 | `act-on-deduction`: `version` is out of date |
| `locked` | 409 | Editing a sent case, sending after the tenant joined, acting on a case that isn't open |
| `invite_used` | 409 | `claim-invite` |
| `invite_expired` | 410 | `claim-invite` |
| `server_error` | 500 | Any |

### Atomic changes and two people acting at once

- Each write is one `rpc` call to one Postgres function, so it all commits or none does.
- `act_on_deduction` locks the case row first, so actions on one case run one at a time.
  This also means two "last" answers can't both miss that the case is settled.
- After the lock it compares `version`. The second of two clashing actions, a double click
  or an old tab gets `stale` instead of agreeing to figures the person never saw.
- `save_case`, `send_case` and `claim_invite` lock the same row, so editing during a send,
  or two people claiming one link, also has one winner.
- Two draft tabs open at once: the last save wins. Fine for one person's private draft.

### Shared code

```ts
// supabase/functions/_shared/handler.ts
import { withSupabase } from 'npm:@supabase/server@1.10.0'

export class ApiError extends Error {
  constructor(public code: string, message = '') { super(message) }
}

const STATUS: Record<string, number> = {
  invalid_input: 400, over_deposit: 400, no_deductions: 400,
  own_invite: 403, not_found: 404, invite_invalid: 404,
  not_your_turn: 409, stale: 409, locked: 409, invite_used: 409, invite_expired: 410,
}

export const handler = (
  run: (body: any, call: (fn: string, args: object) => Promise<any>, ctx: any) => Promise<object>,
  auth: 'user' | 'publishable' = 'user',
) => ({
  fetch: withSupabase({ auth }, async (req, ctx: any) => {
    const call = async (fn: string, args: object) => {
      const { data, error } = await ctx.supabaseAdmin.rpc(fn, args)
      if (!error) return data
      if (error.code === 'P0001') throw new ApiError(error.message, error.details ?? '')
      // Bad casts, missing fields and failed check constraints
      if (/^(22...|23502|23514)$/.test(error.code)) {
        throw new ApiError('invalid_input', 'Check the details and try again.')
      }
      throw error
    }
    try {
      const body = await req.json().catch(() => null)
      if (!body || typeof body !== 'object') throw new ApiError('invalid_input', 'Send a JSON object.')
      return Response.json(await run(body, call, ctx))
    } catch (e) {
      if (e instanceof ApiError) {
        return Response.json({ error: { code: e.code, message: e.message } }, { status: STATUS[e.code] ?? 400 })
      }
      console.error(e)
      return Response.json({ error: { code: 'server_error', message: '' } }, { status: 500 })
    }
  }),
})

export const sha256 = async (s: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))),
    (b) => b.toString(16).padStart(2, '0')).join('')
```

Each function is then a few lines:

```ts
// act-on-deduction/index.ts
import { handler } from '../_shared/handler.ts'

export default handler((b, call, ctx) => call('act_on_deduction', {
  p_actor: ctx.userClaims.id, p_deduction_id: b.deduction_id ?? null, p_version: b.version ?? null,
  p_action: b.action ?? null, p_amount_pence: b.amount_pence ?? null, p_note: b.note ?? null,
}))
```

- `p_actor` always comes from the verified token, never from the request body.
- Use `?? null` on every optional argument. JSON drops `undefined`, and the API then can't
  find the function.
- `get-invite` looks up the hash directly with `ctx.supabaseAdmin`. It is a single read, so
  it needs no Postgres function. It uses `auth: 'publishable'` and `verify_jwt: false`.
  The other five keep the default `verify_jwt: true`.

## 4. Invite

| Question | Answer |
| --- | --- |
| Token | 32 random bytes from `crypto.getRandomValues`, base64url, made in `send-case` |
| Storage | Only the SHA-256 hash. The raw token is returned once and never logged |
| Link | The UI builds `/invite/<token>` from its own origin |
| Expiry | 14 days |
| Lost link | `send-case` again makes a new link and **stops the old one working**. The UI must say so |
| Claiming | One person, once. The same tenant can reopen the link safely |
| Different email | Allowed. The history says "Joined with a different email address from the one invited." |
| Landlord opens it | `own_invite`; nothing changes |
| Landlord settles every item first | The tenant can still join and see the result |

Holding the link is what gives access. Without confirmed emails, requiring a matching
address would stop honest typos but not an impostor, who could sign up with that address.
The risk: **if the wrong person claims the link first, there is no way to remove them.**
The landlord sees who joined and would have to start a new case.

## 5. Auth

- Email and password, with **email confirmation turned off**, so sign-up signs you in at
  once. Supabase's built-in mailer sends 2 emails an hour and only to members of the
  Supabase organisation, so a reviewer would never receive a confirmation.
- Sign-up passes `options.data.full_name`. The trigger creates the profile.
- There is no account-wide role. The same person can be a landlord on one case and a
  tenant on another.

What this gives up:

- Email addresses aren't proven. Someone can register an address they don't own. That
  alone gives no access to any case, because access needs the invite link.
- Password reset won't work for the public until a real mail provider is set up.
- Before real use: connect Resend to Supabase Auth as its mail server, turn confirmation
  on, then require the email to match in `claim_invite`.

Minimal `supabase/config.jsonc`. Don't push the file `supabase init` generates: it sets the
live site URL to localhost.

```jsonc
{
  "project_id": "deposit-disputes",
  "auth": {
    "site_url": "https://<vercel-url>",
    "minimum_password_length": 8,
    "email": { "enable_confirmations": false }
  },
  "functions": { "get-invite": { "verify_jwt": false } }
}
```

## 6. Resend, later

- One helper, `_shared/notify.ts`, called after the Postgres function succeeds in
  `send-case`, `claim-invite`, `act-on-deduction` and `send-message`.
- It runs in `EdgeRuntime.waitUntil(...)`, so the response never waits for it. Failures are
  logged and never returned. With no `RESEND_API_KEY` set, it does nothing.
- It needs the `RESEND_API_KEY` and `APP_URL` secrets, and a **verified sending domain**.
  Without a domain, Resend only delivers to the account owner's address.
- Anyone who signs up could make the app email any address, so use fixed wording, escape
  user text and add a per-user limit before switching it on.

## 7. Setup, demo and checks

### Commands

The project reference is passed every time, so an old link can't send a change to another
project. CLI 3.8.0 is what `npx supabase` runs today.

```sh
npx supabase projects create deposit-disputes --org-id <org> --region eu-west-2 --db-password <generated>
npx supabase config diff --remote=<ref>      # review, then:
npx supabase config push --remote=<ref>
npx supabase db push --remote=<ref> --dry-run
npx supabase db push --remote=<ref>
npx supabase functions deploy --use-api --remote=<ref>
npx supabase projects api-keys --remote=<ref>   # publishable key for the frontend
```

The frontend needs only the project URL and the publishable key (`sb_publishable_...`).
The secret key never goes in Vercel or the repo. Edge Functions receive it automatically.

**Check first:** the first real user token must be signed with `ES256`. The Supabase
function library rejects the older `HS256` tokens. If a new project still issues those,
rotate the signing key in the dashboard.

### Demo data

One script, `supabase/demo.mjs`, creates a landlord, a tenant and an outsider, then uses the
real Edge Functions to build:

- An open case with one agreed item, one waiting for the tenant, one waiting for the
  landlord, and a few messages.
- A settled case.

Users are made through the admin API, because Supabase sign-up rejects `example.com`
addresses. That needs the secret key, passed as an environment variable for that one run.
The sign-in page offers **Try as landlord** and **Try as tenant** (section 9, if approved). Rerunning the
script adds fresh cases.

### Checks

The same script runs these against the hosted project and exits non-zero on any failure:

1. Signed out and signed in, calling each of the five Postgres functions through
   `/rest/v1/rpc` is refused.
2. A signed-in user can't insert, update or delete in any of the five tables.
3. The outsider reads no rows from a case and gets `not_found` from every write.
4. The tenant sees nothing before joining, and everything on that case after.
5. Deductions over the deposit are refused and nothing is saved.
6. Bad, replaced and already used links fail, and so does the landlord's own.
7. Out-of-turn, over-claim and old-version actions fail. Agreed items can't change.
8. **Tenant accept and landlord withdraw sent together: exactly one succeeds.** Repeated
   ten times.
9. The last answer settles the case, and the two shares add up to the deposit.
10. An Edge Function call with no token returns 401.

By hand on the live site: one real sign-up on each side, since the script skips sign-up.

### Build order

1. Create the project, push config and the migration.
2. Shared handler, then the six functions. Deploy.
3. Run the checks and fix failures. Hand the URL and publishable key to Agent 2.
4. Resend only if the core flow already works live.

If time runs short, cut the settled demo case first, then `get-invite` (the invite page then
shows generic text). Never cut checks 1 to 4 or 8.

## 8. Problems to fix elsewhere

**`contract.md`**

1. A full dispute and a lower offer share the `disputed` status. Add
   `tenant_amount_pence`, with 0 meaning a full dispute.
2. Step 6 doesn't say the landlord can hold their figure (now in the decisions). `revise` with the same amount does this.
3. Whether amounts can rise after sending was missing. Now decided: never.
4. A case with no deductions would settle the moment it was sent. Sending now needs one.
5. The invite preview is neither a state change nor an RLS read. `get-invite` covers it.
6. Nothing resolves a deadlock. The case stays open and the UI points to the scheme.
7. Add the columns `original_amount_pence`, `version` and `position`.

**`AGENTS.md`**

1. `npx supabase db push` now targets a **local** database by default. It needs `--remote`.
2. "Each change adds an event" should start at sending. Draft edits are private and
   aren't logged.

**`frontend.md`**, where its placeholders differ from this plan

1. Use the six names above. Draft item changes go through `save-case` with the full list.
2. Send `version`, not `expected_amount_pence`, and read `version` with each deduction. It
   also catches a changed reason at the same amount, and it covers withdraw.
3. The invite token can't be fetched again, because only its hash is stored. Offer
   **Create a new link** and warn that the old one stops working.
4. Order deductions by `position`; there is no `created_at` on them.
5. `tenant_amount_pence` is empty unless the item is `disputed`. Past offers are in `events`.
6. Add copy for `invite_expired`, `locked` and `server_error`. `error.field` isn't returned.
7. Messages still work after settling, so the two can arrange payment. Keep the box open.

## 9. Decisions

Decided by Adam:

1. Email confirmation is turned off on the hosted Supabase project (section 5).
2. Holding the invite link is enough to join, for one person only. The email doesn't have
   to match the invited one (section 4).
3. After sending, a landlord can't raise an amount or add items; they can hold, lower
   or withdraw (section 2). `contract.md` records this as a product rule, not a legal one.

Still open:

1. **Which Supabase organisation should this project go in, and does it have room?** The
   Free plan allows two active projects across every organisation you own or administer,
   and two others are already named in `AGENTS.md`. I haven't checked your account.
   Recommend the existing organisation if it is on a paid plan (a new project adds a
   compute charge). Otherwise, pause one you don't need. This blocks everything else.
2. **Can the sign-in page have public demo accounts?** Recommend yes. Reviewers see both
   sides in seconds. Anyone could change the demo data, and rerunning the script adds more.
