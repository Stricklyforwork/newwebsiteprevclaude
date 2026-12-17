import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Search } from 'lucide-react'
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

/**
 * A map with one numbered pin per lead. Orange pins have no website. Blue pins have one.
 * Green pins are picked. Click a pin for details and a Pick button. Move the map to search that area.
 */
export function LeadMap({
  leads,
  picked,
  focus,
  onFocus,
  onToggle,
  onSearchArea,
  busy,
}: {
  leads: Lead[]
  picked: Set<string>
  focus: string | null
  onFocus: (id: string | null) => void
  onToggle: (id: string) => void
  onSearchArea: (a: MapArea) => void
  busy?: boolean
}) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const markers = useRef(new Map<string, L.Marker>())
  const fitting = useRef(false)
  const [moved, setMoved] = useState(false)
  const handlers = useRef({ onFocus, onToggle, isPicked: (id: string) => picked.has(id) })
  handlers.current = { onFocus, onToggle, isPicked: (id: string) => picked.has(id) }

  useEffect(() => {
    if (!box.current) return
    const m = L.map(box.current, {
      zoomControl: true,
      attributionControl: true,
      // Keyboard focus on the map makes the page jump on click. Pins are reachable from the list.
      keyboard: false,
    }).setView([39.5, -98.35], 4)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(m)
    layer.current = L.layerGroup().addTo(m)
    m.on('moveend', () => {
      if (fitting.current) fitting.current = false
      else setMoved(true)
    })
    map.current = m
    return () => {
      m.remove()
      map.current = null
    }
  }, [])

  // Draw pins and fit the map whenever the result list changes.
  const ids = leads.map((l) => l.placeId).join()
  useEffect(() => {
    const m = map.current
    if (!m || !layer.current) return
    layer.current.clearLayers()
    markers.current.clear()
    const pts: L.LatLngExpression[] = []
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
          { offset: [0, -8], minWidth: 240, maxWidth: 280 },
        )
        .on('mouseover', () => handlers.current.onFocus(l.placeId))
        .on('mouseout', () => handlers.current.onFocus(null))
        .on('popupopen', () => mk.closeTooltip())
      mk.addTo(layer.current!)
      markers.current.set(l.placeId, mk)
      pts.push([l.lat, l.lng])
    })
    if (pts.length) {
      fitting.current = true
      m.fitBounds(L.latLngBounds(pts), { padding: [30, 30], maxZoom: 14 })
    }
    setMoved(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids])

  // Restyle pins for picks and the focused lead.
  useEffect(() => {
    // Change the pin in place. Swapping the icon would swallow a click in progress.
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

  const noPins = leads.length > 0 && leads.every((l) => l.lat == null)

  return (
    <div className="relative h-full min-h-[320px] overflow-hidden rounded-md border border-line bg-app">
      <div ref={box} className="absolute inset-0" aria-label="Map of results" />
      {moved && (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            const m = map.current
            if (!m) return
            const c = m.getCenter()
            const radius = Math.min(50000, Math.round(c.distanceTo(m.getBounds().getNorthEast())))
            onSearchArea({ lat: c.lat, lng: c.lng, radius })
            setMoved(false)
          }}
          className="absolute top-3 left-1/2 z-[500] inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-surface px-3.5 py-2 text-[13px] font-medium text-action shadow-md hover:bg-hover"
        >
          <Search size={14} /> Search this area
        </button>
      )}
      <div className="absolute bottom-6 left-3 z-[500] flex gap-2 rounded-sm bg-surface/95 px-2.5 py-1.5 text-[11px] text-ink-2 shadow">
        <span className="flex items-center gap-1">
          <span className="size-2.5 rounded-full bg-[#FF6D01]" /> No website
        </span>
        <span className="flex items-center gap-1">
          <span className="size-2.5 rounded-full bg-[#4285F4]" /> Has website
        </span>
        <span className="flex items-center gap-1">
          <span className="size-2.5 rounded-full bg-[#137333]" /> Picked
        </span>
      </div>
      {noPins && <p className="absolute inset-x-0 top-1/2 z-[500] text-center text-sm text-ink-2">Search again to see pins on the map.</p>}
    </div>
  )
}
