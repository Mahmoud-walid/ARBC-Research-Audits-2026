// Port of `parseMPS` from zero_trust_verifier/proofs/ARBC_VerifyCLI.lean.
// The accepted model is identical to the Lean parser's. In addition, everything the
// Lean parser silently drops is recorded in `issues`, so strict mode can refuse it.

import { parseExactRat, ratAdd, ratZero, type Rat } from './rational'
import type { Sense } from './proof'
import { L } from '../lib/i18n'

export type IssueLevel = 'error' | 'warn' | 'info'

export interface MpsIssue {
  level: IssueLevel
  code: string
  line: number
  message: L
}

export interface MpsModel {
  name: string
  maximize: boolean
  varNames: string[]
  obj: Rat[]
  lb: (Rat | null)[] // null => -inf
  ub: (Rat | null)[] // null => +inf
  isInt: boolean[]
  rowNames: string[]
  rowSense: Sense[]
  rowTerms: [number, Rat][][]
  rowRhs: Rat[]
  objRowName: string
  issues: MpsIssue[]
  nnz: number
}

const KNOWN_HEADERS = new Set(['NAME', 'OBJSENSE', 'ROWS', 'COLUMNS', 'RHS', 'RANGES', 'BOUNDS', 'ENDATA'])
const EXTENSION_SECTIONS = new Set([
  'OBJSENSE', 'OBJSENCE', 'OBJNAME', 'QUADOBJ', 'QSECTION', 'QMATRIX', 'QCMATRIX', 'CSECTION', 'SOS', 'SETS',
  'INDICATORS', 'GENCONS', 'PWLOBJ', 'PWLNAM', 'PWLSECTION', 'BRANCH', 'LAZYCONS', 'USERCUTS', 'SCENARIOS',
])
const KNOWN_BOUNDS = new Set(['LO', 'UP', 'FX', 'FR', 'MI', 'PL', 'BV', 'LI', 'UI'])

const splitWS = (s: string): string[] => s.replace(/\t/g, ' ').split(' ').filter((t) => t.length > 0)

const isInfinityToken = (t: string) => /^[+-]?(inf|infinity|1e\+?30|1\.0e\+?30)$/i.test(t)

export function parseMPS(content: string): MpsModel {
  const rawLines = content.split('\n')
  const issues: MpsIssue[] = []
  const issue = (level: IssueLevel, code: string, line: number, message: L) => {
    if (issues.length < 500) issues.push({ level, code, line, message })
  }

  let sec = ''
  let name = ''
  let maximize = false
  let objRowName = ''
  const rowMap = new Map<string, number>()
  const rowNames: string[] = []
  const rowSense: Sense[] = []
  const rowEntries: Map<number, Rat>[] = []
  const rowRhs: Rat[] = []

  const varMap = new Map<string, number>()
  const varNames: string[] = []
  const obj: Rat[] = []
  const lb: (Rat | null)[] = []
  const ub: (Rat | null)[] = []
  const isInt: boolean[] = []
  let inIntBlock = false
  let rhsName = ''
  let bndName = ''
  let rangesLines = 0
  let unknownSection = ''

  for (let li = 0; li < rawLines.length; li++) {
    const lineNo = li + 1
    const line = rawLines[li].replace(/\r/g, '')
    const trimmed = line.trim()
    if (trimmed.length === 0 || trimmed.startsWith('*')) continue
    if (!line.startsWith(' ') && !line.startsWith('\t')) {
      const toks = splitWS(trimmed)
      if (toks.length === 0) continue
      const hdr = toks[0]
      if (KNOWN_HEADERS.has(hdr)) {
        sec = hdr
        unknownSection = ''
        if (hdr === 'NAME' && toks.length >= 2) name = toks[1]
        if (hdr === 'OBJSENSE' && toks.length >= 2 && toks[1].toUpperCase().startsWith('MAX')) maximize = true
        continue
      }
      if (EXTENSION_SECTIONS.has(hdr.toUpperCase()) || (toks.length === 1 && /^[A-Z_]+$/.test(hdr))) {
        unknownSection = hdr
        issue('error', 'UNKNOWN_SECTION', lineNo, L(`قسم «${hdr}» غير مدعوم — مدقّق Lean يُكمل كأن سطوره جزء من القسم السابق (${sec || '—'}) ويُسقط محتواه بصمت.`, `Unsupported section “${hdr}” — the Lean verifier treats its lines as part of the previous section (${sec || '—'}) and silently drops them.`))
      }
      // Lean falls through and parses the line as data of the current section.
    }
    const toks = splitWS(trimmed)
    if (toks.length === 0) continue
    switch (sec) {
      case 'OBJSENSE':
        if (toks[0].toUpperCase().startsWith('MAX')) maximize = true
        break
      case 'ROWS':
        if (toks.length >= 2) {
          const st = toks[0]
          const rn = toks[1]
          if (st === 'N') {
            if (objRowName.length === 0) objRowName = rn
            else issue('info', 'EXTRA_N_ROW', lineNo, L(`صف N إضافي «${rn}» — يُعامَل كصف حر ويُتجاهل.`, `Extra N row “${rn}” — treated as a free row and ignored.`))
          } else if (st === 'L' || st === 'G' || st === 'E') {
            const s: Sense = st === 'L' ? 'le' : st === 'G' ? 'ge' : 'eq'
            if (rowMap.has(rn)) issue('error', 'DUPLICATE_ROW', lineNo, L(`الصف «${rn}» معرّف مرتين — النسخة الأولى تبقى صفًا فارغًا.`, `Row “${rn}” is declared twice — the first copy is left as an empty row.`))
            const idx = rowSense.length
            rowMap.set(rn, idx)
            rowNames.push(rn)
            rowSense.push(s)
            rowEntries.push(new Map())
            rowRhs.push(ratZero)
          } else {
            issue('error', 'BAD_ROW_TYPE', lineNo, L(`نوع صف غير معروف «${st}» — يُتجاهل.`, `Unknown row type “${st}” — ignored.`))
          }
        }
        break
      case 'COLUMNS':
        if (toks.length >= 3 && toks[1] === "'MARKER'") {
          if (toks[2] === "'INTORG'") inIntBlock = true
          else if (toks[2] === "'INTEND'") inIntBlock = false
        } else if (toks.length >= 3) {
          const vn = toks[0]
          let vj = varMap.get(vn)
          if (vj === undefined) {
            vj = varNames.length
            varMap.set(vn, vj)
            varNames.push(vn)
            obj.push(ratZero)
            lb.push(ratZero)
            ub.push(null)
            isInt.push(inIntBlock)
          }
          if (inIntBlock) isInt[vj] = true
          if (toks.length % 2 === 0) issue('warn', 'ODD_FIELDS', lineNo, L(`سطر COLUMNS فيه حقل زائد يُتجاهل: «${trimmed}»`, `COLUMNS line has a dangling field that is ignored: “${trimmed}”`))
          for (let p = 1; p + 1 < toks.length; p += 2) {
            const rn = toks[p]
            const rv = parseExactRat(toks[p + 1])
            if (rv === null) {
              issue('error', 'BAD_NUMBER', lineNo, L(`رقم غير مقروء «${toks[p + 1]}» في COLUMNS — Lean يُسقط المعامل بصمت.`, `Unreadable number “${toks[p + 1]}” in COLUMNS — Lean silently drops the coefficient.`))
              continue
            }
            if (rn === objRowName) obj[vj] = ratAdd(obj[vj], rv)
            else {
              const ri = rowMap.get(rn)
              if (ri !== undefined) {
                const mp = rowEntries[ri]
                mp.set(vj, ratAdd(mp.get(vj) ?? ratZero, rv))
              } else {
                issue('error', 'UNKNOWN_ROW', lineNo, L(`الصف «${rn}» غير معرّف في ROWS — Lean يتجاهل المعامل.`, `Row “${rn}” is not declared in ROWS — Lean ignores the coefficient.`))
              }
            }
          }
        }
        break
      case 'RHS':
        if (toks.length >= 3) {
          let startP: number
          let rvec: string
          if (toks.length % 2 === 0 && (rowMap.has(toks[0]) || toks[0] === objRowName)) {
            startP = 0
            rvec = ''
          } else {
            startP = 1
            rvec = toks[0]
          }
          if (rhsName.length === 0) rhsName = rvec
          if (rvec === rhsName || rvec.length === 0) {
            for (let p = startP; p + 1 < toks.length; p += 2) {
              const rn = toks[p]
              const ri = rowMap.get(rn)
              const rv = parseExactRat(toks[p + 1])
              if (ri !== undefined) {
                if (rv !== null) rowRhs[ri] = rv
                else issue('error', 'BAD_NUMBER', lineNo, L(`قيمة RHS غير مقروءة «${toks[p + 1]}» — Lean يتركها صفرًا.`, `Unreadable RHS value “${toks[p + 1]}” — Lean leaves it at zero.`))
              } else if (rn === objRowName) {
                issue('info', 'OBJ_CONSTANT', lineNo, L('ثابت في دالة الهدف (RHS على صف N) — يُتجاهل؛ لا يؤثر على الحل الأمثل.', 'Objective constant (RHS on the N row) — ignored; it does not change the optimal solution.'))
              } else {
                issue('error', 'UNKNOWN_ROW', lineNo, L(`RHS لصف غير معرّف «${rn}».`, `RHS for an undeclared row “${rn}”.`))
              }
            }
          } else {
            issue('warn', 'EXTRA_RHS_SET', lineNo, L(`متجه RHS إضافي «${rvec}» — يُتجاهل (يُستخدم الأول فقط).`, `Extra RHS vector “${rvec}” — ignored (only the first is used).`))
          }
        }
        break
      case 'RANGES':
        rangesLines++
        break
      case 'BOUNDS':
        if (toks.length >= 3) {
          const btype = toks[0]
          let bn: string
          let vn: string
          let valTok: string | null = null
          if (btype === 'FR' || btype === 'BV' || btype === 'MI' || btype === 'PL') {
            if (varMap.has(toks[1])) {
              bn = ''
              vn = toks[1]
            } else {
              bn = toks[1]
              vn = toks[2]
            }
          } else if (toks.length === 3) {
            bn = ''
            vn = toks[1]
            valTok = toks[2]
          } else {
            bn = toks[1]
            vn = toks[2]
            valTok = toks[3]
          }
          const valOpt = valTok === null ? null : parseExactRat(valTok)
          if (valTok !== null && valOpt === null && !isInfinityToken(valTok)) {
            issue('error', 'BAD_NUMBER', lineNo, L(`قيمة حد غير مقروءة «${valTok}» — Lean يحوّلها إلى ∞ (يُرخي القيد).`, `Unreadable bound value “${valTok}” — Lean turns it into ∞ (relaxing the bound).`))
          }
          if (bndName.length === 0 && bn.length > 0) bndName = bn
          if (bn === bndName || bn.length === 0) {
            const vj = varMap.get(vn)
            if (vj === undefined) {
              if (!unknownSection) issue('warn', 'UNKNOWN_VAR', lineNo, L(`حد لمتغير غير موجود «${vn}» — يُتجاهل.`, `Bound for an unknown variable “${vn}” — ignored.`))
              break
            }
            if (!KNOWN_BOUNDS.has(btype)) {
              if (!unknownSection) issue('error', 'UNSUPPORTED_BOUND', lineNo, L(`نوع الحد «${btype}» غير مدعوم (مثل SC شبه المستمر) — Lean يتجاهله بصمت.`, `Unsupported bound type “${btype}” (e.g. semi-continuous SC) — Lean silently ignores it.`))
              break
            }
            switch (btype) {
              case 'LO': lb[vj] = valOpt; break
              case 'UP':
                ub[vj] = valOpt
                if (valOpt && valOpt.num < 0n && lb[vj] && lb[vj]!.num === 0n)
                  issue('warn', 'NEG_UP', lineNo, L(`حد أعلى سالب لـ «${vn}» مع حد أدنى 0 — بعض المحركات تجعل الأدنى −∞ هنا، وLean لا.`, `Negative upper bound on “${vn}” with lower bound 0 — some solvers make the lower bound −∞ here; Lean does not.`))
                break
              case 'FX': lb[vj] = valOpt; ub[vj] = valOpt; break
              case 'FR': lb[vj] = null; ub[vj] = null; break
              case 'MI': lb[vj] = null; break
              case 'PL': ub[vj] = null; break
              case 'BV': isInt[vj] = true; lb[vj] = ratZero; ub[vj] = { num: 1n, den: 1n }; break
              case 'LI': isInt[vj] = true; lb[vj] = valOpt; break
              case 'UI': isInt[vj] = true; ub[vj] = valOpt; break
            }
          } else if (!unknownSection) {
            issue('warn', 'EXTRA_BOUND_SET', lineNo, L(`مجموعة حدود إضافية «${bn}» — تُتجاهل.`, `Extra bound set “${bn}” — ignored.`))
          }
        }
        break
      default:
        break
    }
  }

  if (rangesLines > 0) issue('error', 'RANGES_IGNORED', 0, L(`${rangesLines} سطر في RANGES أُسقطت — الصفوف ذات المدى تُدقَّق بدون حدّها الثاني.`, `${rangesLines} RANGES line(s) dropped — ranged rows are verified without their second side.`))

  const rowTerms: [number, Rat][][] = []
  let nnz = 0
  for (let i = 0; i < rowEntries.length; i++) {
    const lst: [number, Rat][] = []
    for (const [j, r] of rowEntries[i]) if (r.num !== 0n) lst.push([j, r])
    nnz += lst.length
    rowTerms.push(lst)
    if (lst.length === 0 && rowRhs[i].num !== 0n)
      issue('error', 'EMPTY_ROW_RHS', 0, L(`الصف «${rowNames[i]}» بلا معاملات لكن RHS = ${rowRhs[i].num}/${rowRhs[i].den} — مدقّق Lean لا يراجع RHS هذا الصف إطلاقًا.`, `Row “${rowNames[i]}” has no coefficients but RHS = ${rowRhs[i].num}/${rowRhs[i].den} — the Lean verifier never checks this row's RHS.`))
  }

  return { name, maximize, varNames, obj, lb, ub, isInt, rowNames, rowSense, rowTerms, rowRhs, objRowName, issues, nnz }
}
