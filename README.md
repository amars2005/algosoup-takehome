# Deposit Disputes

A web app where a landlord and tenant agree how much of a tenancy deposit comes back.

The landlord lists each deduction with a reason and an amount. The tenant accepts it, disputes it
or offers less. The landlord accepts the offer, replies with an amount or withdraws the item. When
every item is settled, both see the same final split and how they got there.

**Live app:** https://deposit-disputes.vercel.app

## Who pays

Landlords pay, and tenants use it free. The planned price is **£15 per case**. No payments are
built.

What landlords pay for is getting deductions agreed quickly, with a clear shared record if a
disagreement goes to the deposit scheme. We expect the likeliest repeat buyers to be letting agents
and landlords with several properties, because they handle move-outs often. That is our reasoning,
not research, and letting agent accounts aren't built.

The app never holds money and isn't a deposit protection scheme. If the two can't agree, it points
them to their scheme's free dispute service.

## Try both sides

**Quickest:** use the demo landlord and demo tenant on the sign-in page. They share the same cases,
so you can answer as one and then see it as the other. The accounts are public and anyone can
change what's in them, so please don't enter real details.

**The full flow, with your own accounts:**

1. Create an account, start a case, add a deduction and send it.
2. Copy the invite link and open it in a private window. In the same window you'd still be signed
   in as the landlord.
3. Create a second account there and answer the deduction.

There's no confirmation email, so sign-up works straight away.

## How it's built

- **Next.js on Vercel.** Pages read from Postgres as the signed-in user. Changes go through server
  actions to Edge Functions.
- **Supabase Postgres.** There are five tables: `profiles`, `cases`, `deductions`, `messages` and
  `events`. Row level security limits reads to the two people on a case, and browsers can't write
  to any table.
- **Six Edge Functions.** Each change calls one Postgres function, so it saves completely or not at
  all.

The main rules live in Postgres, not just the UI:

- Money is stored in whole pence, and deductions can't exceed the deposit.
- After sending, an amount can go down but never up. This is a product rule, not a legal one.
- Agreed items are final.
- Every answer includes the version of the item the person was looking at. If the item has changed
  since, the answer is refused, so nobody agrees to a figure they didn't see.
- An invite link works for one person. Only a hash of it is stored.

The plans, and the critique written before any app code, are in [`docs/plan`](docs/plan).

## Run it

You need Node 22 or later and your own Supabase project. Put these in `.env.local`, which git
ignores:

```sh
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
DEMO_LANDLORD_EMAIL=
DEMO_TENANT_EMAIL=
DEMO_PASSWORD=
# Only for the two scripts below. Never add this key to Vercel.
SUPABASE_SECRET_KEY=
EXPECTED_PROJECT_REF=
```

Set up the project and start the app:

```sh
npm install
npx supabase config push --remote=<ref>
npx supabase db push --remote=<ref>
npx supabase functions deploy --use-api --remote=<ref>
npm run dev
```

Add demo data, or check the backend:

```sh
node --env-file=.env.local supabase/demo.mjs     # resets the demo accounts, adds 20 open cases
node --env-file=.env.local supabase/checks.mjs   # runs ten checks, then deletes its own test data
```

Both scripts stop if the URL isn't the project named in `EXPECTED_PROJECT_REF`.

To switch on email alerts, verify a sending domain in Resend, then set three secrets on the
Supabase project: `RESEND_API_KEY`, `APP_URL` and `EMAIL_FROM`. Without all three, nothing is sent.

## What was tested

[`supabase/checks.mjs`](supabase/checks.mjs) ran against the hosted project on 28 December 2026,
and all ten checks passed. They cover:

- strangers and signed-out callers being kept out
- the tenant seeing nothing until they join
- invite links that are wrong, replaced, already used or the landlord's own
- acting out of turn, claiming too much, or answering an item that has since changed
- a tenant accepting an item as the landlord withdraws it: only one succeeded, ten times out of ten
- the final split adding up to the deposit

They don't cover expired invite links, sign-up or the web pages.

The live site was then tested in Chrome with separate landlord and tenant accounts, and every check
passed. It covered:

- a whole case, from sign-up and draft to invite, answers, replies and the same final split for both
- a third person being kept out, and a replaced invite link no longer working
- editing a draft, withdrawing every item, and signing out
- both demo buttons, and switching sides on the same case
- the landing, sign-in and tenant case pages fitting a phone screen

`npm run build` and `npm test` pass.

Not tested: sending a real email, expired invite links on the live site, Safari and Firefox, screen readers, and how it
copes with many users at once.

## Next steps

- **Unions paying for their members.** Tenant and student unions could pay for members to use it,
  with tenants able to start a case themselves. It isn't in this version because the landlord
  starts the case today, and both sides need to see the tool as neutral.
- **Deposit tracking.** Record the date a deposit was received and the 30-day deadline to protect
  it. The app can't hold deposits itself, because only an approved scheme can protect them.
- **Photo evidence** on each deduction.

## Left out of the first hour

| Left out | Why |
| --- | --- |
| Payments | The workflow has to be worth paying for first |
| Sending email alerts | The Resend code is built but switched off, because it needs a verified sending domain. The landlord copies the invite link instead |
| Email confirmation and password reset | They need a real mail provider, so email addresses aren't verified |
| Removing the wrong tenant | If the wrong person uses the link, the landlord has to start a new case |
| Joint tenants | They change who has to agree to each item |
