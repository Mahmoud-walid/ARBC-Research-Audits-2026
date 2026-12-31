// Shared worker pools, sized by the "cores" setting.

import { useEffect, useState } from 'react'
import { WorkerPool } from './pool'
import { getSettings, useSettings } from './store'
import type { SolverOut } from '../workers/protocol'
import type { VerifyOut } from '../workers/verify.worker'
import type { BenchOut } from '../workers/bench.worker'

const isFinal = (m: { type: string }) => m.type === 'result' || m.type === 'error'

export const solverPool = new WorkerPool<SolverOut>(
  () => new Worker(new URL('../workers/solver.worker.ts', import.meta.url), { type: 'module', name: 'highs-solver' }),
  getSettings().cores,
  isFinal,
)

export const verifyPool = new WorkerPool<VerifyOut>(
  () => new Worker(new URL('../workers/verify.worker.ts', import.meta.url), { type: 'module', name: 'arbc-verifier' }),
  getSettings().cores,
  isFinal,
)

export function makeBenchWorker() {
  return new Worker(new URL('../workers/bench.worker.ts', import.meta.url), { type: 'module', name: 'bench' })
}
export type { BenchOut }

/** Keeps pool sizes in sync with the selected core count. */
export function usePoolSizing() {
  const { cores } = useSettings()
  useEffect(() => {
    solverPool.setSize(cores)
    verifyPool.setSize(cores)
  }, [cores])
}

/** Live pool occupancy (for the header indicator). */
export function usePoolActivity() {
  const [, force] = useState(0)
  useEffect(() => {
    const f = () => force((x) => x + 1)
    solverPool.listeners.add(f)
    verifyPool.listeners.add(f)
    return () => {
      solverPool.listeners.delete(f)
      verifyPool.listeners.delete(f)
    }
  }, [])
  return {
    solverBusy: solverPool.busy,
    solverQueued: solverPool.queued,
    verifyBusy: verifyPool.busy,
    verifyQueued: verifyPool.queued,
  }
}
