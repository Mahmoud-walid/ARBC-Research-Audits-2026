import type { L } from './i18n'

// The research model library (built by scripts/build-library.mjs) and file loading.

export interface ModelStats {
  cols: number
  rows: number
  nnz: number
  ints: number
  maximize: boolean
}

export interface Published {
  status?: string
  sense?: string
  objective?: number
  certified_dual_bound?: number
  gap_pct?: number
  nodes?: number
  lp_pivots?: number
  solve_ms?: number
  max_violation?: number
}

export interface LibraryModel {
  id: string
  name: string
  group: string
  groupLabel: L
  mps: string
  stats: ModelStats
  proof?: string
  proofGz?: boolean
  proofBytes?: number
  proofStats?: { sx: string | null; eps: string | null; treeNodes: number }
  cert?: string
  sol?: string
  published?: Published
}

export interface Study {
  id: string
  folder: string
  title: L
  org: L
  kind: string
  models: LibraryModel[]
}

export interface Manifest {
  generatedAt: string
  studies: Study[]
}

const base = import.meta.env.BASE_URL
export const assetUrl = (p: string) => base + p.replace(/^\//, '')
export const REPO_URL = 'https://github.com/Mahmoud-walid/ARBC-Research-Audits-2026'

let manifestPromise: Promise<Manifest> | null = null
export function loadManifest(): Promise<Manifest> {
  manifestPromise ??= fetch(assetUrl('library/manifest.json')).then((r) => {
    if (!r.ok) throw new Error(`manifest: HTTP ${r.status}`)
    return r.json() as Promise<Manifest>
  })
  return manifestPromise
}

const cache = new Map<string, Promise<string>>()

export async function fetchText(path: string, gz = false): Promise<string> {
  const key = path + (gz ? '#gz' : '')
  let p = cache.get(key)
  if (!p) {
    p = (async () => {
      const r = await fetch(assetUrl(path))
      if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`)
      if (!gz) return r.text()
      const buf = new Uint8Array(await r.arrayBuffer())
      // Some hosts transparently decompress .gz; detect the gzip magic number.
      if (buf[0] !== 0x1f || buf[1] !== 0x8b) return new TextDecoder().decode(buf)
      const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))
      return new Response(stream).text()
    })()
    cache.set(key, p)
    if (cache.size > 60) cache.delete(cache.keys().next().value!)
    p.catch(() => cache.delete(key))
  }
  return p
}

export function findModel(m: Manifest, id: string): { study: Study; model: LibraryModel } | null {
  for (const s of m.studies) for (const x of s.models) if (x.id === id) return { study: s, model: x }
  return null
}

export const fmtBytes = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 ** 2).toFixed(1)} MB`
