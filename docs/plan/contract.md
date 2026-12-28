# Shared contract

Agents 1 and 2 both build against this. It fixes scope and names, not design.

## Core flow (must work live)

1. A landlord signs up and creates a case: property address, tenancy dates, deposit
   amount, protection scheme and reference, tenant email.
2. The landlord adds itemised deductions: category, title, reason, amount.
3. The landlord sends the case. The app produces an invite link that they can copy,
   so the flow never depends on email being delivered.
4. The tenant opens the link, signs up or in, and sees the deposit, each deduction
   and the amount they would get back.
5. For each deduction the tenant accepts, disputes with a reason, or proposes a
   lower amount.
6. The landlord accepts the tenant's position, withdraws the item, or replies with a
   revised amount. This repeats until each item is settled.
7. Both can message each other on the case.
8. When every item is settled the case is settled, and both see the final split.

## Not in the first hour

Payments, holding money, AI features, letting agents, joint tenants, multiple
landlords per property, PDF export, native apps. Photo evidence and Resend alerts
come after the core flow works, in that order.

## Names

- Roles on a case: `landlord`, `tenant`
- Case status: `draft`, `open`, `settled`
- Deduction status: `proposed` (tenant to act), `disputed` (landlord to act),
  `agreed`, `withdrawn`
- Tables: `profiles`, `cases`, `deductions`, `messages`, `events`
- Money: integer pence, in columns and fields ending `_pence`

## Split of work

Reads go straight from Next.js to Postgres through row level security. State changes
go through Edge Functions, so the rules live in one place. Agent 1 specifies each
function's name, input, output and errors.

## Decided by Adam (28 December 2026)

1. Supabase email confirmation is off, so sign-up works without email. Email
   addresses are therefore unverified.
2. The invite link alone is enough to join a case. It works for one person only, and
   their email doesn't have to match the one the landlord entered.
3. After sending, a landlord can't raise an amount or add items. They can hold, lower
   or withdraw. This is a product rule, not a legal one: a quick search found no clear
   UK rule either way, so the UI must not present it as law.
4. The sign-in page offers public demo accounts, one landlord and one tenant, so a
   reviewer can try both sides without signing up. They hold made-up data only.
5. Build approved with the must-fix items in `critique.md`. The hour runs 12:00 to 13:00.
   For names, inputs, outputs and errors, `backend.md` section 3 is final and overrides
   `frontend.md` section 6.
6. Landlords pay and tenants are free: £15 per case, shown as planned pricing. No
   payments are built.
7. If time permits, once the core flow is live: deposit collection. The app can't hold a
   deposit, because only an approved scheme can protect it, so this means tracking when
   it was received and the 30-day deadline to protect it.
8. The pitch to landlords is getting deductions agreed quickly, with a clear shared record
   if it goes to the scheme. The tool stays neutral between the two sides. Tenant and
   student unions paying for their members is a next step, in the README only.
