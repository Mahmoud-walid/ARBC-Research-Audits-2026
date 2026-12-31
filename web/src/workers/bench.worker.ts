/// <reference lib="webworker" />
// CPU micro-benchmark: a fixed-size floating-point + integer kernel run for a fixed wall time.
// Running it on 1..N workers at once shows how throughput scales with the cores in use.

declare const self: DedicatedWorkerGlobalScope

export type BenchIn = { type: 'bench'; jobId: string; durationMs: number }
export type BenchOut = { type: 'result'; jobId: string; ops: number; ms: number }

function kernel(): number {
  // ~1e5 dependent float ops + a small integer hash; returns a value so it cannot be optimised away.
  let x = 1.000001
  let h = 2166136261
  for (let i = 0; i < 50_000; i++) {
    x = x * 1.0000001 + 1e-9
    x = x > 2 ? x - 1 : x
    h = Math.imul(h ^ i, 16777619)
  }
  return x + (h & 1)
}

self.onmessage = (ev: MessageEvent<BenchIn>) => {
  const { jobId, durationMs } = ev.data
  const t0 = performance.now()
  let ops = 0
  let sink = 0
  while (performance.now() - t0 < durationMs) {
    sink += kernel()
    ops++
  }
  const ms = performance.now() - t0
  self.postMessage({ type: 'result', jobId, ops: ops + (sink < 0 ? 1 : 0), ms } satisfies BenchOut)
}
