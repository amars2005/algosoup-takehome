import { handler, sha256 } from '../_shared/handler.ts'

export default handler(async (b, call, ctx) => {
  const case_id = await call('claim_invite', {
    p_actor: ctx.userClaims.id,
    p_actor_email: ctx.userClaims.email ?? null,
    p_token_hash: await sha256(String(b.token ?? '')),
  })
  return { case_id }
})
