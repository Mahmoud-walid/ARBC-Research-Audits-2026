import { useEffect, useState, type ReactNode } from 'react'
import { CheckCircle2, Cpu, Gauge, HardDrive, Info, MemoryStick, Monitor, Play, Square, XCircle, Zap } from 'lucide-react'
import { collectDeviceInfo, type DeviceInfo } from '../lib/device'
import { makeBenchWorker, type BenchOut } from '../lib/pools'
import { WorkerPool, newJobId } from '../lib/pool'
import { HW_CORES, setSettings, useSettings } from '../lib/store'
import { fetchText, loadManifest } from '../lib/library'
import { ScalingChart } from '../components/Charts'
import { Badge, Button, Card, cx, fmtMs, fmtNum, KeyVal, Mono, ProgressBar, Segmented, Stat } from '../components/ui'
import type { SolverOut } from '../workers/protocol'

const Yes = ({ ok, label }: { ok: boolean; label: ReactNode }) => (
  <div className="flex items-center gap-2 text-sm">
    {ok ? <CheckCircle2 className="size-4 text-good" /> : <XCircle className="size-4 text-faint" />}
    <span className={ok ? '' : 'text-muted'}>{label}</span>
  </div>
)

interface Point {
  workers: number
  throughput: number
  speedup: number
  efficiency: number
}

function roundsFor(n: number) {
  if (n <= 12) return Array.from({ length: n }, (_, i) => i + 1)
  const s = new Set<number>([1, 2, 3, 4])
  for (let k = 6; k < n; k += Math.max(2, Math.round(n / 8))) s.add(k)
  s.add(n)
  return [...s].sort((a, b) => a - b)
}

async function cpuRound(workers: Worker[], k: number, ms: number): Promise<number> {
  const results = await Promise.all(
    workers.slice(0, k).map(
      (w) =>
        new Promise<BenchOut>((res) => {
          const jobId = newJobId()
          w.onmessage = (e: MessageEvent<BenchOut>) => e.data.jobId === jobId && res(e.data)
          w.postMessage({ type: 'bench', jobId, durationMs: ms })
        }),
    ),
  )
  return results.reduce((s, r) => s + (r.ops / r.ms) * 1000, 0)
}

async function solverRound(k: number, data: string, perWorker: number): Promise<number> {
  const pool = new WorkerPool<SolverOut>(
    () => new Worker(new URL('../workers/solver.worker.ts', import.meta.url), { type: 'module' }),
    k,
    (m) => m.type === 'result' || m.type === 'error',
  )
  const submit = () => pool.submit({ type: 'solve', jobId: newJobId(), source: { format: 'mps', data, name: 'bench' }, options: {}, detail: false }).promise
  try {
    await Promise.all(Array.from({ length: k }, submit)) // warm-up: compile WebAssembly in every worker
    const t0 = performance.now()
    await Promise.all(Array.from({ length: k * perWorker }, submit))
    return (k * perWorker) / ((performance.now() - t0) / 1000)
  } finally {
    pool.dispose()
  }
}

export default function Device() {
  const [info, setInfo] = useState<DeviceInfo | null>(null)
  const { cores } = useSettings()
  const [kind, setKind] = useState<'cpu' | 'solver'>('cpu')
  const [points, setPoints] = useState<Point[]>([])
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(0)
  const [stopFlag, setStopFlag] = useState({ stop: false })
  useEffect(() => {
    void collectDeviceInfo().then(setInfo)
  }, [])

  async function bench() {
    const flag = { stop: false }
    setStopFlag(flag)
    setRunning(true)
    setPoints([])
    setProgress(0)
    const ks = roundsFor(HW_CORES)
    const out: Point[] = []
    let base = 0
    try {
      if (kind === 'cpu') {
        const ws = Array.from({ length: HW_CORES }, makeBenchWorker)
        try {
          await cpuRound(ws, HW_CORES, 300) // warm-up / JIT
          for (let i = 0; i < ks.length && !flag.stop; i++) {
            const tp = await cpuRound(ws, ks[i], 1200)
            if (i === 0) base = tp
            out.push({ workers: ks[i], throughput: tp, speedup: tp / base, efficiency: tp / base / ks[i] })
            setPoints([...out])
            setProgress((i + 1) / ks.length)
          }
        } finally {
          ws.forEach((w) => w.terminate())
        }
      } else {
        const m = await loadManifest()
        const model = m.studies.find((s) => s.id === 'climate')?.models.find((x) => x.name === 'Disc_D182') ?? m.studies[0].models[0]
        const data = await fetchText(model.mps)
        for (let i = 0; i < ks.length && !flag.stop; i++) {
          const tp = await solverRound(ks[i], data, 3)
          if (i === 0) base = tp
          out.push({ workers: ks[i], throughput: tp, speedup: tp / base, efficiency: tp / base / ks[i] })
          setPoints([...out])
          setProgress((i + 1) / ks.length)
        }
      }
    } finally {
      setRunning(false)
    }
  }

  const best = points.reduce((m, p) => Math.max(m, p.throughput), 0)
  const rec = points.find((p) => p.throughput >= best * 0.9)?.workers

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">الجهاز والأداء</h1>
        <p className="text-muted">ما يكشفه المتصفح عن جهازك، واختبار حقيقي لمدى استفادة المحلّل من كل نواة إضافية.</p>
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-6">
        <Stat label="أنوية منطقية" value={info?.cores ?? HW_CORES} tone="accent" hint="navigator.hardwareConcurrency" />
        <Stat label="المستخدم الآن" value={`${cores} نواة`} />
        <Stat label="الذاكرة" value={info?.memoryGB ? `≥ ${info.memoryGB} GB` : 'غير متاح'} hint="قيمة تقريبية يحددها المتصفح" />
        <Stat label="حد ذاكرة JS" value={info?.jsHeapLimitMB ? `${fmtNum(info.jsHeapLimitMB, 0)} MB` : '—'} />
        <Stat label="النظام" value={info ? `${info.platform ?? '—'} ${info.platformVersion ?? ''}` : '…'} hint={info?.architecture ? `${info.architecture} ${info.bitness ?? ''}-bit` : undefined} />
        <Stat label="المتصفح" value={info?.browser ?? '…'} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title={<span className="flex items-center gap-2"><Cpu className="size-4" />المعالج والذاكرة</span>}>
          {info && (
            <KeyVal
              rows={[
                ['الأنوية المنطقية', <Mono key="c">{info.cores}</Mono>],
                ['ذاكرة الجهاز (تقريبية)', info.memoryGB ? <Mono key="m">{info.memoryGB} GB</Mono> : 'لا يكشفها هذا المتصفح'],
                ['حد ذاكرة JavaScript', info.jsHeapLimitMB ? <Mono key="h">{fmtNum(info.jsHeapLimitMB, 0)} MB</Mono> : '—'],
                ['المعمارية', info.architecture ? <Mono key="a">{info.architecture} · {info.bitness}-bit</Mono> : '—'],
                ['الطراز', info.model || '—'],
                ['جهاز محمول', info.mobile === undefined ? '—' : info.mobile ? 'نعم' : 'لا'],
                ['البطارية', info.battery ?? '—'],
              ]}
            />
          )}
        </Card>
        <Card title={<span className="flex items-center gap-2"><Monitor className="size-4" />الشاشة والرسوميات</span>}>
          {info && (
            <KeyVal
              rows={[
                ['الدقة', <Mono key="s">{info.screen} @{info.dpr}x</Mono>],
                ['عمق الألوان', <Mono key="d">{info.colorDepth}-bit</Mono>],
                ['نقاط اللمس', <Mono key="t">{info.touchPoints}</Mono>],
                ['GPU', <Mono key="g">{info.gpuRenderer ?? '—'}</Mono>],
                ['مُصنّع GPU', <Mono key="v">{info.gpuVendor ?? '—'}</Mono>],
                ['WebGPU', info.webgpu ? <Mono key="w">{info.webgpu}</Mono> : 'غير متاح'],
              ]}
            />
          )}
        </Card>
        <Card title={<span className="flex items-center gap-2"><Zap className="size-4" />قدرات التشغيل</span>}>
          {info && (
            <div className="space-y-2">
              <Yes ok={info.wasm} label="WebAssembly" />
              <Yes ok={info.wasmSimd} label="WebAssembly SIMD" />
              <Yes ok={info.wasmThreads} label="WebAssembly Threads (ذاكرة مشتركة)" />
              <Yes ok={info.crossOriginIsolated} label="Cross-Origin Isolation (إيقاف الحل بلطف مع الاحتفاظ بأفضل حل)" />
              <Yes ok={info.sharedArrayBuffer} label="SharedArrayBuffer" />
              <Yes ok={info.decompressionStream} label="DecompressionStream (فك الشهادات المضغوطة)" />
              <Yes ok={info.offscreenCanvas} label="OffscreenCanvas" />
              <Yes ok={info.webgl2} label="WebGL 2" />
            </div>
          )}
        </Card>
        <Card title={<span className="flex items-center gap-2"><HardDrive className="size-4" />التخزين والشبكة</span>}>
          {info && (
            <KeyVal
              rows={[
                ['حصة التخزين', info.storageQuotaMB ? <Mono key="q">{fmtNum(info.storageQuotaMB, 0)} MB</Mono> : '—'],
                ['المستخدم', info.storageUsedMB !== undefined ? <Mono key="u">{fmtNum(info.storageUsedMB, 0)} MB</Mono> : '—'],
                ['الاتصال', info.connection ? <Mono key="n">{info.connection}</Mono> : '—'],
                ['متصل', info.online ? 'نعم' : 'لا'],
              ]}
            />
          )}
        </Card>
        <Card title={<span className="flex items-center gap-2"><MemoryStick className="size-4" />البيئة</span>} className="lg:col-span-2">
          {info && (
            <KeyVal
              rows={[
                ['اللغة / المنطقة الزمنية', `${info.language} · ${info.timezone}`],
                ['User-Agent', <Mono key="ua" className="text-xs break-all">{info.userAgent}</Mono>],
              ]}
            />
          )}
          <p className="mt-3 flex items-start gap-2 text-xs text-faint">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            المتصفحات تقرّب أو تخفي بعض القيم لحماية الخصوصية (مثلًا الذاكرة بحد أقصى 8 GB، وSafari/Firefox قد يقلّلان عدد الأنوية). كل هذه المعلومات تُقرأ محليًا ولا تُرسل لأي مكان.
          </p>
        </Card>
      </div>

      <Card
        title={<span className="flex items-center gap-2"><Gauge className="size-4" />اختبار التوسّع على الأنوية</span>}
        subtitle="يُشغّل نفس العمل على 1، 2، … حتى كل الأنوية في نفس الوقت ويقيس الإنتاجية الكلية"
        actions={
          <>
            <Segmented
              size="sm"
              value={kind}
              onChange={(k) => !running && setKind(k)}
              options={[
                { value: 'cpu', label: 'حساب خام (CPU)' },
                { value: 'solver', label: 'حل نماذج HiGHS حقيقية' },
              ]}
            />
            {running ? (
              <Button size="sm" variant="danger" icon={<Square className="size-4" />} onClick={() => (stopFlag.stop = true)}>
                إيقاف
              </Button>
            ) : (
              <Button size="sm" variant="primary" icon={<Play className="size-4" />} onClick={() => void bench()}>
                ابدأ الاختبار
              </Button>
            )}
          </>
        }
      >
        {running && <ProgressBar value={progress} />}
        {points.length === 0 && !running && (
          <p className="py-8 text-center text-sm text-muted">
            {kind === 'cpu' ? 'اختبار حساب عائم/صحيح لمدة 1.2 ثانية لكل جولة.' : 'كل عامل يحل نموذج Disc_D182 (MILP صغير) 3 مرات بعد الإحماء؛ النتيجة = نماذج في الثانية.'} المدة الإجمالية تقريبًا {kind === 'cpu' ? fmtMs(roundsFor(HW_CORES).length * 1300) : 'دقيقة'}.
          </p>
        )}
        {points.length > 0 && (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <ScalingChart data={points} />
            <div className="space-y-3">
              <div className="overflow-hidden rounded-lg border border-line">
                <table className="w-full text-sm">
                  <thead className="bg-surface-2/70 text-xs text-muted">
                    <tr>
                      <th className="px-3 py-1.5 text-start font-medium">أنوية</th>
                      <th className="px-3 py-1.5 text-end font-medium">{kind === 'cpu' ? 'كتل/ث' : 'نماذج/ث'}</th>
                      <th className="px-3 py-1.5 text-end font-medium">التسريع</th>
                      <th className="px-3 py-1.5 text-end font-medium">الكفاءة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {points.map((p) => (
                      <tr key={p.workers} className={cx('border-t border-line', p.workers === rec && 'bg-accent-soft')}>
                        <td className="num px-3 py-1 font-mono">{p.workers}</td>
                        <td className="num px-3 py-1 text-start font-mono" dir="ltr">{fmtNum(p.throughput, 1)}</td>
                        <td className="num px-3 py-1 text-start font-mono" dir="ltr">{p.speedup.toFixed(2)}×</td>
                        <td className="num px-3 py-1 text-start font-mono" dir="ltr">{(p.efficiency * 100).toFixed(0)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rec && !running && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-accent/30 bg-accent-soft px-3 py-2.5 text-sm">
                  <span>
                    التوصية: <b className="num">{rec}</b> نواة تعطي ≥ 90% من أقصى إنتاجية.
                  </span>
                  {cores === rec ? (
                    <Badge tone="good">مُطبَّق</Badge>
                  ) : (
                    <Button size="sm" variant="primary" onClick={() => setSettings({ cores: rec })}>
                      طبّق التوصية
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
