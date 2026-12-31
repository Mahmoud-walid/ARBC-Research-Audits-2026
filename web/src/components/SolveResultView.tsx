import { useMemo, useState } from 'react'
import { Download, ShieldCheck } from 'lucide-react'
import type { SolveResult } from '../workers/protocol'
import type { Published } from '../lib/library'
import { compareToPublished } from '../lib/solve'
import { href } from '../lib/router'
import { DataTable, type Column } from './DataTable'
import { useT } from '../lib/i18n'
import { statusLabel } from '../lib/labels'
import { Badge, Button, Card, download, fmtMs, fmtNum, fmtPct, KeyVal, Mono, Segmented, Stat, Toggle } from './ui'

export function statusTone(code: number): 'good' | 'bad' | 'warn' | 'info' {
  if (code === 7) return 'good'
  if (code === 8 || code === 9 || code === 10 || (code >= 1 && code <= 5)) return 'bad'
  if (code === 13 || code === 14 || code === 16 || code === 17) return 'warn'
  return 'info'
}

const VTYPE = { ar: ['مستمر', 'صحيح', 'شبه مستمر', 'شبه صحيح', 'صحيح ضمني'], en: ['continuous', 'integer', 'semi-continuous', 'semi-integer', 'implicit integer'] }

interface ColRow {
  i: number
  name: string
  type: number
  value: number
  lower: number
  upper: number
  cost: number
  dual: number
}
interface RowRow {
  i: number
  name: string
  value: number
  lower: number
  upper: number
  dual: number
  slack: number
}

export function SolveResultView({ result, name, published, modelId, hasProof }: { result: SolveResult; name: string; published?: Published; modelId?: string; hasProof?: boolean }) {
  const t = useT()
  const vtype = VTYPE[t.lang]
  const [tab, setTab] = useState<'cols' | 'rows' | 'info' | 'text'>('cols')
  const [nonzero, setNonzero] = useState(true)
  const [intOnly, setIntOnly] = useState(false)
  const [binding, setBinding] = useState(false)
  const cmp = compareToPublished(result.objective, published?.objective)
  const gap = typeof result.info.mip_gap === 'number' && Number.isFinite(result.info.mip_gap) ? (result.info.mip_gap as number) : null

  const cols = useMemo<ColRow[]>(() => {
    const c = result.cols
    if (!c) return []
    return c.names.map((name, i) => ({ i, name, type: c.integrality[i] ?? 0, value: c.value[i], lower: c.lower[i], upper: c.upper[i], cost: c.cost[i], dual: c.dual[i] }))
  }, [result])
  const rows = useMemo<RowRow[]>(() => {
    const r = result.rows
    if (!r) return []
    return r.names.map((name, i) => {
      const v = r.value[i]
      const slack = Math.min(v - r.lower[i], r.upper[i] - v)
      return { i, name, value: v, lower: r.lower[i], upper: r.upper[i], dual: r.dual[i], slack }
    })
  }, [result])
  const colView = useMemo(() => cols.filter((c) => (!nonzero || Math.abs(c.value) > 1e-9) && (!intOnly || c.type === 1)), [cols, nonzero, intOnly])
  const rowView = useMemo(() => rows.filter((r) => !binding || Math.abs(r.slack) <= 1e-7), [rows, binding])

  const colCols: Column<ColRow>[] = [
    { key: 'name', label: t('المتغير', 'Variable'), value: (r) => r.name, render: (r) => <Mono>{r.name}</Mono> },
    { key: 'type', label: t('النوع', 'Type'), value: (r) => r.type, render: (r) => (r.type === 1 ? <Badge tone="info">{vtype[1]}</Badge> : <span className="text-muted">{vtype[r.type] ?? r.type}</span>) },
    { key: 'value', label: t('القيمة', 'Value'), numeric: true, value: (r) => r.value, render: (r) => fmtNum(r.value, 8) },
    { key: 'lower', label: t('الحد الأدنى', 'Lower'), numeric: true, value: (r) => r.lower, render: (r) => fmtNum(r.lower) },
    { key: 'upper', label: t('الحد الأعلى', 'Upper'), numeric: true, value: (r) => r.upper, render: (r) => fmtNum(r.upper) },
    { key: 'cost', label: t('معامل الهدف', 'Cost'), numeric: true, value: (r) => r.cost, render: (r) => fmtNum(r.cost) },
    ...(!result.isMip ? [{ key: 'dual', label: t('التكلفة المخفّضة', 'Reduced cost'), numeric: true, value: (r: ColRow) => r.dual, render: (r: ColRow) => fmtNum(r.dual) }] : []),
  ]
  const rowCols: Column<RowRow>[] = [
    { key: 'name', label: t('القيد', 'Constraint'), value: (r) => r.name, render: (r) => <Mono>{r.name}</Mono> },
    { key: 'value', label: t('النشاط', 'Activity'), numeric: true, value: (r) => r.value, render: (r) => fmtNum(r.value, 8) },
    { key: 'lower', label: t('الأدنى', 'Lower'), numeric: true, value: (r) => r.lower, render: (r) => fmtNum(r.lower) },
    { key: 'upper', label: t('الأعلى', 'Upper'), numeric: true, value: (r) => r.upper, render: (r) => fmtNum(r.upper) },
    { key: 'slack', label: t('الفائض', 'Slack'), numeric: true, value: (r) => r.slack, render: (r) => (Math.abs(r.slack) <= 1e-7 ? <Badge tone="warn">{t('مُقيِّد', 'binding')}</Badge> : fmtNum(r.slack)) },
    ...(!result.isMip ? [{ key: 'dual', label: t('السعر الظلي', 'Dual value'), numeric: true, value: (r: RowRow) => r.dual, render: (r: RowRow) => fmtNum(r.dual) }] : []),
  ]

  const exportJson = () => {
    const obj = {
      model: name,
      status: result.status,
      objective: result.objective,
      info: result.info,
      dims: result.dims,
      variables: cols.map(({ name, value }) => ({ name, value })),
      constraints: rows.map(({ name, value, dual }) => ({ name, activity: value, dual })),
    }
    download(`${name}.solution.json`, JSON.stringify(obj, null, 2), 'application/json')
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        <Stat label={t('الحالة', 'Status')} value={statusLabel(result.statusCode, result.status, t.lang)} tone={statusTone(result.statusCode)} />
        <Stat label={`${t('قيمة الهدف', 'Objective')} (${result.sense === 'max' ? t('تعظيم', 'max') : t('تقليل', 'min')})`} value={fmtNum(result.objective, 8)} tone="accent" />
        {result.isMip ? (
          <Stat label={t('أفضل حد مُثبَت', 'Best proven bound')} value={fmtNum(result.info.mip_dual_bound as number, 8)} hint={`${t('الفجوة', 'gap')} ${fmtPct(gap, 6)}`} />
        ) : (
          <Stat label={t('تكرارات Simplex / IPM', 'Simplex / IPM iterations')} value={`${fmtNum(result.info.simplex_iteration_count as number, 0)} / ${fmtNum(result.info.ipm_iteration_count as number, 0)}`} />
        )}
        <Stat label={t('زمن الحل', 'Solve time')} value={fmtMs(result.runtimeMs)} hint={`${t('الكلي', 'wall')} ${fmtMs(result.wallMs)}`} />
        <Stat label={t('الحجم', 'Size')} value={`${result.dims.cols}×${result.dims.rows}`} hint={`${fmtNum(result.dims.nnz, 0)} ${t('معامل', 'nonzeros')} · ${result.dims.ints} ${t('صحيح', 'integer')}`} />
        {result.isMip ? <Stat label={t('عقد B&B', 'B&B nodes')} value={fmtNum(result.info.mip_node_count as number, 0)} hint={`${t('أقصى خرق صحيحية', 'max integrality violation')} ${fmtNum(result.info.max_integrality_violation as number)}`} /> : <Stat label={t('أقصى خرق أولي', 'Max primal infeasibility')} value={fmtNum(result.info.max_primal_infeasibility as number)} />}
      </div>

      {published?.objective !== undefined && (
        <div className={`flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border px-4 py-3 text-sm ${cmp?.match ? 'border-good/30 bg-good-soft' : 'border-warn/30 bg-warn-soft'}`}>
          <span className="font-semibold">{t('مقارنة بنتيجة ARBC المنشورة', 'Compared with the published ARBC result')}</span>
          <span>
            ARBC: <Mono>{fmtNum(published.objective, 8)}</Mono>
          </span>
          <span>
            HiGHS ({t('هنا', 'here')}): <Mono>{fmtNum(result.objective, 8)}</Mono>
          </span>
          {cmp && (
            <span>
              {t('الفرق', 'Difference')}: <Mono>{fmtNum(cmp.diff, 6)}</Mono> (<Mono>{fmtPct(cmp.rel, 8)}</Mono>)
            </span>
          )}
          {cmp && <Badge tone={cmp.match ? 'good' : 'warn'}>{cmp.match ? t('مطابق (≤ 10⁻⁶)', 'Match (≤ 10⁻⁶)') : t('غير مطابق — راجع حالة الحل والفجوة', 'Mismatch — check the status and gap')}</Badge>}
          {hasProof && modelId && (
            <a href={href('verify', { model: modelId })} className="ms-auto inline-flex items-center gap-1 text-accent hover:underline">
              <ShieldCheck className="size-4" /> {t('تدقيق شهادة ARBC لهذا النموذج', "Verify ARBC's certificate for this model")}
            </a>
          )}
        </div>
      )}

      <Card
        pad
        title={t('تفاصيل الحل', 'Solution details')}
        actions={
          <>
            <Segmented
              size="sm"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'cols', label: `${t('المتغيرات', 'Variables')} (${cols.length})` },
                { value: 'rows', label: `${t('القيود', 'Constraints')} (${rows.length})` },
                { value: 'info', label: t('معلومات الحل', 'Solver info') },
                { value: 'text', label: t('ملف الحل', 'Solution file') },
              ]}
            />
            <Button size="sm" variant="ghost" icon={<Download className="size-4" />} onClick={exportJson}>
              JSON
            </Button>
          </>
        }
      >
        {tab === 'cols' && (
          <DataTable
            rows={colView}
            columns={colCols}
            searchKey={(r) => r.name}
            csvName={`${name}.variables.csv`}
            filters={
              <>
                <Toggle checked={nonzero} onChange={setNonzero} label={t('غير الصفرية فقط', 'Nonzero only')} />
                {result.isMip && <Toggle checked={intOnly} onChange={setIntOnly} label={t('الصحيحة فقط', 'Integers only')} />}
              </>
            }
          />
        )}
        {tab === 'rows' && <DataTable rows={rowView} columns={rowCols} searchKey={(r) => r.name} csvName={`${name}.constraints.csv`} filters={<Toggle checked={binding} onChange={setBinding} label={t('القيود المُقيِّدة فقط', 'Binding only')} />} />}
        {tab === 'info' && (
          <KeyVal
            rows={Object.entries(result.info).map(([k, v]) => [
              <Mono key={k}>{k}</Mono>,
              <Mono key={k + 'v'}>{typeof v === 'number' ? fmtNum(v, 12) : v}</Mono>,
            ])}
          />
        )}
        {tab === 'text' &&
          (result.solutionText ? (
            <div className="space-y-2">
              <Button size="sm" icon={<Download className="size-4" />} onClick={() => download(`${name}.sol`, result.solutionText!)}>
                {t('تنزيل ملف الحل (HiGHS)', 'Download solution file (HiGHS)')}
              </Button>
              <pre dir="ltr" className="max-h-96 overflow-auto rounded-lg border border-line bg-surface-2/50 p-3 font-mono text-[12px]" style={{ textAlign: 'left' }}>
                {result.solutionText.slice(0, 200_000)}
              </pre>
            </div>
          ) : (
            <p className="text-sm text-muted">{t('غير متاح لهذا الحل.', 'Not available for this solve.')}</p>
          ))}
      </Card>
    </div>
  )
}
