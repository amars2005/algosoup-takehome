# Critique of the two plans

**Verdict: go, once the six fixes below are in the plans.** They are small and need no redesign.
The access rules are sound. The risk is the two plans not fitting together, and the clock.

What I checked: I ran the migration SQL in an in-memory Postgres as a stranger, a signed-out
caller, the landlord and the tenant. Strangers read no case data, nobody can write to a table
directly, and no signed-in or signed-out caller can run the write functions. Nothing has been
tested on hosted Supabase.

**Clock:** the brief landed in this folder at 11:51. If that is when the hour started, it ends
at 12:51. Please correct this if you started at another time.

## Must fix before building

**1. The frontend plan calls functions that don't exist.** (frontend §6, backend §3)
It lists 12 actions with `expected_amount_pence`; the backend has six with `version`. Built as
written, every save fails. The backend names win. Copy its function and error tables into
`contract.md` and use this mapping:

| Frontend plan | Build this |
| --- | --- |
| `create_case`, `update_case`, and add, update or remove a deduction | `save-case` with the case **and the full deduction list** every time |
| `tenant_accept`, `landlord_accept` | `act-on-deduction`, action `accept` |
| `tenant_respond` | action `dispute` (whole item) or `counter` (lower amount) |
| `landlord_reply`, `landlord_withdraw` | action `revise`, `withdraw` |
| `post_message` | `send-message` |
| Deduction `created_at` | Order by `position`. Add `version` and `original_amount_pence` to the read |
| Messages lock when settled | Keep them open, so the two can arrange payment |
| Landlord only waits on a `proposed` item | Also show **Withdraw**. The backend allows it, and it is the only way to fix a mistake before the tenant answers |

**2. Editing a draft's address would delete all its deductions.** (backend §1, `save_case`)
A save without a deduction list is treated as an empty list. I ran it: three items became none,
with no error. Fix: the `save-case` Edge Function returns `invalid_input` if `deductions` isn't
an array.

**3. The invite page expects answers the backend can't give.** (frontend §1, backend §3 and §4)
- `get-invite` doesn't know who is looking, so it can't recognise the landlord or a returning
  tenant. A tenant reopening their link would be told it is used. Fix: when the state is
  `claimed`, still offer sign in and **Open the case**. `claim-invite` then lets the right tenant
  in and returns `own_invite` or `invite_used` to anyone else. Add copy for `invite_expired`.
- The landlord can't fetch the link again, because only a hash is stored. Fix: show it once
  after sending, then offer **Create a new link**, warning that the old one stops working.

**4. The first demo visitor uses up the demo.** (backend §7; missing from the frontend plan)
There is one open demo case. Once a reviewer settles it, the next one finds nothing to do, and
only someone with the secret key can add more. The frontend plan has no demo buttons at all. Fix:
- Seed about 20 open cases, each with an item waiting on each side.
- The demo buttons open the newest case that still has both. On a demo case, add **See this as
  the tenant** (or landlord), which switches account and stays on the same case. This is also the
  fastest way for a reviewer to understand the product.
- Link to the demo from the landing page, not only the sign-in page.
- Sign out with `signOut({ scope: 'local' })`. The default ends every session on that account,
  so one reviewer signing out would sign out the others.
- Run the automated checks with separate throwaway users. Otherwise their test cases, including
  ten from the race check, fill the demo accounts.

**5. The setup commands would leave email confirmation on.** (backend §7)
`config push` defaults to "no" and ignores piped answers, so an agent running it changes nothing.
Sign-up then waits for an email that never arrives. Fix: add `--yes` to `config push` and
`db push`, after reviewing the diff and dry run.

**6. Secrets could end up in the logs you must submit unedited.** (backend §7)
The brief bans editing the agent logs. The plan puts a database password on the command line and
needs the secret key for the demo script. Fix: generate and pass both through shell variables or
a git-ignored file, and never print them. Rotate the secret key if it is ever shown.

## Fix while building

- **Sign-in tokens may be the wrong type.** The Edge Function library rejects older `HS256`
  tokens, so every write would return 401. Deploy one function and call it with a real user token
  before writing the other five. If it fails, rotate the signing key as backend §7 says.
- **Reviewers will type `test@example.com`.** Supabase refuses example and test domains, and the
  planned copy would say "That didn't save". Add copy for `email_address_invalid`, pointing to
  the demo.
- **Testing the invite in one browser fails**, because the reviewer is still signed in as the
  landlord. Add to that message: "To try it yourself, open the link in a private window."
- **"You get back at least £815" promises too much.** It holds only if they settle here. If they
  go to the scheme, nothing in this app limits what the landlord claims there. Use "If you settle
  here, at least £815.00 comes back to you."
- **"You've both agreed" can be false.** If the landlord withdraws every item, the case settles
  even if no tenant has joined. In that case say "Nothing is being deducted. The full £1,200.00
  goes back."
- **Pages could be slow.** Vercel runs new projects in Washington, D.C. by default, and the
  database will be in London. Set `lhr1` in `vercel.json`.
- **The link you submit could ask for a Vercel login.** Deployment-specific URLs are protected by
  default. Submit the production domain and open it in a private window first.
- **Neither plan has a README.** Add a short one: what it is, who pays, how to try both sides,
  what wasn't tested. Also check that `/export` includes the sub-agents' work, since most of the
  building happens there.

## Accept and mention

- **The wrong person could claim a link and can't be removed.** This follows from decision 2. The
  landlord sees their name and can start a new case.
- **Demo visitors can write anything others will see**, and could change the demo account's email
  or password. Keep the password on the server, set `require_current_password` in the Supabase
  config, and have the seed script reset both accounts when rerun.
- **A deadlock has no ending here.** The case stays open and points to the scheme. The wording
  about the free service, both sides agreeing to use it and the 10 days matches GOV.UK.
- **The Edge Functions mostly pass calls on to Postgres.** Calling Postgres directly would be
  simpler, but changing tested SQL now costs more than it saves.

## Decisions for Adam

1. **Who pays?** Neither plan says, and the brief asks for something people would pay for.
   Recommend: landlords pay per case and tenants are always free. Put one line on the landing page
   and in the README, marked as planned pricing. Don't build payments. You choose the price.
2. **OK to create the Supabase project in "amars2005's Org"?** Recommend yes. It has one active
   project (`hav-track-1`) and two paused ones, so it fits the Free plan's limit of two. I couldn't
   see which plan you're on; a paid plan adds a compute charge.

## Cut list, in order

1. Resend emails and photo evidence. Don't start them.
2. The joining animation.
3. The settled demo case.
4. Per-item history. The case history covers it.
5. The 10-second refresh. Keep refresh on focus.
6. Editing a draft item. Remove and add again still works.
7. The separate design review (agent 4), if the core flow isn't live 10 minutes before the end.

Don't cut the live run with two accounts, checks 1 to 4 and 8, the confirmations on final
actions, or the demo switch. Stop adding features 10 minutes before the end, and use that time
for the live run, the README and the log export.
