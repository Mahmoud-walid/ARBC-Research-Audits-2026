// Executable port of ARBC.Kernel.verifyOptimalCert (ARBC_Independent_Kernel.lean +
// ARBC_Dual_Optimality.lean), in exact BigInt arithmetic. The accept/reject decision is
// the same as the Lean checker's. The dual leaf is evaluated with a sparse Aᵀy product
// (O(nnz) per leaf instead of the Lean List-based O(vars·rows)).

import type { CertModel, LinRow, ProofNode } from './proof'

export interface KernelOptions {
  /** Strict mode: a DI leaf is only accepted when every variable with an objective coefficient is integer. */
  strictDI: boolean
}

export interface KernelFailure {
  check: 'sx' | 'eps' | 'wellFormed' | 'primal' | 'tree'
  message: string
  path?: string
}

export interface KernelResult {
  ok: boolean
  failure?: KernelFailure
  objStar: bigint
  target: bigint
  leavesChecked: number
}

const max = (a: bigint, b: bigint) => (a > b ? a : b)
const min = (a: bigint, b: bigint) => (a < b ? a : b)

export const lookupX = (xVals: bigint[], j: number): bigint => (j < xVals.length ? xVals[j] : 0n)

export function evalLin(xVals: bigint[], ts: [number, bigint][]): bigint {
  let s = 0n
  for (const [j, a] of ts) s += a * lookupX(xVals, j)
  return s
}

function satRow(xVals: bigint[], r: LinRow): boolean {
  const v = evalLin(xVals, r.terms)
  return r.sense === 'le' ? v <= r.rhs : r.sense === 'ge' ? v >= r.rhs : v === r.rhs
}

export function checkWellFormed(m: CertModel): string | null {
  const ids = new Set<number>()
  for (const v of m.vars) {
    if (ids.has(v.idx)) return `رقم المتغير ${v.idx} مكرر`
    ids.add(v.idx)
  }
  for (const [j] of m.obj) if (!ids.has(j)) return `دالة الهدف تشير لمتغير غير معرّف ${j}`
  for (let i = 0; i < m.rows.length; i++)
    for (const [j] of m.rows[i].terms) if (!ids.has(j)) return `الصف ${i} يشير لمتغير غير معرّف ${j}`
  return null
}

export function checkPrimal(m: CertModel, sx: bigint, xVals: bigint[]): string | null {
  if (!(sx > 0n)) return 'Sx ≤ 0'
  for (let i = 0; i < m.rows.length; i++) if (!satRow(xVals, m.rows[i])) return `الحل يخالف الصف ${i}`
  for (const v of m.vars) {
    const x = lookupX(xVals, v.idx)
    if (!(v.lb <= x && x <= v.ub)) return `الحل يخالف حدود المتغير ${v.idx}`
  }
  for (const v of m.vars) if (v.isInt && lookupX(xVals, v.idx) % sx !== 0n) return `المتغير الصحيح ${v.idx} ليس من مضاعفات Sx`
  return null
}

function dualSignsOk(ys: bigint[], rows: LinRow[]): boolean {
  if (ys.length !== rows.length) return false
  for (let i = 0; i < ys.length; i++) {
    const s = rows[i].sense
    if (s === 'le' && !(ys[i] <= 0n)) return false
    if (s === 'ge' && !(ys[i] >= 0n)) return false
  }
  return true
}

/** Precomputed indexing shared by every leaf. */
export class LeafEvaluator {
  readonly pos = new Map<number, number>()
  readonly c: bigint[]
  readonly rowsByPos: [number, bigint][][]
  readonly n: number
  readonly m: CertModel

  constructor(m: CertModel) {
    this.m = m
    this.n = m.vars.length
    m.vars.forEach((v, p) => {
      if (!this.pos.has(v.idx)) this.pos.set(v.idx, p)
    })
    this.c = new Array<bigint>(this.n).fill(0n)
    for (const [j, a] of m.obj) {
      const p = this.pos.get(j)
      if (p !== undefined) this.c[p] += a // coeffOf sums duplicate terms
    }
    this.rowsByPos = m.rows.map((r) => r.terms.map(([j, a]) => [this.pos.get(j) ?? -1, a] as [number, bigint]))
  }

  /** (Aᵀy)_j for every var position (zip of ys with rows, like Lean `dualColDot`). */
  colDot(ys: bigint[]): bigint[] {
    const out = new Array<bigint>(this.n).fill(0n)
    const k = Math.min(ys.length, this.rowsByPos.length)
    for (let i = 0; i < k; i++) {
      const y = ys[i]
      if (y === 0n) continue
      for (const [p, a] of this.rowsByPos[i]) if (p >= 0) out[p] += y * a
    }
    return out
  }

  /** Reduced costs r_j = Sy·c_j − (Aᵀy)_j, or −(Aᵀy)_j for a Farkas leaf. */
  reduced(node: Extract<ProofNode, { kind: 'D' | 'DI' | 'F' }>): bigint[] {
    const cd = this.colDot(node.ys)
    if (node.kind === 'F') return cd.map((v) => -v)
    return cd.map((v, p) => node.sy * this.c[p] - v)
  }

  safeLB(ys: bigint[], r: bigint[], lb: bigint[], ub: bigint[]): bigint {
    let s = 0n
    const k = Math.min(ys.length, this.m.rows.length)
    for (let i = 0; i < k; i++) s += ys[i] * this.m.rows[i].rhs
    for (let p = 0; p < this.n; p++) s += r[p] >= 0n ? r[p] * lb[p] : r[p] * ub[p]
    return s
  }
}

export function checkProofTree(
  m: CertModel,
  sx: bigint,
  target: bigint,
  tree: ProofNode,
  opts: KernelOptions,
  onLeaf?: (count: number) => void,
): { ok: boolean; failure?: string; path?: string; leaves: number } {
  const ev = new LeafEvaluator(m)
  const lb = m.vars.map((v) => v.lb)
  const ub = m.vars.map((v) => v.ub)
  const intIdx = new Set(m.vars.filter((v) => v.isInt).map((v) => v.idx))
  const objHasContinuous = ev.c.some((c, p) => c !== 0n && !m.vars[p].isInt)
  let leaves = 0

  const checkLeaf = (node: Exclude<ProofNode, { kind: 'B' }>): string | null => {
    leaves++
    if (onLeaf && leaves % 256 === 0) onLeaf(leaves)
    switch (node.kind) {
      case 'E':
        for (let p = 0; p < ev.n; p++) if (lb[p] > ub[p]) return null
        return 'ورقة E لكن الصندوق ليس فارغًا'
      case 'D':
      case 'DI': {
        if (node.kind === 'DI') {
          if (sx !== 1n) return 'ورقة DI تتطلب Sx = 1'
          if (opts.strictDI && objHasContinuous)
            return 'صارم: ورقة DI تفترض أن قيمة الهدف عدد صحيح، لكن الهدف فيه متغيرات مستمرة'
        }
        if (!(node.sy > 0n)) return 'Sy ≤ 0'
        if (!dualSignsOk(node.ys, m.rows)) return 'إشارات المضاعفات الثنائية غير صحيحة أو عددها لا يطابق الصفوف'
        const r = ev.reduced(node)
        const L = ev.safeLB(node.ys, r, lb, ub)
        if (node.kind === 'D') return node.sy * target <= L ? null : 'الحد الأدنى الثنائي أقل من الهدف'
        return node.sy * (target - 1n) < L ? null : 'الحد الأدنى الثنائي (DI) لا يكفي'
      }
      case 'F': {
        if (!dualSignsOk(node.ys, m.rows)) return 'إشارات شهادة Farkas غير صحيحة'
        const r = ev.reduced(node)
        return ev.safeLB(node.ys, r, lb, ub) > 0n ? null : 'شهادة Farkas لا تثبت عدم الجدوى'
      }
    }
  }

  type Frame = { node: Extract<ProofNode, { kind: 'B' }>; stage: 0 | 1 | 2; p: number | undefined; saved: bigint; path: string }
  const stack: Frame[] = []
  const visit = (node: ProofNode, path: string): string | null => {
    if (node.kind !== 'B') return checkLeaf(node)
    if (!intIdx.has(node.k)) return `تفريع على متغير غير صحيح (${node.k})`
    if (node.v % sx !== 0n) return 'قيمة التفريع ليست من مضاعفات Sx'
    stack.push({ node, stage: 0, p: ev.pos.get(node.k), saved: 0n, path })
    return null
  }

  let err = visit(tree, 'root')
  if (err) return { ok: false, failure: err, path: 'root', leaves }
  while (stack.length) {
    const f = stack[stack.length - 1]
    const { node, p } = f
    if (f.stage === 0) {
      if (p !== undefined) {
        f.saved = ub[p]
        ub[p] = min(ub[p], node.v)
      }
      f.stage = 1
      const path = `${f.path}/x${node.k}≤${node.v}`
      err = visit(node.left, path)
      if (err) return { ok: false, failure: err, path, leaves }
    } else if (f.stage === 1) {
      if (p !== undefined) {
        ub[p] = f.saved
        f.saved = lb[p]
        lb[p] = max(lb[p], node.v + sx)
      }
      f.stage = 2
      const path = `${f.path}/x${node.k}≥${node.v + sx}`
      err = visit(node.right, path)
      if (err) return { ok: false, failure: err, path, leaves }
    } else {
      if (p !== undefined) lb[p] = f.saved
      stack.pop()
    }
  }
  return { ok: true, leaves }
}

export function verifyOptimalCert(
  m: CertModel,
  sx: bigint,
  xVals: bigint[],
  tree: ProofNode,
  eps: bigint,
  opts: KernelOptions,
  onLeaf?: (n: number) => void,
): KernelResult {
  const objStar = evalLin(xVals, m.obj)
  const target = objStar - eps
  const base = { objStar, target, leavesChecked: 0 }
  if (!(sx > 0n)) return { ...base, ok: false, failure: { check: 'sx', message: 'Sx يجب أن يكون موجبًا' } }
  if (!(eps >= 0n)) return { ...base, ok: false, failure: { check: 'eps', message: 'eps سالب' } }
  const wf = checkWellFormed(m)
  if (wf) return { ...base, ok: false, failure: { check: 'wellFormed', message: wf } }
  const pr = checkPrimal(m, sx, xVals)
  if (pr) return { ...base, ok: false, failure: { check: 'primal', message: pr } }
  const t = checkProofTree(m, sx, target, tree, opts, onLeaf)
  if (!t.ok) return { ...base, leavesChecked: t.leaves, ok: false, failure: { check: 'tree', message: t.failure!, path: t.path } }
  return { ...base, ok: true, leavesChecked: t.leaves }
}
