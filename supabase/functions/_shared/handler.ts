import { withSupabase } from 'npm:@supabase/server@1.10.0'

export class ApiError extends Error {
  constructor(public code: string, message = '') { super(message) }
}

const STATUS: Record<string, number> = {
  invalid_input: 400, over_deposit: 400, no_deductions: 400,
  own_invite: 403, not_found: 404, invite_invalid: 404,
  not_your_turn: 409, stale: 409, locked: 409, invite_used: 409, invite_expired: 410,
}

export const handler = (
  run: (body: any, call: (fn: string, args: object) => Promise<any>, ctx: any) => Promise<object>,
  auth: 'user' | 'publishable' = 'user',
) => ({
  fetch: withSupabase({ auth }, async (req, ctx: any) => {
    const call = async (fn: string, args: object) => {
      const { data, error } = await ctx.supabaseAdmin.rpc(fn, args)
      if (!error) return data
      if (error.code === 'P0001') throw new ApiError(error.message, error.details ?? '')
      // Bad casts, missing fields and failed check constraints
      if (/^(22...|23502|23514)$/.test(error.code)) {
        throw new ApiError('invalid_input', 'Check the details and try again.')
      }
      throw error
    }
    try {
      const body = await req.json().catch(() => null)
      if (!body || typeof body !== 'object') throw new ApiError('invalid_input', 'Send a JSON object.')
      return Response.json(await run(body, call, ctx))
    } catch (e) {
      if (e instanceof ApiError) {
        return Response.json({ error: { code: e.code, message: e.message } }, { status: STATUS[e.code] ?? 400 })
      }
      console.error(e)
      return Response.json({ error: { code: 'server_error', message: '' } }, { status: 500 })
    }
  }),
})

export const sha256 = async (s: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))),
    (b) => b.toString(16).padStart(2, '0')).join('')
