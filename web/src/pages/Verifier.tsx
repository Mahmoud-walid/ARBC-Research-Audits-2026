import { useEffect, useMemo, useRef, useState } from 'react'
import { FileCheck2, FileUp, Layers, Play, ShieldCheck, Square } from 'lucide-react'
import { ModelPicker, useManifest, type PickedModel } from '../components/ModelPicker'
import { VerifyReportView, verdictLabel, verdictTone } from '../components/VerifyReportView'
import { DataTable, type Column } from '../components/DataTable'
import { Badge, Button, Card, cx, fmtMs, fmtNum, fmtPct, Mono, ProgressBar, Segmented, Stat } from '../components/ui'
import { loadPair, runVerify } from '../lib/verifyRun'
import { addHistory, setSettings, useSettings } from '../lib/store'
import { useRoute } from '../lib/router'
import type { VerifyReport } from '../core/verify'
import type { LibraryModel } from '../lib/library'
import { CancelledError } from '../lib/pool'

function ModeSwitch() {
  const { verifyMode } = useSettings()
  return (
    <Segmented
      value={verifyMode}
      onChange={(v) => setSettings({ verifyMode: v })}
      options={[
        { value: 'strict', label: 'صارم (مُصلَح)', title: 'يرفض كل ما يتجاهله مدقّق Lean (RANGES، أقسام غير مدعومة، SC، صفوف فارغة، أوراق DI مع متغيرات مستمرة)' },
        { value: 'classic', label: 'كلاسيكي (Lean حرفيًا)', title: 'نفس قرار arbc_verify الأصلي بالضبط' },
      ]}
    />
  )
}

function UploadPair({ onReady }: { onReady: (p: { mps: string; proof: string; name: string }) => void }) {
  const [mps, setMps] = useState<{ name: string; text: string } | null>(null)
  const [proof, setProof] = useState<{ name: string; text: string } | null>(null)
  const read = async (f: File) => {
    if (f.name.endsWith('.gz')) {
      const s = f.stream().pipeThrough(new DecompressionStream('gzip'))
      return new Response(s).text()
    }
    return f.text()
  }
  useEffect(() => {
    if (mps && proof) onReady({ mps: mps.text, proof: proof.text, name: mps.name })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mps, proof])
  const slot = (label: string, accept: string, v: { name: string } | null, set: (x: { name: string; text: string }) => void) => (
    <label className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-line px-4 py-6 text-center hover:border-faint">
      <FileUp className="size-6 text-faint" />
      <span className="text-sm font-medium">{label}</span>
      {v ? <bdi className="font-mono text-xs text-accent">{v.name}</bdi> : <span className="text-xs text-faint">{accept}</span>}
      <input type="file" className="sr-only" accept={accept} onChange={async (e) => { const f = e.target.files?.[0]; if (f) set({ name: f.name, text: await read(f) }) }} />
    </label>
  )
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {slot('النموذج الأصلي .mps', '.mps', mps, setMps)}
      {slot('الشهادة .arbcproof', '.arbcproof,.gz', proof, setProof)}
    </div>
  )
}

interface BRow {
  model: LibraryModel
  state: 'queued' | 'running' | 'done' | 'error'
  report?: VerifyReport
  error?: string
}

export default function Verifier() {
  const { params } = useRoute()
  const { verifyMode, cores } = useSettings()
  const { manifest } = useManifest()
  const [tab, setTab] = useState<'single' | 'upload' | 'batch'>('single')
  const [picked, setPicked] = useState<PickedModel | null>(null)
  const [pair, setPair] = useState<{ mps: string; proof: string; name: string } | null>(null)
  const [report, setReport] = useState<VerifyReport | null>(null)
  const [busy, setBusy] = useState(false)
  const [leaves, setLeaves] = useState(0)
  const [err, setErr] = useState<string | null>(null)
  const cancelRef = useRef<(() => void) | null>(null)

  async function verifyOne(mps: string, proof: string, name: string) {
    setBusy(true)
    setErr(null)
    setReport(null)
    setLeaves(0)
    try {
      const r = runVerify(mps, proof, verifyMode, setLeaves)
      cancelRef.current = r.handle.cancel
      const rep = await r.report
      setReport(rep)
      addHistory({ kind: 'verify', title: name, status: verdictLabel(rep), wallMs: rep.timings.totalMs, cores: 1, details: { mode: rep.mode, eps: rep.eps } })
    } catch (e) {
      if (!(e instanceof CancelledError)) setErr((e as Error).message)
    } finally {
      setBusy(false)
      cancelRef.current = null
    }
  }

  async function verifyPicked() {
    if (picked?.kind !== 'library') return
    try {
      const p = await loadPair(picked.model)
      await verifyOne(p.mps, p.proof, picked.model.name)
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  // batch
  const [rows, setRows] = useState<BRow[]>([])
  const [bRunning, setBRunning] = useState(false)
  const [bWall, setBWall] = useState(0)
  const [studySel, setStudySel] = useState<string[]>([])
  const [, tick] = useState(0)
  const bStart = useRef(0)
  const bHandles = useRef<(() => void)[]>([])
  useEffect(() => {
    if (!bRunning) return
    const id = setInterval(() => tick((x) => x + 1), 250)
    return () => clearInterval(id)
  }, [bRunning])
  const certModels = useMemo(() => (manifest?.studies ?? []).filter((s) => !studySel.length || studySel.includes(s.id)).flatMap((s) => s.models.filter((m) => m.proof)), [manifest, studySel])

  async function verifyAll() {
    const rs: BRow[] = certModels.map((m) => ({ model: m, state: 'queued' }))
    setRows(rs)
    setBRunning(true)
    bStart.current = performance.now()
    bHandles.current = []
    let stop = false
    bHandles.current.push(() => (stop = true))
    await Promise.all(
      rs.map(async (row) => {
        try {
          const p = await loadPair(row.model)
          if (stop) throw new CancelledError()
          const r = runVerify(p.mps, p.proof, verifyMode)
          bHandles.current.push(r.handle.cancel)
          void r.handle.started.then(() => (row.state = 'running'))
          row.report = await r.report
          row.state = 'done'
        } catch (e) {
          row.state = 'error'
          row.error = e instanceof CancelledError ? 'أُلغي' : (e as Error).message
        }
      }),
    )
    const w = performance.now() - bStart.current
    setBWall(w)
    setBRunning(false)
    const acc = rs.filter((r) => r.report?.accepted).length
    addHistory({ kind: 'verify', title: `تدقيق جماعي (${rs.length} شهادة)`, status: `${acc}/${rs.length} مقبولة`, wallMs: w, cores, details: { mode: verifyMode } })
  }

  const bDone = rows.filter((r) => r.state === 'done' || r.state === 'error').length
  const accepted = rows.filter((r) => r.report?.accepted)
  const exact = accepted.filter((r) => r.report?.verdict === 'EXACT_GLOBAL_OPTIMUM').length
  const rejected = rows.filter((r) => r.state === 'done' && !r.report?.accepted).length
  const bElapsed = bRunning ? performance.now() - bStart.current : bWall
  const bColumns: Column<BRow>[] = [
    { key: 'name', label: 'الشهادة', value: (r) => r.model.id, render: (r) => <Mono>{r.model.id}</Mono> },
    { key: 'verdict', label: 'الحكم', value: (r) => r.report?.verdict ?? r.state, render: (r) => (r.report ? <Badge tone={verdictTone(r.report)}>{verdictLabel(r.report)}</Badge> : r.state === 'error' ? <Badge tone="bad">{r.error}</Badge> : <Badge tone={r.state === 'running' ? 'accent' : 'neutral'}>{r.state === 'running' ? 'يعمل' : 'انتظار'}</Badge>) },
    { key: 'gap', label: 'eps/obj', numeric: true, value: (r) => r.report?.relGap ?? -1, render: (r) => fmtPct(r.report?.relGap, 8) },
    { key: 'nodes', label: 'عقد', numeric: true, value: (r) => r.report?.stats?.tree.nodes ?? 0, render: (r) => fmtNum(r.report?.stats?.tree.nodes, 0) },
    { key: 'obj', label: 'هدف الشهادة', numeric: true, value: (r) => r.report?.claimedObjectiveNum ?? NaN, render: (r) => r.report?.claimedObjective ?? '—' },
    { key: 'ms', label: 'الزمن', numeric: true, value: (r) => r.report?.timings.totalMs ?? 0, render: (r) => (r.report ? fmtMs(r.report.timings.totalMs) : '—') },
  ]

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">المدقّق المستقل (Zero-Trust)</h1>
          <p className="max-w-3xl text-muted">
            نسخة TypeScript من <Mono>arbc_verify</Mono> بحساب كسري دقيق (BigInt، بدون أعداد عشرية). الوضع الكلاسيكي يعطي نفس قرار مدقّق Lean على 458 شهادة و214 شهادة مُعبث بها؛ الوضع الصارم يسد الثغرات الموثقة في مختبر الثغرات.
          </p>
        </div>
        <ModeSwitch />
      </div>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'single', label: <span className="flex items-center gap-1.5"><ShieldCheck className="size-4" />شهادة من المكتبة</span> },
          { value: 'upload', label: <span className="flex items-center gap-1.5"><FileUp className="size-4" />رفع ملفات</span> },
          { value: 'batch', label: <span className="flex items-center gap-1.5"><Layers className="size-4" />تدقيق جماعي</span> },
        ]}
      />

      {tab !== 'batch' && (
        <>
          <Card title={tab === 'single' ? 'اختر نموذجًا له شهادة' : 'ارفع النموذج والشهادة'}>
            {tab === 'single' ? <ModelPicker value={picked} onChange={setPicked} requireProof initialId={params.get('model')} /> : <UploadPair onReady={setPair} />}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                icon={<FileCheck2 className="size-4" />}
                loading={busy}
                disabled={busy || (tab === 'single' ? picked?.kind !== 'library' : !pair)}
                onClick={() => (tab === 'single' ? void verifyPicked() : pair && void verifyOne(pair.mps, pair.proof, pair.name))}
              >
                دقّق الشهادة
              </Button>
              {busy && (
                <>
                  <span className="num font-mono text-sm text-muted">{leaves.toLocaleString('en-US')} ورقة…</span>
                  <Button variant="ghost" icon={<Square className="size-4" />} onClick={() => cancelRef.current?.()}>
                    إلغاء
                  </Button>
                </>
              )}
              {picked?.kind === 'library' && picked.model.proofBytes && picked.model.proofBytes > 5e6 && <span className="text-sm text-warn">شهادة كبيرة — قد تستغرق بعض الوقت</span>}
              {err && <span className="text-sm text-bad">{err}</span>}
            </div>
          </Card>
          {report && <VerifyReportView report={report} />}
        </>
      )}

      {tab === 'batch' && (
        <>
          <Card title="تدقيق كل الشهادات المنشورة بالتوازي" subtitle={`عامل تدقيق لكل نواة — ${cores} نواة الآن`}>
            <div className="flex flex-wrap gap-1.5">
              {manifest?.studies.filter((s) => s.models.some((m) => m.proof)).map((s) => {
                const on = studySel.includes(s.id)
                return (
                  <button key={s.id} onClick={() => setStudySel((x) => (on ? x.filter((y) => y !== s.id) : [...x, s.id]))} className={cx('rounded-lg border px-3 py-1.5 text-sm', on ? 'border-accent bg-accent-soft' : 'border-line text-muted')}>
                    {s.title} <span className="num font-mono text-xs text-faint">{s.models.filter((m) => m.proof).length}</span>
                  </button>
                )
              })}
              <span className="self-center text-xs text-faint">(بدون اختيار = الكل)</span>
            </div>
            <div className="mt-4 flex items-center gap-3">
              {bRunning ? (
                <Button variant="danger" icon={<Square className="size-4" />} onClick={() => bHandles.current.forEach((c) => c())}>
                  إيقاف
                </Button>
              ) : (
                <Button variant="primary" icon={<Play className="size-4" />} onClick={() => void verifyAll()} disabled={!certModels.length}>
                  دقّق {certModels.length} شهادة ({verifyMode === 'strict' ? 'صارم' : 'كلاسيكي'})
                </Button>
              )}
            </div>
          </Card>
          {rows.length > 0 && (
            <>
              <ProgressBar value={bDone / rows.length} tone={bRunning ? 'accent' : 'good'} />
              <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
                <Stat label="منجز" value={`${bDone}/${rows.length}`} />
                <Stat label="مقبولة" value={accepted.length} tone="good" />
                <Stat label="منها أمثل مطلق (eps=0)" value={exact} hint={`${accepted.length - exact} ضمن eps`} />
                <Stat label="مرفوضة" value={rejected} tone={rejected ? 'bad' : undefined} />
                <Stat label="الزمن الكلي" value={fmtMs(bElapsed)} hint={`${cores} نواة`} />
              </div>
              <Card title="خريطة الشهادات">
                <div className="flex flex-wrap gap-1" dir="ltr">
                  {rows.map((r, i) => (
                    <span
                      key={i}
                      title={`${r.model.id} · ${r.report ? verdictLabel(r.report) : r.state}`}
                      className={cx('size-3 rounded-sm', r.state === 'queued' && 'bg-line', r.state === 'running' && 'pulse-dot bg-accent', r.report?.verdict === 'EXACT_GLOBAL_OPTIMUM' && 'bg-good', r.report?.verdict === 'CERTIFIED_EPS_OPTIMAL' && 'bg-info', ((r.report && !r.report.accepted) || r.state === 'error') && 'bg-bad')}
                    />
                  ))}
                </div>
                <p className="mt-3 text-xs text-faint">أخضر = أمثل مطلق · بنفسجي = أمثل ضمن eps · أحمر = مرفوض</p>
              </Card>
              <Card title="التفاصيل">
                <DataTable rows={rows} columns={bColumns} searchKey={(r) => r.model.id} csvName={`verify-${verifyMode}.csv`} />
              </Card>
            </>
          )}
        </>
      )}
    </div>
  )
}
