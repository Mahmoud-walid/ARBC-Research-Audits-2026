// High-level solve helpers on top of the solver pool: single runs, strategy races, batches.

import { canStopGracefully, newJobId, type JobHandle } from './pool'
import { solverPool } from './pools'
import { fetchText, type LibraryModel } from './library'
import { L } from './i18n'
import type { PickedModel } from '../components/ModelPicker'
import type { ModelSource, OptionValue, ProgressPoint, SolveResult, SolverOut } from '../workers/protocol'

export interface OptionMeta {
  name: string
  label: L
  hint?: L
  kind: 'number' | 'select' | 'bool'
  choices?: { value: string | number; label: L }[]
  step?: number
  min?: number
}

const AUTO = L('تلقائي', 'Automatic')

/** The options most people want, with labels. Everything else lives in "all options". */
export const KEY_OPTIONS: OptionMeta[] = [
  { name: 'time_limit', label: L('حد الوقت (ثانية)', 'Time limit (s)'), kind: 'number', min: 0, step: 1, hint: L('فارغ = بلا حد', 'Empty = no limit') },
  { name: 'mip_rel_gap', label: L('فجوة MIP النسبية', 'MIP relative gap'), kind: 'number', min: 0, step: 0.0001, hint: L('افتراضي HiGHS = 0.0001 (0.01%). ضع 0 للأمثل المطلق', 'HiGHS default = 0.0001 (0.01%). Use 0 for a proven optimum') },
  { name: 'mip_abs_gap', label: L('فجوة MIP المطلقة', 'MIP absolute gap'), kind: 'number', min: 0, step: 0.000001 },
  {
    name: 'presolve',
    label: L('Presolve (تبسيط مسبق)', 'Presolve'),
    kind: 'select',
    choices: [
      { value: 'choose', label: AUTO },
      { value: 'on', label: L('مُفعّل', 'On') },
      { value: 'off', label: L('مُعطّل', 'Off') },
    ],
  },
  {
    name: 'solver',
    label: L('خوارزمية LP', 'LP algorithm'),
    kind: 'select',
    hint: L('لنماذج MIP اتركه تلقائيًا — اختيار simplex/ipm هنا يحل الاسترخاء الخطي فقط', 'Leave on automatic for MIPs — simplex/ipm here solves only the LP relaxation'),
    choices: [
      { value: 'choose', label: AUTO },
      { value: 'simplex', label: L('Simplex', 'Simplex') },
      { value: 'ipm', label: L('Interior point (IPX)', 'Interior point (IPX)') },
      { value: 'pdlp', label: L('PDLP (تقريبي)', 'PDLP (approximate)') },
    ],
  },
  {
    name: 'simplex_strategy',
    label: L('إستراتيجية Simplex', 'Simplex strategy'),
    kind: 'select',
    choices: [
      { value: 0, label: AUTO },
      { value: 1, label: L('Dual (تسلسلي)', 'Dual (serial)') },
      { value: 2, label: L('Dual PAMI', 'Dual PAMI') },
      { value: 3, label: L('Dual SIP', 'Dual SIP') },
      { value: 4, label: L('Primal', 'Primal') },
    ],
  },
  { name: 'random_seed', label: L('البذرة العشوائية', 'Random seed'), kind: 'number', min: 0, step: 1 },
  { name: 'mip_heuristic_effort', label: L('جهد الاستدلال في MIP', 'MIP heuristic effort'), kind: 'number', min: 0, step: 0.01, hint: L('افتراضي 0.05', 'Default 0.05') },
  { name: 'mip_max_nodes', label: L('أقصى عدد عقد MIP', 'MIP node limit'), kind: 'number', min: 0, step: 1 },
  { name: 'mip_feasibility_tolerance', label: L('سماحية جدوى MIP', 'MIP feasibility tolerance'), kind: 'number', min: 0, step: 1e-7 },
  { name: 'primal_feasibility_tolerance', label: L('سماحية الجدوى الأولية', 'Primal feasibility tolerance'), kind: 'number', min: 0, step: 1e-8 },
  { name: 'dual_feasibility_tolerance', label: L('سماحية الجدوى الثنائية', 'Dual feasibility tolerance'), kind: 'number', min: 0, step: 1e-8 },
  { name: 'mip_detect_symmetry', label: L('كشف التماثل في MIP', 'MIP symmetry detection'), kind: 'bool' },
  { name: 'run_crossover', label: L('Crossover بعد IPM', 'Crossover after IPM'), kind: 'select', choices: [{ value: 'on', label: L('on', 'on') }, { value: 'choose', label: L('choose', 'choose') }, { value: 'off', label: L('off', 'off') }] },
]

export interface Strategy {
  label: L
  description: string
  options: Record<string, OptionValue>
}

/** Diverse configurations for a parallel "portfolio" race: one per core, first to finish wins. */
export function portfolioStrategies(n: number, isMip: boolean): Strategy[] {
  const mip: Strategy[] = [
    { label: L('افتراضي', 'Default'), description: 'HiGHS defaults', options: {} },
    { label: L('بذرة 1', 'Seed 1'), description: 'random_seed = 1', options: { random_seed: 1 } },
    { label: L('استدلال قوي', 'Heavy heuristics'), description: 'mip_heuristic_effort = 0.3', options: { mip_heuristic_effort: 0.3, random_seed: 2 } },
    { label: L('بدون Presolve', 'No presolve'), description: 'presolve = off', options: { presolve: 'off' } },
    { label: L('بدون تماثل', 'No symmetry'), description: 'mip_detect_symmetry = false', options: { mip_detect_symmetry: false, random_seed: 3 } },
    { label: L('استدلال خفيف', 'Light heuristics'), description: 'mip_heuristic_effort = 0.01', options: { mip_heuristic_effort: 0.01, random_seed: 4 } },
    { label: L('Primal simplex', 'Primal simplex'), description: 'simplex_strategy = 4 (B&B LPs)', options: { simplex_strategy: 4, random_seed: 5 } },
    { label: L('استدلال متوسط', 'Medium heuristics'), description: 'mip_heuristic_effort = 0.15', options: { mip_heuristic_effort: 0.15, random_seed: 6 } },
  ]
  const lp: Strategy[] = [
    { label: L('Dual simplex', 'Dual simplex'), description: 'solver = simplex, strategy 1', options: { solver: 'simplex', simplex_strategy: 1 } },
    { label: L('Primal simplex', 'Primal simplex'), description: 'solver = simplex, strategy 4', options: { solver: 'simplex', simplex_strategy: 4 } },
    { label: L('Interior point', 'Interior point'), description: 'solver = ipm + crossover', options: { solver: 'ipm' } },
    { label: AUTO, description: 'solver = choose', options: {} },
    { label: L('Dual بدون Presolve', 'Dual, no presolve'), description: 'simplex, presolve off', options: { solver: 'simplex', presolve: 'off' } },
    { label: L('Dual PAMI', 'Dual PAMI'), description: 'simplex_strategy = 2', options: { solver: 'simplex', simplex_strategy: 2 } },
    { label: L('IPM بدون Presolve', 'IPM, no presolve'), description: 'ipm, presolve off', options: { solver: 'ipm', presolve: 'off' } },
    { label: L('PDLP', 'PDLP'), description: 'first-order method (lower accuracy)', options: { solver: 'pdlp' } },
  ]
  const base = isMip ? mip : lp
  return Array.from({ length: n }, (_, i) =>
    i < base.length ? base[i] : { label: L(`بذرة ${i}`, `Seed ${i}`), description: `${base[i % base.length].description} + random_seed = ${i * 7919}`, options: { ...base[i % base.length].options, random_seed: i * 7919 } },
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
