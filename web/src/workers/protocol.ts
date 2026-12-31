// Messages exchanged between the UI and the solver / verifier / benchmark workers.

export type OptionValue = string | number | boolean

export interface ModelSource {
  format: 'mps' | 'lp'
  data: string | Uint8Array
  name: string
}

export interface SolveRequest {
  type: 'solve'
  jobId: string
  source: ModelSource
  options: Record<string, OptionValue>
  /** Int32Array view index 0 = 1 asks the solve to stop gracefully (needs crossOriginIsolated). */
  stopFlag?: SharedArrayBuffer
  /** Return full primal/dual vectors and names (false for batch runs). */
  detail: boolean
}

export interface ProgressPoint {
  t: number
  primal?: number
  dual?: number
  gap?: number
  nodes?: number
  iters?: number
  phase: 'mip' | 'simplex' | 'ipm'
}

export interface SolveResult {
  status: string
  statusCode: number
  objective: number | null
  runtimeMs: number
  wallMs: number
  isMip: boolean
  sense: 'min' | 'max'
  dims: { cols: number; rows: number; nnz: number; ints: number }
  info: Record<string, number | string>
  progress: ProgressPoint[]
  incumbents: { t: number; obj: number }[]
  cols?: {
    names: string[]
    value: Float64Array
    dual: Float64Array
    lower: Float64Array
    upper: Float64Array
    cost: Float64Array
    integrality: Int32Array
  }
  rows?: {
    names: string[]
    value: Float64Array
    dual: Float64Array
    lower: Float64Array
    upper: Float64Array
  }
  solutionText?: string
}

export type SolverOut =
  | { type: 'ready'; version: string }
  | { type: 'log'; jobId: string; lines: string[] }
  | { type: 'progress'; jobId: string; point: ProgressPoint }
  | { type: 'incumbent'; jobId: string; t: number; obj: number }
  | { type: 'result'; jobId: string; result: SolveResult }
  | { type: 'error'; jobId: string; message: string }
  | { type: 'options'; options: OptionDescriptor[] }

export interface OptionDescriptor {
  name: string
  type: string
  default: OptionValue
  minimum?: number
  maximum?: number
}

export type SolverIn = SolveRequest | { type: 'describe' }
