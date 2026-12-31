import { lazy, Suspense, useEffect, useState } from 'react'
import { Activity, BookOpen, Bug, Cpu, FlaskConical, GitBranch, History, Home as HomeIcon, Languages, Layers, Menu, Moon, ShieldCheck, Sun, X } from 'lucide-react'
import { CoreSelector } from './components/CoreSelector'
import { cx } from './components/ui'
import { href, useRoute, type Route } from './lib/router'
import { setSettings, useSettings } from './lib/store'
import { usePoolSizing } from './lib/pools'
import { REPO_URL } from './lib/library'
import { dirOf, L, useT } from './lib/i18n'
import Home from './pages/Home'

const Studio = lazy(() => import('./pages/Studio'))
const Batch = lazy(() => import('./pages/Batch'))
const Verifier = lazy(() => import('./pages/Verifier'))
const AttackLab = lazy(() => import('./pages/AttackLab'))
const Device = lazy(() => import('./pages/Device'))
const HistoryPage = lazy(() => import('./pages/History'))
const Guide = lazy(() => import('./pages/Guide'))

const NAV: { route: Route; label: L; icon: typeof HomeIcon }[] = [
  { route: 'home', label: L('الرئيسية', 'Home'), icon: HomeIcon },
  { route: 'studio', label: L('استوديو الحل', 'Solver studio'), icon: FlaskConical },
  { route: 'batch', label: L('الحل الجماعي', 'Batch solve'), icon: Layers },
  { route: 'verify', label: L('المدقّق', 'Verifier'), icon: ShieldCheck },
  { route: 'lab', label: L('مختبر الثغرات', 'Attack lab'), icon: Bug },
  { route: 'device', label: L('الجهاز والأداء', 'Device & performance'), icon: Cpu },
  { route: 'history', label: L('السجل', 'History'), icon: History },
  { route: 'guide', label: L('الدليل', 'Guide'), icon: BookOpen },
]

export default function App() {
  const { route } = useRoute()
  const s = useSettings()
  const t = useT()
  const [menu, setMenu] = useState(false)
  usePoolSizing()
  useEffect(() => {
    const el = document.documentElement
    el.dataset.theme = s.theme
    el.lang = s.lang
    el.dir = dirOf(s.lang)
  }, [s.theme, s.lang])
  useEffect(() => setMenu(false), [route])
  const title = t.pick(NAV.find((n) => n.route === route)?.label)
  useEffect(() => {
    document.title = route === 'home' ? t('ARBC Lab — مختبر المحلّل والمدقّق', 'ARBC Lab — solver & verifier lab') : `${title} · ARBC Lab`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, title, s.lang])

  const iconBtn = 'grid size-9 place-items-center rounded-lg border border-line bg-surface-2/60 hover:bg-surface-2'
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-3 px-4">
          <a href={href('home')} className="flex shrink-0 items-center gap-2 font-bold">
            <span className="grid size-8 place-items-center rounded-lg bg-accent text-accent-ink">
              <Activity className="size-5" />
            </span>
            <span className="hidden sm:inline">
              ARBC <span className="text-accent">Lab</span>
            </span>
          </a>
          <nav className="hidden flex-1 items-center gap-0.5 xl:flex">
            {NAV.map((n) => (
              <a
                key={n.route}
                href={href(n.route)}
                aria-current={route === n.route ? 'page' : undefined}
                className={cx(
                  'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm whitespace-nowrap transition-colors',
                  route === n.route ? 'bg-surface-2 text-ink' : 'text-muted hover:text-ink',
                )}
              >
                <n.icon className="size-4" />
                {t.pick(n.label)}
              </a>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <CoreSelector />
            <button
              onClick={() => setSettings({ lang: s.lang === 'ar' ? 'en' : 'ar' })}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface-2/60 px-2.5 text-sm hover:bg-surface-2"
              aria-label={t('English', 'العربية')}
              title={t('Switch to English', 'التبديل إلى العربية')}
              lang={s.lang === 'ar' ? 'en' : 'ar'}
            >
              <Languages className="size-4" />
              {s.lang === 'ar' ? 'EN' : 'ع'}
            </button>
            <button onClick={() => setSettings({ theme: s.theme === 'dark' ? 'light' : 'dark' })} className={iconBtn} aria-label={t('تبديل السمة', 'Toggle theme')} title={t('تبديل السمة', 'Toggle theme')}>
              {s.theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
            <a href={REPO_URL} target="_blank" rel="noreferrer" className={cx(iconBtn, 'hidden sm:grid')} aria-label={t('المستودع على GitHub', 'Repository on GitHub')}>
              <GitBranch className="size-4" />
            </a>
            <button className="grid size-9 place-items-center rounded-lg border border-line xl:hidden" onClick={() => setMenu((m) => !m)} aria-label={t('القائمة', 'Menu')} aria-expanded={menu}>
              {menu ? <X className="size-4" /> : <Menu className="size-4" />}
            </button>
          </div>
        </div>
        {menu && (
          <nav className="grid grid-cols-2 gap-1 border-t border-line p-3 xl:hidden">
            {NAV.map((n) => (
              <a key={n.route} href={href(n.route)} className={cx('flex items-center gap-2 rounded-lg px-3 py-2 text-sm', route === n.route ? 'bg-surface-2' : 'text-muted')}>
                <n.icon className="size-4" />
                {t.pick(n.label)}
              </a>
            ))}
          </nav>
        )}
      </header>
      <main className="mx-auto max-w-[1400px] px-4 py-6">
        <Suspense fallback={<div className="py-24 text-center text-muted">{t('جارٍ التحميل…', 'Loading…')}</div>}>
          {route === 'home' && <Home />}
          {route === 'studio' && <Studio />}
          {route === 'batch' && <Batch />}
          {route === 'verify' && <Verifier />}
          {route === 'lab' && <AttackLab />}
          {route === 'device' && <Device />}
          {route === 'history' && <HistoryPage />}
          {route === 'guide' && <Guide />}
        </Suspense>
      </main>
      <footer className="border-t border-line py-6 text-center text-xs text-faint">
        <a href={href('guide')} className="mb-1 inline-flex items-center gap-1 text-muted hover:text-accent">
          <BookOpen className="size-3.5" />
          {t('دليل الاستخدام', 'User guide')}
        </a>
        <br />
        {t(
          'كل الحسابات تجري داخل متصفحك (WebAssembly + Web Workers) — لا خادم ولا رفع بيانات · المحلّل: HiGHS (MIT) · المدقّق: نسخة TypeScript مطابقة لمدقّق Lean',
          'Everything runs in your browser (WebAssembly + Web Workers) — no server, no uploads · Solver: HiGHS (MIT) · Verifier: TypeScript port matching the Lean verifier',
        )}
      </footer>
    </div>
  )
}
