import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, Bar, BarChart, ComposedChart } from 'recharts'
import type { ProgressPoint } from '../workers/protocol'
import { fmtNum } from './ui'
import { useT } from '../lib/i18n'

const AXIS = { stroke: 'var(--faint)', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }
const tooltipStyle = {
  contentStyle: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, fontSize: 12, direction: 'ltr' as const },
  labelStyle: { color: 'var(--muted)' },
}
export const LANE_COLORS = ['#2dd4bf', '#818cf8', '#fbbf24', '#fb7185', '#34d399', '#60a5fa', '#f472b6', '#a3e635', '#f97316', '#22d3ee', '#c084fc', '#facc15']

/** Primal (incumbent) and dual (proven bound) objective bounds over time for one or more runs. */
export function BoundChart({ lanes, published, height = 280 }: { lanes: { label: string; points: ProgressPoint[] }[]; published?: number; height?: number }) {
  const t = useT()
  const series = lanes.map((l, i) => ({ ...l, color: LANE_COLORS[i % LANE_COLORS.length] }))
  const hasData = series.some((s) => s.points.some((p) => p.primal !== undefined || p.dual !== undefined))
  if (!hasData) return <div className="grid h-40 place-items-center text-sm text-muted">{t('لا توجد بيانات حدود (النموذج LP أو انتهى الحل فورًا)', 'No bound data (an LP, or the solve finished immediately)')}</div>
  return (
    <div dir="ltr" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart margin={{ top: 8, right: 16, bottom: 4, left: 8 }}>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" />
          <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} tick={AXIS} tickFormatter={(v: number) => `${v.toFixed(1)}s`} allowDuplicatedCategory={false} />
          <YAxis tick={AXIS} width={84} domain={['auto', 'auto']} tickFormatter={(v: number) => fmtNum(v, 2)} />
          <Tooltip {...tooltipStyle} formatter={(v) => fmtNum(Number(v), 6)} labelFormatter={(v) => `t = ${Number(v).toFixed(2)} s`} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {published !== undefined && <ReferenceLine y={published} stroke="var(--warn)" strokeDasharray="6 4" label={{ value: 'ARBC', fill: 'var(--warn)', fontSize: 11 }} />}
          {series.map((s) => [
            <Line key={s.label + 'p'} data={s.points.filter((p) => p.primal !== undefined)} dataKey="primal" name={`${s.label} · primal`} stroke={s.color} dot={false} strokeWidth={2} isAnimationActive={false} type="stepAfter" />,
            <Line key={s.label + 'd'} data={s.points.filter((p) => p.dual !== undefined)} dataKey="dual" name={`${s.label} · bound`} stroke={s.color} strokeDasharray="4 3" dot={false} strokeWidth={1.5} isAnimationActive={false} type="stepAfter" />,
          ])}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Throughput and speed-up as the number of parallel workers grows. */
export function ScalingChart({ data, height = 300 }: { data: { workers: number; throughput: number; speedup: number }[]; height?: number }) {
  return (
    <div dir="ltr" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 16, bottom: 4, left: 8 }}>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" />
          <XAxis dataKey="workers" tick={AXIS} label={{ value: 'workers (cores)', position: 'insideBottom', offset: -2, fill: 'var(--faint)', fontSize: 11 }} />
          <YAxis yAxisId="t" tick={AXIS} width={70} tickFormatter={(v: number) => fmtNum(v, 0)} />
          <YAxis yAxisId="s" orientation="right" tick={AXIS} width={44} tickFormatter={(v: number) => `${v.toFixed(1)}×`} />
          <Tooltip {...tooltipStyle} formatter={(v, n) => (n === 'speed-up' || n === 'ideal' ? `${Number(v).toFixed(2)}×` : fmtNum(Number(v), 1))} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar yAxisId="t" dataKey="throughput" name="throughput" fill="var(--accent)" opacity={0.75} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Line yAxisId="s" dataKey="speedup" name="speed-up" stroke="var(--warn)" strokeWidth={2} dot isAnimationActive={false} />
          <Line yAxisId="s" dataKey="workers" name="ideal" stroke="var(--faint)" strokeDasharray="5 4" dot={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Per-model wall time bars (batch view). */
export function TimeBars({ data, height = 220 }: { data: { name: string; ms: number }[]; height?: number }) {
  return (
    <div dir="ltr" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: 8 }}>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={false} />
          <YAxis tick={AXIS} width={60} tickFormatter={(v: number) => `${fmtNum(v, 0)}ms`} />
          <Tooltip {...tooltipStyle} formatter={(v) => `${fmtNum(Number(v), 1)} ms`} />
          <Bar dataKey="ms" fill="var(--info)" isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
