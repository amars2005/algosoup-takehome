import { handler, sha256 } from '../_shared/handler.ts'

// The signed-out invite page. Shows details only while the link can still be claimed.
export default handler(async (b, _call, ctx) => {
  const { data, error } = await ctx.supabaseAdmin
    .from('cases')
    .select('tenant_id, tenant_email, property_address, invite_expires_at, landlord:profiles!landlord_id(full_name)')
    .eq('invite_token_hash', await sha256(String(b.token ?? '')))
    .maybeSingle()
  if (error) throw error
  if (!data) return { state: 'invalid' }
  if (data.tenant_id) return { state: 'claimed' }
  if (new Date(data.invite_expires_at) < new Date()) return { state: 'expired' }
  return {
    state: 'ready',
    landlord_name: data.landlord.full_name,
    property_address: data.property_address,
    tenant_email: data.tenant_email,
  }
}, 'publishable')
