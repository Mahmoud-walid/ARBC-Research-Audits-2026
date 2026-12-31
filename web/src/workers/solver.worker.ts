/// <reference lib="webworker" />
// One HiGHS (WebAssembly) instance per worker. A worker solves one model at a time;
// parallelism comes from running several workers (one per selected CPU core).

import loadHighs from 'highs'
import wasmUrl from 'highs/runtime?url'
import type { OptionDescriptor, ProgressPoint, SolveRequest, SolveResult, SolverIn, SolverOut } from './protocol'

declare const self: DedicatedWorkerGlobalScope
const post = (m: SolverOut, transfer: Transferable[] = []) => self.postMessage(m, transfer)

const highsPromise = loadHighs({ locateFile: () => wasmUrl })
highsPromise.then((h) => post({ type: 'ready', version: h.version.string }))

const STATUS_AR: Record<number, string> = {
  0: 'لم يُحدَّد',
  1: 'خطأ في التحميل',
  2: 'خطأ في النموذج',
  3: 'خطأ في Presolve',
  4: 'خطأ في الحل',
  5: 'خطأ في Postsolve',
  6: 'نموذج فارغ',
  7: 'Optimal',
  8: 'Infeasible',
  9: 'Unbounded or infeasible',
  10: 'Unbounded',
  11: 'Objective bound',
  12: 'Objective target',
  13: 'Time limit',
  14: 'Iteration limit',
  15: 'Unknown',
  16: 'Solution limit',
  17: 'Interrupted',
  18: 'Memory limit',
  19: 'HiGHS interrupt',
}

const INFO_KEYS = [
  'objective_function_value', 'mip_dual_bound', 'mip_gap', 'mip_node_count', 'simplex_iteration_count',
  'ipm_iteration_count', 'crossover_iteration_count', 'pdlp_iteration_count', 'qp_iteration_count',
  'primal_solution_status', 'dual_solution_status', 'basis_validity', 'max_primal_infeasibility',
  'sum_primal_infeasibilities', 'num_primal_infeasibilities', 'max_dual_infeasibility',
  'sum_dual_infeasibilities', 'num_dual_infeasibilities', 'max_integrality_violation',
]

async function describe() {
  const highs = await highsPromise
  const m = highs.createModel()
  try {
    const options: OptionDescriptor[] = m.options.names().map((name) => {
      const d = m.options.describe(name) as unknown as OptionDescriptor & { current: unknown }
      return { name, type: d.type, default: d.default, minimum: d.minimum, maximum: d.maximum }
    })
    post({ type: 'options', options })
  } finally {
    m.dispose()
  }
}

async function solve(req: SolveRequest) {
  const highs = await highsPromise
  const { jobId } = req
  const cb = highs.constants.callbackType
  const stop = req.stopFlag ? new Int32Array(req.stopFlag) : null
  const t0 = performance.now()
  const progress: ProgressPoint[] = []
  const incumbents: { t: number; obj: number }[] = []
  let logBuf: string[] = []
  let lastFlush = 0
  let lastProg = 0
  const flushLogs = (force = false) => {
    const now = performance.now()
    if (logBuf.length && (force || now - lastFlush > 120)) {
      post({ type: 'log', jobId, lines: logBuf })
      logBuf = []
      lastFlush = now
    }
  }
  const pushProgress = (pt: ProgressPoint, force = false) => {
    const now = performance.now()
    if (!force && now - lastProg < 150) return
    lastProg = now
    progress.push(pt)
    if (progress.length > 4000) progress.splice(0, progress.length - 4000)
    post({ type: 'progress', jobId, point: pt })
  }
  const shouldStop = () => !!stop && Atomics.load(stop, 0) === 1
  const secs = () => (performance.now() - t0) / 1000

  const model = highs.createModel()
  try {
    model.options.set({ output_flag: true, log_to_console: false })
    if (Object.keys(req.options).length) model.options.set(req.options)
    const data = req.source.format === 'mps' && typeof req.source.data === 'string' ? new TextEncoder().encode(req.source.data) : req.source.data
    model.readModel({ format: req.source.format, data } as never)
    const dims = model.getDimensions()
    const lp = model.getLp()
    const ints = lp.integrality ? lp.integrality.reduce((s, v) => s + (v === 1 || v === 3 || v === 4 ? 1 : 0), 0) : 0
    const isMip = ints > 0

    model.run({
      [cb.logging](e) {
        const lines = e.message.replace(/\n$/, '').split('\n')
        for (const l of lines) logBuf.push(l)
        flushLogs()
      },
      [cb.simplexInterrupt](e) {
        if (shouldStop()) e.interrupt()
        pushProgress({ t: secs(), phase: 'simplex', iters: e.data.simplex_iteration_count })
      },
      [cb.ipmInterrupt](e) {
        if (shouldStop()) e.interrupt()
        pushProgress({ t: secs(), phase: 'ipm', iters: e.data.ipm_iteration_count })
      },
      [cb.mipInterrupt](e) {
        if (shouldStop()) e.interrupt()
        const d = e.data
        pushProgress({
          t: d.running_time ?? secs(),
          phase: 'mip',
          primal: Number.isFinite(d.mip_primal_bound) ? d.mip_primal_bound : undefined,
          dual: Number.isFinite(d.mip_dual_bound) ? d.mip_dual_bound : undefined,
          gap: Number.isFinite(d.mip_gap) ? d.mip_gap : undefined,
          nodes: d.mip_node_count !== undefined ? Number(d.mip_node_count) : undefined,
          iters: d.mip_total_lp_iterations !== undefined ? Number(d.mip_total_lp_iterations) : undefined,
        })
      },
      [cb.mipImprovingSolution](e) {
        const obj = e.data.objective_function_value
        if (obj !== undefined && Number.isFinite(obj)) {
          const t = e.data.running_time ?? secs()
          incumbents.push({ t, obj })
          post({ type: 'incumbent', jobId, t, obj })
        }
      },
    })
    flushLogs(true)
    const wallMs = performance.now() - t0
    const code = model.getModelStatus() as number
    const info: Record<string, number | string> = {}
    for (const k of INFO_KEYS) {
      try {
        const v = model.info.get(k)
        info[k] = typeof v === 'bigint' ? Number(v) : v
      } catch {
        /* not available for this model type */
      }
    }
    const primalOk = info.primal_solution_status === 2
    const objective = primalOk ? model.getObjectiveValue() : null
    const last = progress[progress.length - 1]
    if (isMip && (!last || last.t < secs() - 0.05))
      progress.push({ t: secs(), phase: 'mip', primal: objective ?? undefined, dual: info.mip_dual_bound as number, gap: info.mip_gap as number, nodes: info.mip_node_count as number })
    const result: SolveResult = {
      status: STATUS_AR[code] ?? String(code),
      statusCode: code,
      objective,
      runtimeMs: model.getRunTime() * 1000,
      wallMs,
      isMip,
      sense: (lp.sense as number) === -1 ? 'max' : 'min',
      dims: { cols: dims.numCols, rows: dims.numRows, nnz: dims.numNonzeros, ints },
      info,
      progress,
      incumbents,
    }
    const transfer: Transferable[] = []
    if (req.detail) {
      const sol = model.getSolution()
      const colNames: string[] = new Array(dims.numCols)
      for (let j = 0; j < dims.numCols; j++) colNames[j] = model.getColName(j)
      const rowNames: string[] = new Array(dims.numRows)
      for (let i = 0; i < dims.numRows; i++) rowNames[i] = model.getRowName(i)
      result.cols = {
        names: colNames,
        value: new Float64Array(sol.colValue),
        dual: new Float64Array(sol.colDual),
        lower: new Float64Array(lp.colLower),
        upper: new Float64Array(lp.colUpper),
        cost: new Float64Array(lp.colCost),
        integrality: new Int32Array(lp.integrality ?? new Int32Array(dims.numCols)),
      }
      result.rows = {
        names: rowNames,
        value: new Float64Array(sol.rowValue),
        dual: new Float64Array(sol.rowDual),
        lower: new Float64Array(lp.rowLower),
        upper: new Float64Array(lp.rowUpper),
      }
      try {
        result.solutionText = model.exportSolution(true)
      } catch {
        /* optional */
      }
      for (const a of [...Object.values(result.cols), ...Object.values(result.rows)])
        if (ArrayBuffer.isView(a)) transfer.push(a.buffer)
    }
    post({ type: 'result', jobId, result }, transfer)
  } catch (err) {
    flushLogs(true)
    post({ type: 'error', jobId, message: err instanceof Error ? err.message : String(err) })
  } finally {
    model.dispose()
  }
}

self.onmessage = (ev: MessageEvent<SolverIn>) => {
  const m = ev.data
  if (m.type === 'describe') void describe()
  else if (m.type === 'solve') void solve(m)
}
