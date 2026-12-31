import { useEffect, useRef, useState } from 'react'
import { Cpu, Flag, Play, Square, Trophy, Zap } from 'lucide-react'
import { ModelPicker, looksMip, pickedName, type PickedModel } from '../components/ModelPicker'
import { SolverOptions, type OptionDraft } from '../components/SolverOptions'
import { LogConsole } from '../components/LogConsole'
import { BoundChart, LANE_COLORS } from '../components/Charts'
import { SolveResultView, statusTone } from '../components/SolveResultView'
import { Badge, Button, Card, cx, fmtMs, fmtNum, fmtPct, Segmented } from '../components/ui'
import { cleanOptions, portfolioStrategies, resultOf, sourceOf, startSolve, TERMINAL_OK, type LiveRun, type Strategy } from '../lib/solve'
import { CancelledError, canStopGracefully } from '../lib/pool'
import { addHistory, useSettings } from '../lib/store'
import { useRoute } from '../lib/router'
import type { ProgressPoint, SolveResult } from '../workers/protocol'
import { L, useT } from '../lib/i18n'
import { statusLabel } from '../lib/labels'

interface Lane {
  strategy: Strategy
  run?: LiveRun
  state: 'queued' | 'running' | 'done' | 'stopped' | 'error'
  points: ProgressPoint[]
  logs: string[]
  last?: ProgressPoint
  result?: SolveResult
  error?: string
  startedAt?: number
}

export default function Studio() {
  const t = useT()
  const { params } = useRoute()
  const { cores } = useSettings()
  const [picked, setPicked] = useState<PickedModel | null>(null)
  const [opts, setOpts] = useState<OptionDraft>({ time_limit: 120 })
  const [mode, setMode] = useState<'single' | 'race'>('single')
  const [lanes, setLanes] = useState<Lane[]>([])
  const [running, setRunning] = useState(false)
  const [winner, setWinner] = useState<number | null>(null)
  const [focus, setFocus] = useState(0)
  const [, setTick] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const lanesRef = useRef<Lane[]>([])
  const t0 = useRef(0)

  // re-render at most ~6×/s while running (logs/progress are mutated in place)
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setTick((x) => x + 1), 160)
    return () => clearInterval(id)
  }, [running])

  const isMip = picked ? looksMip(picked) : false
  const raceSize = Math.max(2, cores)
  const libModel = picked?.kind === 'library' ? picked.model : undefined

  async function go() {
    if (!picked) return
    setError(null)
    setWinner(null)
    setFocus(0)
    let source
    try {
      source = await sourceOf(picked)
    } catch (e) {
      setError((e as Error).message)
      return
    }
    const base = cleanOptions(opts)
    const strategies = mode === 'single' ? [{ label: L('تشغيل واحد', 'Single run'), description: 'selected options', options: {} }] : portfolioStrategies(raceSize, isMip)
    const ls: Lane[] = strategies.map((s) => ({ strategy: s, state: 'queued', points: [], logs: [] }))
    lanesRef.current = ls
    setLanes(ls)
    setRunning(true)
    t0.current = performance.now()
    let decided = false

    const promises = ls.map(async (lane, i) => {
      const run = startSolve(source, { ...base, ...lane.strategy.options }, {
        onLog: (lines) => {
          for (const l of lines) lane.logs.push(mode === 'race' ? `[${i + 1}] ${l}` : l)
        },
        onProgress: (p) => {
          lane.points.push(p)
          lane.last = p
        },
      })
      lane.run = run
      void run.handle.started.then(() => {
        lane.state = 'running'
        lane.startedAt = performance.now()
      })
      try {
        const r = await resultOf(run)
        lane.result = r
        lane.state = 'done'
        if (mode === 'race' && !decided && TERMINAL_OK.has(r.statusCode)) {
          decided = true
          setWinner(i)
          setFocus(i)
          for (const other of ls) if (other !== lane && other.state !== 'done') {
            other.state = 'stopped'
            other.run?.handle.cancel()
          }
        }
      } catch (e) {
        if (e instanceof CancelledError) lane.state = 'stopped'
        else {
          lane.state = 'error'
          lane.error = (e as Error).message
        }
      }
    })
    await Promise.all(promises)
    setRunning(false)
    const wall = performance.now() - t0.current
    const best = ls.find((l) => l.result && TERMINAL_OK.has(l.result.statusCode)) ?? ls.find((l) => l.result)
    if (best?.result) {
      addHistory({
        kind: mode === 'race' ? 'portfolio' : 'solve',
        title: pickedName(picked),
        status: best.result.status,
        objective: best.result.objective,
        wallMs: wall,
        cores: mode === 'race' ? ls.length : 1,
        details: { winner: mode === 'race' ? best.strategy.label.en : undefined, gap: best.result.info.mip_gap as number, nodes: best.result.info.mip_node_count as number },
      })
    } else if (ls.every((l) => l.state === 'error')) setError(ls[0].error ?? t('فشل الحل', 'Solve failed'))
  }

  const stopAll = () => {
    for (const l of lanesRef.current) if (l.state === 'running' || l.state === 'queued') l.run?.stop()
  }

  const shownLane = lanes[focus]
  const finalResult = winner !== null ? lanes[winner]?.result : lanes.length === 1 ? lanes[0].result : lanes.find((l) => l.result)?.result
  const elapsed = running ? performance.now() - t0.current : 0

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('استوديو الحل', 'Solver studio')}</h1>
          <p className="text-muted">{t('حمّل أي نموذج من الأبحاث أو من جهازك، عدّل كل خيار في HiGHS، وتابع الحل لحظة بلحظة.', 'Load any research model or your own, tune every HiGHS option, and follow the solve live.')}</p>
        </div>
        <Segmented
          value={mode}
          onChange={(m) => !running && setMode(m)}
          options={[
            { value: 'single', label: <span className="flex items-center gap-1.5"><Play className="size-4" />{t('تشغيل واحد', 'Single run')}</span> },
            { value: 'race', label: <span className="flex items-center gap-1.5"><Zap className="size-4" />{t(`سباق متوازٍ على ${raceSize} نواة`, `Parallel race on ${raceSize} cores`)}</span> },
          ]}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
        <Card title={t('1 · النموذج', '1 · Model')} subtitle={picked ? <span>{t('المحدد', 'Selected')}: <bdi className="font-mono">{pickedName(picked)}</bdi>{libModel && ` · ${libModel.stats.cols} ${t('متغير', 'variables')} × ${libModel.stats.rows} ${t('قيد', 'rows')}`}</span> : t('اختر نموذجًا', 'Choose a model')}>
          <ModelPicker value={picked} onChange={setPicked} initialId={params.get('model')} />
        </Card>
        <Card title={t('2 · خيارات المحلّل', '2 · Solver options')} subtitle="HiGHS 1.16 — WebAssembly">
          <SolverOptions value={opts} onChange={setOpts} />
        </Card>
      </div>

      {mode === 'race' && (
        <div className="rounded-xl border border-info/30 bg-info-soft px-4 py-3 text-sm leading-relaxed">
          {t(
            `سباق الإستراتيجيات: يُشغَّل النموذج نفسه على ${raceSize} عامل في نفس الوقت (عامل لكل نواة)، كل عامل بإعدادات مختلفة (بذور عشوائية، Presolve، جهد الاستدلال، خوارزمية Simplex/IPM). أول عامل يصل لإجابة نهائية يفوز ويُوقَف الباقي. هذه هي الطريقة العملية لاستغلال عدة أنوية مع محلّل WebAssembly أحادي الخيط.`,
            `Strategy race: the same model runs on ${raceSize} workers at once (one per core), each with different settings (random seeds, presolve, heuristic effort, simplex/IPM). The first worker to reach a definitive answer wins and the rest are stopped. This is the practical way to use several cores with a single-threaded WebAssembly solver.`,
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" icon={<Play className="size-4" />} disabled={!picked || running} onClick={() => void go()}>
          {mode === 'race' ? t(`ابدأ السباق (${raceSize} نواة)`, `Start race (${raceSize} cores)`) : t('حُلّ النموذج', 'Solve model')}
        </Button>
        {running && (
          <Button variant="danger" icon={<Square className="size-4" />} onClick={stopAll}>
            {t('إيقاف', 'Stop')} {canStopGracefully() ? t('(مع الاحتفاظ بأفضل حل)', '(keep best solution)') : ''}
          </Button>
        )}
        {running && (
          <span className="num flex items-center gap-2 font-mono text-sm text-muted" dir="ltr">
            <span className="pulse-dot size-2 rounded-full bg-accent" /> {fmtMs(elapsed)}
          </span>
        )}
        {error && <span className="text-sm text-bad">{error}</span>}
      </div>

      {lanes.length > 1 && (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {lanes.map((l, i) => {
            const p = l.result ? undefined : l.last
            const r = l.result
            return (
              <button
                key={i}
                onClick={() => setFocus(i)}
                className={cx('rounded-xl border bg-surface p-3 text-start transition-colors', focus === i ? 'border-accent' : 'border-line hover:border-faint', winner === i && 'ring-2 ring-good/50')}
              >
                <div className="mb-1 flex items-center gap-2">
                  <span className="size-2.5 rounded-full" style={{ background: LANE_COLORS[i % LANE_COLORS.length] }} />
                  <span className="text-sm font-semibold">
                    <Cpu className="me-1 inline size-3.5 text-faint" />
                    {t('نواة', 'Core')} {i + 1}
                  </span>
                  <span className="ms-auto">
                    {winner === i ? (
                      <Badge tone="good"><Trophy className="size-3" />{t('الفائز', 'Winner')}</Badge>
                    ) : l.state === 'running' ? (
                      <Badge tone="accent">{t('يعمل', 'Running')}</Badge>
                    ) : l.state === 'queued' ? (
                      <Badge>{t('في الانتظار', 'Queued')}</Badge>
                    ) : l.state === 'stopped' ? (
                      <Badge>{t('أُوقف', 'Stopped')}</Badge>
                    ) : l.state === 'error' ? (
                      <Badge tone="bad">{t('خطأ', 'Error')}</Badge>
                    ) : (
                      <Badge tone={r ? statusTone(r.statusCode) : 'neutral'}>{statusLabel(r?.statusCode, r?.status, t.lang)}</Badge>
                    )}
                  </span>
                </div>
                <div className="text-sm">{t.pick(l.strategy.label)}</div>
                <div className="truncate font-mono text-[11px] text-faint" dir="ltr" style={{ textAlign: 'start' }}>{l.strategy.description}</div>
                <div className="num mt-2 grid grid-cols-2 gap-x-2 font-mono text-xs text-muted" dir="ltr">
                  <span>obj {fmtNum(r ? r.objective : p?.primal, 4)}</span>
                  <span>gap {fmtPct(r ? (r.info.mip_gap as number) : p?.gap, 3)}</span>
                  <span>{fmtMs(r ? r.wallMs : l.startedAt ? performance.now() - l.startedAt : 0)}</span>
                  <span>nodes {fmtNum(r ? (r.info.mip_node_count as number) : p?.nodes, 0)}</span>
                </div>
              </button>
            )
          })}
        </div>
      )}

      {lanes.length > 0 && (
        <div className="grid gap-5 xl:grid-cols-2">
          <Card title={t('تقدّم الحدود (Primal / Dual)', 'Bound progress (primal / dual)')} subtitle={isMip ? t('الخط المتصل = أفضل حل موجود، المتقطع = أفضل حد مُثبَت', 'Solid = best solution found, dashed = best proven bound') : t('النماذج الخطية تُحل غالبًا دون نقاط تقدّم كثيرة', 'LPs usually solve with few progress points')}>
            <BoundChart lanes={lanes.map((l, i) => ({ label: lanes.length > 1 ? `#${i + 1}` : 'HiGHS', points: l.points }))} published={libModel?.published?.objective} />
          </Card>
          <Card
            title={
              <span className="flex items-center gap-2">
                <Flag className="size-4" /> {t('سجل المحلّل', 'Solver log')} {lanes.length > 1 && <span className="text-muted">— {t('نواة', 'core')} {focus + 1}</span>}
              </span>
            }
          >
            {shownLane && <LogConsole lines={shownLane.logs} version={shownLane.logs.length} name={`${picked ? pickedName(picked) : 'model'}.log`} />}
          </Card>
        </div>
      )}

      {finalResult && !running && (
        <SolveResultView
          result={(lanes.length > 1 && lanes[focus]?.result) || finalResult}
          name={picked ? pickedName(picked) : 'model'}
          published={libModel?.published}
          modelId={libModel?.id}
          hasProof={!!libModel?.proof}
        />
      )}
    </div>
  )
}
