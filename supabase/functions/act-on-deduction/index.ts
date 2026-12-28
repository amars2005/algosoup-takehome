import { handler } from '../_shared/handler.ts'
import { notify } from '../_shared/notify.ts'

// The rules for who can do what, and when, are in the act_on_deduction Postgres function.
export default handler(async (b, call, ctx) => {
  const result = await call('act_on_deduction', {
    p_actor: ctx.userClaims.id,
    p_deduction_id: b.deduction_id ?? null,
    p_version: b.version ?? null,
    p_action: b.action ?? null,
    p_amount_pence: b.amount_pence ?? null,
    p_note: b.note ?? null,
  })
  notify(ctx, { kind: result.case_status === 'settled' ? 'settled' : 'answered', deduction_id: b.deduction_id })
  return result
})
