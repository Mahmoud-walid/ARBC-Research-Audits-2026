import { useState } from 'react'
import { Bug, ChevronDown, Download, Play, ShieldAlert, ShieldCheck } from 'lucide-react'
import { Badge, Button, Card, cx, download, fmtNum, Mono } from '../components/ui'
import { assetUrl } from '../lib/library'
import { runVerify } from '../lib/verifyRun'
import { resultOf, startSolve } from '../lib/solve'
import type { VerifyReport } from '../core/verify'
import type { SolveResult } from '../workers/protocol'
import { L, useT } from '../lib/i18n'

interface Case {
  id: string
  title: L
  where: string
  idea: L
  claim: L
  truth: L
  highs: boolean
}

const CASES: Case[] = [
  {
    id: 'e1',
    title: L('ورقة DI تفترض أن الهدف عدد صحيح — حتى مع متغيرات مستمرة', 'A DI leaf assumes an integer objective — even with continuous variables'),
    where: 'ARBC_Independent_Kernel.lean:431',
    idea: L(
      'عند Sx = 1 يقبل المدقّق ورقة dualBoundInt التي تستنتج «الهدف ≥ target» من «الهدف > target − 1». هذا صحيح فقط لو قيمة الهدف عدد صحيح، لكن النموذج الصوري يعامل كل متغير (حتى المستمر) كعدد صحيح x : Nat → Int.',
      'With Sx = 1 the verifier accepts a dualBoundInt leaf that derives “objective ≥ target” from “objective > target − 1”. That only holds for an integer-valued objective, but the formal model treats every variable — even a continuous one — as an integer (x : Nat → Int).',
    ),
    claim: L('x = 1 أمثل (الهدف 1)', 'x = 1 is optimal (objective 1)'),
    truth: L('x = 0.5 (الهدف 0.5)', 'x = 0.5 (objective 0.5)'),
    highs: true,
  },
  {
    id: 'e2',
    title: L('قسم RANGES يُتجاهل بالكامل', 'The RANGES section is ignored entirely'),
    where: 'ARBC_VerifyCLI.lean:267',
    idea: L(
      'القيد c1: x ≤ 10 له مدى 5، أي 5 ≤ x ≤ 10. المدقّق يرى x ≤ 10 فقط، فيقبل حلًا يخالف الحد الأدنى للمدى.',
      'Row c1: x ≤ 10 has range 5, i.e. 5 ≤ x ≤ 10. The verifier only sees x ≤ 10, so it accepts a point that violates the lower side of the range.',
    ),
    claim: L('x = 0 أمثل', 'x = 0 is optimal'),
    truth: L('x = 5 (و x = 0 غير مسموح أصلًا)', 'x = 5 (x = 0 is not even feasible)'),
    highs: true,
  },
  {
    id: 'e3',
    title: L('صف بلا معاملات لا يُراجع RHS الخاص به', 'A row with no coefficients never has its RHS checked'),
    where: 'ARBC_VerifyCLI.lean:495-497',
    idea: L(
      'الصف «0 ≥ 5» يجعل النموذج بلا حل. لأن الصف ليس فيه معاملات، لا يُحسب معامل التحجيم rowK، فلا يُقارن RHS أبدًا — الشهادة تكتب «0 ≥ 0» بدلًا منه.',
      'The row “0 ≥ 5” makes the model infeasible. Because it has no coefficients, the scaling factor rowK is never set, so its RHS is never compared — the certificate writes “0 ≥ 0” instead.',
    ),
    claim: L('حل أمثل بقيمة 0', 'An optimal solution with value 0'),
    truth: L('النموذج غير قابل للحل (Infeasible)', 'The model is infeasible'),
    highs: true,
  },
  {
    id: 'e4',
    title: L('قسم SOS يُسقط بصمت', 'An SOS section is silently dropped'),
    where: 'ARBC_VerifyCLI.lean:267',
    idea: L(
      'أي قسم غير معروف يُعامَل كأن سطوره جزء من القسم السابق (BOUNDS) ثم يُرمى. قيد SOS1 {x, y} (واحد منهما فقط غير صفري) يختفي.',
      'Any unknown section is treated as lines of the previous section (BOUNDS) and then discarded. The SOS1 constraint {x, y} (at most one nonzero) disappears.',
    ),
    claim: L('x = y = 1 (الهدف 2)', 'x = y = 1 (objective 2)'),
    truth: L('الأمثل 1 (x أو y فقط) — HiGHS لا يقرأ SOS، لذا هذا محسوب يدويًا', 'Optimum is 1 (x or y only) — HiGHS cannot read SOS, so this is computed by hand'),
    highs: false,
  },
  {
    id: 'e5',
    title: L('حد SC (شبه مستمر) يُتجاهل', 'An SC (semi-continuous) bound is ignored'),
    where: 'ARBC_VerifyCLI.lean:377',
    idea: L('x ∈ {0} ∪ [3, 10]. المدقّق يتجاهل SC فيرى x ≥ 3 فقط، ويقبل x = 3 كأمثل مع أن x = 0 أفضل.', 'x ∈ {0} ∪ [3, 10]. The verifier ignores SC and sees only x ≥ 3, so it accepts x = 3 as optimal although x = 0 is better.'),
    claim: L('x = 3 أمثل', 'x = 3 is optimal'),
    truth: L('x = 0 (الهدف 0)', 'x = 0 (objective 0)'),
    highs: true,
  },
  {
    id: 'e6',
    title: L('دالة هدف تربيعية (QUADOBJ) تُسقط', 'A quadratic objective (QUADOBJ) is dropped'),
    where: 'ARBC_VerifyCLI.lean:267',
    idea: L('الهدف الحقيقي x² − 2x. المدقّق يرى −2x فقط ويقبل x = 10 كأمثل — قيمته الحقيقية +80.', 'The real objective is x² − 2x. The verifier sees only −2x and accepts x = 10 as optimal — its real value is +80.'),
    claim: L('x = 10 أمثل (الهدف −20)', 'x = 10 is optimal (objective −20)'),
    truth: L('x = 1 (الهدف −1)', 'x = 1 (objective −1)'),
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
  const t = useT()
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
    let highs: SolveResult | string = t('HiGHS لا يدعم قسم SOS في ملفات MPS', 'HiGHS does not support SOS sections in MPS files')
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
            {t('مختبر الثغرات', 'Attack lab')}
          </h1>
          <p className="max-w-3xl text-muted">
            {t(
              'ستة ملفات MPS + شهادات ملفّقة يقبلها arbc_verify الأصلي بختم EXACT_GLOBAL_OPTIMUM | MPS_MATCH=EXACT مع أن الحل خاطئ أو النموذج بلا حل. النظرية الصورية في Lean سليمة؛ الثغرات في الأجزاء غير المُبرهنة (قارئ MPS والمطابقة) وفي الفرق بين النموذج الصوري (أعداد صحيحة) والمسألة الحقيقية (أعداد حقيقية).',
              'Six crafted MPS files + certificates that the original arbc_verify stamps EXACT_GLOBAL_OPTIMUM | MPS_MATCH=EXACT although the answer is wrong or the model has no solution. The Lean theorem itself is sound; the holes are in the unproven parts (the MPS reader and the matching) and in the gap between the formal model (integers) and the real problem (reals).',
            )}
          </p>
        </div>
        <Button variant="primary" icon={<Play className="size-4" />} onClick={runAll}>
          {t('شغّل كل الهجمات', 'Run all attacks')}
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
                  <h3 className="font-semibold">{t.pick(c.title)}</h3>
                  <p className="text-sm leading-relaxed text-muted">{t.pick(c.idea)}</p>
                  <p className="text-xs text-faint">
                    {t('الموضع', 'Location')}: <Mono>{c.where}</Mono>
                  </p>
                </div>
                <Button size="sm" icon={<Play className="size-4" />} loading={o?.running} onClick={() => void run(c)}>
                  {t('شغّل', 'Run')}
                </Button>
              </div>
              <div className="grid border-t border-line text-sm md:grid-cols-4">
                <div className="border-line p-4 md:border-e">
                  <div className="mb-1 text-xs text-muted">{t('ما تدّعيه الشهادة', 'What the certificate claims')}</div>
                  <div>{t.pick(c.claim)}</div>
                </div>
                <div className="border-line p-4 md:border-e">
                  <div className="mb-1 flex items-center gap-1 text-xs text-muted"><ShieldAlert className="size-3.5" />{t('arbc_verify الأصلي (كلاسيكي)', 'original arbc_verify (classic)')}</div>
                  {o?.classic ? <Badge tone={o.classic.accepted ? 'bad' : 'good'}>{o.classic.accepted ? `${t('قَبِل', 'accepted')}: ${o.classic.verdict}` : t('رفض', 'rejected')}</Badge> : <span className="text-faint">—</span>}
                </div>
                <div className="border-line p-4 md:border-e">
                  <div className="mb-1 flex items-center gap-1 text-xs text-muted"><ShieldCheck className="size-3.5" />{t('المدقّق الصارم (مُصلَح)', 'strict verifier (fixed)')}</div>
                  {o?.strict ? (
                    <div className="space-y-1">
                      <Badge tone={o.strict.accepted ? 'bad' : 'good'}>{o.strict.accepted ? t('قَبِل', 'accepted') : t('رفض ✓', 'rejected ✓')}</Badge>
                      {!o.strict.accepted && <div className="text-xs text-muted">{t.pick(o.strict.rejectReason)}</div>}
                    </div>
                  ) : (
                    <span className="text-faint">—</span>
                  )}
                </div>
                <div className="p-4">
                  <div className="mb-1 text-xs text-muted">{t('الحقيقة', 'Truth')} ({c.highs ? 'HiGHS' : t('يدويًا', 'by hand')})</div>
                  <div>{t.pick(c.truth)}</div>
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
                {t('عرض الملفات', 'Show files')}
              </button>
              {open === c.id && files[c.id] && (
                <div className="grid gap-3 border-t border-line p-4 md:grid-cols-2">
                  {(['mps', 'proof'] as const).map((k) => (
                    <div key={k}>
                      <div className="mb-1 flex items-center justify-between text-xs text-muted">
                        <Mono>{c.id}.{k === 'mps' ? 'mps' : 'arbcproof'}</Mono>
                        <Button size="sm" variant="ghost" icon={<Download className="size-3.5" />} onClick={() => download(`${c.id}.${k === 'mps' ? 'mps' : 'arbcproof'}`, files[c.id][k])}>
                          {t('تنزيل', 'Download')}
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
