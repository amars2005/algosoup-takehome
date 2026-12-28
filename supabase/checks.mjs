// Checks the access rules and the deduction workflow against the hosted project.
// Uses throwaway users, and deletes only those users and their cases afterwards.
//
//   node --env-file=.env.local supabase/checks.mjs
import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const env = (name) => {
  if (!process.env[name]) throw new Error(`Missing ${name}`)
  return process.env[name]
}
const url = env('NEXT_PUBLIC_SUPABASE_URL')
const publishableKey = env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY')
if (new URL(url).origin !== `https://${env('EXPECTED_PROJECT_REF')}.supabase.co`) {
  throw new Error('NEXT_PUBLIC_SUPABASE_URL is not the project in EXPECTED_PROJECT_REF. Nothing was changed.')
}

const options = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient(url, env('SUPABASE_SECRET_KEY'), options)
const run = `check-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
const createdUserIds = [] // the only users cleanup may touch

// Helpers --------------------------------------------------------------------
const assert = (ok, message) => { if (!ok) throw new Error(message) }

async function request(path, { method = 'POST', user, body } = {}) {
  const res = await fetch(`${url}${path}`, {
    method,
    headers: {
      apikey: publishableKey,
      'Content-Type': 'application/json',
      ...(user && { Authorization: `Bearer ${user.token}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  })
  return { status: res.status, json: await res.json().catch(() => null) }
}

const call = (name, user, body) => request(`/functions/v1/${name}`, { user, body })
const codeOf = (json) => json?.error?.code ?? json?.code ?? 'no error code'

async function succeeds(name, user, body) {
  const { status, json } = await call(name, user, body)
  assert(status === 200, `${name} should succeed but returned ${status} ${codeOf(json)}`)
  return json
}

async function refuses(name, user, body, expectedStatus, expectedCode) {
  const { status, json } = await call(name, user, body)
  assert(status === expectedStatus && json?.error?.code === expectedCode,
    `${name} should return ${expectedStatus} ${expectedCode} but returned ${status} ${codeOf(json)}`)
}

async function read(user, table, query) {
  const { status, json } = await request(`/rest/v1/${table}?${query}`, { method: 'GET', user })
  assert(status === 200 && Array.isArray(json), `Reading ${table} returned ${status} ${codeOf(json)}`)
  return json
}

// 42501 is Postgres's "permission denied". Any other error could hide a missing rule.
async function denied(label, path, details) {
  const { status, json } = await request(path, details)
  assert(json?.code === '42501', `${label} should be refused with 42501 but returned ${status} ${codeOf(json)}`)
}

async function createUser(name) {
  const email = `${run}-${name}@example.com`
  const password = randomBytes(24).toString('base64url')
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: `Check ${name}` },
  })
  if (error) throw new Error(`Couldn't create the ${name}: ${error.message}`)
  createdUserIds.push(data.user.id)

  const session = await createClient(url, publishableKey, options).auth.signInWithPassword({ email, password })
  if (session.error) throw new Error(`The ${name} couldn't sign in: ${session.error.message}`)
  return { id: data.user.id, email, token: session.data.session.access_token }
}

let landlord, tenant, outsider

const caseFields = (label) => ({
  tenant_email: tenant.email,
  property_address: `${run} ${label}`,
  tenancy_start: '2025-01-01',
  tenancy_end: '2026-01-01',
  deposit_pence: 100_000,
  scheme: 'dps',
  scheme_reference: run,
})
const items = (...amounts) => amounts.map((amount_pence, i) => ({
  category: 'damage', title: `Item ${i + 1}`, reason: 'Check', amount_pence,
}))
const deductionsOf = (caseId, user = landlord) => read(user, 'deductions', `case_id=eq.${caseId}&order=position`)

async function draftCase(label, ...amounts) {
  const { case_id } = await succeeds('save-case', landlord, {
    case: caseFields(label), deductions: items(...amounts),
  })
  return case_id
}
async function joinedCase(label, ...amounts) {
  const case_id = await draftCase(label, ...amounts)
  const { invite_token } = await succeeds('send-case', landlord, { case_id })
  await succeeds('claim-invite', tenant, { token: invite_token })
  return case_id
}
const action = (deduction, name, extra = {}) =>
  ({ deduction_id: deduction.id, version: deduction.version, action: name, ...extra })
const next = (deduction) => ({ ...deduction, version: deduction.version + 1 })

// Checks ---------------------------------------------------------------------
const checks = {
  '1. Postgres write functions refuse signed-out and signed-in callers': async () => {
    const caseId = await draftCase('rpc', 10_000)
    const [item] = await deductionsOf(caseId)
    const functions = {
      save_case: {
        p_actor: landlord.id, p_actor_email: landlord.email, p_case_id: caseId,
        p_case: caseFields('rpc'), p_deductions: items(10_000),
      },
      send_case: { p_actor: landlord.id, p_case_id: caseId, p_token_hash: run },
      claim_invite: { p_actor: tenant.id, p_actor_email: tenant.email, p_token_hash: run },
      act_on_deduction: {
        p_actor: landlord.id, p_deduction_id: item.id, p_version: 1,
        p_action: 'withdraw', p_amount_pence: null, p_note: null,
      },
      send_message: { p_actor: landlord.id, p_case_id: caseId, p_body: 'Check' },
    }
    await Promise.all(Object.entries(functions).flatMap(([name, body]) => [
      denied(`${name}, signed out,`, `/rest/v1/rpc/${name}`, { body }),
      denied(`${name}, signed in,`, `/rest/v1/rpc/${name}`, { body, user: landlord }),
    ]))
  },

  '2. A signed-in party cannot write to any table directly': async () => {
    const caseId = await joinedCase('tables', 10_000, 10_000)
    await succeeds('send-message', landlord, { case_id: caseId, body: 'Check' })
    // Filters match only this run's rows, so a broken rule can't damage other data.
    const tables = {
      profiles: [`id=eq.${landlord.id}`, { full_name: 'Changed' }],
      cases: [`id=eq.${caseId}`, { property_address: 'Changed' }],
      deductions: [`case_id=eq.${caseId}`, { title: 'Changed' }],
      messages: [`case_id=eq.${caseId}`, { body: 'Changed' }],
      events: [`case_id=eq.${caseId}`, { note: 'Changed' }],
    }
    for (const [table, [filter, change]] of Object.entries(tables)) {
      await denied(`Insert into ${table}`, `/rest/v1/${table}`, { user: landlord, body: change })
      await denied(`Update of ${table}`, `/rest/v1/${table}?${filter}`, { user: landlord, method: 'PATCH', body: change })
      await denied(`Delete from ${table}`, `/rest/v1/${table}?${filter}`, { user: landlord, method: 'DELETE' })
    }
  },

  '3. An outsider reads nothing, and writes to the case return not_found': async () => {
    const caseId = await joinedCase('outsider', 10_000, 10_000)
    await succeeds('send-message', landlord, { case_id: caseId, body: 'Private' })
    const [item] = await deductionsOf(caseId)
    const queries = {
      cases: `id=eq.${caseId}`,
      deductions: `case_id=eq.${caseId}`,
      messages: `case_id=eq.${caseId}`,
      events: `case_id=eq.${caseId}`,
      profiles: `id=eq.${landlord.id}`,
    }
    for (const [table, query] of Object.entries(queries)) {
      assert((await read(landlord, table, query)).length > 0, `The landlord should see ${table}`)
      assert((await read(outsider, table, query)).length === 0, `The outsider can read ${table}`)
    }
    await refuses('save-case', outsider,
      { case_id: caseId, case: caseFields('taken over'), deductions: items(1) }, 404, 'not_found')
    await refuses('send-case', outsider, { case_id: caseId }, 404, 'not_found')
    await refuses('act-on-deduction', outsider, action(item, 'accept'), 404, 'not_found')
    await refuses('send-message', outsider, { case_id: caseId, body: 'Hello' }, 404, 'not_found')
  },

  '4. The tenant sees nothing before joining and everything after': async () => {
    const caseId = await draftCase('joining', 10_000, 20_000)
    const queries = {
      cases: `id=eq.${caseId}`,
      deductions: `case_id=eq.${caseId}`,
      messages: `case_id=eq.${caseId}`,
      events: `case_id=eq.${caseId}`,
    }
    const visible = async () => (await Promise.all(
      Object.entries(queries).map(([table, query]) => read(tenant, table, query)))).map((rows) => rows.length).join()

    assert(await visible() === '0,0,0,0', 'The tenant can see a draft')
    const { invite_token } = await succeeds('send-case', landlord, { case_id: caseId })
    await succeeds('send-message', landlord, { case_id: caseId, body: 'Check' })
    assert(await visible() === '0,0,0,0', 'The tenant can see a sent case before joining')
    await succeeds('claim-invite', tenant, { token: invite_token })
    const after = await visible()
    assert(after === '1,2,1,2', `After joining, the tenant saw ${after} rows instead of 1,2,1,2`)
  },

  '5. Saves over the deposit or without a deduction list are refused and change nothing': async () => {
    const tooMuch = items(60_000, 40_001)
    await refuses('save-case', landlord, { case: caseFields('over'), deductions: tooMuch }, 400, 'over_deposit')
    const saved = await read(landlord, 'cases', `property_address=eq.${encodeURIComponent(`${run} over`)}`)
    assert(saved.length === 0, 'A new case over the deposit was saved')

    const caseId = await draftCase('edit', 10_000, 20_000)
    const edit = { case_id: caseId, case: caseFields('changed') }
    await refuses('save-case', landlord, { ...edit, deductions: tooMuch }, 400, 'over_deposit')
    await refuses('save-case', landlord, edit, 400, 'invalid_input')
    const [draft] = await read(landlord, 'cases', `id=eq.${caseId}`)
    const amounts = (await deductionsOf(caseId)).map((d) => d.amount_pence).join()
    assert(draft.property_address === `${run} edit` && amounts === '10000,20000', 'A refused save still changed the draft')
  },

  '6. Bad, replaced, used and own invite links are refused': async () => {
    const caseId = await draftCase('invites', 10_000)
    const state = async (token) => (await succeeds('get-invite', null, { token })).state
    const bad = randomBytes(32).toString('base64url')
    await refuses('claim-invite', tenant, { token: bad }, 404, 'invite_invalid')
    assert(await state(bad) === 'invalid', 'get-invite should call an unknown link invalid')

    const first = (await succeeds('send-case', landlord, { case_id: caseId })).invite_token
    const second = (await succeeds('send-case', landlord, { case_id: caseId })).invite_token
    await refuses('claim-invite', tenant, { token: first }, 404, 'invite_invalid')
    await refuses('claim-invite', landlord, { token: second }, 403, 'own_invite')
    assert(await state(second) === 'ready', 'get-invite should call a live link ready')

    await succeeds('claim-invite', tenant, { token: second })
    await refuses('claim-invite', outsider, { token: second }, 409, 'invite_used')
    assert(await state(second) === 'claimed', 'get-invite should call a used link claimed')
    const again = await succeeds('claim-invite', tenant, { token: second })
    assert(again.case_id === caseId, 'The same tenant should be able to reopen the link')
  },

  '7. Out-of-turn, over-claim, old-version and agreed-item actions are refused': async () => {
    const caseId = await joinedCase('turns', 10_000, 20_000, 30_000)
    const [one, two] = await deductionsOf(caseId)
    await refuses('act-on-deduction', landlord, action(one, 'accept'), 409, 'not_your_turn')
    await refuses('act-on-deduction', tenant, action(one, 'counter', { amount_pence: 10_000 }), 400, 'invalid_input')

    await succeeds('act-on-deduction', tenant, action(one, 'counter', { amount_pence: 4_000, note: 'Check' }))
    await refuses('act-on-deduction', landlord, action(one, 'accept'), 409, 'stale')
    await refuses('act-on-deduction', tenant, action(next(one), 'accept'), 409, 'not_your_turn')
    await refuses('act-on-deduction', landlord,
      action(next(one), 'revise', { amount_pence: 10_001, note: 'Check' }), 400, 'invalid_input')

    await succeeds('act-on-deduction', tenant, action(two, 'accept'))
    await refuses('act-on-deduction', tenant, action(next(two), 'dispute', { note: 'Check' }), 409, 'not_your_turn')
    await refuses('act-on-deduction', landlord, action(next(two), 'withdraw'), 409, 'not_your_turn')
    const after = (await deductionsOf(caseId)).find((d) => d.id === two.id)
    assert(after.status === 'agreed' && after.amount_pence === 20_000, 'An agreed item changed')
  },

  '8. Accept and withdraw sent together: exactly one wins, ten times': async () => {
    // Ten items to race, plus one left alone so the case stays open.
    const caseId = await joinedCase('race', ...Array(11).fill(1_000))
    const deductions = await deductionsOf(caseId)
    for (const [round, item] of deductions.slice(0, 10).entries()) {
      const accept = () => call('act-on-deduction', tenant, action(item, 'accept'))
      const withdraw = () => call('act-on-deduction', landlord, action(item, 'withdraw'))
      let accepted, withdrawn // alternate which request leaves first
      if (round % 2) [withdrawn, accepted] = await Promise.all([withdraw(), accept()])
      else [accepted, withdrawn] = await Promise.all([accept(), withdraw()])

      const statuses = [accepted.status, withdrawn.status].sort().join()
      assert(statuses === '200,409', `Round ${round + 1} returned ${statuses} instead of 200,409`)
      const [[row], events] = await Promise.all([
        read(landlord, 'deductions', `id=eq.${item.id}`),
        read(landlord, 'events', `deduction_id=eq.${item.id}`),
      ])
      const expected = accepted.status === 200 ? 'agreed' : 'withdrawn'
      assert(row.status === expected && row.version === item.version + 1 && events.length === 1,
        `Round ${round + 1} left the item ${row.status} with ${events.length} events`)
    }
  },

  '9. The last answer settles the case and the shares add up to the deposit': async () => {
    const caseId = await joinedCase('settling', 10_000, 20_000, 30_000)
    const [one, two, three] = await deductionsOf(caseId)
    await succeeds('act-on-deduction', tenant, action(one, 'accept'))
    await succeeds('act-on-deduction', tenant, action(two, 'counter', { amount_pence: 5_000, note: 'Check' }))
    const early = await succeeds('act-on-deduction', landlord, action(next(two), 'accept'))
    assert(early.case_status === 'open', 'The case settled with an item still waiting')
    const last = await succeeds('act-on-deduction', landlord, action(three, 'withdraw'))
    assert(last.case_status === 'settled', 'The last answer did not settle the case')

    const [[settled], deductions, [event]] = await Promise.all([
      read(tenant, 'cases', `id=eq.${caseId}`),
      deductionsOf(caseId, tenant),
      read(tenant, 'events', `case_id=eq.${caseId}&type=eq.settle`),
    ])
    const kept = deductions.filter((d) => d.status === 'agreed').reduce((sum, d) => sum + d.amount_pence, 0)
    assert(settled.status === 'settled' && settled.settled_at, 'The case is not marked settled')
    assert(kept === 15_000 && event?.amount_pence === 85_000 && kept + event.amount_pence === settled.deposit_pence,
      `Landlord ${kept} and tenant ${event?.amount_pence} should be 15000 and 85000`)
    await refuses('act-on-deduction', landlord, action(next(three), 'withdraw'), 409, 'locked')
  },

  '10. The five signed-in Edge Functions return 401 without a token': async () => {
    const names = ['save-case', 'send-case', 'claim-invite', 'act-on-deduction', 'send-message']
    await Promise.all(names.map(async (name) => {
      const { status } = await call(name, null, {})
      assert(status === 401, `${name} returned ${status} instead of 401`)
    }))
  },
}

// Run ------------------------------------------------------------------------
async function cleanUp() {
  if (!createdUserIds.length) return
  // Every case owned by these users was made in this run. Its other rows go with it.
  const { error } = await admin.from('cases').delete().in('landlord_id', createdUserIds)
  if (error) throw new Error(`Couldn't delete this run's cases: ${error.message}`)
  for (const id of createdUserIds) {
    const removed = await admin.auth.admin.deleteUser(id)
    if (removed.error) throw new Error(`Couldn't delete a throwaway user: ${removed.error.message}`)
  }
}

console.log(`Run ${run}`)
let failed = 0
try {
  // Wait for all three, so cleanup knows about every user even if one fails.
  const users = await Promise.allSettled(['landlord', 'tenant', 'outsider'].map(createUser))
  const problem = users.find((u) => u.status === 'rejected')
  if (problem) throw problem.reason
  ;[landlord, tenant, outsider] = users.map((u) => u.value)

  const names = Object.keys(checks)
  const results = await Promise.allSettled(names.map((name) => checks[name]()))
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') return console.log(`PASS  ${names[i]}`)
    failed++
    console.log(`FAIL  ${names[i]}\n      ${result.reason.message}`)
  })
  console.log(`${names.length - failed} of ${names.length} checks passed`)
} catch (error) {
  failed++
  console.error(`Checks could not run: ${error.message}`)
} finally {
  try {
    await cleanUp()
    console.log('Cleaned up this run.')
  } catch (error) {
    failed++
    console.error(`${error.message}. Leftover users have emails starting ${run}.`)
  }
}
if (failed) process.exitCode = 1
