import { handler, sha256 } from '../_shared/handler.ts'
import { notify } from '../_shared/notify.ts'

// Sends a draft, or makes a new link until the tenant joins. The old link stops working.
export default handler(async (b, call, ctx) => {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  const invite_token = btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
  const expires_at = await call('send_case', {
    p_actor: ctx.userClaims.id,
    p_case_id: b.case_id ?? null,
    p_token_hash: await sha256(invite_token),
  })
  notify(ctx, { kind: 'invite', case_id: b.case_id, token: invite_token })
  return { invite_token, expires_at }
})
