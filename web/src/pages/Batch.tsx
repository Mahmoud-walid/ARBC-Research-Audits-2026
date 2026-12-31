import { useEffect, useMemo, useRef, useState } from 'react'
import { Gauge, Layers, Play, Square } from 'lucide-react'
import { useManifest } from '../components/ModelPicker'
import { DataTable, type Column } from '../components/DataTable'
import { TimeBars } from '../components/Charts'
import { statusTone } from '../components/SolveResultView'
import { Badge, Button, Card, cx, Field, fmtMs, fmtNum, fmtPct, inputCls, Mono, ProgressBar, Stat, Toggle } from '../components/ui'
import { compareToPublished, libSource, resultOf, startSolve, type LiveRun } from '../lib/solve'
import { CancelledError } from '../lib/pool'
import { addHistory, useSettings } from '../lib/store'
import { href } from '../lib/router'
import type { LibraryModel } from '../lib/library'

interface Row {
  model: LibraryModel
  state: 'queued' | 'running' | 'done' | 'error' | 'cancelled'
  status?: string
  statusCode?: number
  objective?: number | null
  published?: number
  rel?: number
  match?: boolean
  ms?: number
  worker?: number
  error?: string
}

export default function Batch() {
  const { manifest } = useManifest()
  const { cores } = useSettings()
  const [studyId, setStudyId] = useState('climate')
  const [group, setGroup] = useState('')
  const [limit, setLimit] = useState(0)
  const [timeLimit, setTimeLimit] = useState(60)
  const [gap, setGap] = useState<number | ''>(0)
  const [onlyPublished, setOnlyPublished] = useState(true)
  const [rows, setRows] = useState<Row[]>([])
  const [running, setRunning] = useState(false)
  const [wall, setWall] = useState(0)
  const [, tick] = useState(0)
  const runs = useRef<LiveRun[]>([])
  const t0 = useRef(0)
  const cancelled = useRef(false)

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => tick((x) => x + 1), 250)
    return () => clearInterval(id)
  }, [running])

  const study = manifest?.studies.find((s) => s.id === studyId)
  const groups = useMemo(() => [...new Set(study?.models.map((m) => m.group) ?? [])], [study])
  const selection = useMemo(() => {
    let ms = study?.models ?? []
    if (group) ms = ms.filter((m) => m.group === group)
    if (onlyPublished) ms = ms.filter((m) => m.published?.objective !== undefined)
    if (limit > 0) ms = ms.slice(0, limit)
    return ms
  }, [study, group, onlyPublished, limit])

  async function go() {
    cancelled.current = false
    const rs: Row[] = selection.map((m) => ({ model: m, state: 'queued', published: m.published?.objective }))
    setRows(rs)
    setRunning(true)
    t0.current = performance.now()
    const options: Record<string, number> = {}
    if (timeLimit > 0) options.time_limit = timeLimit
    if (gap !== '') options.mip_rel_gap = gap
    runs.current = []
    // Fetch lazily but keep enough queued so every worker stays busy.
    await Promise.all(
      rs.map(async (row) => {
        if (cancelled.current) {
          row.state = 'cancelled'
          return
        }
        let src
        try {
          src = await libSource(row.model)
        } catch (e) {
          row.state = 'error'
          row.error = (e as Error).message
          return
        }
        if (cancelled.current) {
          row.state = 'cancelled'
          return
        }
        const run = startSolve(src, options, {}, false)
        runs.current.push(run)
        const startedAt = { t: 0 }
        void run.handle.started.then((w) => {
          row.state = 'running'
          row.worker = w
          startedAt.t = performance.now()
        })
        try {
          const r = await resultOf(run)
          row.state = 'done'
          row.status = r.status
          row.statusCode = r.statusCode
          row.objective = r.objective
          row.ms = r.wallMs
          const c = compareToPublished(r.objective, row.published)
          if (c) {
            row.rel = c.rel
            row.match = c.match
          }
        } catch (e) {
          row.state = e instanceof CancelledError ? 'cancelled' : 'error'
          row.error = (e as Error).message
        }
      }),
    )
    const w = performance.now() - t0.current
    setWall(w)
    setRunning(false)
    const done = rs.filter((r) => r.state === 'done')
    addHistory({
      kind: 'batch',
      title: `${study?.title ?? ''} ${group ? '· ' + group : ''} (${rs.length})`,
      status: `${done.length}/${rs.length} · مطابق ${done.filter((r) => r.match).length}`,
      wallMs: w,
      cores,
      details: { sumSolveMs: Math.round(done.reduce((s, r) => s + (r.ms ?? 0), 0)) },
    })
  }

  const stop = () => {
    cancelled.current = true
    for (const r of runs.current) r.handle.cancel()
  }

  const done = rows.filter((r) => r.state === 'done')
  const finished = rows.filter((r) => r.state !== 'queued' && r.state !== 'running').length
  const elapsed = running ? performance.now() - t0.current : wall
  const sumMs = done.reduce((s, r) => s + (r.ms ?? 0), 0)
  const withPub = done.filter((r) => r.match !== undefined)
  const matched = withPub.filter((r) => r.match).length

  const columns: Column<Row>[] = [
    { key: 'name', label: 'النموذج', value: (r) => r.model.name, render: (r) => <a className="hover:text-accent" href={href('studio', { model: r.model.id })}><Mono>{r.model.name}</Mono></a> },
    {
      key: 'state',
      label: 'الحالة',
      value: (r) => r.status ?? r.state,
      render: (r) =>
        r.state === 'done' ? <Badge tone={statusTone(r.statusCode!)}>{r.status}</Badge> : r.state === 'running' ? <Badge tone="accent">يعمل · نواة {(r.worker ?? 0) + 1}</Badge> : r.state === 'error' ? <Badge tone="bad" >{r.error?.slice(0, 40)}</Badge> : <Badge>{r.state === 'queued' ? 'في الانتظار' : 'أُلغي'}</Badge>,
    },
    { key: 'obj', label: 'HiGHS', numeric: true, value: (r) => r.objective ?? NaN, render: (r) => fmtNum(r.objective, 6) },
    { key: 'pub', label: 'ARBC المنشور', numeric: true, value: (r) => r.published ?? NaN, render: (r) => fmtNum(r.published, 6) },
    { key: 'rel', label: 'الفرق النسبي', numeric: true, value: (r) => r.rel ?? -1, render: (r) => (r.rel === undefined ? '—' : <span className={r.match ? 'text-good' : 'text-warn'}>{fmtPct(r.rel, 6)}</span>) },
    { key: 'ms', label: 'الزمن', numeric: true, value: (r) => r.ms ?? 0, render: (r) => (r.ms ? fmtMs(r.ms) : '—') },
  ]

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">الحل الجماعي — إعادة إنتاج كل النتائج المنشورة</h1>
        <p className="text-muted">
          شغّل عشرات أو مئات النماذج على <b className="num">{cores}</b> نواة معًا، وقارن كل قيمة هدف بما نشره ARBC في ملفات <Mono>cert.json</Mono>.
        </p>
      </div>
      <Card title="الإعداد">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <Field label="الدراسة">
            <select className={inputCls} value={studyId} onChange={(e) => { setStudyId(e.target.value); setGroup('') }}>
              {manifest?.studies.map((s) => (
                <option key={s.id} value={s.id}>{s.title} ({s.models.length})</option>
              ))}
            </select>
          </Field>
          <Field label="المجموعة">
            <select className={inputCls} value={group} onChange={(e) => setGroup(e.target.value)}>
              <option value="">الكل</option>
              {groups.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </Field>
          <Field label="حد الوقت لكل نموذج (ث)">
            <input type="number" dir="ltr" min={0} className={inputCls} value={timeLimit} onChange={(e) => setTimeLimit(Number(e.target.value))} />
          </Field>
          <Field label="mip_rel_gap" hint="0 = أمثل مطلق (مثل ARBC)">
            <input type="number" dir="ltr" min={0} step={0.0001} className={inputCls} value={gap} onChange={(e) => setGap(e.target.value === '' ? '' : Number(e.target.value))} />
          </Field>
          <Field label="أقصى عدد نماذج" hint="0 = الكل">
            <input type="number" dir="ltr" min={0} className={inputCls} value={limit} onChange={(e) => setLimit(Number(e.target.value))} />
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Toggle checked={onlyPublished} onChange={setOnlyPublished} label="فقط النماذج التي لها نتيجة ARBC منشورة" />
          <span className="text-sm text-muted">
            المختار: <b className="num text-ink">{selection.length}</b> نموذج
          </span>
          <div className="ms-auto flex gap-2">
            {running ? (
              <Button variant="danger" icon={<Square className="size-4" />} onClick={stop}>
                إيقاف الكل
              </Button>
            ) : (
              <Button variant="primary" icon={<Play className="size-4" />} disabled={!selection.length} onClick={() => void go()}>
                شغّل {selection.length} نموذج على {cores} نواة
              </Button>
            )}
          </div>
        </div>
      </Card>

      {rows.length > 0 && (
        <>
          <div className="space-y-2">
            <ProgressBar value={finished / rows.length} tone={running ? 'accent' : 'good'} />
            <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
              <Stat label="منجز" value={`${finished}/${rows.length}`} />
              <Stat label="مطابق لـ ARBC" value={`${matched}/${withPub.length}`} tone={withPub.length && matched === withPub.length ? 'good' : 'warn'} />
              <Stat label="الزمن الفعلي" value={fmtMs(elapsed)} />
              <Stat label="مجموع أزمنة الحل" value={fmtMs(sumMs)} hint="لو شُغّلت واحدًا تلو الآخر" />
              <Stat label="التسريع الفعلي" value={elapsed > 0 && sumMs > 0 ? `${(sumMs / elapsed).toFixed(2)}×` : '—'} tone="accent" hint={`الحد النظري ${cores}×`} />
              <Stat label="الإنتاجية" value={elapsed > 0 ? `${((done.length / elapsed) * 1000).toFixed(2)}/s` : '—'} hint="نموذج في الثانية" />
            </div>
          </div>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Card title={<span className="flex items-center gap-2"><Layers className="size-4" />النتائج</span>}>
              <DataTable rows={rows} columns={columns} searchKey={(r) => r.model.name} csvName={`batch-${studyId}.csv`} />
            </Card>
            <div className="space-y-5">
              <Card title={<span className="flex items-center gap-2"><Gauge className="size-4" />زمن كل نموذج</span>}>
                <TimeBars data={done.map((r) => ({ name: r.model.name, ms: r.ms ?? 0 }))} />
              </Card>
              <Card title="خريطة التقدّم">
                <div className="flex flex-wrap gap-1" dir="ltr">
                  {rows.map((r, i) => (
                    <span
                      key={i}
                      title={`${r.model.name} · ${r.status ?? r.state}`}
                      className={cx(
                        'size-3 rounded-sm',
                        r.state === 'queued' && 'bg-line',
                        r.state === 'running' && 'pulse-dot bg-accent',
                        r.state === 'done' && (r.match === false ? 'bg-warn' : 'bg-good'),
                        (r.state === 'error' || r.state === 'cancelled') && 'bg-bad',
                      )}
                    />
                  ))}
                </div>
                <p className="mt-3 text-xs text-faint">أخضر = مطابق · أصفر = مختلف عن ARBC · أحمر = خطأ/أُلغي</p>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
