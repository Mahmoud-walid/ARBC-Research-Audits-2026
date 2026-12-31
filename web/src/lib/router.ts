// Hash router: works on any static host (GitHub Pages, Vercel, Netlify, Cloudflare) without rewrites.
import { useSyncExternalStore } from 'react'

export type Route = 'home' | 'studio' | 'batch' | 'verify' | 'lab' | 'device' | 'history' | 'guide'
const ROUTES: Route[] = ['home', 'studio', 'batch', 'verify', 'lab', 'device', 'history', 'guide']

function parse(): { route: Route; params: URLSearchParams } {
  const h = location.hash.replace(/^#\/?/, '')
  const [path, q] = h.split('?')
  const route = (ROUTES as string[]).includes(path) ? (path as Route) : 'home'
  return { route, params: new URLSearchParams(q ?? '') }
}

let current = parse()
let key = location.hash
const subs = new Set<() => void>()
window.addEventListener('hashchange', () => {
  current = parse()
  key = location.hash
  subs.forEach((s) => s())
  window.scrollTo({ top: 0 })
})

export function useRoute() {
  useSyncExternalStore(
    (s) => {
      subs.add(s)
      return () => subs.delete(s)
    },
    () => key,
  )
  return current
}

export function navigate(route: Route, params?: Record<string, string>) {
  const q = params ? '?' + new URLSearchParams(params).toString() : ''
  location.hash = `/${route === 'home' ? '' : route}${q}`
}

export const href = (route: Route, params?: Record<string, string>) =>
  `#/${route === 'home' ? '' : route}${params ? '?' + new URLSearchParams(params).toString() : ''}`
