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
