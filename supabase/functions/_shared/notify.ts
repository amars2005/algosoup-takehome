// Optional email alerts through Resend. Does nothing unless all three secrets are set.
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void }

type Alert =
  | { kind: 'invite'; case_id: string; token: string }
  | { kind: 'joined' | 'message'; case_id: string }
  | { kind: 'answered' | 'settled'; deduction_id: string }

const FOOTER = 'Deposit disputes is not a deposit protection scheme and never holds money.'
const HOUR = 3_600_000

// Runs after the response is sent, so email can never slow down or fail a request.
export const notify = (ctx: any, alert: Alert) =>
  EdgeRuntime.waitUntil(
    send(ctx.supabaseAdmin, ctx.userClaims.id, alert).catch((e) =>
      // Names and codes only: messages can contain addresses.
      console.error('alert failed', alert.kind, e?.code ?? e?.name ?? 'unknown')),
  )

export async function send(db: any, actor: string, alert: Alert) {
  const key = Deno.env.get('RESEND_API_KEY')
  const app = Deno.env.get('APP_URL')?.replace(/\/+$/, '')
  const from = Deno.env.get('EMAIL_FROM')
  if (!key || !app || !from) return

  const read = async (query: any) => {
    const { data, count, error } = await query
    if (error) throw error
    return data ?? count
  }
  const since = (ms: number) => new Date(Date.now() - ms).toISOString()
  const events = (types: string[], ms: number) =>
    db.from('events').select('id', { count: 'exact', head: true })
      .eq('actor_id', actor).in('type', types).gte('created_at', since(ms))

  const case_id = 'case_id' in alert ? alert.case_id
    : (await read(db.from('deductions').select('case_id').eq('id', alert.deduction_id).single())).case_id
  const c = await read(db.from('cases')
    .select('landlord_id, tenant_id, tenant_email, property_address').eq('id', case_id).single())

  // Limits, because anyone can sign up and type any address. The current action is counted.
  let to: string | undefined
  let renewed = false
  if (alert.kind === 'invite') {
    if (await read(events(['send', 'renew_invite'], 24 * HOUR)) > 10) return
    renewed = await read(events(['renew_invite'], 24 * HOUR).eq('case_id', case_id)) > 0
    to = c.tenant_email
  } else {
    const other = actor === c.landlord_id ? c.tenant_id : c.landlord_id
    if (!other) return // nobody to tell until the tenant joins
    // The same tenant can reopen their link, which isn't a new arrival.
    if (alert.kind === 'joined' && !await read(events(['join'], 60_000).eq('case_id', case_id))) return
    const acted = await read(events(['join', 'accept', 'dispute', 'counter', 'revise', 'withdraw'], HOUR))
    const wrote = await read(db.from('messages').select('id', { count: 'exact', head: true })
      .eq('sender_id', actor).gte('created_at', since(HOUR)))
    if (acted + wrote > 20) return
    const { data, error } = await db.auth.admin.getUserById(other)
    if (error) throw error
    to = data.user.email
  }
  if (!to || !canEmail(to)) return

  const { full_name } = await read(db.from('profiles').select('full_name').eq('id', actor).single())
  const name = oneLine(full_name)
  const address = oneLine(c.property_address)
  const [subject, body, action] = {
    invite: [
      renewed ? 'Your new link to a deposit case' : "You've been sent a deposit case",
      `${name} has sent you the deposit details for ${address}. Open the link to see each deduction and answer it. ` +
      "Opening the case doesn't mean you agree to anything." +
      (renewed ? ' This replaces your earlier link, which no longer works.' : ''),
      'Open the case',
    ],
    joined: ['Your tenant has joined the case', `${name} has joined the deposit case for ${address}.`, 'View the case'],
    answered: ['An item in your deposit case has been updated', `${name} has updated an item in the deposit case for ${address}.`, 'View the case'],
    settled: ['Your deposit case is settled', `${name} answered the last item in the deposit case for ${address}. Every item is now settled.`, 'See the final split'],
    message: ['New message in your deposit case', `${name} has sent you a message about the deposit for ${address}.`, 'Read the message'],
  }[alert.kind]
  const link = alert.kind === 'invite' ? `${app}/invite/${alert.token}` : `${app}/cases/${case_id}`

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from, to: [to], subject,
      text: `${body}\n\n${action}: ${link}\n\n${FOOTER}`,
      html: `<p>${escape(body)}</p><p><a href="${escape(link)}">${action}</a></p><p><small>${FOOTER}</small></p>`,
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) console.error('alert not accepted', alert.kind, res.status)
}

// One plain address, and never the reserved test domains that the demo accounts use.
const canEmail = (to: string) =>
  /^[^\s@<>,;"]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(to) &&
  !/[@.](example\.(com|org|net)|test)$/i.test(to)

const oneLine = (s: string) => s.replace(/[\s\p{Cc}\u2028\u2029]+/gu, ' ').trim()

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`)
