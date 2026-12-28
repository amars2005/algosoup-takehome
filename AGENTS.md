# Deposit disputes

A web app where a landlord and tenant settle the return of a tenancy deposit.
The landlord records the deposit and itemises deductions. The tenant sees every
item, then accepts it, disputes it or proposes a different amount. When every
item is settled, both sides see the same final split.

This is a take-home for Algosoup with a **1 hour limit**. It is judged on product
judgment, engineering judgment, AI workflow and whether the core flow works live.
Prefer finishing the core flow over adding features.

## Git and GitHub

Commit and push only as **`amars2005`**. Never use another account, including the
machine's default `gh` account.

Before the first commit in a clone, set the identity for this repo only (never
`--global`), and check it with `git config user.email`:

```sh
git config user.name "Adam Marshall"
git config user.email "123065933+amars2005@users.noreply.github.com"
```

The commit email does not decide which account pushes, so pick it per command:

```sh
GH_TOKEN="$(gh auth token --user amars2005)" git push
GH_TOKEN="$(gh auth token --user amars2005)" gh repo view
```

Commit small, working steps. Never commit secrets or `.env*` files.

## Stack

- Next.js (App Router, TypeScript) on Vercel, using the Vercel CLI
- Supabase: Postgres, Auth, row level security and Edge Functions
- Resend for email alerts. Optional: build it last, and the app must work without it
- npm as the package manager

Run the Supabase CLI as `npx supabase`; there is no global install. This machine
has no Docker, so `supabase start` and local databases don't work. Work against the
hosted project and always name it with `--remote`, because `db push` targets a local
database by default:

```sh
npx supabase db push --remote=<ref>
npx supabase functions deploy --use-api --jobs 6 --remote=<ref>
```

This app gets its own Supabase project. **Never link to, query or change
`hav-track`, `hav-track-1` or any other existing project in the org.** Check the ref
before every command that uses `--remote`.

## Domain rules

- Money is stored as integer pence. Never use floats.
- Total deductions can never exceed the deposit.
- The tenant sees a case only after the landlord sends it. Drafts are private.
- Only the two parties to a case can read or change it. The database enforces this,
  not just the UI.
- An agreed deduction is final. Neither side can change it alone.
- Each change to a case or deduction adds an event, so both sides share one history.
- The app never holds money and is not a deposit protection scheme. In England and
  Wales the deposit must sit in an approved scheme, whose free dispute service is
  the route if the parties can't agree. The UI must not suggest otherwise.

## How the work is split

| Agent | Job | Output |
| --- | --- | --- |
| 1 Backend | Postgres schema, access rules, Edge Functions | `docs/plan/backend.md`, then `supabase/` |
| 2 Frontend | Next.js UI, using the `frontend-design` skill | `docs/plan/frontend.md`, then `src/` |
| 3 Critique | Find holes in both plans | `docs/plan/critique.md` |
| 4 Design check | Review the built UI with the `impeccable` skill | Fixes in `src/` |

1. Agents 1 and 2 write their plans in parallel. No app code yet.
2. Agent 3 reviews both plans.
3. **Stop. Adam reads the critique and gives the go-ahead.** Nothing is implemented,
   provisioned or deployed before that.
4. Agents 1 and 2 implement the approved plan, each only in its own folder.
5. Agent 4 reviews once agent 2 hands back.

`docs/plan/contract.md` is the shared interface between backend and frontend. Change
it before changing code on either side of it.

## Definition of done

The core flow has been run against the live URL with two separate accounts, and
`npm run build` passes. Say plainly what was not tested.
