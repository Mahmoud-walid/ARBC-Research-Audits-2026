import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { BookOpen, Download, Info, Lightbulb, TriangleAlert } from 'lucide-react'
import { GUIDE, type Block } from '../content/guide'
import { CopyButton, cx } from '../components/ui'
import { REPO_URL } from '../lib/library'
import { useT } from '../lib/i18n'

/** Renders the tiny inline markup used in guide strings: **bold**, `code`, [text](url). */
function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g)
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('**') && p.endsWith('**')) return <b key={i} className="font-semibold text-ink">{p.slice(2, -2)}</b>
        if (p.startsWith('`') && p.endsWith('`'))
          return (
            <code key={i} dir="ltr" className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[0.85em] text-ink">
              {p.slice(1, -1)}
            </code>
          )
        const m = p.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
        if (m)
          return (
            <a key={i} href={m[2]} target="_blank" rel="noreferrer" dir="auto" className="break-all text-accent hover:underline">
              {m[1]}
            </a>
          )
        return <Fragment key={i}>{p}</Fragment>
      })}
    </>
  )
}

function BlockView({ b }: { b: Block }) {
  const t = useT()
  switch (b.type) {
    case 'p':
      return (
        <p className="leading-relaxed text-muted">
          <Inline text={t.pick(b.text)} />
        </p>
      )
    case 'h':
      return (
        <h3 className="pt-2 font-semibold">
          <Inline text={t.pick(b.text)} />
        </h3>
      )
    case 'steps':
      return (
        <ol className="space-y-2">
          {b.items.map((it, i) => (
            <li key={i} className="flex gap-3">
              <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft font-mono text-xs font-bold text-accent">{i + 1}</span>
              <span className="leading-relaxed text-muted">
                <Inline text={t.pick(it)} />
              </span>
            </li>
          ))}
        </ol>
      )
    case 'list':
      return (
        <ul className="list-disc space-y-1.5 ps-5 text-muted marker:text-faint">
          {b.items.map((it, i) => (
            <li key={i} className="leading-relaxed">
              <Inline text={t.pick(it)} />
            </li>
          ))}
        </ul>
      )
    case 'table':
      return (
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-surface-2/70 text-xs text-muted">
              <tr>
                {b.head.map((h, i) => (
                  <th key={i} className="px-3 py-2 text-start font-medium whitespace-nowrap">
                    {t.pick(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r, i) => (
                <tr key={i} className="border-t border-line align-top">
                  {r.map((c, j) => (
                    <td key={j} className={cx('px-3 py-2 leading-relaxed', j === 0 ? 'whitespace-nowrap text-ink' : 'text-muted')}>
                      <Inline text={t.pick(c)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    case 'code':
      return (
        <div className="relative" dir="ltr">
          <pre dir="ltr" className="overflow-x-auto rounded-lg border border-line bg-[#05080f] p-3 pe-24 font-mono text-[13px] leading-6 text-[#cfe3dc]" style={{ textAlign: 'left' }}>
            {b.code}
          </pre>
          <div className="absolute end-2 top-2">
            <CopyButton text={b.code} />
          </div>
        </div>
      )
    case 'note': {
      const cfg: Record<typeof b.tone, [string, ReactNode]> = {
        info: ['border-info/30 bg-info-soft', <Info key="i" className="mt-0.5 size-4 shrink-0 text-info" />],
        tip: ['border-good/30 bg-good-soft', <Lightbulb key="t" className="mt-0.5 size-4 shrink-0 text-good" />],
        warn: ['border-warn/30 bg-warn-soft', <TriangleAlert key="w" className="mt-0.5 size-4 shrink-0 text-warn" />],
      }
      return (
        <div className={cx('flex gap-2.5 rounded-lg border px-4 py-3 text-sm leading-relaxed', cfg[b.tone][0])}>
          {cfg[b.tone][1]}
          <span>
            <Inline text={t.pick(b.text)} />
          </span>
        </div>
      )
    }
  }
}

export default function Guide() {
  const t = useT()
  const [active, setActive] = useState(GUIDE[0].id)
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (vis[0]) setActive(vis[0].target.id)
      },
      { rootMargin: '-80px 0px -60% 0px' },
    )
    GUIDE.forEach((s) => {
      const el = document.getElementById(s.id)
      if (el) obs.observe(el)
    })
    return () => obs.disconnect()
  }, [])
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const mdFile = t.lang === 'ar' ? 'USER_GUIDE.md' : 'USER_GUIDE.en.md'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <BookOpen className="size-6 text-accent" />
            {t('دليل الاستخدام', 'User guide')}
          </h1>
          <p className="text-muted">{t('كل ما تحتاجه لتشغيل الموقع واستخدام كل صفحة فيه.', 'Everything you need to run the site and use every page.')}</p>
        </div>
        <a href={`${REPO_URL}/blob/main/web/${mdFile}`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm hover:bg-surface-2">
          <Download className="size-4" />
          {t('نسخة Markdown على GitHub', 'Markdown version on GitHub')}
        </a>
      </div>

      <div className="grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
        <nav className="min-w-0 lg:sticky lg:top-20 lg:self-start" aria-label={t('محتويات الدليل', 'Guide contents')}>
          <ol className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
            {GUIDE.map((s, i) => (
              <li key={s.id}>
                <button
                  onClick={() => go(s.id)}
                  className={cx(
                    'flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-start text-sm whitespace-nowrap transition-colors lg:whitespace-normal',
                    active === s.id ? 'bg-accent-soft text-ink' : 'text-muted hover:text-ink',
                  )}
                >
                  <span className="num font-mono text-xs text-faint">{i + 1}</span>
                  {t.pick(s.title)}
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <div className="min-w-0 space-y-5">
          {GUIDE.map((s, i) => (
            <section key={s.id} id={s.id} className="scroll-mt-20 rounded-xl border border-line bg-surface p-5 md:p-6">
              <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
                <span className="num font-mono text-accent">{i + 1}.</span>
                {t.pick(s.title)}
              </h2>
              <div className="space-y-4">
                {s.blocks.map((b, k) => (
                  <BlockView key={k} b={b} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
