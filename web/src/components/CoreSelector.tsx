import { useEffect, useRef, useState } from 'react'
import { Cpu } from 'lucide-react'
import { HW_CORES, maxCores, setSettings, useSettings } from '../lib/store'
import { usePoolActivity } from '../lib/pools'
import { cx, Toggle } from './ui'

/** Header control: how many CPU cores (= parallel solver workers) the app may use. */
export function CoreSelector() {
  const s = useSettings()
  const act = usePoolActivity()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  const busy = act.solverBusy + act.verifyBusy
  const mc = maxCores()
  const presets = [
    { v: 1, l: 'نواة واحدة' },
    { v: Math.max(1, Math.floor(HW_CORES / 2)), l: 'النصف' },
    { v: Math.max(1, HW_CORES - 1), l: 'الكل عدا واحدة' },
    { v: HW_CORES, l: 'كل الأنوية' },
  ].filter((p, i, a) => a.findIndex((q) => q.v === p.v) === i)

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex h-9 items-center gap-2 rounded-lg border border-line bg-surface-2/60 px-3 text-sm hover:bg-surface-2"
        title="عدد أنوية المعالج التي يستخدمها المحرك"
      >
        <Cpu className="size-4 text-accent" />
        <span className="num font-mono font-semibold" dir="ltr">
          {s.cores}/{HW_CORES}
        </span>
        <span className="hidden text-muted sm:inline">نواة</span>
        <span className="flex gap-0.5" aria-hidden>
          {Array.from({ length: Math.min(s.cores, 16) }).map((_, i) => (
            <span key={i} className={cx('h-3 w-1 rounded-sm', i < busy ? 'pulse-dot bg-accent' : 'bg-line')} />
          ))}
        </span>
      </button>
      {open && (
        <div className="absolute end-0 top-11 z-50 w-80 rounded-xl border border-line bg-surface p-4 shadow-2xl">
          <div className="mb-1 flex items-center justify-between">
            <span className="font-semibold">أنوية المعالج</span>
            <span className="num font-mono text-2xl font-bold text-accent" dir="ltr">
              {s.cores}
            </span>
          </div>
          <p className="mb-3 text-xs leading-relaxed text-muted">
            كل نواة = عامل (Web Worker) مستقل يشغّل نسخة HiGHS خاصة به. تُستخدم في «سباق الإستراتيجيات»، والحل الجماعي، والتدقيق الجماعي، واختبار الأداء.
          </p>
          <input
            type="range"
            min={1}
            max={mc}
            value={s.cores}
            onChange={(e) => setSettings({ cores: Number(e.target.value) })}
            className="w-full"
            aria-label="عدد الأنوية"
          />
          <div className="num mb-3 flex justify-between font-mono text-xs text-faint" dir="ltr">
            <span>1</span>
            <span>{mc}</span>
          </div>
          <div className="mb-3 grid grid-cols-2 gap-1.5">
            {presets.map((p) => (
              <button
                key={p.v}
                onClick={() => setSettings({ cores: p.v })}
                className={cx('rounded-md border px-2 py-1 text-xs', s.cores === p.v ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:text-ink')}
              >
                {p.l} <span className="num font-mono">({p.v})</span>
              </button>
            ))}
          </div>
          <Toggle checked={s.allowOversubscribe} onChange={(v) => setSettings({ allowOversubscribe: v })} label="السماح بأكثر من عدد الأنوية (للتجربة)" />
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3 text-xs text-muted">
            <div>
              محلّل نشط: <b className="num font-mono text-ink">{act.solverBusy}</b> · انتظار <b className="num font-mono text-ink">{act.solverQueued}</b>
            </div>
            <div>
              مدقّق نشط: <b className="num font-mono text-ink">{act.verifyBusy}</b> · انتظار <b className="num font-mono text-ink">{act.verifyQueued}</b>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
