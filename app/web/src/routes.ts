import { useEffect, useState } from 'react'
import { STATIC_BUILD } from './transport'

// Views are addressed by the URL hash (#units, #reference, #behaviors, #decks?vessel=corvette&seed=5, #land?…),
// so links and reloads work without a router.
const ALL_ROUTES = [
  { id: 'units', label: 'Units' },
  { id: 'builder', label: 'Unit builder' },
  { id: 'fireteams', label: 'Fireteams' },
  { id: 'reference', label: 'Reference' },
  { id: 'behaviors', label: 'Behavior cards' },
  { id: 'decks', label: 'Deck maps' },
  { id: 'land', label: 'Land tables' },
  { id: 'missions', label: 'Missions' },
  { id: 'arcs', label: 'Short arcs' },
  { id: 'campaigns', label: 'Campaigns' },
  { id: 'planner', label: 'Force planner' },
  { id: 'dashboard', label: 'Dashboard' },
] as const

export type Route = (typeof ALL_ROUTES)[number]['id']
const STATIC_ROUTES: Route[] = ['units', 'builder', 'fireteams', 'reference', 'behaviors', 'planner']
export const ROUTES = STATIC_BUILD ? ALL_ROUTES.filter(r => STATIC_ROUTES.includes(r.id)) : ALL_ROUTES

function parse(): { route: Route; params: URLSearchParams } {
  const [path, query = ''] = window.location.hash.slice(1).split('?', 2)
  const params = new URLSearchParams(query)
  const [section, id] = path.split('/')
  if (section === 'campaigns' && id) params.set('id', id)
  return { route: ROUTES.find((r) => r.id === section)?.id ?? 'units', params }
}

function useHash() {
  const [hash, setHash] = useState(() => window.location.hash)
  useEffect(() => {
    const onChange = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return hash
}

export function useRoute(): Route {
  useHash()
  return parse().route
}

/** The query part of the hash (#decks?vessel=…&seed=…). */
export function useHashParams(): URLSearchParams {
  useHash()
  return parse().params
}

export function navigate(route: Route, params?: Record<string, string | number>) {
  const query = params ? '?' + new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString() : ''
  window.location.hash = route + query
}
