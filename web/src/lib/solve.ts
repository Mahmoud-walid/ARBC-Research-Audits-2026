// High-level solve helpers on top of the solver pool: single runs, strategy races, batches.

import { canStopGracefully, newJobId, type JobHandle } from './pool'
import { solverPool } from './pools'
import { fetchText, type LibraryModel } from './library'
import type { PickedModel } from '../components/ModelPicker'
import type { ModelSource, OptionValue, ProgressPoint, SolveResult, SolverOut } from '../workers/protocol'

export interface OptionMeta {
  name: string
  label: string
  hint?: string
  kind: 'number' | 'select' | 'bool'
  choices?: { value: string | number; label: string }[]
  step?: number
  min?: number
}

/** The options most people want, with Arabic labels. Everything else lives in "all options". */
export const KEY_OPTIONS: OptionMeta[] = [
  { name: 'time_limit', label: 'حد الوقت (ثانية)', kind: 'number', min: 0, step: 1, hint: 'فارغ = بلا حد' },
  { name: 'mip_rel_gap', label: 'فجوة MIP النسبية', kind: 'number', min: 0, step: 0.0001, hint: 'افتراضي HiGHS = 0.0001 (0.01%). ضع 0 للأمثل المطلق' },
  { name: 'mip_abs_gap', label: 'فجوة MIP المطلقة', kind: 'number', min: 0, step: 0.000001 },
  {
    name: 'presolve',
    label: 'Presolve (تبسيط مسبق)',
    kind: 'select',
    choices: [
      { value: 'choose', label: 'تلقائي' },
      { value: 'on', label: 'مُفعّل' },
      { value: 'off', label: 'مُعطّل' },
    ],
  },
  {
    name: 'solver',
    label: 'خوارزمية LP',
    kind: 'select',
    hint: 'لنماذج MIP اتركه تلقائيًا — اختيار simplex/ipm هنا يحل الاسترخاء الخطي فقط',
    choices: [
      { value: 'choose', label: 'تلقائي' },
      { value: 'simplex', label: 'Simplex' },
      { value: 'ipm', label: 'Interior point (IPX)' },
      { value: 'pdlp', label: 'PDLP (تقريبي)' },
    ],
  },
  {
    name: 'simplex_strategy',
    label: 'إستراتيجية Simplex',
    kind: 'select',
    choices: [
      { value: 0, label: 'تلقائي' },
      { value: 1, label: 'Dual (تسلسلي)' },
      { value: 2, label: 'Dual PAMI' },
      { value: 3, label: 'Dual SIP' },
      { value: 4, label: 'Primal' },
    ],
  },
  { name: 'random_seed', label: 'البذرة العشوائية', kind: 'number', min: 0, step: 1 },
  { name: 'mip_heuristic_effort', label: 'جهد الاستدلال في MIP', kind: 'number', min: 0, step: 0.01, hint: 'افتراضي 0.05' },
  { name: 'mip_max_nodes', label: 'أقصى عدد عقد MIP', kind: 'number', min: 0, step: 1 },
  { name: 'mip_feasibility_tolerance', label: 'سماحية جدوى MIP', kind: 'number', min: 0, step: 1e-7 },
  { name: 'primal_feasibility_tolerance', label: 'سماحية الجدوى الأولية', kind: 'number', min: 0, step: 1e-8 },
  { name: 'dual_feasibility_tolerance', label: 'سماحية الجدوى الثنائية', kind: 'number', min: 0, step: 1e-8 },
  { name: 'mip_detect_symmetry', label: 'كشف التماثل في MIP', kind: 'bool' },
  { name: 'run_crossover', label: 'Crossover بعد IPM', kind: 'select', choices: [{ value: 'on', label: 'on' }, { value: 'choose', label: 'choose' }, { value: 'off', label: 'off' }] },
]

export interface Strategy {
  label: string
  description: string
  options: Record<string, OptionValue>
}

/** Diverse configurations for a parallel "portfolio" race: one per core, first to finish wins. */
export function portfolioStrategies(n: number, isMip: boolean): Strategy[] {
  const mip: Strategy[] = [
    { label: 'افتراضي', description: 'إعدادات HiGHS الافتراضية', options: {} },
    { label: 'بذرة 1', description: 'random_seed = 1', options: { random_seed: 1 } },
    { label: 'استدلال قوي', description: 'mip_heuristic_effort = 0.3', options: { mip_heuristic_effort: 0.3, random_seed: 2 } },
    { label: 'بدون Presolve', description: 'presolve = off', options: { presolve: 'off' } },
    { label: 'بدون تماثل', description: 'mip_detect_symmetry = false', options: { mip_detect_symmetry: false, random_seed: 3 } },
    { label: 'استدلال خفيف', description: 'mip_heuristic_effort = 0.01', options: { mip_heuristic_effort: 0.01, random_seed: 4 } },
    { label: 'Primal simplex', description: 'simplex_strategy = 4 داخل الـ B&B', options: { simplex_strategy: 4, random_seed: 5 } },
    { label: 'استدلال متوسط', description: 'mip_heuristic_effort = 0.15', options: { mip_heuristic_effort: 0.15, random_seed: 6 } },
  ]
  const lp: Strategy[] = [
    { label: 'Dual simplex', description: 'solver = simplex, strategy 1', options: { solver: 'simplex', simplex_strategy: 1 } },
    { label: 'Primal simplex', description: 'solver = simplex, strategy 4', options: { solver: 'simplex', simplex_strategy: 4 } },
    { label: 'Interior point', description: 'solver = ipm + crossover', options: { solver: 'ipm' } },
    { label: 'تلقائي', description: 'solver = choose', options: {} },
    { label: 'Dual بدون Presolve', description: 'simplex, presolve off', options: { solver: 'simplex', presolve: 'off' } },
    { label: 'Dual PAMI', description: 'simplex_strategy = 2', options: { solver: 'simplex', simplex_strategy: 2 } },
    { label: 'IPM بدون Presolve', description: 'ipm, presolve off', options: { solver: 'ipm', presolve: 'off' } },
    { label: 'PDLP', description: 'طريقة من الدرجة الأولى (دقة أقل)', options: { solver: 'pdlp' } },
  ]
  const base = isMip ? mip : lp
  return Array.from({ length: n }, (_, i) =>
    i < base.length ? base[i] : { label: `بذرة ${i}`, description: `${base[i % base.length].description} + random_seed = ${i * 7919}`, options: { ...base[i % base.length].options, random_seed: i * 7919 } },
  )
}

export async function sourceOf(p: PickedModel): Promise<ModelSource> {
  if (p.kind === 'text') return { format: p.format, data: p.text, name: p.name }
  return { format: 'mps', data: await fetchText(p.model.mps), name: p.model.name }
}

export async function libSource(m: LibraryModel): Promise<ModelSource> {
  return { format: 'mps', data: await fetchText(m.mps), name: m.name }
}

export interface LiveRun {
  jobId: string
  handle: JobHandle<SolverOut>
  /** Ask for a graceful stop (keeps the best solution) when possible, otherwise terminate. */
  stop: () => void
  graceful: boolean
}

export interface RunHandlers {
  onLog?: (lines: string[]) => void
  onProgress?: (p: ProgressPoint) => void
  onIncumbent?: (t: number, obj: number) => void
}

export function startSolve(source: ModelSource, options: Record<string, OptionValue>, handlers: RunHandlers, detail = true): LiveRun {
  const jobId = newJobId()
  const graceful = canStopGracefully()
  const flag = graceful ? new SharedArrayBuffer(4) : undefined
  const handle = solverPool.submit({ type: 'solve', jobId, source, options, stopFlag: flag, detail }, (m) => {
    if (m.type === 'log') handlers.onLog?.(m.lines)
    else if (m.type === 'progress') handlers.onProgress?.(m.point)
    else if (m.type === 'incumbent') handlers.onIncumbent?.(m.t, m.obj)
  })
  return {
    jobId,
    handle,
    graceful,
    stop: () => {
      if (flag) Atomics.store(new Int32Array(flag), 0, 1)
      else handle.cancel()
    },
  }
}

export async function resultOf(run: LiveRun): Promise<SolveResult> {
  const m = await run.handle.promise
  if (m.type !== 'result') throw new Error('unexpected worker reply')
  return m.result
}

export const TERMINAL_OK = new Set([7, 8, 9, 10]) // optimal / infeasible / unbounded: a definitive answer

export function cleanOptions(o: Record<string, OptionValue | '' | undefined>): Record<string, OptionValue> {
  const out: Record<string, OptionValue> = {}
  for (const [k, v] of Object.entries(o)) if (v !== '' && v !== undefined && !(typeof v === 'number' && Number.isNaN(v))) out[k] = v
  return out
}

export function compareToPublished(objective: number | null, published?: number) {
  if (objective === null || published === undefined) return null
  const diff = objective - published
  const rel = Math.abs(diff) / Math.max(1, Math.abs(published))
  return { diff, rel, match: rel <= 1e-6 }
}
