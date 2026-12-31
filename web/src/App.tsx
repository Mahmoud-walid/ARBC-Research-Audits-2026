import { lazy, Suspense, useEffect, useState } from 'react'
import { Activity, Bug, Cpu, FlaskConical, GitBranch, History, Home as HomeIcon, Layers, Menu, Moon, ShieldCheck, Sun, X } from 'lucide-react'
import { CoreSelector } from './components/CoreSelector'
import { cx } from './components/ui'
import { href, useRoute, type Route } from './lib/router'
import { setSettings, useSettings } from './lib/store'
import { usePoolSizing } from './lib/pools'
import { REPO_URL } from './lib/library'
import Home from './pages/Home'

const Studio = lazy(() => import('./pages/Studio'))
const Batch = lazy(() => import('./pages/Batch'))
const Verifier = lazy(() => import('./pages/Verifier'))
const AttackLab = lazy(() => import('./pages/AttackLab'))
const Device = lazy(() => import('./pages/Device'))
const HistoryPage = lazy(() => import('./pages/History'))

const NAV: { route: Route; label: string; icon: typeof HomeIcon }[] = [
  { route: 'home', label: 'الرئيسية', icon: HomeIcon },
  { route: 'studio', label: 'استوديو الحل', icon: FlaskConical },
  { route: 'batch', label: 'الحل الجماعي', icon: Layers },
  { route: 'verify', label: 'المدقّق', icon: ShieldCheck },
  { route: 'lab', label: 'مختبر الثغرات', icon: Bug },
  { route: 'device', label: 'الجهاز والأداء', icon: Cpu },
  { route: 'history', label: 'السجل', icon: History },
]

export default function App() {
  const { route } = useRoute()
  const s = useSettings()
  const [menu, setMenu] = useState(false)
  usePoolSizing()
  useEffect(() => {
    document.documentElement.dataset.theme = s.theme
  }, [s.theme])
  useEffect(() => setMenu(false), [route])
  const title = NAV.find((n) => n.route === route)?.label
  useEffect(() => {
    document.title = route === 'home' ? 'ARBC Lab — مختبر المحلّل والمدقّق' : `${title} · ARBC Lab`
  }, [route, title])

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
          <nav className="hidden flex-1 items-center gap-0.5 lg:flex">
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
                {n.label}
              </a>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <CoreSelector />
            <button
              onClick={() => setSettings({ theme: s.theme === 'dark' ? 'light' : 'dark' })}
              className="grid size-9 place-items-center rounded-lg border border-line bg-surface-2/60 hover:bg-surface-2"
              aria-label="تبديل السمة"
              title="تبديل السمة"
            >
              {s.theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="hidden size-9 place-items-center rounded-lg border border-line bg-surface-2/60 hover:bg-surface-2 sm:grid" aria-label="المستودع على GitHub">
              <GitBranch className="size-4" />
            </a>
            <button className="grid size-9 place-items-center rounded-lg border border-line lg:hidden" onClick={() => setMenu((m) => !m)} aria-label="القائمة" aria-expanded={menu}>
              {menu ? <X className="size-4" /> : <Menu className="size-4" />}
            </button>
          </div>
        </div>
        {menu && (
          <nav className="grid grid-cols-2 gap-1 border-t border-line p-3 lg:hidden">
            {NAV.map((n) => (
              <a key={n.route} href={href(n.route)} className={cx('flex items-center gap-2 rounded-lg px-3 py-2 text-sm', route === n.route ? 'bg-surface-2' : 'text-muted')}>
                <n.icon className="size-4" />
                {n.label}
              </a>
            ))}
          </nav>
        )}
      </header>
      <main className="mx-auto max-w-[1400px] px-4 py-6">
        <Suspense fallback={<div className="py-24 text-center text-muted">جارٍ التحميل…</div>}>
          {route === 'home' && <Home />}
          {route === 'studio' && <Studio />}
          {route === 'batch' && <Batch />}
          {route === 'verify' && <Verifier />}
          {route === 'lab' && <AttackLab />}
          {route === 'device' && <Device />}
          {route === 'history' && <HistoryPage />}
        </Suspense>
      </main>
      <footer className="border-t border-line py-6 text-center text-xs text-faint">
        كل الحسابات تجري داخل متصفحك (WebAssembly + Web Workers) — لا خادم ولا رفع بيانات · المحلّل: HiGHS (MIT) · المدقّق: نسخة TypeScript مطابقة لمدقّق Lean
      </footer>
    </div>
  )
}
