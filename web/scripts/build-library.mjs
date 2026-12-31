// Builds web/public/library from the repository's research folders:
// copies every .mps model with its .arbcproof certificate and cert.json (when present),
// extracts the 366-day climate archive, and writes library/manifest.json with quick stats.
// Run automatically before `dev` and `build`.

import fs from 'node:fs'
import path from 'node:path'
import { unzipSync } from 'fflate'

const ROOT = path.resolve(import.meta.dirname, '../..')
const OUT = path.resolve(import.meta.dirname, '../public/library')

const STUDIES = [
  {
    id: 'steel',
    folder: '01_Egypt_Steel_SupplyChain_CairoUniv_2026',
    title: { ar: 'سلسلة إمداد الحديد والصلب', en: 'Steel supply chain' },
    org: { ar: 'هندسة جامعة القاهرة · MDPI Logistics 2026', en: 'Cairo University Engineering · MDPI Logistics 2026' },
    kind: 'MILP',
    dirs: ['mps_and_proofs'],
  },
  {
    id: 'water',
    folder: '02_Egypt_Water_CropMix_AlexUniv_2026',
    title: { ar: 'التركيب المحصولي والمياه', en: 'Crop mix & water' },
    org: { ar: 'جامعة الإسكندرية · EKB 2026', en: 'Alexandria University · EKB 2026' },
    kind: 'LP / MILP',
    dirs: ['data'],
    proofMap: {
      'arbc_strict_water_max_return.mps': 'lean4_proof/egypt_water_2026.arbcproof',
      'arbc_pareto_save200m3_max_return.mps': 'lean4_proof/egypt_water_pareto.arbcproof',
    },
  },
  {
    id: 'or',
    folder: '03_Egypt_OperatingRoom_EJUST_2026',
    title: { ar: 'غرف العمليات وأسرّة المستشفى', en: 'Operating rooms & hospital beds' },
    org: { ar: 'الجامعة المصرية اليابانية E-JUST · MDPI ASI 2026', en: 'E-JUST · MDPI ASI 2026' },
    kind: 'MILP',
    dirs: ['.'],
  },
  {
    id: 'port',
    folder: '04_Alexandria_Port_AinShams',
    title: { ar: 'ساحات الحاويات بميناء الإسكندرية', en: 'Alexandria port container yards' },
    org: { ar: 'جامعة عين شمس · arXiv:1501.06802', en: 'Ain Shams University · arXiv:1501.06802' },
    kind: 'MILP',
    dirs: ['.'],
  },
  {
    id: 'climate',
    folder: '05_Climate_Microgrid_Carbon_Newcastle_2025',
    title: { ar: 'الشبكة الصغرى والطاقة النظيفة', en: 'Microgrid & clean energy' },
    org: { ar: 'جامعة نيوكاسل · Elsevier Neurocomputing 2025', en: 'Newcastle University · Elsevier Neurocomputing 2025' },
    kind: 'LP / MILP',
    dirs: ['mps_and_proofs/suite1_weekly', 'mps_and_proofs/suite3_discrete14', 'mps_and_proofs/suite4_table6'],
    zip: 'mps_and_proofs/suite2_daily24h_366days_mps_and_proofs.zip',
  },
  {
    id: 'grid',
    folder: '06_Egypt_Electricity_Grid_WRI',
    title: { ar: 'الشبكة القومية للكهرباء', en: 'Egypt national power grid' },
    org: { ar: 'بيانات WRI · 62 محطة', en: 'WRI data · 62 power plants' },
    kind: 'MILP',
    dirs: ['data'],
  },
]

const GROUP_LABELS = {
  mps_and_proofs: { ar: 'النماذج والشهادات', en: 'Models & certificates' },
  suite1_weekly: { ar: 'أسبوعي 168 ساعة (53)', en: 'Weekly 168 h (53)' },
  suite2_daily24h: { ar: 'يومي 24 ساعة (366)', en: 'Daily 24 h (366)' },
  suite3_discrete14: { ar: 'قرارات منفصلة (14)', en: 'Discrete decisions (14)' },
  suite4_table6: { ar: 'أسابيع الذروة — جدول 6 (7)', en: 'Peak weeks — Table 6 (7)' },
  data: { ar: 'البيانات', en: 'Data' },
  '.': { ar: 'النماذج', en: 'Models' },
}

function mpsStats(text) {
  let sec = ''
  let rows = 0
  let nnz = 0
  let inInt = false
  let maximize = false
  const cols = new Set()
  const ints = new Set()
  let objRow = null
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\r/g, '')
    const t = line.trim()
    if (!t || t.startsWith('*')) continue
    if (!/^\s/.test(line)) {
      const h = t.split(/\s+/)
      sec = h[0]
      if (sec === 'OBJSENSE' && h[1]?.toUpperCase().startsWith('MAX')) maximize = true
      continue
    }
    const k = t.split(/\s+/)
    if (sec === 'OBJSENSE' && k[0].toUpperCase().startsWith('MAX')) maximize = true
    if (sec === 'ROWS') {
      if (k[0] === 'N') objRow ??= k[1]
      else rows++
    } else if (sec === 'COLUMNS') {
      if (k[1] === "'MARKER'") inInt = k[2] === "'INTORG'"
      else {
        cols.add(k[0])
        if (inInt) ints.add(k[0])
        for (let i = 1; i + 1 < k.length; i += 2) if (k[i] !== objRow && Number(k[i + 1]) !== 0) nnz++
      }
    } else if (sec === 'BOUNDS' && ['BV', 'LI', 'UI'].includes(k[0])) {
      ints.add(k.length >= 3 && k[0] !== 'BV' ? k[2] : k[k.length - 1])
    }
  }
  return { cols: cols.size, rows, nnz, ints: ints.size, maximize }
}

function proofStats(text) {
  const lines = text.split('\n')
  const sc = lines.find((l) => l.startsWith('SCALE'))?.split(/\s+/) ?? []
  let tree = 0
  let inTree = false
  for (const l of lines) {
    if (inTree) {
      if (l.trim() && l.trim() !== 'END') tree++
    } else if (l.startsWith('TREE')) inTree = true
  }
  return { sx: sc[1] ?? null, eps: sc[2] ?? null, treeNodes: tree }
}

/** Headline numbers ARBC published for this model (from its cert.json). */
function certSummary(text) {
  try {
    const j = JSON.parse(text)
    const pick = {}
    for (const k of ['status', 'sense', 'objective', 'certified_dual_bound', 'gap_pct', 'nodes', 'lp_pivots', 'solve_ms', 'max_violation'])
      if (j[k] !== undefined && typeof j[k] !== 'object') pick[k] = j[k]
    return pick
  } catch {
    return undefined
  }
}

function copy(src, rel) {
  const dst = path.join(OUT, rel)
  fs.mkdirSync(path.dirname(dst), { recursive: true })
  fs.copyFileSync(src, dst)
  return 'library/' + rel.split(path.sep).join('/')
}

function write(rel, data) {
  const dst = path.join(OUT, rel)
  fs.mkdirSync(path.dirname(dst), { recursive: true })
  fs.writeFileSync(dst, data)
  return 'library/' + rel.split(path.sep).join('/')
}

fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })

const manifest = { generatedAt: new Date().toISOString(), studies: [] }
let total = 0

for (const s of STUDIES) {
  const base = path.join(ROOT, s.folder)
  if (!fs.existsSync(base)) continue
  const models = []
  for (const d of s.dirs) {
    const dir = path.join(base, d)
    const groupKey = GROUP_LABELS[path.basename(d)] ? path.basename(d) : d
    const groupLabel = GROUP_LABELS[groupKey] ?? { ar: d, en: d }
    for (const f of fs.readdirSync(dir).sort()) {
      if (!f.endsWith('.mps')) continue
      const stem = f.slice(0, -4)
      const mpsText = fs.readFileSync(path.join(dir, f), 'utf8')
      const rel = (x) => path.join(s.id, d === '.' ? '' : path.basename(d), x)
      const entry = { id: `${s.id}/${stem}`, name: stem, group: groupKey, groupLabel, mps: copy(path.join(dir, f), rel(f)), stats: mpsStats(mpsText) }
      let proofSrc = null
      let gz = false
      if (s.proofMap?.[f]) proofSrc = path.join(base, s.proofMap[f])
      else if (fs.existsSync(path.join(dir, stem + '.arbcproof'))) proofSrc = path.join(dir, stem + '.arbcproof')
      else if (fs.existsSync(path.join(dir, stem + '.arbcproof.gz'))) {
        proofSrc = path.join(dir, stem + '.arbcproof.gz')
        gz = true
      }
      if (proofSrc) {
        entry.proof = copy(proofSrc, rel(path.basename(proofSrc)))
        entry.proofGz = gz
        entry.proofBytes = fs.statSync(proofSrc).size
        if (!gz) entry.proofStats = proofStats(fs.readFileSync(proofSrc, 'utf8'))
      }
      for (const c of [stem + '.cert.json', stem + '_arbc_cert.json']) {
        if (fs.existsSync(path.join(dir, c))) {
          entry.cert = copy(path.join(dir, c), rel(c))
          entry.published = certSummary(fs.readFileSync(path.join(dir, c), 'utf8'))
        }
      }
      if (fs.existsSync(path.join(dir, stem + '_arbc.sol'))) entry.sol = copy(path.join(dir, stem + '_arbc.sol'), rel(stem + '_arbc.sol'))
      models.push(entry)
    }
  }
  if (s.zip) {
    const files = unzipSync(fs.readFileSync(path.join(base, s.zip)))
    const groupLabel = GROUP_LABELS.suite2_daily24h
    for (const name of Object.keys(files).sort()) {
      if (!name.endsWith('.mps')) continue
      const stem = path.basename(name, '.mps')
      const dirRel = path.join(s.id, 'suite2_daily24h')
      const text = Buffer.from(files[name]).toString('utf8')
      const entry = { id: `${s.id}/${stem}`, name: stem, group: 'suite2_daily24h', groupLabel, mps: write(path.join(dirRel, stem + '.mps'), files[name]), stats: mpsStats(text) }
      const pk = name.replace(/\.mps$/, '.arbcproof')
      if (files[pk]) {
        entry.proof = write(path.join(dirRel, stem + '.arbcproof'), files[pk])
        entry.proofGz = false
        entry.proofBytes = files[pk].length
        entry.proofStats = proofStats(Buffer.from(files[pk]).toString('utf8'))
      }
      const ck = name.replace(/\.mps$/, '.cert.json')
      if (files[ck]) {
        entry.cert = write(path.join(dirRel, stem + '.cert.json'), files[ck])
        entry.published = certSummary(Buffer.from(files[ck]).toString('utf8'))
      }
      models.push(entry)
    }
  }
  total += models.length
  manifest.studies.push({ id: s.id, folder: s.folder, title: s.title, org: s.org, kind: s.kind, models })
}

fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest))
console.log(`library: ${manifest.studies.length} studies, ${total} models -> ${path.relative(process.cwd(), OUT)}`)
