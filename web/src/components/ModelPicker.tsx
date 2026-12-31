import { useEffect, useMemo, useState } from 'react'
import { Database, FileUp, PenLine, Search, ShieldCheck } from 'lucide-react'
import { fmtBytes, loadManifest, type LibraryModel, type Manifest, type Study } from '../lib/library'
import { Badge, cx, inputCls, Segmented } from './ui'
import { useT } from '../lib/i18n'

export type PickedModel =
  | { kind: 'library'; study: Study; model: LibraryModel }
  | { kind: 'text'; name: string; format: 'mps' | 'lp'; text: string; origin: 'file' | 'editor' }

export const pickedName = (p: PickedModel) => (p.kind === 'library' ? p.model.name : p.name)

export const SAMPLE_LP = `\\ Example / مثال: a workshop making chairs and tables (MILP)
Maximize
 profit: 30 chairs + 50 tables
Subject To
 carpentry: chairs + 2 tables <= 40
 finishing: 2 chairs + tables <= 50
Bounds
 chairs >= 0
 tables >= 0
Generals
 chairs tables
End
`

export function detectFormat(name: string, text: string): 'mps' | 'lp' {
  if (/\.lp$/i.test(name)) return 'lp'
  if (/\.mps$/i.test(name)) return 'mps'
  return /^\s*(ROWS|COLUMNS)\s*$/m.test(text) ? 'mps' : 'lp'
}

export function looksMip(p: PickedModel): boolean {
  if (p.kind === 'library') return p.model.stats.ints > 0
  if (p.format === 'mps') return /'MARKER'|^\s*(BV|LI|UI)\s/m.test(p.text)
  return /^\s*(general|generals|gen|integer|integers|binary|binaries|bin)\s*$/im.test(p.text)
}

export function useManifest() {
  const [m, setM] = useState<Manifest | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    loadManifest().then(setM, (e: Error) => setErr(e.message))
  }, [])
  return { manifest: m, error: err }
}

export function ModelPicker({ value, onChange, requireProof = false, initialId }: {
  value: PickedModel | null
  onChange: (p: PickedModel) => void
  requireProof?: boolean
  initialId?: string | null
}) {
  const t = useT()
  const { manifest, error } = useManifest()
  const [tab, setTab] = useState<'library' | 'file' | 'editor'>('library')
  const [studyId, setStudyId] = useState<string>('steel')
  const [group, setGroup] = useState<string>('')
  const [q, setQ] = useState('')
  const [editor, setEditor] = useState(SAMPLE_LP)
  const [edFormat, setEdFormat] = useState<'lp' | 'mps'>('lp')
  const [drag, setDrag] = useState(false)

  useEffect(() => {
    if (!manifest || !initialId) return
    for (const s of manifest.studies) {
      const m = s.models.find((x) => x.id === initialId)
      if (m) {
        setStudyId(s.id)
        setGroup(m.group)
        onChange({ kind: 'library', study: s, model: m })
        return
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest, initialId])

  const studies = useMemo(() => manifest?.studies.filter((s) => !requireProof || s.models.some((m) => m.proof)) ?? [], [manifest, requireProof])
  const study = studies.find((s) => s.id === studyId) ?? studies[0]
  const groups = useMemo(() => [...new Set(study?.models.map((m) => m.group) ?? [])], [study])
  const models = useMemo(() => {
    if (!study) return []
    const needle = q.trim().toLowerCase()
    return study.models.filter((m) => (!requireProof || m.proof) && (!group || m.group === group || groups.length < 2) && (!needle || m.name.toLowerCase().includes(needle)))
  }, [study, q, group, groups.length, requireProof])

  const readFile = async (f: File) => {
    const text = await f.text()
    onChange({ kind: 'text', name: f.name, format: detectFormat(f.name, text), text, origin: 'file' })
  }

  return (
    <div className="space-y-3">
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'library', label: <span className="flex items-center gap-1.5"><Database className="size-4" />{t('مكتبة الأبحاث', 'Research library')}</span> },
          { value: 'file', label: <span className="flex items-center gap-1.5"><FileUp className="size-4" />{t('رفع ملف', 'Upload file')}</span> },
          ...(requireProof ? [] : [{ value: 'editor' as const, label: <span className="flex items-center gap-1.5"><PenLine className="size-4" />{t('كتابة نموذج', 'Write a model')}</span> }]),
        ]}
      />

      {tab === 'library' && (
        <div className="space-y-3">
          {error && <p className="text-sm text-bad">{t('تعذّر تحميل المكتبة', 'Could not load the library')}: {error}</p>}
          {!manifest && !error && <p className="text-sm text-muted">{t('جارٍ تحميل المكتبة…', 'Loading library…')}</p>}
          <div className="flex flex-wrap gap-1.5">
            {studies.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  setStudyId(s.id)
                  setGroup('')
                }}
                className={cx(
                  'rounded-lg border px-3 py-1.5 text-start text-sm transition-colors',
                  study?.id === s.id ? 'border-accent bg-accent-soft text-ink' : 'border-line text-muted hover:text-ink',
                )}
              >
                {t.pick(s.title)}
                <span className="num ms-1.5 font-mono text-xs text-faint">{s.models.filter((m) => !requireProof || m.proof).length}</span>
              </button>
            ))}
          </div>
          {study && <p className="text-xs text-faint">{t.pick(study.org)} · {study.kind}</p>}
          <div className="flex flex-wrap gap-2">
            {groups.length > 1 && (
              <select className={cx(inputCls, 'w-auto')} value={group} onChange={(e) => setGroup(e.target.value)} aria-label={t('المجموعة', 'Group')}>
                <option value="">{t('كل المجموعات', 'All groups')}</option>
                {groups.map((g) => (
                  <option key={g} value={g}>{t.pick(study?.models.find((m) => m.group === g)?.groupLabel) || g}</option>
                ))}
              </select>
            )}
            <div className="relative min-w-40 flex-1">
              <Search className="pointer-events-none absolute start-3 top-2.5 size-4 text-faint" />
              <input className={cx(inputCls, 'ps-9')} placeholder={t('ابحث باسم النموذج…', 'Search models…')} value={q} onChange={(e) => setQ(e.target.value)} dir="auto" />
            </div>
          </div>
          <div className="max-h-80 overflow-y-auto rounded-lg border border-line">
            {models.length === 0 && <p className="p-4 text-sm text-muted">{t('لا توجد نماذج مطابقة.', 'No matching models.')}</p>}
            {models.slice(0, 400).map((m) => {
              const sel = value?.kind === 'library' && value.model.id === m.id
              return (
                <button
                  key={m.id}
                  onClick={() => onChange({ kind: 'library', study: study!, model: m })}
                  className={cx('flex w-full items-center gap-3 border-b border-line px-3 py-2 text-start last:border-0 hover:bg-surface-2', sel && 'bg-accent-soft')}
                >
                  <span className={cx('size-2 shrink-0 rounded-full', sel ? 'bg-accent' : 'bg-line')} />
                  <bdi className="num min-w-0 flex-1 truncate font-mono text-sm" dir="ltr" style={{ textAlign: 'start' }}>{m.name}</bdi>
                  <span className="num hidden font-mono text-xs text-faint sm:inline" dir="ltr">
                    {m.stats.cols}×{m.stats.rows}
                  </span>
                  {m.stats.ints > 0 ? <Badge tone="info">MILP · {m.stats.ints}</Badge> : <Badge>LP</Badge>}
                  {m.proof && (
                    <Badge tone="accent">
                      <ShieldCheck className="size-3" />
                      {t('شهادة', 'cert')}
                    </Badge>
                  )}
                </button>
              )
            })}
            {models.length > 400 && <p className="p-2 text-center text-xs text-faint">{t('يُعرض أول 400 — استخدم البحث للتصفية', 'Showing the first 400 — use search to filter')}</p>}
          </div>
        </div>
      )}

      {tab === 'file' && (
        <label
          onDragOver={(e) => {
            e.preventDefault()
            setDrag(true)
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDrag(false)
            const f = e.dataTransfer.files[0]
            if (f) void readFile(f)
          }}
          className={cx('flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center', drag ? 'border-accent bg-accent-soft' : 'border-line hover:border-faint')}
        >
          <FileUp className="size-8 text-faint" />
          <span className="font-medium">{t('اسحب ملف النموذج هنا أو اضغط للاختيار', 'Drop a model file here, or click to choose')}</span>
          <span className="text-sm text-muted">{t('صيغ مدعومة: MPS (ثابت أو حر) و CPLEX LP — الملف لا يغادر جهازك', 'Supported: MPS (fixed or free) and CPLEX LP — the file never leaves your device')}</span>
          <input type="file" accept=".mps,.lp,.txt,.MPS,.LP" className="sr-only" onChange={(e) => e.target.files?.[0] && void readFile(e.target.files[0])} />
          {value?.kind === 'text' && value.origin === 'file' && (
            <span className="mt-2 text-sm">
              {t('المحدد', 'Selected')}: <bdi className="font-mono">{value.name}</bdi> · {value.format.toUpperCase()} · {fmtBytes(value.text.length)}
            </span>
          )}
        </label>
      )}

      {tab === 'editor' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Segmented size="sm" value={edFormat} onChange={setEdFormat} options={[{ value: 'lp', label: 'CPLEX LP' }, { value: 'mps', label: 'MPS' }]} />
            <button
              className="text-sm text-accent hover:underline"
              onClick={() => onChange({ kind: 'text', name: `editor.${edFormat}`, format: edFormat, text: editor, origin: 'editor' })}
            >
              {t('استخدام هذا النموذج', 'Use this model')}
            </button>
          </div>
          <textarea
            dir="ltr"
            spellCheck={false}
            value={editor}
            onChange={(e) => {
              setEditor(e.target.value)
              onChange({ kind: 'text', name: `editor.${edFormat}`, format: edFormat, text: e.target.value, origin: 'editor' })
            }}
            className="h-64 w-full rounded-lg border border-line bg-surface-2/60 p-3 font-mono text-[13px] leading-6 text-ink focus:border-accent focus:outline-none"
            style={{ textAlign: 'left' }}
          />
        </div>
      )}
    </div>
  )
}
