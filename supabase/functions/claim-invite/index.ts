import { handler, sha256 } from '../_shared/handler.ts'
import { notify } from '../_shared/notify.ts'

export default handler(async (b, call, ctx) => {
  const case_id = await call('claim_invite', {
    p_actor: ctx.userClaims.id,
    p_actor_email: ctx.userClaims.email ?? null,
    p_token_hash: await sha256(String(b.token ?? '')),
  })
  notify(ctx, { kind: 'joined', case_id })
  return { case_id }
})
