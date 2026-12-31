import { useEffect, useMemo, useState } from 'react'
import { RotateCcw, Search, SlidersHorizontal } from 'lucide-react'
import { KEY_OPTIONS } from '../lib/solve'
import type { OptionDescriptor, OptionValue, SolverOut } from '../workers/protocol'
import { Badge, Button, cx, Field, inputCls } from './ui'

export type OptionDraft = Record<string, OptionValue | ''>

let describePromise: Promise<OptionDescriptor[]> | null = null
/** Ask a throwaway worker for every HiGHS option with its type, default and range. */
export function loadOptionDescriptors(): Promise<OptionDescriptor[]> {
  describePromise ??= new Promise((resolve, reject) => {
    const w = new Worker(new URL('../workers/solver.worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e: MessageEvent<SolverOut>) => {
      if (e.data.type === 'options') {
        resolve(e.data.options)
        w.terminate()
      }
    }
    w.onerror = (e) => reject(new Error(e.message))
    w.postMessage({ type: 'describe' })
  })
  return describePromise
}

function parseValue(type: string, raw: string): OptionValue | '' {
  if (raw === '') return ''
  if (type === 'bool') return raw === 'true'
  if (type === 'integer' || type === 'double') return Number(raw)
  return raw
}

export function SolverOptions({ value, onChange }: { value: OptionDraft; onChange: (v: OptionDraft) => void }) {
  const [all, setAll] = useState<OptionDescriptor[] | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [q, setQ] = useState('')
  useEffect(() => {
    if (showAll && !all) void loadOptionDescriptors().then(setAll)
  }, [showAll, all])
  const set = (k: string, v: OptionValue | '') => onChange({ ...value, [k]: v })
  const changed = Object.entries(value).filter(([, v]) => v !== '').length
  const keyNames = useMemo(() => new Set(KEY_OPTIONS.map((o) => o.name)), [])
  const rest = useMemo(
    () => (all ?? []).filter((o) => !keyNames.has(o.name) && !['output_flag', 'log_to_console', 'log_file', 'solution_file', 'write_solution_to_file', 'write_model_to_file', 'write_model_file', 'read_solution_file', 'read_basis_file', 'write_basis_file', 'write_iis_model_file', 'write_presolved_model_file', 'write_presolved_model_to_file', 'ranging'].includes(o.name) && o.name.includes(q.trim())),
    [all, q, keyNames],
  )

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {KEY_OPTIONS.map((o) => (
          <Field key={o.name} label={<span className="flex items-center gap-1.5">{o.label} <bdi className="font-mono text-[11px] text-faint">{o.name}</bdi></span>} hint={o.hint}>
            {o.kind === 'select' ? (
              <select className={inputCls} value={String(value[o.name] ?? '')} onChange={(e) => set(o.name, e.target.value === '' ? '' : typeof o.choices![0].value === 'number' ? Number(e.target.value) : e.target.value)}>
                <option value="">افتراضي</option>
                {o.choices!.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            ) : o.kind === 'bool' ? (
              <select className={inputCls} value={String(value[o.name] ?? '')} onChange={(e) => set(o.name, e.target.value === '' ? '' : e.target.value === 'true')}>
                <option value="">افتراضي</option>
                <option value="true">نعم</option>
                <option value="false">لا</option>
              </select>
            ) : (
              <input
                type="number"
                dir="ltr"
                className={inputCls}
                min={o.min}
                step={o.step}
                value={value[o.name] === undefined ? '' : String(value[o.name])}
                placeholder="افتراضي"
                onChange={(e) => set(o.name, e.target.value === '' ? '' : Number(e.target.value))}
              />
            )}
          </Field>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <Button size="sm" variant="ghost" icon={<SlidersHorizontal className="size-4" />} onClick={() => setShowAll((s) => !s)}>
          {showAll ? 'إخفاء' : 'كل خيارات HiGHS'} {all && <span className="num font-mono">({all.length})</span>}
        </Button>
        {changed > 0 && (
          <>
            <Badge tone="accent">{changed} خيار مُعدّل</Badge>
            <Button size="sm" variant="ghost" icon={<RotateCcw className="size-4" />} onClick={() => onChange({})}>
              استعادة الافتراضي
            </Button>
          </>
        )}
      </div>
      {showAll && (
        <div className="space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-2.5 size-4 text-faint" />
            <input className={cx(inputCls, 'ps-9')} dir="ltr" placeholder="mip_, simplex_, ipm_ …" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {!all && <p className="text-sm text-muted">جارٍ قراءة الخيارات من HiGHS…</p>}
          <div className="max-h-96 overflow-y-auto rounded-lg border border-line">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-surface-2 text-xs text-muted">
                <tr>
                  <th className="px-3 py-2 text-start font-medium">الخيار</th>
                  <th className="px-3 py-2 text-start font-medium">النوع</th>
                  <th className="px-3 py-2 text-start font-medium">الافتراضي / المدى</th>
                  <th className="px-3 py-2 text-start font-medium">القيمة</th>
                </tr>
              </thead>
              <tbody>
                {rest.map((o) => (
                  <tr key={o.name} className="border-t border-line">
                    <td className="px-3 py-1.5 font-mono text-[12px]" dir="ltr" style={{ textAlign: 'start' }}>{o.name}</td>
                    <td className="px-3 py-1.5 text-xs text-muted">{o.type}</td>
                    <td className="num px-3 py-1.5 font-mono text-[12px] text-faint" dir="ltr" style={{ textAlign: 'start' }}>
                      {String(o.default)}
                      {o.minimum !== undefined && ` [${o.minimum}, ${o.maximum === Infinity ? '∞' : o.maximum}]`}
                    </td>
                    <td className="px-3 py-1">
                      {o.type === 'bool' ? (
                        <select className={cx(inputCls, 'h-8')} value={String(value[o.name] ?? '')} onChange={(e) => set(o.name, parseValue('bool', e.target.value))}>
                          <option value="">—</option>
                          <option value="true">true</option>
                          <option value="false">false</option>
                        </select>
                      ) : (
                        <input className={cx(inputCls, 'h-8')} dir="ltr" value={value[o.name] === undefined ? '' : String(value[o.name])} placeholder="—" onChange={(e) => set(o.name, parseValue(o.type, e.target.value))} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
