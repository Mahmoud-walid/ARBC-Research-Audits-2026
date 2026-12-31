import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Search } from 'lucide-react'
import { Button, CopyButton, cx, download, inputCls, Toggle } from './ui'
import { useT } from '../lib/i18n'

/** Live solver log. `lines` may be a mutable array; bump `version` to re-render. */
export function LogConsole({ lines, version, height = 'h-80', name = 'highs.log' }: { lines: string[]; version: number; height?: string; name?: string }) {
  const t = useT()
  const [follow, setFollow] = useState(true)
  const [q, setQ] = useState('')
  const box = useRef<HTMLPreElement>(null)
  const shown = useMemo(() => {
    const src = q ? lines.filter((l) => l.toLowerCase().includes(q.toLowerCase())) : lines
    return src.length > 3000 ? src.slice(-3000) : src
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, version, q])
  useEffect(() => {
    if (follow && box.current) box.current.scrollTop = box.current.scrollHeight
  }, [shown, follow])
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-40 flex-1">
          <Search className="pointer-events-none absolute start-3 top-2.5 size-4 text-faint" />
          <input className={cx(inputCls, 'ps-9')} placeholder={t('تصفية السجل…', 'Filter log…')} value={q} onChange={(e) => setQ(e.target.value)} dir="ltr" />
        </div>
        <Toggle checked={follow} onChange={setFollow} label={t('متابعة تلقائية', 'Auto-scroll')} />
        <CopyButton text={lines.join('\n')} />
        <Button size="sm" variant="ghost" icon={<Download className="size-4" />} onClick={() => download(name, lines.join('\n'))}>
          {t('تنزيل', 'Download')}
        </Button>
      </div>
      <pre
        ref={box}
        dir="ltr"
        className={cx('overflow-auto rounded-lg border border-line bg-[#05080f] p-3 font-mono text-[12px] leading-5 text-[#cfe3dc]', height)}
        style={{ textAlign: 'left' }}
      >
        {shown.length ? shown.join('\n') : <span className="text-[#5b6b80]">{t('— لا توجد مخرجات بعد —', '— no output yet —')}</span>}
      </pre>
      <div className="num text-xs text-faint" dir="ltr" style={{ textAlign: 'end' }}>
        {lines.length.toLocaleString('en-US')} lines
      </div>
    </div>
  )
}
