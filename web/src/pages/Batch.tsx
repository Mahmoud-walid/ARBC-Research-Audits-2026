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
import { useT } from '../lib/i18n'
import { statusLabel } from '../lib/labels'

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
  const t = useT()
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
      title: `${t.pick(study?.title)} ${group ? '· ' + group : ''} (${rs.length})`,
      status: `${done.length}/${rs.length} · ${t('مطابق', 'match')} ${done.filter((r) => r.match).length}`,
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
    { key: 'name', label: t('النموذج', 'Model'), value: (r) => r.model.name, render: (r) => <a className="hover:text-accent" href={href('studio', { model: r.model.id })}><Mono>{r.model.name}</Mono></a> },
    {
      key: 'state',
      label: t('الحالة', 'Status'),
      value: (r) => r.status ?? r.state,
      render: (r) =>
        r.state === 'done' ? <Badge tone={statusTone(r.statusCode!)}>{statusLabel(r.statusCode, r.status, t.lang)}</Badge> : r.state === 'running' ? <Badge tone="accent">{t('يعمل · نواة', 'Running · core')} {(r.worker ?? 0) + 1}</Badge> : r.state === 'error' ? <Badge tone="bad" >{r.error?.slice(0, 40)}</Badge> : <Badge>{r.state === 'queued' ? t('في الانتظار', 'Queued') : t('أُلغي', 'Cancelled')}</Badge>,
    },
    { key: 'obj', label: 'HiGHS', numeric: true, value: (r) => r.objective ?? NaN, render: (r) => fmtNum(r.objective, 6) },
    { key: 'pub', label: t('ARBC المنشور', 'ARBC published'), numeric: true, value: (r) => r.published ?? NaN, render: (r) => fmtNum(r.published, 6) },
    { key: 'rel', label: t('الفرق النسبي', 'Relative diff'), numeric: true, value: (r) => r.rel ?? -1, render: (r) => (r.rel === undefined ? '—' : <span className={r.match ? 'text-good' : 'text-warn'}>{fmtPct(r.rel, 6)}</span>) },
    { key: 'ms', label: t('الزمن', 'Time'), numeric: true, value: (r) => r.ms ?? 0, render: (r) => (r.ms ? fmtMs(r.ms) : '—') },
  ]

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t('الحل الجماعي — إعادة إنتاج كل النتائج المنشورة', 'Batch solve — reproduce every published result')}</h1>
        <p className="text-muted">
          {t(`شغّل عشرات أو مئات النماذج على ${cores} نواة معًا، وقارن كل قيمة هدف بما نشره ARBC في ملفات`, `Run dozens or hundreds of models on ${cores} cores at once and compare every objective with what ARBC published in its`)} <Mono>cert.json</Mono> {t('', 'files')}.
        </p>
      </div>
      <Card title={t('الإعداد', 'Setup')}>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <Field label={t('الدراسة', 'Study')}>
            <select className={inputCls} value={studyId} onChange={(e) => { setStudyId(e.target.value); setGroup('') }}>
              {manifest?.studies.map((s) => (
                <option key={s.id} value={s.id}>{t.pick(s.title)} ({s.models.length})</option>
              ))}
            </select>
          </Field>
          <Field label={t('المجموعة', 'Group')}>
            <select className={inputCls} value={group} onChange={(e) => setGroup(e.target.value)}>
              <option value="">{t('الكل', 'All')}</option>
              {groups.map((g) => (
                <option key={g} value={g}>{t.pick(study?.models.find((m) => m.group === g)?.groupLabel) || g}</option>
              ))}
            </select>
          </Field>
          <Field label={t('حد الوقت لكل نموذج (ث)', 'Time limit per model (s)')}>
            <input type="number" dir="ltr" min={0} className={inputCls} value={timeLimit} onChange={(e) => setTimeLimit(Number(e.target.value))} />
          </Field>
          <Field label="mip_rel_gap" hint={t('0 = أمثل مطلق (مثل ARBC)', '0 = proven optimum (like ARBC)')}>
            <input type="number" dir="ltr" min={0} step={0.0001} className={inputCls} value={gap} onChange={(e) => setGap(e.target.value === '' ? '' : Number(e.target.value))} />
          </Field>
          <Field label={t('أقصى عدد نماذج', 'Max models')} hint={t('0 = الكل', '0 = all')}>
            <input type="number" dir="ltr" min={0} className={inputCls} value={limit} onChange={(e) => setLimit(Number(e.target.value))} />
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Toggle checked={onlyPublished} onChange={setOnlyPublished} label={t('فقط النماذج التي لها نتيجة ARBC منشورة', 'Only models with a published ARBC result')} />
          <span className="text-sm text-muted">
            {t('المختار', 'Selected')}: <b className="num text-ink">{selection.length}</b> {t('نموذج', 'models')}
          </span>
          <div className="ms-auto flex gap-2">
            {running ? (
              <Button variant="danger" icon={<Square className="size-4" />} onClick={stop}>
                {t('إيقاف الكل', 'Stop all')}
              </Button>
            ) : (
              <Button variant="primary" icon={<Play className="size-4" />} disabled={!selection.length} onClick={() => void go()}>
                {t(`شغّل ${selection.length} نموذج على ${cores} نواة`, `Run ${selection.length} models on ${cores} cores`)}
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
              <Stat label={t('منجز', 'Done')} value={`${finished}/${rows.length}`} />
              <Stat label={t('مطابق لـ ARBC', 'Matches ARBC')} value={`${matched}/${withPub.length}`} tone={withPub.length && matched === withPub.length ? 'good' : 'warn'} />
              <Stat label={t('الزمن الفعلي', 'Wall time')} value={fmtMs(elapsed)} />
              <Stat label={t('مجموع أزمنة الحل', 'Sum of solve times')} value={fmtMs(sumMs)} hint={t('لو شُغّلت واحدًا تلو الآخر', 'if run one after another')} />
              <Stat label={t('التسريع الفعلي', 'Actual speed-up')} value={elapsed > 0 && sumMs > 0 ? `${(sumMs / elapsed).toFixed(2)}×` : '—'} tone="accent" hint={`${t('الحد النظري', 'ideal')} ${cores}×`} />
              <Stat label={t('الإنتاجية', 'Throughput')} value={elapsed > 0 ? `${((done.length / elapsed) * 1000).toFixed(2)}/s` : '—'} hint={t('نموذج في الثانية', 'models per second')} />
            </div>
          </div>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Card title={<span className="flex items-center gap-2"><Layers className="size-4" />{t('النتائج', 'Results')}</span>}>
              <DataTable rows={rows} columns={columns} searchKey={(r) => r.model.name} csvName={`batch-${studyId}.csv`} />
            </Card>
            <div className="space-y-5">
              <Card title={<span className="flex items-center gap-2"><Gauge className="size-4" />{t('زمن كل نموذج', 'Time per model')}</span>}>
                <TimeBars data={done.map((r) => ({ name: r.model.name, ms: r.ms ?? 0 }))} />
              </Card>
              <Card title={t('خريطة التقدّم', 'Progress map')}>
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
                <p className="mt-3 text-xs text-faint">{t('أخضر = مطابق · أصفر = مختلف عن ARBC · أحمر = خطأ/أُلغي', 'green = match · amber = differs from ARBC · red = error/cancelled')}</p>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
