import { AlertTriangle, CheckCircle2, CircleSlash, Info, XCircle } from 'lucide-react'
import type { VerifyReport } from '../core/verify'
import { Badge, Card, CopyButton, cx, fmtMs, fmtNum, fmtPct, Mono, Stat } from './ui'

export function verdictTone(r: VerifyReport) {
  return r.verdict === 'EXACT_GLOBAL_OPTIMUM' ? 'good' : r.verdict === 'CERTIFIED_EPS_OPTIMAL' ? 'info' : 'bad'
}
export const verdictLabel = (r: VerifyReport) =>
  r.verdict === 'EXACT_GLOBAL_OPTIMUM' ? 'أمثل مطلق (eps = 0)' : r.verdict === 'CERTIFIED_EPS_OPTIMAL' ? 'أمثل ضمن eps' : 'مرفوض'

export function VerifyReportView({ report }: { report: VerifyReport }) {
  const tone = verdictTone(report)
  return (
    <div className="space-y-4">
      <div className={cx('rounded-xl border px-4 py-4', tone === 'good' ? 'border-good/30 bg-good-soft' : tone === 'info' ? 'border-info/30 bg-info-soft' : 'border-bad/30 bg-bad-soft')}>
        <div className="flex flex-wrap items-center gap-3">
          {tone === 'bad' ? <XCircle className="size-7 text-bad" /> : <CheckCircle2 className={cx('size-7', tone === 'good' ? 'text-good' : 'text-info')} />}
          <div>
            <div className="text-lg font-bold">{verdictLabel(report)}</div>
            <div className="text-sm text-muted">
              الوضع: {report.mode === 'strict' ? 'صارم (مع إصلاح الثغرات)' : 'كلاسيكي (مطابق لمدقّق Lean حرفيًا)'}
              {report.rejectReason && <> · السبب: {report.rejectReason}</>}
            </div>
          </div>
        </div>
        <div className="mt-3 flex items-start gap-2">
          <pre dir="ltr" className="min-w-0 flex-1 overflow-x-auto rounded-lg bg-[#05080f] p-2.5 font-mono text-[12px] text-[#cfe3dc]" style={{ textAlign: 'left' }}>
            {report.cliLine}
          </pre>
          <CopyButton text={report.cliLine} />
        </div>
      </div>

      {report.stats && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-8">
          <Stat label="متغيرات" value={report.stats.vars} hint={`${report.stats.intVars} صحيح`} />
          <Stat label="قيود" value={report.stats.rows} hint={`${fmtNum(report.stats.nnz, 0)} معامل`} />
          <Stat label="عقد الشجرة" value={fmtNum(report.stats.tree.nodes, 0)} hint={`عمق ${report.stats.tree.maxDepth}`} />
          <Stat label="أوراق D / DI / F / E" value={`${report.stats.tree.D}/${report.stats.tree.DI}/${report.stats.tree.F}/${report.stats.tree.E}`} />
          <Stat label="Sx" value={report.sx && report.sx.length > 14 ? report.sx.slice(0, 6) + '…e' + (report.sx.length - 1) : report.sx} />
          <Stat label="الفجوة النسبية eps/obj" value={fmtPct(report.relGap, 8)} tone={report.relGap === 0 ? 'good' : 'warn'} />
          <Stat label="هدف الشهادة (بالوحدات الأصلية)" value={report.claimedObjective ?? '—'} tone="accent" />
          <Stat label="زمن التدقيق" value={fmtMs(report.timings.totalMs)} hint={`النواة ${fmtMs(report.timings.kernelMs)}`} />
        </div>
      )}

      <Card title="خطوات التدقيق" pad={false}>
        <ol className="divide-y divide-line">
          {report.checks.map((c) => (
            <li key={c.id} className="flex items-start gap-3 px-4 py-2.5">
              {c.status === 'pass' && <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-good" />}
              {c.status === 'fail' && <XCircle className="mt-0.5 size-5 shrink-0 text-bad" />}
              {c.status === 'warn' && <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warn" />}
              {c.status === 'skip' && <CircleSlash className="mt-0.5 size-5 shrink-0 text-faint" />}
              <div className="min-w-0">
                <div className="text-sm">{c.label}</div>
                {c.detail && <div className="text-xs break-words text-muted" dir="auto">{c.detail}</div>}
              </div>
            </li>
          ))}
        </ol>
      </Card>

      {report.epsOriginal && report.eps !== '0' && (
        <div className="flex items-start gap-2 rounded-lg border border-line bg-surface px-4 py-3 text-sm text-muted">
          <Info className="mt-0.5 size-4 shrink-0 text-info" />
          <span>
            هذه الشهادة تُثبت أن الحل ضمن <Mono>{report.epsOriginal}</Mono> (بوحدات الهدف الأصلية) من الأمثل، وليس «أمثل مطلق». الفجوة النسبية <Mono>{fmtPct(report.relGap, 8)}</Mono>.
          </span>
        </div>
      )}

      {report.mpsIssues.length > 0 && (
        <Card title={`ملاحظات على ملف MPS (${report.mpsIssues.length})`} subtitle="أجزاء يُسقطها مدقّق Lean بصمت — الوضع الصارم يرفضها" pad={false}>
          <ul className="max-h-72 divide-y divide-line overflow-y-auto">
            {report.mpsIssues.map((i, k) => (
              <li key={k} className="flex items-start gap-3 px-4 py-2 text-sm">
                <Badge tone={i.level === 'error' ? 'bad' : i.level === 'warn' ? 'warn' : 'neutral'}>{i.code}</Badge>
                <span className="min-w-0 flex-1">{i.message}</span>
                {i.line > 0 && <span className="num font-mono text-xs text-faint">L{i.line}</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
