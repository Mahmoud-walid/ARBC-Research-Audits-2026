/// <reference lib="webworker" />
import { verify, type VerifyMode, type VerifyReport } from '../core/verify'

declare const self: DedicatedWorkerGlobalScope

export type VerifyIn = { type: 'verify'; jobId: string; mps: string; proof: string; mode: VerifyMode }
export type VerifyOut =
  | { type: 'progress'; jobId: string; leaves: number }
  | { type: 'result'; jobId: string; report: VerifyReport }
  | { type: 'error'; jobId: string; message: string }

self.onmessage = (ev: MessageEvent<VerifyIn>) => {
  const { jobId, mps, proof, mode } = ev.data
  try {
    const report = verify(mps, proof, mode, (leaves) => self.postMessage({ type: 'progress', jobId, leaves } satisfies VerifyOut))
    self.postMessage({ type: 'result', jobId, report } satisfies VerifyOut)
  } catch (e) {
    self.postMessage({ type: 'error', jobId, message: e instanceof Error ? e.message : String(e) } satisfies VerifyOut)
  }
}
