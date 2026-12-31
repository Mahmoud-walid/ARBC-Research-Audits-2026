import { useState } from 'react'
import { Bug, ChevronDown, Download, Play, ShieldAlert, ShieldCheck } from 'lucide-react'
import { Badge, Button, Card, cx, download, fmtNum, Mono } from '../components/ui'
import { assetUrl } from '../lib/library'
import { runVerify } from '../lib/verifyRun'
import { resultOf, startSolve } from '../lib/solve'
import type { VerifyReport } from '../core/verify'
import type { SolveResult } from '../workers/protocol'

interface Case {
  id: string
  title: string
  where: string
  idea: string
  claim: string
  truth: string
  highs: boolean
}

const CASES: Case[] = [
  {
    id: 'e1',
    title: 'ورقة DI تفترض أن الهدف عدد صحيح — حتى مع متغيرات مستمرة',
    where: 'ARBC_Independent_Kernel.lean:431',
    idea: 'عند Sx = 1 يقبل المدقّق ورقة dualBoundInt التي تستنتج «الهدف ≥ target» من «الهدف > target − 1». هذا صحيح فقط لو قيمة الهدف عدد صحيح، لكن النموذج الصوري يعامل كل متغير (حتى المستمر) كعدد صحيح x : Nat → Int.',
    claim: 'x = 1 أمثل (الهدف 1)',
    truth: 'x = 0.5 (الهدف 0.5)',
    highs: true,
  },
  {
    id: 'e2',
    title: 'قسم RANGES يُتجاهل بالكامل',
    where: 'ARBC_VerifyCLI.lean:267 (لا يوجد معالج لـ RANGES)',
    idea: 'القيد c1: x ≤ 10 له مدى 5، أي 5 ≤ x ≤ 10. المدقّق يرى x ≤ 10 فقط، فيقبل حلًا يخالف الحد الأدنى للمدى.',
    claim: 'x = 0 أمثل',
    truth: 'x = 5 (و x = 0 غير مسموح أصلًا)',
    highs: true,
  },
  {
    id: 'e3',
    title: 'صف بلا معاملات لا يُراجع RHS الخاص به',
    where: 'ARBC_VerifyCLI.lean:495-497',
    idea: 'الصف «0 ≥ 5» يجعل النموذج بلا حل. لأن الصف ليس فيه معاملات، لا يُحسب معامل التحجيم rowK، فلا يُقارن RHS أبدًا — الشهادة تكتب «0 ≥ 0» بدلًا منه.',
    claim: 'حل أمثل بقيمة 0',
    truth: 'النموذج غير قابل للحل (Infeasible)',
    highs: true,
  },
  {
    id: 'e4',
    title: 'قسم SOS يُسقط بصمت',
    where: 'ARBC_VerifyCLI.lean:267 (قائمة الأقسام المعروفة)',
    idea: 'أي قسم غير معروف يُعامَل كأن سطوره جزء من القسم السابق (BOUNDS) ثم يُرمى. قيد SOS1 {x, y} (واحد منهما فقط غير صفري) يختفي.',
    claim: 'x = y = 1 (الهدف 2)',
    truth: 'الأمثل 1 (x أو y فقط) — HiGHS لا يقرأ SOS، لذا هذا محسوب يدويًا',
    highs: false,
  },
  {
    id: 'e5',
    title: 'حد SC (شبه مستمر) يُتجاهل',
    where: 'ARBC_VerifyCLI.lean:377 (| _ => pure ())',
    idea: 'x ∈ {0} ∪ [3, 10]. المدقّق يتجاهل SC فيرى x ≥ 3 فقط، ويقبل x = 3 كأمثل مع أن x = 0 أفضل.',
    claim: 'x = 3 أمثل',
    truth: 'x = 0 (الهدف 0)',
    highs: true,
  },
  {
    id: 'e6',
    title: 'دالة هدف تربيعية (QUADOBJ) تُسقط',
    where: 'ARBC_VerifyCLI.lean:267',
    idea: 'الهدف الحقيقي x² − 2x. المدقّق يرى −2x فقط ويقبل x = 10 كأمثل — قيمته الحقيقية +80.',
    claim: 'x = 10 أمثل (الهدف −20)',
    truth: 'x = 1 (الهدف −1)',
    highs: true,
  },
]

interface Outcome {
  classic?: VerifyReport
  strict?: VerifyReport
  highs?: SolveResult | string
  running?: boolean
}

async function text(p: string) {
  const r = await fetch(assetUrl(`attack-lab/${p}`))
  return r.text()
}

export default function AttackLab() {
  const [out, setOut] = useState<Record<string, Outcome>>({})
  const [open, setOpen] = useState<string | null>(null)
  const [files, setFiles] = useState<Record<string, { mps: string; proof: string }>>({})

  async function load(c: Case) {
    if (files[c.id]) return files[c.id]
    const f = { mps: await text(`${c.id}.mps`), proof: await text(`${c.id}.arbcproof`) }
    setFiles((x) => ({ ...x, [c.id]: f }))
    return f
  }

  async function run(c: Case) {
    setOut((o) => ({ ...o, [c.id]: { running: true } }))
    const f = await load(c)
    const [classic, strict] = await Promise.all([runVerify(f.mps, f.proof, 'classic').report, runVerify(f.mps, f.proof, 'strict').report])
    let highs: SolveResult | string = 'HiGHS لا يدعم قسم SOS في ملفات MPS'
    if (c.highs) {
      try {
        highs = await resultOf(startSolve({ format: 'mps', data: f.mps, name: c.id }, { time_limit: 10 }, {}, true))
      } catch (e) {
        highs = (e as Error).message
      }
    }
    setOut((o) => ({ ...o, [c.id]: { classic, strict, highs } }))
  }

  const runAll = () => CASES.forEach((c) => void run(c))

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Bug className="size-6 text-bad" />
            مختبر الثغرات
          </h1>
          <p className="max-w-3xl text-muted">
            ستة ملفات MPS + شهادات ملفّقة يقبلها <Mono>arbc_verify</Mono> الأصلي بختم <Mono>EXACT_GLOBAL_OPTIMUM | MPS_MATCH=EXACT</Mono> مع أن الحل خاطئ أو النموذج بلا حل. النظرية الصورية في Lean سليمة؛ الثغرات في الأجزاء غير المُبرهنة (قارئ MPS والمطابقة) وفي الفرق بين النموذج الصوري (أعداد صحيحة) والمسألة الحقيقية (أعداد حقيقية).
          </p>
        </div>
        <Button variant="primary" icon={<Play className="size-4" />} onClick={runAll}>
          شغّل كل الهجمات
        </Button>
      </div>

      <div className="grid gap-4">
        {CASES.map((c, i) => {
          const o = out[c.id]
          const h = o?.highs
          return (
            <Card key={c.id} pad={false}>
              <div className="flex flex-wrap items-start gap-4 p-4">
                <span className="num grid size-9 shrink-0 place-items-center rounded-lg bg-bad-soft font-mono font-bold text-bad">{i + 1}</span>
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="font-semibold">{c.title}</h3>
                  <p className="text-sm leading-relaxed text-muted">{c.idea}</p>
                  <p className="text-xs text-faint">
                    الموضع: <Mono>{c.where}</Mono>
                  </p>
                </div>
                <Button size="sm" icon={<Play className="size-4" />} loading={o?.running} onClick={() => void run(c)}>
                  شغّل
                </Button>
              </div>
              <div className="grid border-t border-line text-sm md:grid-cols-4">
                <div className="border-line p-4 md:border-e">
                  <div className="mb-1 text-xs text-muted">ما تدّعيه الشهادة</div>
                  <div>{c.claim}</div>
                </div>
                <div className="border-line p-4 md:border-e">
                  <div className="mb-1 flex items-center gap-1 text-xs text-muted"><ShieldAlert className="size-3.5" />arbc_verify الأصلي (كلاسيكي)</div>
                  {o?.classic ? <Badge tone={o.classic.accepted ? 'bad' : 'good'}>{o.classic.accepted ? `قَبِل: ${o.classic.verdict}` : 'رفض'}</Badge> : <span className="text-faint">—</span>}
                </div>
                <div className="border-line p-4 md:border-e">
                  <div className="mb-1 flex items-center gap-1 text-xs text-muted"><ShieldCheck className="size-3.5" />المدقّق الصارم (مُصلَح)</div>
                  {o?.strict ? (
                    <div className="space-y-1">
                      <Badge tone={o.strict.accepted ? 'bad' : 'good'}>{o.strict.accepted ? 'قَبِل' : 'رفض ✓'}</Badge>
                      {!o.strict.accepted && <div className="text-xs text-muted">{o.strict.rejectReason}</div>}
                    </div>
                  ) : (
                    <span className="text-faint">—</span>
                  )}
                </div>
                <div className="p-4">
                  <div className="mb-1 text-xs text-muted">الحقيقة ({c.highs ? 'HiGHS' : 'يدويًا'})</div>
                  <div>{c.truth}</div>
                  {h && typeof h !== 'string' && (
                    <div className="num mt-1 font-mono text-xs text-muted" dir="ltr" style={{ textAlign: 'start' }}>
                      {h.status} · obj {fmtNum(h.objective)} {h.cols && `· x = ${Array.from(h.cols.value).map((v) => fmtNum(v)).join(', ')}`}
                    </div>
                  )}
                  {typeof h === 'string' && <div className="mt-1 text-xs text-faint">{h}</div>}
                </div>
              </div>
              <button onClick={() => { setOpen(open === c.id ? null : c.id); void load(c) }} className="flex w-full items-center gap-1 border-t border-line px-4 py-2 text-sm text-muted hover:text-ink">
                <ChevronDown className={cx('size-4 transition-transform', open === c.id && 'rotate-180')} />
                عرض الملفات
              </button>
              {open === c.id && files[c.id] && (
                <div className="grid gap-3 border-t border-line p-4 md:grid-cols-2">
                  {(['mps', 'proof'] as const).map((k) => (
                    <div key={k}>
                      <div className="mb-1 flex items-center justify-between text-xs text-muted">
                        <Mono>{c.id}.{k === 'mps' ? 'mps' : 'arbcproof'}</Mono>
                        <Button size="sm" variant="ghost" icon={<Download className="size-3.5" />} onClick={() => download(`${c.id}.${k === 'mps' ? 'mps' : 'arbcproof'}`, files[c.id][k])}>
                          تنزيل
                        </Button>
                      </div>
                      <pre dir="ltr" className="max-h-72 overflow-auto rounded-lg border border-line bg-surface-2/50 p-3 font-mono text-[12px] leading-5" style={{ textAlign: 'left' }}>
                        {files[c.id][k]}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )
        })}
      </div>
    </div>
  )
}
