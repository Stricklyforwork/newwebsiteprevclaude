// find-leads: searches Google Maps (Places API, New) for local businesses.
// Signed-in agency members only. Needs the GOOGLE_PLACES_API_KEY secret.
// Results are returned to the app. Nothing is saved until the agency adds a lead as a brand.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const FIELDS = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.addressComponents',
  'places.rating',
  'places.userRatingCount',
  'places.websiteUri',
  'places.nationalPhoneNumber',
  'places.googleMapsUri',
  'places.primaryTypeDisplayName',
  'places.businessStatus',
  'places.location',
  'nextPageToken',
].join(',')

type Place = {
  id: string
  displayName?: { text?: string }
  formattedAddress?: string
  addressComponents?: Array<{ longText?: string; shortText?: string; types?: string[] }>
  rating?: number
  userRatingCount?: number
  websiteUri?: string
  nationalPhoneNumber?: string
  googleMapsUri?: string
  primaryTypeDisplayName?: { text?: string }
  businessStatus?: string
  location?: { latitude?: number; longitude?: number }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
  const auth = req.headers.get('Authorization')
  if (!auth) return json({ error: 'Sign in first' }, 401)

  let input: { workspaceId?: string; query?: string; pageToken?: string; area?: { lat?: number; lng?: number; radius?: number } }
  try {
    input = await req.json()
  } catch {
    return json({ error: 'Bad request' }, 400)
  }
  const query = (input.query ?? '').trim().slice(0, 200)
  if (!query) return json({ error: 'Type what to search for, like barbershops in Tampa' }, 400)
  if (!input.workspaceId || !/^[0-9a-f-]{36}$/i.test(input.workspaceId)) return json({ error: 'Pick an agency first' }, 400)

  const asUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
  const { data: me } = await asUser.auth.getUser()
  if (!me?.user) return json({ error: 'Sign in first' }, 401)
  // RLS returns the agency only to its members (and platform admins).
  const { data: ws } = await asUser.from('workspaces').select('id').eq('id', input.workspaceId).maybeSingle()
  if (!ws) return json({ error: 'Agency not found' }, 404)

  const key = Deno.env.get('GOOGLE_PLACES_API_KEY')
  if (!key) return json({ error: 'The lead finder is not set up yet. An admin needs to add GOOGLE_PLACES_API_KEY in Supabase.', setup: true }, 503)

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const hourAgo = new Date(Date.now() - 3600_000).toISOString()
  const { count } = await db.from('lead_searches').select('id', { count: 'exact', head: true }).eq('workspace_id', ws.id).gte('created_at', hourAgo)
  if ((count ?? 0) >= 60) return json({ error: 'Too many searches this hour. Try again soon.' }, 429)

  // "Search this area" on the map: keep results inside the box on screen.
  const a = input.area
  const ok = (n: unknown, max: number) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= max
  const area =
    a && ok(a.lat, 90) && ok(a.lng, 180) && ok(a.radius, 50000) && a.radius! > 100
      ? (() => {
          const dLat = a.radius! / 111_320
          const dLng = a.radius! / (111_320 * Math.max(0.2, Math.cos((a.lat! * Math.PI) / 180)))
          return { low: { latitude: Math.max(-90, a.lat! - dLat), longitude: Math.max(-180, a.lng! - dLng) }, high: { latitude: Math.min(90, a.lat! + dLat), longitude: Math.min(180, a.lng! + dLng) } }
        })()
      : null

  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS },
    body: JSON.stringify({ textQuery: query, pageSize: 20, ...(input.pageToken ? { pageToken: input.pageToken } : {}), ...(area ? { locationRestriction: { rectangle: area } } : {}) }),
    signal: AbortSignal.timeout(15000),
  }).catch(() => null)
  if (!res) return json({ error: 'Google Maps did not answer. Try again.' }, 502)
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const msg = body?.error?.message ?? `Google Maps error ${res.status}`
    return json({ error: res.status === 403 ? `Google refused the key: ${msg}` : msg }, 502)
  }

  const leads = ((body.places ?? []) as Place[])
    .filter((p) => p.businessStatus !== 'CLOSED_PERMANENTLY')
    .map((p) => {
      const part = (t: string, short = false) => {
        const c = p.addressComponents?.find((a) => a.types?.includes(t))
        return (short ? c?.shortText : c?.longText) ?? null
      }
      return {
        placeId: p.id,
        name: p.displayName?.text ?? 'Unnamed business',
        category: p.primaryTypeDisplayName?.text ?? null,
        address: p.formattedAddress ?? null,
        city: part('locality') ?? part('sublocality') ?? part('postal_town'),
        state: part('administrative_area_level_1', true),
        rating: typeof p.rating === 'number' ? p.rating : null,
        reviews: typeof p.userRatingCount === 'number' ? p.userRatingCount : 0,
        website: p.websiteUri ?? null,
        phone: p.nationalPhoneNumber ?? null,
        mapsUrl: p.googleMapsUri ?? null,
        lat: p.location?.latitude ?? null,
        lng: p.location?.longitude ?? null,
      }
    })

  await db.from('lead_searches').insert({ workspace_id: ws.id, query, results: leads.length, created_by: me.user.id })
  return json({ leads, nextPageToken: body.nextPageToken ?? null })
})
