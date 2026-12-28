import { handler } from '../_shared/handler.ts'
import { notify } from '../_shared/notify.ts'

export default handler(async (b, call, ctx) => {
  const message_id = await call('send_message', {
    p_actor: ctx.userClaims.id,
    p_case_id: b.case_id ?? null,
    p_body: b.body ?? null,
  })
  notify(ctx, { kind: 'message', case_id: b.case_id })
  return { message_id }
})
