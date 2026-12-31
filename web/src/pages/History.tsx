import { useMemo, useState } from 'react'
import { Download, History as HistoryIcon, Trash2 } from 'lucide-react'
import { clearHistory, useHistory, type HistoryEntry } from '../lib/store'
import { DataTable, type Column } from '../components/DataTable'
import { Badge, Button, Card, download, Empty, fmtMs, fmtNum, Segmented } from '../components/ui'

const KIND: Record<HistoryEntry['kind'], string> = { solve: 'حل', portfolio: 'سباق', batch: 'جماعي', verify: 'تدقيق' }

export default function HistoryPage() {
  const h = useHistory()
  const [kind, setKind] = useState<'all' | HistoryEntry['kind']>('all')
  const rows = useMemo(() => (kind === 'all' ? h : h.filter((e) => e.kind === kind)), [h, kind])
  const cols: Column<HistoryEntry>[] = [
    { key: 'at', label: 'الوقت', value: (e) => e.at, render: (e) => <span className="num text-muted">{new Date(e.at).toLocaleString('ar-EG-u-nu-latn')}</span> },
    { key: 'kind', label: 'النوع', value: (e) => e.kind, render: (e) => <Badge tone={e.kind === 'verify' ? 'accent' : e.kind === 'batch' ? 'info' : 'neutral'}>{KIND[e.kind]}</Badge> },
    { key: 'title', label: 'العنوان', value: (e) => e.title, render: (e) => <bdi>{e.title}</bdi> },
    { key: 'status', label: 'النتيجة', value: (e) => e.status },
    { key: 'obj', label: 'الهدف', numeric: true, value: (e) => e.objective ?? NaN, render: (e) => fmtNum(e.objective, 6) },
    { key: 'ms', label: 'الزمن', numeric: true, value: (e) => e.wallMs, render: (e) => fmtMs(e.wallMs) },
    { key: 'cores', label: 'أنوية', numeric: true, value: (e) => e.cores },
  ]
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">السجل</h1>
          <p className="text-muted">آخر 200 عملية، محفوظة في متصفحك فقط.</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" icon={<Download className="size-4" />} disabled={!h.length} onClick={() => download('arbc-lab-history.json', JSON.stringify(h, null, 2), 'application/json')}>
            تصدير JSON
          </Button>
          <Button size="sm" variant="danger" icon={<Trash2 className="size-4" />} disabled={!h.length} onClick={() => confirm('حذف كل السجل من هذا المتصفح؟') && clearHistory()}>
            حذف السجل
          </Button>
        </div>
      </div>
      <Card title={<Segmented size="sm" value={kind} onChange={setKind} options={[{ value: 'all', label: `الكل (${h.length})` }, ...(['solve', 'portfolio', 'batch', 'verify'] as const).map((k) => ({ value: k, label: KIND[k] }))]} />}>
        {h.length === 0 ? (
          <Empty icon={<HistoryIcon className="size-8" />} title="لا يوجد سجل بعد">
            كل حل أو سباق أو تدقيق تشغّله يظهر هنا تلقائيًا.
          </Empty>
        ) : (
          <DataTable rows={rows} columns={cols} searchKey={(e) => e.title} csvName="history.csv" />
        )}
      </Card>
    </div>
  )
}
