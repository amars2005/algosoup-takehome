// Resets the two public demo accounts and adds a fresh batch of open demo cases.
// Every case goes through the real Edge Functions. Existing cases are left alone.
//
//   node --env-file=.env.local supabase/demo.mjs
import { createClient } from '@supabase/supabase-js'

const env = (name) => {
  if (!process.env[name]) throw new Error(`Missing ${name}`)
  return process.env[name]
}
const url = env('NEXT_PUBLIC_SUPABASE_URL')
const publishableKey = env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY')
const password = env('DEMO_PASSWORD')
if (new URL(url).origin !== `https://${env('EXPECTED_PROJECT_REF')}.supabase.co`) {
  throw new Error('NEXT_PUBLIC_SUPABASE_URL is not the project in EXPECTED_PROJECT_REF. Nothing was changed.')
}

const options = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient(url, env('SUPABASE_SECRET_KEY'), options)
const BATCH_SIZE = 5

const PEOPLE = {
  landlord: { email: env('DEMO_LANDLORD_EMAIL').toLowerCase(), name: 'Helen Carr' },
  tenant: { email: env('DEMO_TENANT_EMAIL').toLowerCase(), name: 'Sam Okafor' },
}

// Amounts here are in pounds. toPence converts them.
// agreed:   [category, title, reason, amount]
// answered: [category, title, reason, amount, tenant's offer (0 = full dispute), tenant's reason]
// waiting:  [category, title, reason, amount]
// messages: [landlord, tenant]
const CASES = [
  {
    address: 'Flat 2, 14 Marlow Road, Leeds LS6', from: '2024-09-01', to: '2026-11-30', deposit: 1200, scheme: 'mydeposits',
    agreed: ['cleaning', 'Oven clean', 'Grease left in the oven and on the racks.', 85],
    answered: ['cleaning', 'Carpet clean, living room', 'Two stains by the window that were not on the check-in report.', 180, 60, 'One of the stains is in the check-in photos. I will pay towards the other.'],
    waiting: ['damage', 'Replace blind, bedroom', 'Three slats snapped on the left side.', 120],
    messages: ['Hi Sam, I have listed three items. The cleaner charged £180 for the carpet.', 'Thanks Helen. One of those stains was there when I moved in.'],
  },
  {
    address: '27 Alder Walk, Bristol BS5', from: '2023-07-15', to: '2026-10-14', deposit: 1650, scheme: 'dps',
    agreed: ['gardening', 'Cut back front hedge', 'The hedge had grown over the path.', 70],
    answered: ['damage', 'Repaint hallway', 'Deep scuffs along both walls from bikes.', 320, 90, 'The paint was already old after three years. I accept one wall needed doing.'],
    waiting: ['missing_items', 'Garage key', 'One of the two garage keys was not returned.', 18],
    messages: ['The decorator quoted for both walls.', 'Could you send me the split for each wall?'],
  },
  {
    address: 'Flat 9, Tannery Court, Norwich NR3', from: '2025-02-01', to: '2026-10-31', deposit: 950, scheme: 'tds',
    agreed: ['missing_items', 'Kitchen bin', 'Listed on the inventory but not there at check-out.', 25],
    answered: ['cleaning', 'Full end of tenancy clean', 'Kitchen and bathroom were not cleaned to the check-in standard.', 210, 0, 'I paid for a professional clean on 29 October and sent the receipt.'],
    waiting: ['damage', 'Cracked bathroom tile', 'One floor tile cracked next to the bath.', 65],
    messages: ['The check-out report mentions limescale in the shower.', 'The receipt covers the bathroom. Please take another look.'],
  },
  {
    address: '3 Pinder Mews, Sheffield S11', from: '2022-08-20', to: '2026-08-19', deposit: 1380, scheme: 'dps',
    agreed: ['cleaning', 'Window cleaning, inside', 'Marks left on the front windows.', 45],
    answered: ['damage', 'Replace worktop section', 'Burn mark beside the hob, about 10cm across.', 260, 130, 'I did mark it, but the worktop was at least ten years old.'],
    waiting: ['gardening', 'Clear rear patio', 'Pots and a broken chair were left behind.', 60],
    messages: ['I can describe the burn mark in more detail if that helps.', 'No need, I know the one. It is the age of the worktop I am querying.'],
  },
  {
    address: 'Flat 14, Corbel House, London SE15', from: '2024-04-06', to: '2026-10-05', deposit: 2100, scheme: 'mydeposits',
    agreed: ['damage', 'Refit wardrobe door', 'The door was off its runner.', 55],
    answered: ['rent_arrears', 'Rent, 1 to 5 October', 'Five days of rent were not paid at the end of the tenancy.', 345, 276, 'I handed the keys back on 4 October, so this should be four days.'],
    waiting: ['cleaning', 'Mattress clean', 'Marks on the main bedroom mattress.', 75],
    messages: ['The agreement ran to the 5th, which is why I counted five days.', 'You had the keys and new people viewing on the 4th.'],
  },
  {
    address: '61 Quarry Lane, Nottingham NG7', from: '2025-01-10', to: '2026-11-09', deposit: 875, scheme: 'tds',
    agreed: ['missing_items', 'Two dining chairs', 'Four chairs on the inventory and two at check-out.', 60],
    answered: ['damage', 'Fill and paint nail holes', 'Eleven holes across the living room and bedroom.', 140, 50, 'Six of these were there already. They are in my move-in photos.'],
    waiting: ['cleaning', 'Fridge freezer clean', 'Food left in the freezer after move-out.', 40],
    messages: ['Please email me the move-in photos and I will count again.', 'Will do tonight.'],
  },
  {
    address: '8 Saltern Terrace, Portsmouth PO4', from: '2023-10-01', to: '2026-09-30', deposit: 1275, scheme: 'dps',
    agreed: ['cleaning', 'Descale shower screen', 'Heavy limescale on the glass.', 35],
    answered: ['damage', 'Treat mould in back bedroom', 'Mould on the outside wall behind the bed.', 290, 0, 'I reported the damp twice last winter. It comes from the gutter, not from me.'],
    waiting: ['damage', 'Replace smoke alarm', 'The upstairs alarm was missing its cover.', 22],
    messages: ['The contractor thinks the room was not aired.', 'I have both emails about the gutter from January.'],
  },
  {
    address: 'Flat 1, 40 Beacon Hill, Newcastle NE6', from: '2024-07-01', to: '2026-06-30', deposit: 820, scheme: 'mydeposits',
    agreed: ['other', 'Replacement front door fob', 'One fob was not returned.', 30],
    answered: ['cleaning', 'Carpet clean, stairs', 'Mud on the lower stairs.', 95, 40, 'Those stairs are shared with the flat above.'],
    waiting: ['damage', 'Repair kitchen drawer', 'The runner is bent and the drawer will not close.', 48],
    messages: ['Fair point on the stairs. Let me think about it.', 'Thank you.'],
  },
  {
    address: '19 Lark Rise, Cambridge CB1', from: '2022-09-12', to: '2026-09-11', deposit: 1950, scheme: 'tds',
    agreed: ['gardening', 'Mow and edge lawn', 'The grass was about knee height.', 80],
    answered: ['damage', 'Replace living room carpet', 'Iron burn near the fireplace.', 640, 150, 'The carpet was four years old when I moved in. A new one is too much for one burn.'],
    waiting: ['cleaning', 'Extractor hood clean', 'Filters were clogged with grease.', 38],
    messages: ['The fitter says it cannot be patched.', 'I would like to see that in writing, please.'],
  },
  {
    address: 'Flat 5, Weaver Yard, Manchester M4', from: '2025-03-01', to: '2026-11-30', deposit: 1425, scheme: 'dps',
    agreed: ['damage', 'Replace two spotlights', 'Two kitchen bulbs had blown.', 16],
    answered: ['missing_items', 'Desk lamp and rug', 'Both on the inventory and neither found at check-out.', 130, 45, 'The lamp was me. I never had a rug and it is not in the photos.'],
    waiting: ['cleaning', 'Balcony clean', 'Cigarette ends and marks on the decking.', 55],
    messages: ['I will check the inventory photos for the rug.', 'Thanks. It is only the rug I disagree with.'],
  },
  {
    address: '112 Harrier Way, Peterborough PE2', from: '2024-01-20', to: '2026-10-19', deposit: 1100, scheme: 'mydeposits',
    agreed: ['cleaning', 'Bathroom deep clean', 'Mould on the sealant and soap marks on the tiles.', 65],
    answered: ['gardening', 'Replace fence panel', 'The panel by the shed is broken.', 115, 0, 'That panel came down in the storm in February. I told you the next day.'],
    waiting: ['damage', 'Repair letterbox', 'The flap has come off the front door.', 28],
    messages: ['I had forgotten about the storm. I will look back at my messages.', 'It was the weekend of the 14th.'],
  },
  {
    address: '4 Chandler Steps, Exeter EX2', from: '2023-05-05', to: '2026-11-04', deposit: 1310, scheme: 'dps',
    agreed: ['missing_items', 'Shed padlock key', 'The key was not in the returned set.', 12],
    answered: ['damage', 'Repaint second bedroom', 'Painted dark green without asking.', 275, 200, 'I should have asked. I can get it done for £200.'],
    waiting: ['cleaning', 'Curtain dry cleaning', 'Pet hair on the living room curtains.', 58],
    messages: ['It needs two coats of primer to cover the green.', 'Understood. My quote included primer.'],
  },
  {
    address: 'Flat 22, Orchard Point, Reading RG1', from: '2024-11-01', to: '2026-10-31', deposit: 1725, scheme: 'tds',
    agreed: ['cleaning', 'Washing machine drawer', 'Mould in the detergent drawer.', 20],
    answered: ['damage', 'Repair sofa arm', 'A tear about 15cm long.', 190, 80, 'The seam had already started to go. It is noted at check-in as worn.'],
    waiting: ['rent_arrears', 'Parking space, October', 'The last month of parking was not paid.', 70],
    messages: ['The report says worn, but not torn.', 'I think £80 is fair given its age.'],
  },
  {
    address: '35 Millrace Close, Derby DE22', from: '2023-12-01', to: '2026-11-30', deposit: 990, scheme: 'mydeposits',
    agreed: ['gardening', 'Remove garden waste', 'Four bags left by the gate.', 40],
    answered: ['cleaning', 'Carpet clean, two bedrooms', 'General marks and pet smell.', 150, 75, 'I only used one bedroom. The other was empty the whole time.'],
    waiting: ['damage', 'Replace toilet seat', 'The hinge is broken.', 32],
    messages: ['The cleaner has a minimum charge, which is part of the cost.', 'Is it still £150 for one room, then?'],
  },
  {
    address: '7 Cooper Rise, York YO10', from: '2025-06-01', to: '2026-11-30', deposit: 1500, scheme: 'dps',
    agreed: ['damage', 'Rehang interior door', 'The door was removed and left in the garage.', 60],
    answered: ['damage', 'Replace hob glass', 'A crack across the front left ring.', 230, 0, 'It cracked in normal use in the first month, and I reported it that week.'],
    waiting: ['cleaning', 'Skirting and sills', 'Dust and marks in all rooms.', 42],
    messages: ['Do you still have the message where you reported it?', 'Yes, from 19 June last year.'],
  },
  {
    address: 'Flat 3, 88 Priory Street, Cardiff CF24', from: '2024-08-01', to: '2026-07-31', deposit: 1050, scheme: 'tds',
    agreed: ['missing_items', 'Vacuum cleaner attachments', 'Three attachments missing from the set.', 24],
    answered: ['damage', 'Repair plaster by stairs', 'A dent where furniture was carried down.', 125, 70, 'It was the movers, but the hole is small. £70 should cover a patch.'],
    waiting: ['other', 'Rubbish removal', 'A mattress was left in the shared yard.', 50],
    messages: ['The plasterer has a call-out fee of £60.', 'Can the same visit cover anything else you need done?'],
  },
  {
    address: '50 Fennel Drive, Milton Keynes MK9', from: '2023-03-18', to: '2026-09-17', deposit: 1575, scheme: 'mydeposits',
    agreed: ['cleaning', 'Oven and hob clean', 'Baked-on food in the oven.', 75],
    answered: ['gardening', 'Returf back lawn', 'Large bare patches where a trampoline stood.', 310, 100, 'Seed and topsoil would fix this. It does not need new turf.'],
    waiting: ['damage', 'Replace towel rail', 'Pulled away from the wall.', 46],
    messages: ['The gardener recommended turf because of the time of year.', 'I would rather pay for seed in spring.'],
  },
  {
    address: 'Flat 11, Staith House, Hull HU1', from: '2025-05-01', to: '2026-10-31', deposit: 725, scheme: 'dps',
    agreed: ['other', 'Reset heating controls', 'An engineer was needed to unlock the controls.', 45],
    answered: ['cleaning', 'Kitchen cupboards', 'Food and spills left in four cupboards.', 60, 25, 'I wiped them all down. Two may have needed another go.'],
    waiting: ['missing_items', 'Mop and bucket', 'On the inventory and not found.', 15],
    messages: ['Hi Sam, this should be a quick one to finish.', 'Agreed, there is not much left.'],
  },
  {
    address: '16 Thistle Bank, Lancaster LA1', from: '2022-11-01', to: '2026-10-31', deposit: 1150, scheme: 'tds',
    agreed: ['damage', 'Replace cracked socket cover', 'The cover by the sofa is cracked.', 14],
    answered: ['damage', 'Replace bedroom flooring', 'Water marks on the laminate by the window.', 420, 0, 'The window leaks when it rains. The surveyor you sent said so in March.'],
    waiting: ['cleaning', 'Cobwebs and light fittings', 'Not cleaned at check-out.', 30],
    messages: ['I will find the surveyor’s note before I answer this one.', 'Thank you, I can forward my copy.'],
  },
  {
    address: '2 Lockkeeper Cottages, Bath BA2', from: '2024-02-10', to: '2026-11-09', deposit: 1890, scheme: 'mydeposits',
    agreed: ['gardening', 'Prune climbing rose', 'It had grown over the gutter.', 50],
    answered: ['cleaning', 'Chimney sweep', 'The agreement asks for a sweep at the end of the tenancy.', 90, 45, 'I had it swept in April and can share the certificate.'],
    waiting: ['damage', 'Refinish kitchen table', 'Several heat rings on the oak top.', 160],
    messages: ['If the certificate is from this year, I am happy to look at it.', 'It is. I will dig it out this weekend.'],
  },
]

const toPence = (pounds) => Math.round(pounds * 100)

// The accounts are marked in app_metadata, which only the secret key can change, so they
// are still found if a visitor changes an account's email.
async function resetAccount(role, users) {
  const { email, name } = PEOPLE[role]
  const existing = users.find((u) => u.app_metadata?.demo_role === role) ?? users.find((u) => u.email === email)
  const details = {
    email, password, email_confirm: true,
    user_metadata: { full_name: name }, app_metadata: { demo_role: role },
  }
  const { data, error } = existing
    ? await admin.auth.admin.updateUserById(existing.id, details)
    : await admin.auth.admin.createUser(details)
  if (error) throw new Error(`Couldn't set up the demo ${role}: ${error.message}`)

  const profile = await admin.from('profiles').upsert({ id: data.user.id, full_name: name })
  if (profile.error) throw new Error(`Couldn't name the demo ${role}: ${profile.error.message}`)
}

async function listUsers() {
  const users = []
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw new Error(`Couldn't list users: ${error.message}`)
    users.push(...data.users)
    if (data.users.length < 1000) return users
  }
}

async function signIn(role) {
  const client = createClient(url, publishableKey, options)
  const { data, error } = await client.auth.signInWithPassword({ email: PEOPLE[role].email, password })
  if (error) throw new Error(`The demo ${role} couldn't sign in: ${error.message}`)

  const call = async (name, body) => {
    const res = await fetch(`${url}/functions/v1/${name}`, {
      method: 'POST',
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${data.session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    })
    const json = await res.json().catch(() => null)
    if (!res.ok) throw new Error(`${name} returned ${res.status} ${json?.error?.code ?? json?.code ?? ''}`)
    return json
  }
  return { client, call }
}

async function seedCase(item, index, landlord, tenant) {
  // Rotate the order so the item that needs an answer isn't always last.
  const kinds = ['agreed', 'answered', 'waiting']
  const order = kinds.map((_, i) => kinds[(i + index) % 3])

  const { case_id } = await landlord.call('save-case', {
    case: {
      tenant_email: PEOPLE.tenant.email,
      property_address: item.address,
      tenancy_start: item.from,
      tenancy_end: item.to,
      deposit_pence: toPence(item.deposit),
      scheme: item.scheme,
      scheme_reference: `DEMO-${String(index + 1).padStart(4, '0')}`,
    },
    deductions: order.map((kind) => {
      const [category, title, reason, pounds] = item[kind]
      return { category, title, reason, amount_pence: toPence(pounds) }
    }),
  })
  const { invite_token } = await landlord.call('send-case', { case_id })
  await tenant.call('claim-invite', { token: invite_token })

  const { data: rows, error } = await tenant.client
    .from('deductions').select('id, position, version').eq('case_id', case_id)
  if (error) throw new Error(`Couldn't read deductions: ${error.message}`)
  const target = (kind) => {
    const row = rows.find((r) => r.position === order.indexOf(kind) + 1)
    if (!row) throw new Error(`The ${kind} item is missing from the new case`)
    return { deduction_id: row.id, version: row.version }
  }

  await tenant.call('act-on-deduction', { ...target('agreed'), action: 'accept' })
  const [, , , , offer, note] = item.answered
  await tenant.call('act-on-deduction', offer > 0
    ? { ...target('answered'), action: 'counter', amount_pence: toPence(offer), note }
    : { ...target('answered'), action: 'dispute', note })

  await landlord.call('send-message', { case_id, body: item.messages[0] })
  await tenant.call('send-message', { case_id, body: item.messages[1] })
}

const users = await listUsers()
await resetAccount('landlord', users)
await resetAccount('tenant', users)
const [landlord, tenant] = await Promise.all([signIn('landlord'), signIn('tenant')])
console.log('Demo accounts are ready.')

let failed = 0
for (let start = 0; start < CASES.length; start += BATCH_SIZE) {
  const batch = CASES.slice(start, start + BATCH_SIZE)
  const results = await Promise.allSettled(batch.map((item, i) => seedCase(item, start + i, landlord, tenant)))
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') return
    failed++
    console.error(`Failed: ${batch[i].address}: ${result.reason.message}`)
  })
}
const { count, error } = await landlord.client
  .from('cases').select('id', { count: 'exact', head: true }).eq('status', 'open')
console.log(`Added ${CASES.length - failed} of ${CASES.length} cases. Open demo cases now: ${error ? 'unknown' : count}.`)
if (failed) process.exitCode = 1
