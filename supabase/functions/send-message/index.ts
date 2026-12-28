import { handler } from '../_shared/handler.ts'

export default handler(async (b, call, ctx) => {
  const message_id = await call('send_message', {
    p_actor: ctx.userClaims.id,
    p_case_id: b.case_id ?? null,
    p_body: b.body ?? null,
  })
  return { message_id }
})
