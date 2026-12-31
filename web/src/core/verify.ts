// Full `arbc_verify <original.mps> <proof.arbcproof>` pipeline (Mode 2), plus a hardened
// "strict" mode that closes the soundness gaps found in the audit.

import { parseMPS, type MpsIssue, type MpsModel } from './mps'
import { parseProofFile, ProofParseError, treeStats, type CertModel, type ProofFile, type ProofNode } from './proof'
import { checkPrimal, checkWellFormed, evalLin, LeafEvaluator, verifyOptimalCert } from './kernel'
import { absBig, ratAdd, ratDiv, ratMul, ratNeg, ratToDecimal, ratToNumber, ratZero, type Rat } from './rational'

export type VerifyMode = 'classic' | 'strict'

export interface CheckItem {
  id: string
  label: string
  status: 'pass' | 'fail' | 'skip' | 'warn'
  detail?: string
}

export interface VerifyReport {
  mode: VerifyMode
  accepted: boolean
  verdict: 'EXACT_GLOBAL_OPTIMUM' | 'CERTIFIED_EPS_OPTIMAL' | 'REJECTED'
  rejectStage?: string
  rejectReason?: string
  cliLine: string
  checks: CheckItem[]
  mpsIssues: MpsIssue[]
  stats?: {
    vars: number
    rows: number
    intVars: number
    nnz: number
    maximize: boolean
    tree: ReturnType<typeof treeStats>
  }
  sx?: string
  eps?: string
  objStarScaled?: string
  relGap?: number
  claimedObjective?: string
  claimedObjectiveNum?: number
  epsOriginal?: string
  timings: { parseMs: number; matchMs: number; kernelMs: number; totalMs: number }
}

class Mismatch extends Error {}

/** Port of `verifyMatchesMPS`. Throws `Mismatch` with the same reasons as the Lean CLI. */
function verifyMatchesMPS(mps: MpsModel, m: CertModel, sx: bigint, strict: boolean): { objK: [bigint, bigint] | null } {
  const nV = mps.varNames.length
  const nR = mps.rowSense.length
  if (m.vars.length !== nV) throw new Mismatch(`var count mismatch (mps=${nV}, proof=${m.vars.length})`)
  if (m.rows.length !== nR) throw new Mismatch(`row count mismatch (mps=${nR}, proof=${m.rows.length})`)
  for (let j = 0; j < nV; j++) {
    const vs = m.vars[j]
    if (vs.idx !== j) throw new Mismatch(`var index mismatch at ${j}`)
    if (vs.isInt !== mps.isInt[j]) throw new Mismatch(`integrality mismatch on var ${mps.varNames[j]}`)
    const l = mps.lb[j]
    if (l && vs.lb * l.den !== sx * l.num) throw new Mismatch(`lower bound mismatch on var ${mps.varNames[j]}`)
    const u = mps.ub[j]
    if (u && vs.ub * u.den !== sx * u.num) throw new Mismatch(`upper bound mismatch on var ${mps.varNames[j]}`)
  }
  // objective (dense coefficients of the proof objective, coeffOf semantics)
  const proofObj = new Map<number, bigint>()
  for (const [j, a] of m.obj) proofObj.set(j, (proofObj.get(j) ?? 0n) + a)
  let objK: [bigint, bigint] | null = null
  for (let j = 0; j < nV; j++) {
    const origC = mps.maximize ? ratNeg(mps.obj[j]) : mps.obj[j]
    const proofC = proofObj.get(j) ?? 0n
    if (origC.num === 0n) {
      if (proofC !== 0n) throw new Mismatch(`spurious objective coef on var ${mps.varNames[j]}`)
    } else {
      if (proofC === 0n) throw new Mismatch(`missing objective coef on var ${mps.varNames[j]}`)
      if (objK === null) {
        const kn = proofC * origC.den
        const kd = origC.num
        if ((kn > 0n && kd < 0n) || (kn < 0n && kd > 0n)) throw new Mismatch(`objective sign flipped on var ${mps.varNames[j]}`)
        objK = [absBig(kn), absBig(kd)]
      } else if (proofC * origC.den * objK[1] !== objK[0] * origC.num) {
        throw new Mismatch(`objective scaling mismatch on var ${mps.varNames[j]}`)
      }
    }
  }
  for (let i = 0; i < nR; i++) {
    const pr = m.rows[i]
    if (pr.sense !== mps.rowSense[i]) throw new Mismatch(`row ${i} sense mismatch`)
    const origMap = new Map<number, Rat>(mps.rowTerms[i])
    const proofMap = new Map<number, bigint>()
    for (const [j, c] of pr.terms) proofMap.set(j, (proofMap.get(j) ?? 0n) + c)
    let rowK: [bigint, bigint] | null = null
    for (const [j, origA] of mps.rowTerms[i]) {
      const proofA = proofMap.get(j) ?? 0n
      if (origA.num !== 0n) {
        if (proofA === 0n) throw new Mismatch(`row ${i} missing coef for var ${j}`)
        if (rowK === null) {
          const kn = proofA * origA.den
          const kd = origA.num
          if ((kn > 0n && kd < 0n) || (kn < 0n && kd > 0n)) throw new Mismatch(`row ${i} sign mismatch on var ${j}`)
          rowK = [absBig(kn), absBig(kd)]
        } else if (proofA * origA.den * rowK[1] !== rowK[0] * origA.num) {
          throw new Mismatch(`row ${i} coef mismatch on var ${j}`)
        }
      }
    }
    for (const [j, a] of proofMap) if (a !== 0n && !origMap.has(j)) throw new Mismatch(`row ${i} spurious proof term on var ${j}`)
    const origB = mps.rowRhs[i]
    if (rowK === null) {
      if (origB.num === 0n && pr.rhs !== 0n) throw new Mismatch(`row ${i} rhs mismatch`)
      // Lean stops here: a coefficient-free row with b ≠ 0 is never compared. Strict mode compares signs,
      // which is exactly what `0 ⋈ k·Sx·b` (k > 0) preserves.
      if (strict && Math.sign(Number(pr.rhs > 0n) - Number(pr.rhs < 0n)) !== Math.sign(Number(origB.num > 0n) - Number(origB.num < 0n)))
        throw new Mismatch(`strict: row ${i} has no coefficients and its rhs sign differs from the MPS (proof=${pr.rhs}, orig=${origB.num}/${origB.den})`)
    } else if (pr.rhs * origB.den * rowK[1] !== rowK[0] * sx * origB.num) {
      throw new Mismatch(`row ${i} rhs mismatch (proof=${pr.rhs}, orig=${origB.num}/${origB.den})`)
    }
  }
  return { objK }
}

/** Port of `checkTreeUnboundedSafe`: no leaf may use a synthetic bound of an originally unbounded variable. */
function unboundedSafe(mps: MpsModel, m: CertModel, tree: ProofNode): string | null {
  const ev = new LeafEvaluator(m)
  const nV = mps.lb.length
  const st: ProofNode[] = [tree]
  while (st.length) {
    const n = st.pop()!
    if (n.kind === 'B') {
      st.push(n.right, n.left)
      continue
    }
    if (n.kind === 'E') continue
    const r = ev.reduced(n)
    for (let j = 0; j < nV; j++) {
      const rj = r[j] ?? 0n
      if (mps.lb[j] === null && !(rj <= 0n)) return `leaf uses the synthetic lower bound of ${mps.varNames[j]}`
      if (mps.ub[j] === null && !(rj >= 0n)) return `leaf uses the synthetic upper bound of ${mps.varNames[j]}`
    }
  }
  return null
}

/** Objective of the certificate's primal point in ORIGINAL MPS units: Σ c_j · x_j / Sx. */
function claimedObjective(mps: MpsModel, p: ProofFile): Rat {
  let s = ratZero
  for (let j = 0; j < mps.obj.length; j++) {
    const c = mps.obj[j]
    if (c.num === 0n) continue
    const x = j < p.xVals.length ? p.xVals[j] : 0n
    s = ratAdd(s, ratMul(c, { num: x, den: p.sx }))
  }
  return s
}

export function verify(mpsText: string, proofText: string, mode: VerifyMode, onProgress?: (leaves: number) => void): VerifyReport {
  const t0 = performance.now()
  const strict = mode === 'strict'
  const checks: CheckItem[] = []
  const timings = { parseMs: 0, matchMs: 0, kernelMs: 0, totalMs: 0 }
  const done = (r: Omit<VerifyReport, 'timings' | 'mode' | 'checks'>): VerifyReport => {
    timings.totalMs = performance.now() - t0
    return { ...r, mode, checks, timings }
  }
  const reject = (stage: string, reason: string, cliLine: string, extra: Partial<VerifyReport> = {}) =>
    done({ accepted: false, verdict: 'REJECTED', rejectStage: stage, rejectReason: reason, cliLine, mpsIssues: extra.mpsIssues ?? [], ...extra })

  const mps = parseMPS(mpsText)
  checks.push({ id: 'mps', label: 'قراءة ملف MPS الأصلي بأعداد كسرية دقيقة', status: 'pass', detail: `${mps.varNames.length} متغير · ${mps.rowSense.length} صف · ${mps.nnz} معامل` })
  const errs = mps.issues.filter((i) => i.level === 'error')
  if (errs.length) {
    checks.push({
      id: 'mps-strict',
      label: 'سلامة ملف MPS (أجزاء يتجاهلها مدقّق Lean)',
      status: strict ? 'fail' : 'warn',
      detail: `${errs.length} مشكلة: ${errs[0].message}`,
    })
    if (strict) {
      timings.parseMs = performance.now() - t0
      return reject('MPS_UNSUPPORTED', errs[0].message, `[REJECTED] STRICT_MPS_UNSUPPORTED: ${errs[0].code}`, { mpsIssues: mps.issues })
    }
  } else {
    checks.push({ id: 'mps-strict', label: 'سلامة ملف MPS (أجزاء يتجاهلها مدقّق Lean)', status: 'pass', detail: 'لا توجد أقسام أو حدود أو أرقام مُسقَطة' })
  }

  let p: ProofFile
  try {
    p = parseProofFile(proofText)
  } catch (e) {
    const msg = e instanceof ProofParseError ? e.message : String(e)
    checks.push({ id: 'proof', label: 'قراءة شهادة .arbcproof', status: 'fail', detail: msg })
    return reject('PROOF_PARSE_ERROR', msg, '[REJECTED] PROOF_PARSE_ERROR', { mpsIssues: mps.issues })
  }
  timings.parseMs = performance.now() - t0
  const ts = treeStats(p.tree)
  const stats = {
    vars: p.model.vars.length,
    rows: p.model.rows.length,
    intVars: p.model.vars.filter((v) => v.isInt).length,
    nnz: p.model.rows.reduce((s, r) => s + r.terms.length, 0),
    maximize: mps.maximize,
    tree: ts,
  }
  const objStar = evalLin(p.xVals, p.model.obj)
  const common: Partial<VerifyReport> = {
    mpsIssues: mps.issues,
    stats,
    sx: p.sx.toString(),
    eps: p.eps.toString(),
    objStarScaled: objStar.toString(),
    relGap: objStar === 0n ? (p.eps === 0n ? 0 : Infinity) : ratToNumber({ num: absBig(p.eps), den: absBig(objStar) }),
  }
  checks.push({ id: 'proof', label: 'قراءة شهادة .arbcproof', status: 'pass', detail: `Sx=${p.sx} · eps=${p.eps} · ${ts.nodes} عقدة` })

  const tm = performance.now()
  let objK: [bigint, bigint] | null = null
  try {
    objK = verifyMatchesMPS(mps, p.model, p.sx, strict).objK
    checks.push({ id: 'match', label: 'تطابق الشهادة مع MPS (حدود، صحيحية، هدف، كل معامل وكل RHS)', status: 'pass', detail: 'MPS_MATCH=EXACT' })
  } catch (e) {
    const msg = (e as Error).message
    checks.push({ id: 'match', label: 'تطابق الشهادة مع MPS (حدود، صحيحية، هدف، كل معامل وكل RHS)', status: 'fail', detail: msg })
    timings.matchMs = performance.now() - tm
    return reject('MODEL_MISMATCH_WITH_MPS', msg, `[REJECTED] MODEL_MISMATCH_WITH_MPS: ${msg}`, common)
  }
  const ub = unboundedSafe(mps, p.model, p.tree)
  timings.matchMs = performance.now() - tm
  if (ub) {
    checks.push({ id: 'unbounded', label: 'لا ورقة تعتمد على حد مُصطنع لمتغير غير محدود', status: 'fail', detail: ub })
    const msg = 'proof leaf illegally relied on synthetic bound for an originally unbounded MPS variable'
    return reject('MODEL_MISMATCH_WITH_MPS', ub, `[REJECTED] MODEL_MISMATCH_WITH_MPS: ${msg}`, common)
  }
  checks.push({ id: 'unbounded', label: 'لا ورقة تعتمد على حد مُصطنع لمتغير غير محدود', status: 'pass' })

  const tk = performance.now()
  const wf = checkWellFormed(p.model)
  const prim = wf ? 'skip' : checkPrimal(p.model, p.sx, p.xVals)
  const kr = verifyOptimalCert(p.model, p.sx, p.xVals, p.tree, p.eps, { strictDI: strict }, onProgress)
  timings.kernelMs = performance.now() - tk
  checks.push({ id: 'wf', label: 'سلامة البنية (لا تكرار، كل متغير له حدود)', status: wf ? 'fail' : 'pass', detail: wf ?? undefined })
  checks.push({
    id: 'primal',
    label: 'جدوى الحل: كل قيد وكل حد وكل شرط صحيحية',
    status: prim === 'skip' ? 'skip' : prim ? 'fail' : 'pass',
    detail: typeof prim === 'string' && prim !== 'skip' ? prim : undefined,
  })
  checks.push({
    id: 'tree',
    label: 'شجرة البرهان (Branch & Bound + حدود ثنائية + Farkas)',
    status: kr.failure?.check === 'tree' ? 'fail' : kr.ok ? 'pass' : 'skip',
    detail: kr.failure?.check === 'tree' ? `${kr.failure.message} — عند ${kr.failure.path}` : `${kr.leavesChecked} ورقة مُتحقَّق منها`,
  })

  const nodes = ts.nodes
  const claimed = claimedObjective(mps, p)
  const extra: Partial<VerifyReport> = {
    ...common,
    claimedObjective: ratToDecimal(claimed, 6),
    claimedObjectiveNum: ratToNumber(claimed),
    epsOriginal: objK ? ratToDecimal(ratDiv({ num: p.eps, den: 1n }, ratMul({ num: objK[0], den: objK[1] }, { num: p.sx, den: 1n })), 9) : undefined,
  }
  if (!kr.ok) {
    const line = `[REJECTED] VERIFICATION_FAILED | MPS_MATCH=EXACT | wellFormed=${!wf} primalFeasible=${prim === null} proofTreeValid=false vars=${stats.vars} rows=${stats.rows} treeNodes=${nodes}`
    return reject(kr.failure!.check, kr.failure!.message, line, extra)
  }
  const tag = p.eps === 0n ? 'EXACT_GLOBAL_OPTIMUM' : `CERTIFIED_EPS_OPTIMAL(eps=${p.eps})`
  return done({
    accepted: true,
    verdict: p.eps === 0n ? 'EXACT_GLOBAL_OPTIMUM' : 'CERTIFIED_EPS_OPTIMAL',
    cliLine: `[LEAN4-ZERO-TRUST-VERIFIED] ${tag} | MPS_MATCH=EXACT | vars=${stats.vars} rows=${stats.rows} treeNodes=${nodes} scaledObj=${objStar} Sx=${p.sx} eps=${p.eps}`,
    mpsIssues: mps.issues,
    ...extra,
  })
}
