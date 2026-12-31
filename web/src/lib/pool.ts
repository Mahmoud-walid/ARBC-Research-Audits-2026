// A small Web Worker pool. Each worker runs one job at a time; the pool size is the number of
// CPU cores the user selected. Cancelling a running job terminates its worker (the only way to
// stop a blocking WebAssembly call without SharedArrayBuffer) and starts a fresh one.

export class CancelledError extends Error {
  constructor() {
    super('cancelled')
  }
}

type AnyMsg = { type: string; jobId?: string }

interface Job<TOut extends AnyMsg> {
  id: string
  msg: unknown
  transfer: Transferable[]
  onMessage?: (m: TOut) => void
  resolve: (m: TOut) => void
  reject: (e: unknown) => void
  workerIndex?: number
  startedAt?: number
}

interface Slot {
  worker: Worker
  job?: string
  retire?: boolean
}

export interface JobHandle<TOut> {
  id: string
  promise: Promise<TOut>
  cancel: () => void
  /** Resolves with the slot index once the job starts running. */
  started: Promise<number>
}

let seq = 0
export const newJobId = () => `j${Date.now().toString(36)}${(seq++).toString(36)}`

export class WorkerPool<TOut extends AnyMsg> {
  private slots: Slot[] = []
  private queue: Job<TOut>[] = []
  private jobs = new Map<string, Job<TOut>>()
  private startWaiters = new Map<string, (i: number) => void>()
  private size: number
  private readonly factory: () => Worker
  private readonly isFinal: (m: TOut) => boolean
  listeners = new Set<() => void>()

  constructor(factory: () => Worker, size: number, isFinal: (m: TOut) => boolean) {
    this.factory = factory
    this.size = Math.max(1, size)
    this.isFinal = isFinal
  }

  get poolSize() {
    return this.size
  }
  get busy() {
    return this.slots.filter((s) => s.job).length
  }
  get queued() {
    return this.queue.length
  }

  private emit() {
    for (const l of this.listeners) l()
  }

  private spawn(): Slot {
    const slot: Slot = { worker: this.factory() }
    slot.worker.onmessage = (ev: MessageEvent<TOut>) => this.onWorkerMessage(slot, ev.data)
    slot.worker.onerror = (ev) => {
      const job = slot.job ? this.jobs.get(slot.job) : undefined
      if (job) this.finish(slot, job, undefined, new Error(ev.message || 'worker crashed'))
    }
    return slot
  }

  private onWorkerMessage(slot: Slot, m: TOut) {
    if (!m || !m.jobId || m.jobId !== slot.job) return
    const job = this.jobs.get(m.jobId)
    if (!job) return
    job.onMessage?.(m)
    if (this.isFinal(m)) {
      if (m.type === 'error') this.finish(slot, job, undefined, new Error((m as unknown as { message: string }).message))
      else this.finish(slot, job, m)
    }
  }

  private finish(slot: Slot, job: Job<TOut>, value?: TOut, error?: unknown) {
    this.jobs.delete(job.id)
    slot.job = undefined
    if (error !== undefined) job.reject(error)
    else job.resolve(value!)
    if (slot.retire || this.slots.indexOf(slot) >= this.size) {
      slot.worker.terminate()
      this.slots = this.slots.filter((s) => s !== slot)
    }
    this.pump()
  }

  private pump() {
    while (this.queue.length) {
      let slot = this.slots.find((s) => !s.job && !s.retire)
      if (!slot && this.slots.length < this.size) {
        slot = this.spawn()
        this.slots.push(slot)
      }
      if (!slot) break
      const job = this.queue.shift()!
      slot.job = job.id
      job.startedAt = performance.now()
      job.workerIndex = this.slots.indexOf(slot)
      this.startWaiters.get(job.id)?.(job.workerIndex)
      this.startWaiters.delete(job.id)
      slot.worker.postMessage(job.msg, job.transfer)
    }
    this.emit()
  }

  submit(msg: { jobId: string } & Record<string, unknown>, onMessage?: (m: TOut) => void, transfer: Transferable[] = []): JobHandle<TOut> {
    const id = msg.jobId
    let resolve!: (m: TOut) => void
    let reject!: (e: unknown) => void
    const promise = new Promise<TOut>((res, rej) => {
      resolve = res
      reject = rej
    })
    const started = new Promise<number>((res) => this.startWaiters.set(id, res))
    const job: Job<TOut> = { id, msg, transfer, onMessage, resolve, reject }
    this.jobs.set(id, job)
    this.queue.push(job)
    this.pump()
    return { id, promise, started, cancel: () => this.cancel(id) }
  }

  cancel(id: string) {
    const qi = this.queue.findIndex((j) => j.id === id)
    if (qi >= 0) {
      const [job] = this.queue.splice(qi, 1)
      this.jobs.delete(id)
      job.reject(new CancelledError())
      this.emit()
      return
    }
    const slot = this.slots.find((s) => s.job === id)
    const job = this.jobs.get(id)
    if (slot && job) {
      slot.worker.terminate()
      this.jobs.delete(id)
      const idx = this.slots.indexOf(slot)
      this.slots.splice(idx, 1)
      job.reject(new CancelledError())
      this.pump()
    }
  }

  cancelAll() {
    for (const j of [...this.queue]) this.cancel(j.id)
    for (const s of [...this.slots]) if (s.job) this.cancel(s.job)
  }

  setSize(n: number) {
    this.size = Math.max(1, n)
    // retire idle extras now; busy extras retire when their job ends
    this.slots = this.slots.filter((s, i) => {
      if (i >= this.size && !s.job) {
        s.worker.terminate()
        return false
      }
      if (i >= this.size) s.retire = true
      return true
    })
    this.pump()
  }

  /** Pre-start workers (e.g. so WebAssembly is compiled before the user presses "solve"). */
  warm(n = this.size) {
    while (this.slots.length < Math.min(n, this.size)) this.slots.push(this.spawn())
    this.emit()
  }

  dispose() {
    this.cancelAll()
    for (const s of this.slots) s.worker.terminate()
    this.slots = []
  }
}

export const canStopGracefully = () => typeof SharedArrayBuffer !== 'undefined' && globalThis.crossOriginIsolated === true
