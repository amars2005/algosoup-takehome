import { handler } from '../_shared/handler.ts'

// The rules for who can do what, and when, are in the act_on_deduction Postgres function.
export default handler((b, call, ctx) =>
  call('act_on_deduction', {
    p_actor: ctx.userClaims.id,
    p_deduction_id: b.deduction_id ?? null,
    p_version: b.version ?? null,
    p_action: b.action ?? null,
    p_amount_pence: b.amount_pence ?? null,
    p_note: b.note ?? null,
  }))
