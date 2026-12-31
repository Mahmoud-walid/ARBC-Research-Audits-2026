// Parity check: run the TypeScript verifier on every certificate in the repository
// (and the attack-lab cases) in both modes. Usage: npx tsx scripts/verify-corpus.ts
import fs from 'node:fs'
import path from 'node:path'
import { unzipSync, strFromU8 } from 'fflate'
import { verify } from '../src/core/verify'

const root = path.resolve(import.meta.dirname, '../..')
const pairs: [string, string, string][] = []
const walk = (d: string) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name)
    if (e.isDirectory()) { if (!['node_modules', '.git', 'web', '.lake'].includes(e.name)) walk(p) }
    else if (e.name.endsWith('.arbcproof')) {
      const mps = p.replace(/\.arbcproof$/, '.mps')
      if (fs.existsSync(mps)) pairs.push([path.relative(root, p), fs.readFileSync(mps, 'utf8'), fs.readFileSync(p, 'utf8')])
    }
  }
}
walk(root)
const water = '02_Egypt_Water_CropMix_AlexUniv_2026'
pairs.push([`${water}/egypt_water_2026`, fs.readFileSync(`${root}/${water}/data/arbc_strict_water_max_return.mps`, 'utf8'), fs.readFileSync(`${root}/${water}/lean4_proof/egypt_water_2026.arbcproof`, 'utf8')])
pairs.push([`${water}/egypt_water_pareto`, fs.readFileSync(`${root}/${water}/data/arbc_pareto_save200m3_max_return.mps`, 'utf8'), fs.readFileSync(`${root}/${water}/lean4_proof/egypt_water_pareto.arbcproof`, 'utf8')])
const zip = unzipSync(fs.readFileSync(`${root}/05_Climate_Microgrid_Carbon_Newcastle_2025/mps_and_proofs/suite2_daily24h_366days_mps_and_proofs.zip`))
for (const name of Object.keys(zip).filter((n) => n.endsWith('.arbcproof')).sort())
  pairs.push([`zip:${name}`, strFromU8(zip[name.replace(/\.arbcproof$/, '.mps')]), strFromU8(zip[name])])
const only = process.argv[2]
let bad = 0
const t0 = Date.now()
const tally: Record<string, number> = {}
for (const [name, mps, proof] of pairs) {
  if (only && !name.includes(only)) continue
  for (const mode of ['classic', 'strict'] as const) {
    const r = verify(mps, proof, mode)
    const key = `${mode}:${r.verdict}`
    tally[key] = (tally[key] ?? 0) + 1
    if (!r.accepted) { bad++; console.log('REJECT', mode, name, r.cliLine, r.rejectReason?.en) }
  }
}
const lab = path.resolve(import.meta.dirname, '../public/attack-lab')
for (const f of fs.readdirSync(lab).filter((f) => f.endsWith('.mps')).sort()) {
  const proof = fs.readFileSync(path.join(lab, f.replace('.mps', '.arbcproof')), 'utf8')
  const mps = fs.readFileSync(path.join(lab, f), 'utf8')
  const c = verify(mps, proof, 'classic'), s = verify(mps, proof, 'strict')
  console.log(`attack ${f}: classic=${c.verdict} strict=${s.verdict} (${s.rejectReason?.en})`)
  if (!c.accepted || s.accepted) bad++
}
console.log(tally, 'pairs', pairs.length, 'problems', bad, 'ms', Date.now() - t0)
process.exit(bad ? 1 : 0)
