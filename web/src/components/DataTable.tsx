import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react'
import { Button, cx, download, inputCls } from './ui'
import { useT } from '../lib/i18n'

export interface Column<R> {
  key: string
  label: string
  numeric?: boolean
  value: (r: R) => number | string
  render?: (r: R) => ReactNode
}

/** Sortable, searchable, paged table that can export everything it holds to CSV. */
export function DataTable<R>({ rows, columns, searchKey, filters, csvName, pageSize = 50 }: {
  rows: R[]
  columns: Column<R>[]
  searchKey?: (r: R) => string
  filters?: ReactNode
  csvName?: string
  pageSize?: number
}) {
  const t = useT()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null)
  const [page, setPage] = useState(0)
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    let out = needle && searchKey ? rows.filter((r) => searchKey(r).toLowerCase().includes(needle)) : rows
    if (sort) {
      const col = columns.find((c) => c.key === sort.key)!
      out = [...out].sort((a, b) => {
        const va = col.value(a)
        const vb = col.value(b)
        return (typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb))) * sort.dir
      })
    }
    return out
  }, [rows, q, sort, columns, searchKey])
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const p = Math.min(page, pages - 1)
  const view = filtered.slice(p * pageSize, (p + 1) * pageSize)

  const exportCsv = () => {
    const esc = (v: unknown) => {
      const s = String(v)
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    const lines = [columns.map((c) => esc(c.key)).join(','), ...filtered.map((r) => columns.map((c) => esc(c.value(r))).join(','))]
    download(csvName ?? 'table.csv', '\ufeff' + lines.join('\n'), 'text/csv')
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {searchKey && (
          <div className="relative min-w-48 flex-1">
            <Search className="pointer-events-none absolute start-3 top-2.5 size-4 text-faint" />
            <input
              className={cx(inputCls, 'ps-9')}
              placeholder={t('بحث بالاسم…', 'Search by name…')}
              value={q}
              dir="ltr"
              onChange={(e) => {
                setQ(e.target.value)
                setPage(0)
              }}
            />
          </div>
        )}
        {filters}
        {csvName && (
          <Button size="sm" variant="ghost" icon={<Download className="size-4" />} onClick={exportCsv}>
            CSV
          </Button>
        )}
      </div>
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full text-sm">
          <thead className="bg-surface-2/70 text-xs text-muted">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={cx('px-3 py-2 font-medium whitespace-nowrap', c.numeric ? 'text-end' : 'text-start')}>
                  <button
                    className="inline-flex items-center gap-1 hover:text-ink"
                    onClick={() => setSort((s) => (s?.key === c.key ? (s.dir === 1 ? { key: c.key, dir: -1 } : null) : { key: c.key, dir: 1 }))}
                  >
                    {c.label}
                    {sort?.key === c.key && (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.map((r, i) => (
              <tr key={i} className="border-t border-line hover:bg-surface-2/40">
                {columns.map((c) => (
                  <td key={c.key} className={cx('px-3 py-1.5 whitespace-nowrap', c.numeric && 'num text-end font-mono text-[13px]')}>
                    {c.numeric ? <span dir="ltr">{c.render ? c.render(r) : c.value(r)}</span> : c.render ? c.render(r) : c.value(r)}
                  </td>
                ))}
              </tr>
            ))}
            {view.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="px-3 py-6 text-center text-muted">
                  {t('لا توجد صفوف', 'No rows')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-xs text-muted">
        <span className="num">
          {filtered.length.toLocaleString('en-US')} {t('صف', 'rows')}
          {filtered.length !== rows.length && ` ${t('من', 'of')} ${rows.length.toLocaleString('en-US')}`}
        </span>
        {pages > 1 && (
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" disabled={p === 0} onClick={() => setPage(p - 1)} aria-label={t('السابق', 'Previous')}>
              <ChevronLeft className="size-4 rtl:-scale-x-100" />
            </Button>
            <span className="num font-mono" dir="ltr">
              {p + 1} / {pages}
            </span>
            <Button size="sm" variant="ghost" disabled={p >= pages - 1} onClick={() => setPage(p + 1)} aria-label={t('التالي', 'Next')}>
              <ChevronRight className="size-4 rtl:-scale-x-100" />
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
