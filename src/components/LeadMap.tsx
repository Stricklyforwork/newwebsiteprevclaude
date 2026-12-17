import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { LocateFixed } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Lead } from '../data/api'

export type MapArea = { lat: number; lng: number; radius: number }

const pinColor = (l: Lead, picked: boolean) => (picked ? '#137333' : l.website ? '#4285F4' : '#FF6D01')

function icon(n: number, color: string, big: boolean) {
  const s = big ? 34 : 26
  return L.divIcon({
    className: '',
    iconSize: [s, s],
    iconAnchor: [s / 2, s / 2],
    html: `<span style="display:grid;place-items:center;width:${s}px;height:${s}px;border-radius:999px;background:${color};color:#fff;font:600 ${big ? 13 : 11}px 'DM Sans',sans-serif;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35);transition:transform .12s">${n}</span>`,
  })
}

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** The card that opens when you click a pin. */
function popup(l: Lead, n: number, picked: boolean, onPick: () => void) {
  const el = document.createElement('div')
  el.style.font = "13px 'DM Sans', sans-serif"
  const site = l.website
    ? `<a href="${esc(/^https?:/.test(l.website) ? l.website : `https://${l.website}`)}" target="_blank" rel="noreferrer" style="color:#1A73E8">${esc(l.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>`
    : '<span style="background:#FEF7E0;color:#8A5A00;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:500">No website</span>'
  el.innerHTML = `
    <div style="font-weight:600;font-size:14px;line-height:1.3">${n}. ${esc(l.name)}</div>
    <div style="color:#5f6368;font-size:12px;margin-top:2px">${esc([l.category, l.address].filter(Boolean).join(' · '))}</div>
    <div style="display:flex;gap:12px;margin-top:8px">
      <div><div style="color:#5f6368;font-size:11px">Rating</div><div style="font-weight:600">${l.rating != null ? l.rating.toFixed(1) : 'None'}</div></div>
      <div><div style="color:#5f6368;font-size:11px">Reviews</div><div style="font-weight:600">${l.reviews}</div></div>
      ${l.phone ? `<div><div style="color:#5f6368;font-size:11px">Phone</div><div style="font-weight:600">${esc(l.phone)}</div></div>` : ''}
    </div>
    <div style="margin-top:8px">${site}</div>
    <div style="display:flex;gap:6px;margin-top:10px">
      <button data-pick style="flex:1;height:32px;border-radius:6px;border:0;background:${picked ? '#E6F4EA' : '#1A73E8'};color:${picked ? '#137333' : '#fff'};font-weight:600;cursor:pointer">${picked ? 'Picked. Tap to unpick' : 'Pick this business'}</button>
      ${l.mapsUrl ? `<a href="${esc(l.mapsUrl)}" target="_blank" rel="noreferrer" style="display:grid;place-items:center;padding:0 10px;height:32px;border:1px solid #dadce0;border-radius:6px;color:#1A73E8;font-weight:500">Google</a>` : ''}
    </div>`
  el.querySelector('[data-pick]')?.addEventListener('click', onPick)
  return el
}

const VIEW_KEY = 'nwp-lead-map-view'

function areaOf(m: L.Map): MapArea {
  const c = m.getCenter()
  return { lat: c.lat, lng: c.lng, radius: Math.min(50000, Math.max(500, Math.round(c.distanceTo(m.getBounds().getNorthEast())))) }
}

/**
 * The main map of the lead finder. One numbered pin per lead. Orange pins have no website,
 * blue pins have one, green pins are picked. It starts where you are, and reports the area
 * you look at, so the finder can search right there.
 */
export function LeadMap({
  leads,
  picked,
  focus,
  open,
  fitKey,
  onFocus,
  onToggle,
  onView,
}: {
  leads: Lead[]
  picked: Set<string>
  focus: string | null
  /** Open this lead's card and move the map to it. */
  open: { id: string; n: number } | null
  /** Change this to fit the map around the current pins. */
  fitKey: number
  onFocus: (id: string | null) => void
  onToggle: (id: string) => void
  /** Called after you move the map yourself, and once when the start spot is known. */
  onView: (a: MapArea, byUser: boolean) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const markers = useRef(new Map<string, L.Marker>())
  const auto = useRef(0)
  const [locating, setLocating] = useState(false)
  const handlers = useRef({ onFocus, onToggle, onView, isPicked: (id: string) => picked.has(id) })
  handlers.current = { onFocus, onToggle, onView, isPicked: (id: string) => picked.has(id) }

  /** Moves the map without counting it as the user's move. */
  const program = (fn: (m: L.Map) => void) => {
    const m = map.current
    if (!m) return
    auto.current += 1
    fn(m)
    window.setTimeout(() => (auto.current = Math.max(0, auto.current - 1)), 900)
  }

  const locate = () => {
    if (!navigator.geolocation) return
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        program((m) => m.setView([pos.coords.latitude, pos.coords.longitude], 13))
        window.setTimeout(() => map.current && handlers.current.onView(areaOf(map.current), true), 400)
      },
      () => setLocating(false),
      { timeout: 8000, maximumAge: 600000 },
    )
  }

  useEffect(() => {
    if (!box.current) return
    let start: { lat: number; lng: number; z: number } | null = null
    try {
      start = JSON.parse(localStorage.getItem(VIEW_KEY) ?? 'null')
    } catch {
      start = null
    }
    const m = L.map(box.current, {
      zoomControl: false,
      attributionControl: true,
      // Keyboard focus on the map makes the page jump on click. Pins are reachable from the list.
      keyboard: false,
    }).setView(start ? [start.lat, start.lng] : [39.5, -98.35], start?.z ?? 4)
    L.control.zoom({ position: 'bottomright' }).addTo(m)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(m)
    layer.current = L.layerGroup().addTo(m)
    let t = 0
    m.on('moveend', () => {
      const c = m.getCenter()
      localStorage.setItem(VIEW_KEY, JSON.stringify({ lat: c.lat, lng: c.lng, z: m.getZoom() }))
      const byUser = auto.current === 0
      window.clearTimeout(t)
      t = window.setTimeout(() => handlers.current.onView(areaOf(m), byUser), byUser ? 700 : 0)
    })
    map.current = m
    // First visit: start where the user is.
    if (!start) locate()
    else handlers.current.onView(areaOf(m), false)
    return () => {
      window.clearTimeout(t)
      m.remove()
      map.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Draw pins whenever the result list changes.
  const ids = leads.map((l) => l.placeId).join()
  useEffect(() => {
    const m = map.current
    if (!m || !layer.current) return
    layer.current.clearLayers()
    markers.current.clear()
    leads.forEach((l, i) => {
      if (l.lat == null || l.lng == null) return
      const mk = L.marker([l.lat, l.lng], { icon: icon(i + 1, pinColor(l, false), false), keyboard: false, title: l.name })
        .bindTooltip(l.name, { direction: 'top', offset: [0, -14] })
        .bindPopup(
          () =>
            popup(l, i + 1, handlers.current.isPicked(l.placeId), () => {
              handlers.current.onToggle(l.placeId)
              mk.closePopup()
            }),
          { offset: [0, -8], minWidth: 240, maxWidth: 280, autoPan: false },
        )
        .on('mouseover', () => handlers.current.onFocus(l.placeId))
        .on('mouseout', () => handlers.current.onFocus(null))
        .on('popupopen', () => mk.closeTooltip())
      mk.addTo(layer.current!)
      markers.current.set(l.placeId, mk)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids])

  // Fit around the pins when asked (a search for a named place).
  useEffect(() => {
    if (!fitKey) return
    const pts = leads.filter((l) => l.lat != null && l.lng != null).map((l) => [l.lat!, l.lng!] as L.LatLngTuple)
    if (pts.length) program((m) => m.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 14 }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey])

  // Open a lead's card from the list.
  useEffect(() => {
    const mk = open && markers.current.get(open.id)
    if (!mk) return
    program((m) => m.panTo(mk.getLatLng(), { animate: true }))
    window.setTimeout(() => mk.openPopup(), 300)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Change pins in place. Swapping the icon would swallow a click in progress.
  useEffect(() => {
    leads.forEach((l) => {
      const mk = markers.current.get(l.placeId)
      const dot = mk?.getElement()?.firstElementChild as HTMLElement | null | undefined
      if (!mk || !dot) return
      const on = focus === l.placeId
      dot.style.background = pinColor(l, picked.has(l.placeId))
      dot.style.transform = on ? 'scale(1.3)' : ''
      mk.setZIndexOffset(on ? 1000 : 0)
    })
  }, [leads, picked, focus])

  return (
    <div className="relative isolate h-full w-full overflow-hidden bg-[#E8EAED]">
      <div ref={box} className="absolute inset-0" aria-label="Map" />
      <button type="button" onClick={locate} title="Go to my location" aria-label="Go to my location" className="absolute right-3 bottom-[92px] z-[500] grid size-[34px] place-items-center rounded-sm border-2 border-black/20 bg-white text-ink-2 hover:text-action">
        <LocateFixed size={17} className={locating ? 'animate-pulse text-action' : ''} />
      </button>
      <div className="absolute bottom-6 left-3 z-[500] flex gap-2 rounded-sm bg-surface/95 px-2.5 py-1.5 text-[11px] text-ink-2 shadow">
        <span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-[#FF6D01]" /> No website</span>
        <span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-[#4285F4]" /> Has website</span>
        <span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-[#137333]" /> Picked</span>
      </div>
    </div>
  )
}
