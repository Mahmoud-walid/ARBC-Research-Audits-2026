import { useMemo, useState } from 'react'
import { Download, History as HistoryIcon, Trash2 } from 'lucide-react'
import { clearHistory, useHistory, type HistoryEntry } from '../lib/store'
import { DataTable, type Column } from '../components/DataTable'
import { Badge, Button, Card, download, Empty, fmtMs, fmtNum, Segmented } from '../components/ui'
import { dateLocale, L, useT } from '../lib/i18n'

const KIND: Record<HistoryEntry['kind'], L> = { solve: L('حل', 'Solve'), portfolio: L('سباق', 'Race'), batch: L('جماعي', 'Batch'), verify: L('تدقيق', 'Verify') }

export default function HistoryPage() {
  const t = useT()
  const h = useHistory()
  const [kind, setKind] = useState<'all' | HistoryEntry['kind']>('all')
  const rows = useMemo(() => (kind === 'all' ? h : h.filter((e) => e.kind === kind)), [h, kind])
  const cols: Column<HistoryEntry>[] = [
    { key: 'at', label: t('الوقت', 'Time'), value: (e) => e.at, render: (e) => <span className="num text-muted">{new Date(e.at).toLocaleString(dateLocale(t.lang))}</span> },
    { key: 'kind', label: t('النوع', 'Kind'), value: (e) => e.kind, render: (e) => <Badge tone={e.kind === 'verify' ? 'accent' : e.kind === 'batch' ? 'info' : 'neutral'}>{t.pick(KIND[e.kind])}</Badge> },
    { key: 'title', label: t('العنوان', 'Title'), value: (e) => e.title, render: (e) => <bdi>{e.title}</bdi> },
    { key: 'status', label: t('النتيجة', 'Result'), value: (e) => e.status },
    { key: 'obj', label: t('الهدف', 'Objective'), numeric: true, value: (e) => e.objective ?? NaN, render: (e) => fmtNum(e.objective, 6) },
    { key: 'ms', label: t('الزمن', 'Time'), numeric: true, value: (e) => e.wallMs, render: (e) => fmtMs(e.wallMs) },
    { key: 'cores', label: t('أنوية', 'Cores'), numeric: true, value: (e) => e.cores },
  ]
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('السجل', 'History')}</h1>
          <p className="text-muted">{t('آخر 200 عملية، محفوظة في متصفحك فقط.', 'The last 200 runs, stored only in your browser.')}</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" icon={<Download className="size-4" />} disabled={!h.length} onClick={() => download('arbc-lab-history.json', JSON.stringify(h, null, 2), 'application/json')}>
            {t('تصدير JSON', 'Export JSON')}
          </Button>
          <Button size="sm" variant="danger" icon={<Trash2 className="size-4" />} disabled={!h.length} onClick={() => confirm(t('حذف كل السجل من هذا المتصفح؟', 'Delete the whole history from this browser?')) && clearHistory()}>
            {t('حذف السجل', 'Clear history')}
          </Button>
        </div>
      </div>
      <Card title={<Segmented size="sm" value={kind} onChange={setKind} options={[{ value: 'all', label: `${t('الكل', 'All')} (${h.length})` }, ...(['solve', 'portfolio', 'batch', 'verify'] as const).map((k) => ({ value: k, label: t.pick(KIND[k]) }))]} />}>
        {h.length === 0 ? (
          <Empty icon={<HistoryIcon className="size-8" />} title={t('لا يوجد سجل بعد', 'No history yet')}>
            {t('كل حل أو سباق أو تدقيق تشغّله يظهر هنا تلقائيًا.', 'Every solve, race or verification you run shows up here.')}
          </Empty>
        ) : (
          <DataTable rows={rows} columns={cols} searchKey={(e) => e.title} csvName="history.csv" />
        )}
      </Card>
    </div>
  )
}
