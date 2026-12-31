import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { verify } from './verify'
import { parseExactRat } from './rational'

const root = resolve(import.meta.dirname, '../../..')
const lab = resolve(import.meta.dirname, '../../public/attack-lab')
const read = (p: string) => readFileSync(p, 'utf8')

describe('parseExactRat (port of Lean parseExactRat?)', () => {
  it('parses decimals and scientific notation exactly', () => {
    expect(parseExactRat('-12.345')).toEqual({ num: -2469n, den: 200n })
    expect(parseExactRat('1.5e-3')).toEqual({ num: 3n, den: 2000n })
    expect(parseExactRat('1E+5')).toEqual({ num: 100000n, den: 1n })
    expect(parseExactRat('.5')).toEqual({ num: 1n, den: 2n })
    expect(parseExactRat('inf')).toBeNull()
    expect(parseExactRat('1e999999999')).toBeNull()
  })
})

describe('repository certificates', () => {
  const cases = [
    '05_Climate_Microgrid_Carbon_Newcastle_2025/mps_and_proofs/suite1_weekly/W01',
    '05_Climate_Microgrid_Carbon_Newcastle_2025/mps_and_proofs/suite3_discrete14/Disc_D000',
    '01_Egypt_Steel_SupplyChain_CairoUniv_2026/mps_and_proofs/S2_Tardiness_Min',
  ]
  for (const c of cases) {
    it(`accepts ${c.split('/').pop()} in both modes`, () => {
      const mps = read(`${root}/${c}.mps`)
      const proof = read(`${root}/${c}.arbcproof`)
      expect(verify(mps, proof, 'classic').accepted).toBe(true)
      expect(verify(mps, proof, 'strict').accepted).toBe(true)
    })
  }

  it('rejects a tampered dual multiplier', () => {
    const base = `${root}/05_Climate_Microgrid_Carbon_Newcastle_2025/mps_and_proofs/suite1_weekly/W01`
    const proof = read(`${base}.arbcproof`).replace(/^(D \d+ \d+ )(-?\d+)/m, (_m, a: string, y: string) => a + String(BigInt(y) * 2n + 7n))
    expect(verify(read(`${base}.mps`), proof, 'classic').accepted).toBe(false)
  })

  it('rejects a certificate whose RHS differs from the MPS', () => {
    const base = `${root}/02_Egypt_Water_CropMix_AlexUniv_2026`
    const r = verify(read(`${base}/data/arbc_reproduce_paper_m1.mps`), read(`${base}/lean4_proof/egypt_water_2026.arbcproof`), 'classic')
    expect(r.accepted).toBe(false)
    expect(r.rejectStage).toBe('MODEL_MISMATCH_WITH_MPS')
  })
})

describe('attack lab: accepted by classic (= Lean arbc_verify), rejected by strict', () => {
  for (const id of ['e1', 'e2', 'e3', 'e4', 'e5', 'e6']) {
    it(id, () => {
      const mps = read(`${lab}/${id}.mps`)
      const proof = read(`${lab}/${id}.arbcproof`)
      expect(verify(mps, proof, 'classic').verdict).toBe('EXACT_GLOBAL_OPTIMUM')
      expect(verify(mps, proof, 'strict').accepted).toBe(false)
    })
  }
})
