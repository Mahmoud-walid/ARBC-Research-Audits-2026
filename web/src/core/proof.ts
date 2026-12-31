// Port of the `.arbcproof` reader (`parseProofFile` / `parseTree`) from ARBC_VerifyCLI.lean.
// The tree is parsed iteratively so very deep certificates cannot overflow the JS stack.

import { parseInt_, parseNat } from './rational'
import type { L } from '../lib/i18n'

export type Sense = 'le' | 'ge' | 'eq'

export interface LinRow {
  terms: [number, bigint][]
  sense: Sense
  rhs: bigint
}

export interface VarSpec {
  idx: number
  lb: bigint
  ub: bigint
  isInt: boolean
}

export interface CertModel {
  obj: [number, bigint][]
  rows: LinRow[]
  vars: VarSpec[]
}

export type ProofNode =
  | { kind: 'D'; sy: bigint; ys: bigint[] }
  | { kind: 'DI'; sy: bigint; ys: bigint[] }
  | { kind: 'F'; ys: bigint[] }
  | { kind: 'E' }
  | { kind: 'B'; k: number; v: bigint; left: ProofNode; right: ProofNode }

export interface ProofFile {
  model: CertModel
  sx: bigint
  eps: bigint
  xVals: bigint[]
  tree: ProofNode
}

export class ProofParseError extends Error {
  readonly l: L
  constructor(l: L) {
    super(l.en)
    this.l = l
  }
}

const toIndex = (v: bigint | null): number | null => (v === null || v > 2_147_483_647n ? null : Number(v))

function parsePairs(toks: string[], pos: number, count: bigint): [number, bigint][] | null {
  const out: [number, bigint][] = []
  let p = pos
  for (let r = 0n; r < count; r++) {
    if (p + 1 >= toks.length) return null
    const j = toIndex(parseNat(toks[p]))
    const c = parseInt_(toks[p + 1])
    if (j === null || c === null) return null
    out.push([j, c])
    p += 2
  }
  return out
}

function parseIntList(toks: string[], pos: number, count: bigint): bigint[] | null {
  const out: bigint[] = []
  let p = pos
  for (let r = 0n; r < count; r++) {
    if (p >= toks.length) return null
    const v = parseInt_(toks[p])
    if (v === null) return null
    out.push(v)
    p += 1
  }
  return out
}

function fail(ar: string, en: string): never {
  throw new ProofParseError({ ar, en })
}

export function parseProofFile(content: string): ProofFile {
  const lines: string[][] = []
  for (const line of content.split('\n')) {
    const trimmed = line.trim()
    if (trimmed.length === 0 || trimmed.startsWith('#')) continue
    lines.push(trimmed.split(' ').filter((s) => s.length > 0))
  }
  if (lines.length < 5) fail('الملف أقصر من 5 أسطر', 'file has fewer than 5 lines')
  if (lines[0][0] !== 'ARBC_PROOF_V1') fail('السطر الأول ليس ARBC_PROOF_V1', 'first line is not ARBC_PROOF_V1')
  const sc = lines[1]
  if (sc.length < 3 || sc[0] !== 'SCALE') fail('سطر SCALE مفقود أو ناقص', 'SCALE line missing or incomplete')
  const sx = parseInt_(sc[1]) ?? fail('قيمة Sx غير صالحة', 'invalid Sx')
  const eps = parseInt_(sc[2]) ?? fail('قيمة eps غير صالحة', 'invalid eps')
  const vh = lines[2]
  if (vh.length < 2 || vh[0] !== 'VARS') fail('سطر VARS مفقود', 'VARS line missing')
  const nVars = parseNat(vh[1]) ?? fail('عدد المتغيرات غير صالح', 'invalid variable count')
  let idx = 3
  const vars: VarSpec[] = []
  for (let i = 0n; i < nVars; i++) {
    if (idx >= lines.length) fail('الملف انتهى أثناء قراءة المتغيرات', 'file ended while reading variables')
    const t = lines[idx]
    if (t.length < 5 || t[0] !== 'V') fail(`سطر متغير غير صالح رقم ${idx + 1}`, `invalid variable line ${idx + 1}`)
    const vi = toIndex(parseNat(t[1]))
    const lb = parseInt_(t[2])
    const ub = parseInt_(t[3])
    if (vi === null || lb === null || ub === null) fail(`قيم متغير غير صالحة رقم ${idx + 1}`, `invalid variable values on line ${idx + 1}`)
    vars.push({ idx: vi, lb, ub, isInt: t[4] === '1' })
    idx++
  }
  if (idx >= lines.length) fail('سطر OBJ مفقود', 'OBJ line missing')
  const o = lines[idx]
  if (o.length < 2 || o[0] !== 'OBJ') fail('سطر OBJ مفقود', 'OBJ line missing')
  const nObj = parseNat(o[1]) ?? fail('عدد حدود الهدف غير صالح', 'invalid objective term count')
  const objTerms = parsePairs(o, 2, nObj) ?? fail('حدود الهدف ناقصة', 'objective terms incomplete')
  idx++
  if (idx >= lines.length) fail('سطر ROWS مفقود', 'ROWS line missing')
  const rh = lines[idx]
  if (rh.length < 2 || rh[0] !== 'ROWS') fail('سطر ROWS مفقود', 'ROWS line missing')
  const nRows = parseNat(rh[1]) ?? fail('عدد الصفوف غير صالح', 'invalid row count')
  idx++
  const rows: LinRow[] = []
  for (let i = 0n; i < nRows; i++) {
    if (idx >= lines.length) fail('الملف انتهى أثناء قراءة الصفوف', 'file ended while reading rows')
    const t = lines[idx]
    if (t.length < 4 || t[0] !== 'R') fail(`سطر صف غير صالح رقم ${idx + 1}`, `invalid row line ${idx + 1}`)
    const sense: Sense | null = t[1] === 'L' ? 'le' : t[1] === 'G' ? 'ge' : t[1] === 'E' ? 'eq' : null
    if (sense === null) fail(`اتجاه صف غير صالح «${t[1]}»`, `invalid row sense “${t[1]}”`)
    const rhs = parseInt_(t[2]) ?? fail('RHS غير صالح', 'invalid RHS')
    const k = parseNat(t[3]) ?? fail('عدد حدود الصف غير صالح', 'invalid row term count')
    const terms = parsePairs(t, 4, k) ?? fail(`حدود الصف ناقصة رقم ${idx + 1}`, `row terms incomplete on line ${idx + 1}`)
    rows.push({ terms, sense, rhs })
    idx++
  }
  if (idx >= lines.length) fail('سطر PRIMAL مفقود', 'PRIMAL line missing')
  const pl = lines[idx]
  if (pl.length < 2 || pl[0] !== 'PRIMAL') fail('سطر PRIMAL مفقود', 'PRIMAL line missing')
  const nP = parseNat(pl[1]) ?? fail('عدد قيم الحل غير صالح', 'invalid primal count')
  const xVals = parseIntList(pl, 2, nP) ?? fail('قيم الحل ناقصة', 'primal values incomplete')
  idx++
  if (idx >= lines.length || lines[idx][0] !== 'TREE') fail('سطر TREE مفقود', 'TREE line missing')
  const tree = parseTree(lines, idx + 1)
  return { model: { obj: objTerms, rows, vars }, sx, eps, xVals, tree }
}

type Pending = { node: Extract<ProofNode, { kind: 'B' }>; filled: number }

function parseTree(lines: string[][], start: number): ProofNode {
  const stack: Pending[] = []
  let root: ProofNode | null = null
  let idx = start
  for (;;) {
    if (idx >= lines.length) fail('شجرة البرهان انتهت قبل اكتمالها', 'proof tree ended before it was complete')
    const toks = lines[idx]
    let node: ProofNode
    switch (toks[0]) {
      case 'D':
      case 'DI': {
        if (toks.length < 3) fail(`ورقة ${toks[0]} ناقصة`, `incomplete ${toks[0]} leaf`)
        const sy = parseInt_(toks[1]) ?? fail('Sy غير صالح', 'invalid Sy')
        const nr = parseNat(toks[2]) ?? fail('عدد المضاعفات غير صالح', 'invalid multiplier count')
        const ys = parseIntList(toks, 3, nr) ?? fail('مضاعفات ناقصة', 'multipliers incomplete')
        node = { kind: toks[0], sy, ys }
        break
      }
      case 'F': {
        if (toks.length < 2) fail('ورقة F ناقصة', 'incomplete F leaf')
        const nr = parseNat(toks[1]) ?? fail('عدد المضاعفات غير صالح', 'invalid multiplier count')
        const ys = parseIntList(toks, 2, nr) ?? fail('مضاعفات ناقصة', 'multipliers incomplete')
        node = { kind: 'F', ys }
        break
      }
      case 'E':
        node = { kind: 'E' }
        break
      case 'B': {
        if (toks.length < 3) fail('فرع B ناقص', 'incomplete B branch')
        const k = toIndex(parseNat(toks[1])) ?? fail('رقم متغير الفرع غير صالح', 'invalid branch variable')
        const v = parseInt_(toks[2]) ?? fail('قيمة الفرع غير صالحة', 'invalid branch value')
        node = { kind: 'B', k, v, left: null as unknown as ProofNode, right: null as unknown as ProofNode }
        break
      }
      default:
        fail(`عقدة غير معروفة «${toks[0]}» في السطر ${idx + 1}`, `unknown node “${toks[0]}” on line ${idx + 1}`)
    }
    idx++
    if (root === null) root = node
    else {
      const top = stack[stack.length - 1]
      if (top.filled === 0) top.node.left = node
      else top.node.right = node
      top.filled++
      if (top.filled === 2) stack.pop()
    }
    if (node.kind === 'B') stack.push({ node, filled: 0 })
    if (stack.length === 0) return root
  }
}

export function treeStats(t: ProofNode) {
  const s = { nodes: 0, D: 0, DI: 0, F: 0, E: 0, B: 0, maxDepth: 0 }
  const st: [ProofNode, number][] = [[t, 1]]
  while (st.length) {
    const [n, d] = st.pop()!
    s.nodes++
    s[n.kind]++
    if (d > s.maxDepth) s.maxDepth = d
    if (n.kind === 'B') {
      st.push([n.right, d + 1])
      st.push([n.left, d + 1])
    }
  }
  return s
}
