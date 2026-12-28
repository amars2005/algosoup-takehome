# Frontend plan

Status: plan only. Nothing is scaffolded. `docs/plan/backend.md` did not exist when
this was written, so function names in section 6 are placeholders for Agent 1's.

Working title is "Deposit disputes", from AGENTS.md. Sample data below is invented.

## 1. Routes

Six pages. The case page does most of the work and handles draft, open and settled.

| Route | Who | Shows | Rendering |
| --- | --- | --- | --- |
| `/` | Anyone | What it does, one example item, Start a case, Sign in | Static |
| `/sign-in` | Signed out | One form that switches between sign in and create account. Accepts `?next=`, same-site paths only | Server page, client form |
| `/cases` | Signed in | Cases where you are landlord or tenant, each with status and whose turn it is. Start a case | Server |
| `/cases/new` | Signed in | Case details form. Saving creates a draft and opens it | Server page, client form |
| `/cases/[id]` | The two parties | The case (section 2) | Server page, client islands for item actions, message box and copy link |
| `/invite/[token]` | Link holder | Invite and sign-up in one page | Server page, client form |

- Role belongs to the case, not the account. One person can be a landlord on one case
  and a tenant on another, so sign-up never asks "are you a landlord or tenant?".
- A case you can't read returns the same not-found page as one that doesn't exist.
- Reads happen in server components under the user's session. Writes go through
  Next.js server actions, which call the Edge Functions with the user's access token.
  One path for every write, no CORS, and the page refreshes itself afterwards.

### Invite journey

1. The tenant opens `/invite/[token]`. Opening it changes nothing, because email and
   chat apps fetch links to build previews. Only pressing a button claims the case.
2. Signed out, they see who invited them, the property, and a create-account form with
   the invited email filled in. Amounts stay hidden until they sign in.
3. **The token stays in the URL throughout.** The form is on the invite page itself, so
   there is no redirect to lose it in, and nothing goes in a cookie or local storage.
   "I already have an account" switches the form in place.
4. One server action signs them up or in, claims the invite, then opens `/cases/[id]`.
5. If the account is created but the claim fails, the page reloads signed in with the
   reason and an **Open the case** button to retry.

| Visitor | What they see |
| --- | --- |
| Signed in, not the landlord | "Open this case as sam@example.com" and "Use a different account" |
| The landlord on this case | "This link is for your tenant. Copy it and send it to them." |
| The tenant who already claimed it | Straight to the case |
| Link used by someone else, or not valid | The matching error in section 4 |

The page sets `referrer: no-referrer` and `noindex`, because the URL contains the token.

## 2. The case screen

### What it must answer, in this order

1. How much comes back? One plain sentence at the top.
2. Is it my turn? The line under it, linking to the first item that needs me.
3. What is each deduction for, and where do we each stand? The statement.
4. What can I do? Buttons inside the item they affect.
5. What was said? Messages, then history.

### The sums

| Line | Calculation |
| --- | --- |
| Agreed deductions | Sum of `amount_pence` where `agreed` |
| Still being discussed | Sum of `amount_pence` where `proposed` or `disputed` |
| Comes back, at least | Deposit minus both lines above |

Withdrawn items count as zero. "At least" is only true if a landlord can't raise an
amount or add items after sending (question 3).

### Desktop, tenant view

```
Deposit disputes                                     My cases   Sam Okafor   Sign out

Flat 2, 14 Marlow Road, Leeds LS6
You get back at least £815.00. £300.00 is still being discussed.
1 item needs your answer. Go to it

+--------------------------------------------------------------+   Messages
|                                 Landlord       You           |
|                                 Helen Carr     Sam Okafor    |   Helen Carr   3 Dec, 14:10
| Cleaning                       +------------+-------------+  |   [blue]  I've added the
| Carpet clean, living room      |  £180.00   |   £60.00    |  |   cleaner's invoice total.
| Two stains by the window.      |   blue     |   yellow    |  |
|                                +------------+-------------+  |   You          3 Dec, 15:02
|   Waiting for Helen Carr to answer your £60.00 offer.        |   [yellow]  Thanks. One stain
|   Show how this item got here                                |   was on the check-in report.
|                                                              |
| Cleaning                       +--------------------------+  |   +----------------------+
| Oven clean                     |      £85.00  Agreed      |  |   | Write a message      |
| Grease left in the oven.       |          green           |  |   +----------------------+
|                                +--------------------------+  |   [Send message]
|                                                              |
| Damage                         +------------+=============+  |   History (9)  [closed]
| Replace blind, bedroom         |  £120.00   | Your answer |  |
| Slats snapped on the left.     |   blue     |   (empty)   |  |   Can't agree?
|                                +------------+=============+  |   MyDeposits has a free
|   [Accept £120.00] [Offer a lower amount]                    |   dispute service...
|   [Dispute the whole item]                                   |
|                                                              |
|                              Deposit              £1,200.00  |
|                              Agreed deductions      -£85.00  |
|                              Still being discussed -£300.00  |
|                              Comes back to you,     £815.00  |
|                              at least                        |
|                                                              |
| Protected by MyDeposits, reference MD123456                  |
| Tenancy 1 Sep 2024 to 30 Nov 2026                            |
+--------------------------------------------------------------+
```

### Mobile, tenant view

```
Deposit disputes          Menu

Flat 2, 14 Marlow Road, Leeds LS6
You get back at least £815.00.
£300.00 is still being discussed.
1 item needs your answer. Go to it
Messages (2)

Damage
Replace blind, bedroom
Slats snapped on the left.
+---------------+================+
| Landlord      | You            |
| £120.00       | Your answer    |
+---------------+================+
[ Accept £120.00                 ]
[ Offer a lower amount           ]
[ Dispute the whole item         ]

Cleaning
Oven clean
+--------------------------------+
| £85.00  Agreed                 |
+--------------------------------+

(all items, then sums, messages,
 history, Can't agree?)
```

One column, same order. No tabs, so nothing is hidden from a first-time user. Items
stay in the order they were added; they don't jump around after an answer.

### Actions by role and status

| Case | Deduction | Tenant | Landlord |
| --- | --- | --- | --- |
| `draft` | any | Can't see the case | Edit details, add, edit or remove items, send |
| `open`, not claimed | `proposed` | Not joined yet | Copy the invite link |
| `open` | `proposed` | Accept, offer a lower amount, dispute the whole item | Waiting |
| `open` | `disputed`, tenant offered an amount | Waiting | Accept the offer, reply with an amount, withdraw |
| `open` | `disputed`, tenant offered £0 | Waiting | Reply with an amount, withdraw |
| `open` | `agreed`, `withdrawn` | Read only | Read only |
| `settled` | all | Read only | Read only |

- Both can message while the case is open. Messages become read only once settled.
- "Waiting" always names the person and what they are answering.
- Offer, dispute and reply open a short form inside the item. Accept and withdraw open
  a confirmation in the same place, because they are final. No pop-up dialogs.
- Each item has "Show how this item got here": every amount and reason, in order.

### Draft (landlord)

The same statement with one blue column and Edit and Remove on each item. An Add a
deduction form sits below the last item, and the sums update after each save. **Send to
tenant** is at the bottom, after the sums, so the landlord reads the total first.

### Settled

Every item is a single green figure, or struck through and marked Withdrawn. The sums
lose "Still being discussed" and "at least". What to do next replaces the actions.

## 3. Design

### Concept: two figures become one

Check-in and check-out inventories put two columns side by side and compare them. Here
each deduction has the landlord's figure and the tenant's figure in adjoining cells.
When they agree, the two cells join into one.

Colour does the same job. Inventory and receipt pads come in coloured carbonless
copies, one per party. The landlord's copy is blue, the tenant's is yellow, and what
they agree is green, which is what blue and yellow make. Those colours mean the same
thing in the statement, messages and history, and are used for nothing else.

### Colour

| Name | Hex | Use |
| --- | --- | --- |
| Ballpoint | `#1B2350` | Text, main buttons, focus ring |
| Sheet | `#FFFFFF` | The statement and form fields |
| Desk | `#E9EDF2` | Page background |
| Landlord copy | `#C4DAF6` | Anything the landlord said or claimed |
| Tenant copy | `#FBE88A` | Anything the tenant said or offered |
| Agreed copy | `#BFE3C0` | Agreed figures and the settled state |

Two support colours: `#4A5374` for secondary text and field borders, `#B3261E` for
errors, always with words. Light theme only.

### Type

One family, **Archivo**, through `next/font` with its width axis. It is a sturdy
grotesque that suits printed forms, and it has tabular figures (checked in the font
file), so amounts line up.

| Role | Size | Setting |
| --- | --- | --- |
| Summary sentence | 32px, 24px mobile | Weight 600, width 88% |
| Page and form headings | 22px | Weight 600, width 88% |
| Item titles, figures in cells | 18px | Weight 600, tabular figures |
| Body, buttons, fields | 16px, line height 1.5 | Weight 400 and 550 |
| Dates, helper text | 14px | Weight 400, secondary colour |

### Layout

- Left aligned throughout. Amounts are right aligned in the sums, centred in the cells.
- One white sheet holds the statement. Messages sit directly on the background, so the
  page isn't a set of matching cards. Text columns stay under 70 characters.
- Desktop is 1120px wide, sheet to messages about 2:1. One column below 900px.
- Corners: 2px on the sheet and cells, 6px on buttons and fields. No shadows.
- Motion happens once: when an item is agreed, its two cells join and turn green over
  about 300ms. With reduced motion set, it just changes.

### Principles

1. Say the outcome in a sentence before showing the table.
2. Show both positions with equal weight. The app doesn't take sides.
3. Colour says who. Words always say it too.
4. Every waiting state names who is being waited for.

### Self-review: what I changed because it was generic

| First idea | Problem | Now |
| --- | --- | --- |
| Large "£815.00" with a small label and three stat tiles | The default dashboard opening, and it hides that the figure is a minimum | A full sentence |
| Serif headings on cream paper to suggest a legal document | A common AI look, and it feels like a solicitor's letter to a worried tenant | One grotesque on a cool grey |
| Status pills on every row | Makes people decode statuses | The cells show the state, with a sentence below |
| Pink and yellow copies, as on many real pads | Pink reads as an error | Blue and yellow, which also gives agreed green a reason |
| Ruled ledger with hairlines and square corners | The broadsheet look | Filled cells and space do the separating |
| Three numbered steps on the landing page | Template filler | One real item that shows the idea |

The two-cell figure is the only bold element. Everything around it stays plain.

## 4. Copy

### Landing

> **Agree what comes back from the deposit**
> The landlord lists each deduction. The tenant accepts it, disputes it or offers less.
> You both see the same figures until every item is agreed.
>
> [Start a case] [Sign in]
>
> Renting? Your landlord needs to send you a link to your case.

Below it, one example item marked "Example". Footer on every page:

> Deposit disputes is not a deposit protection scheme and never holds or moves your money.

### Empty states

| Where | Copy |
| --- | --- |
| `/cases` | "No cases yet. If you're a landlord, start one with the deposit details. If you're a tenant, open the link your landlord sent you." [Start a case] |
| Draft with no items | "Add each deduction separately, so your tenant can answer them one at a time." |
| Messages | "No messages yet. Messages here are seen by both of you and can't be deleted." |

### Invite

Landlord, after sending:

> **Send this link to your tenant**
> They'll create an account to see the case. The first person to open the case with this
> link becomes the tenant, so only send it to them.
> [Copy link] then "Link copied"

Tenant, signed out:

> **Helen Carr has sent you the deposit details for Flat 2, 14 Marlow Road, Leeds LS6**
> Create an account to see each deduction and answer it. Opening the case doesn't mean
> you agree to anything.
> [Create account and open the case]
> I already have an account

### Actions

| Button | Form or confirmation | Final button | Afterwards |
| --- | --- | --- | --- |
| Send to tenant | "Send this case? You're claiming £385.00 of the £1,200.00 deposit. After sending, you can't add items or raise an amount." | Send to tenant | "Case sent. Now copy the link for your tenant." |
| Accept £120.00 | "Accept £120.00 for Replace blind, bedroom? This item will be final and neither of you can change it here." | Accept £120.00 | "Accepted. £120.00 agreed." |
| Offer a lower amount | "What would be fair?" and "Why this amount?" | Send offer | "Offer sent to Helen Carr." |
| Dispute the whole item | "Why shouldn't this be deducted?" Helper: "Mention anything that supports you, such as the check-in report." | Send dispute | "Dispute sent to Helen Carr." |
| Accept £60.00 (landlord) | "Accept Sam Okafor's offer of £60.00? This item will be final and neither of you can change it here." | Accept £60.00 | "Accepted. £60.00 agreed." |
| Reply with an amount | "Your amount" (filled with the current one) and "Explain your amount". Helper: "You can keep it at £180.00 or lower it." | Send reply | "Reply sent to Sam Okafor." |
| Withdraw this item | "Withdraw Carpet clean, living room? Nothing will be deducted for it, and you can't add it back." | Withdraw item | "Withdrawn. Nothing will be deducted for this item." |
| Send message | None | Send message | The message appears |

Every form also has **Go back**, which changes nothing.

### Errors

| Case | Copy |
| --- | --- |
| Amount isn't a number | "Enter an amount in pounds, like 45 or 45.50." |
| Offer not below the claim | "Your offer must be more than £0 and less than £120.00. To pay the full amount, accept the item. To pay nothing, dispute it." |
| Reply above the claim | "You can't go above your current amount of £180.00." |
| Deductions over the deposit | "That brings deductions to £1,260.00, which is £60.00 more than the deposit. Lower this amount or another item." |
| Item changed since the page loaded | "This item changed after you opened it. Check the new figures, then answer again." |
| Invite already used | "This link has already been used. If that was you, sign in with the same account. If not, tell your landlord." |
| Invite not valid | "This link doesn't work. Check that you copied all of it, or ask your landlord to send it again." |
| Wrong email or password | "That email and password don't match an account." |
| Email already registered | "There's already an account with this email. Sign in instead." |
| Connection or server failure | "That didn't save. Your text is still here, so try again." |

### Settled

> **You've both agreed. £1,015.00 comes back to you.** (tenant)
> **You've both agreed. £1,015.00 goes back to Sam Okafor and you keep £185.00.** (landlord)
>
> This is a record of what you agreed. It doesn't move any money. If MyDeposits is
> holding the deposit, give them these figures. If the landlord is holding it, they pay
> the tenant directly. In England and Wales, the landlord must return the money within
> 10 days of you both agreeing the amount.

### Can't agree? (always visible while open)

> If you can't settle an item here, MyDeposits has a free dispute service. You both have
> to agree to use it, and its decision is final. There may be a time limit, so contact
> them soon.

The legal statements match GOV.UK's tenancy deposit protection pages, checked today.
Name and link the case's scheme. For "Another scheme", say "your deposit scheme".

## 5. Build

### Dependencies

Next.js 16, Tailwind 4, `@supabase/supabase-js`, `@supabase/ssr`. No component library,
form library, icon set or state library.

### Folders

```
src/
  proxy.ts                    refresh the Supabase session (Next 16's name for middleware)
  app/
    layout.tsx  globals.css  page.tsx  not-found.tsx  error.tsx
    sign-in/page.tsx
    cases/page.tsx
    cases/new/page.tsx
    cases/[id]/page.tsx  cases/[id]/loading.tsx
    invite/[token]/page.tsx
  components/
    SiteHeader  AuthForm  CaseForm  Field  SubmitButton
    CaseSummary               summary sentence and whose turn
    Statement                 items and sums
    DeductionRow  FigurePair  the two cells that join
    ItemActions               client: buttons, forms, confirmations
    DeductionForm  SendCase  InviteLink
    Messages  History  CantAgree  SettledNextSteps  RefreshCase
  lib/
    supabase/server.ts
    actions.ts                all server actions
    queries.ts                all reads
    money.ts  money.test.ts   parsePounds, formatPence
    case.ts                   sums, whose turn, allowed actions
    copy.ts                   error codes and history events to sentences
```

`case.ts` is pure functions, so rows, the summary and `/cases` can't disagree.

Two setup traps:
- `create-next-app` won't run in a folder that already has files and may write its own
  AGENTS.md. Scaffold in a temporary folder and copy in only what's needed.
- Exclude `supabase/` in `tsconfig.json`, or `next build` will type-check Deno code.

### Forms and money

- Fields are `type="text"` with `inputMode="decimal"` and a £ sign outside the input.
- `parsePounds` accepts `45`, `45.5`, `45.50`, `£1,200` and spaces at either end. It
  rejects negatives, more than two decimals and misplaced commas. It joins the digits as
  a string and parses an integer, so no float is involved. Tested with `node --test`.
- Confirmations repeat the parsed amount, so `45.5` is read back as £45.50.
- The server action validates first and the Edge Function has the final say. Failed
  forms return `{ code, field, message, values }` and refill, because React 19 clears a
  form after its action runs.
- Buttons are disabled and say "Sending" while a request runs, which also stops double
  submits.

### Loading, errors and stale data

- `loading.tsx` shows the empty sheet. `error.tsx` says "This page didn't load" with a
  Try again button.
- `RefreshCase` calls `router.refresh()` when the tab regains focus, and every 10 seconds
  while the case is open and the tab is visible. Half-written text survives. This is
  enough for two people working live, without Supabase Realtime.
- Every answer sends the amount the user was looking at. If it has changed, the backend
  rejects it and the page shows the new figure. Nobody accepts a number they didn't see.

### Accessibility floor

- Real headings, lists, labels, fieldsets and buttons. Each figure cell has text for
  screen readers, such as "Landlord's figure, £180.00".
- Errors are linked with `aria-describedby` and focus moves to the first one. Results are
  announced through one `role="status"` region.
- Opening a form moves focus into it. Go back returns focus to the button.
- 3px visible focus ring, 44px minimum targets, works at 200% zoom and 320px wide.
- Text contrast of at least 4.5:1 on every tint. Nothing is shown by colour alone.

## 6. What I need from the backend

### Reads, through row level security

| Read | Fields |
| --- | --- |
| Case, and case list | `id, landlord_id, tenant_id, tenant_email, property_address, tenancy_start, tenancy_end, deposit_pence, scheme, scheme_reference, status, created_at, sent_at, settled_at` |
| Deductions (list needs `status` and amounts) | `id, case_id, category, title, reason, amount_pence, tenant_amount_pence, status, created_at` |
| Messages | `id, case_id, sender_id, body, created_at` |
| Events | `id, case_id, deduction_id, actor_id, type, amount_pence, note, created_at` |
| Profiles | `id, full_name`, for yourself and the other party on a shared case |

- `amount_pence` is always the landlord's current figure, or the final one once agreed.
- `tenant_amount_pence` is the tenant's current figure: null before they answer, 0 when
  they dispute the whole item.
- Events carry the amount and reason for every offer, dispute and reply. That is what
  "Show how this item got here" uses.
- The landlord can fetch the invite token again until it is claimed, not just once.

### Actions

| Placeholder name | Input | Returns |
| --- | --- | --- |
| `create_case` | address, tenancy dates, `deposit_pence`, scheme, reference, tenant email | `case_id` |
| `update_case` (draft) | `case_id` and the same fields | ok |
| `add_deduction`, `update_deduction`, `remove_deduction` (draft) | `case_id` or `deduction_id`, category, title, reason, `amount_pence` | ok |
| `send_case` | `case_id` | invite token |
| `get_invite` (no sign-in needed) | token | landlord name, address, tenant email, state: `ready`, `claimed` or `invalid` |
| `claim_invite` | token | `case_id`. Repeating it as the same tenant succeeds |
| `tenant_accept` | `deduction_id`, `expected_amount_pence` | ok |
| `tenant_respond` | `deduction_id`, `expected_amount_pence`, `tenant_amount_pence` (0 to dispute), reason | ok |
| `landlord_accept` | `deduction_id`, `expected_amount_pence` (the tenant's figure) | ok |
| `landlord_reply` | `deduction_id`, `expected_amount_pence` (the tenant's figure), `amount_pence`, reason | ok |
| `landlord_withdraw` | `deduction_id` | ok |
| `post_message` | `case_id`, body | ok |

The last answer settles the case in the same transaction. Sign-up passes `full_name` in
the auth metadata, so a profile row must be created from it.

Errors as `{ error: { code, field? } }` with a non-2xx status. Codes I will write copy
for: `invalid_input`, `over_deposit`, `not_your_turn`, `stale`, `not_found`,
`invite_used`, `invite_invalid`, `own_invite`, `no_deductions`, `unauthenticated`.

Lists: category is `cleaning`, `damage`, `missing_items`, `rent_arrears`, `gardening`,
`other`. Scheme is `dps`, `mydeposits`, `tds`, `other`.

### Problems in contract.md

1. **`disputed` covers two things.** A flat dispute and a lower offer share a status and
   nothing says how to tell them apart. Fix: add `tenant_amount_pence`, 0 for a dispute.
2. **"Accepts the tenant's position" on a flat dispute is the same as withdrawing.** The
   UI shows only Withdraw there.
3. **A landlord can't hold their figure.** Step 6 only offers a "revised amount". Fix:
   allow the same amount with a reason, or a disagreeing landlord has no honest option.
4. **Nothing says whether a landlord can raise an amount or add items after sending.**
   See question 3.
5. **The signed-out invite preview has no home.** It isn't a row level security read or a
   state change. Fix: one function returning only the fields in `get_invite`.
6. **A case with no deductions would be settled as soon as it is sent.** Fix: block
   sending with "Add at least one deduction. If you're returning the full deposit, you
   don't need a case."
7. **There is no way out of a deadlock.** Acceptable for the first hour. The Can't agree?
   panel covers it and the case stays open.

## 7. Build order

I can write this in the 20 minutes. Most of that goes on installs, builds, deploys and
the two-account run, not on writing the code. Deploy after step 1, not at the end.

1. Scaffold, tokens, fonts, Supabase client, sign up and sign in. Deploy.
2. Create a case, draft page, add and remove items, send, copy link.
3. Invite page and claim.
4. Open case: statement, figure cells, tenant and landlord actions, summary, sums.
5. Settled state, messages, refresh on focus.
6. Run the core flow on the live URL with two accounts. Fix what breaks.
7. History, per-item history, landing example, joining animation, mobile pass.

If the backend isn't ready at step 2, build against typed sample data in `queries.ts`
and swap the reads in. That data must be gone before the deploy in step 6.

Cut in this order if time runs short:

1. Joining animation (the state still changes)
2. Editing case details and items in a draft (remove and add again still works)
3. Per-item history (the case history covers it)
4. Landing example
5. 10 second refresh (keep refresh on focus)

Never cut: the invite journey, confirmations on final actions, the stale check, the
"not a scheme" line, or the Can't agree? panel.

## 8. Questions for Adam

1. **Can we turn off email confirmation in Supabase?** Recommend yes. Supabase's built-in
   mailer is for testing: it is tightly rate limited and only delivers to members of the
   project's team, so a reviewer couldn't sign up. The cost is that email addresses
   aren't verified.
2. **Is the invite link enough to join a case, or must the tenant's email match the one
   the landlord typed?** Recommend the link is enough, and works for one person only.
   Without email confirmation a match proves nothing, and a typo would lock the tenant
   out. The landlord sees the name of whoever joined.
3. **After sending, should the landlord be barred from raising an amount or adding
   items?** Recommend yes. It lets us tell the tenant "you get back at least £815.00" and
   mean it. The cost is that a landlord who forgot something has to raise it in messages.
