import { newJobId } from './pool'
import { verifyPool } from './pools'
import { fetchText, type LibraryModel } from './library'
import type { VerifyMode, VerifyReport } from '../core/verify'

export function runVerify(mps: string, proof: string, mode: VerifyMode, onLeaves?: (n: number) => void) {
  const jobId = newJobId()
  const handle = verifyPool.submit({ type: 'verify', jobId, mps, proof, mode }, (m) => {
    if (m.type === 'progress') onLeaves?.(m.leaves)
  })
  return {
    handle,
    report: handle.promise.then((m) => {
      if (m.type !== 'result') throw new Error('unexpected reply')
      return m.report as VerifyReport
    }),
  }
}

export async function loadPair(m: LibraryModel): Promise<{ mps: string; proof: string }> {
  if (!m.proof) throw new Error('no certificate for this model · لا توجد شهادة لهذا النموذج')
  const [mps, proof] = await Promise.all([fetchText(m.mps), fetchText(m.proof, !!m.proofGz)])
  return { mps, proof }
}
