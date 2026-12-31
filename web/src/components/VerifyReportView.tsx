import { AlertTriangle, CheckCircle2, CircleSlash, Info, XCircle } from 'lucide-react'
import type { VerifyReport } from '../core/verify'
import { useT, type Lang } from '../lib/i18n'
import { Badge, Card, CopyButton, cx, fmtMs, fmtNum, fmtPct, Mono, Stat } from './ui'

export function verdictTone(r: VerifyReport) {
  return r.verdict === 'EXACT_GLOBAL_OPTIMUM' ? 'good' : r.verdict === 'CERTIFIED_EPS_OPTIMAL' ? 'info' : 'bad'
}
export const verdictLabel = (r: VerifyReport, lang: Lang) =>
  r.verdict === 'EXACT_GLOBAL_OPTIMUM'
    ? lang === 'ar' ? 'أمثل مطلق (eps = 0)' : 'Exact optimum (eps = 0)'
    : r.verdict === 'CERTIFIED_EPS_OPTIMAL'
      ? lang === 'ar' ? 'أمثل ضمن eps' : 'Optimal within eps'
      : lang === 'ar' ? 'مرفوض' : 'Rejected'

export function VerifyReportView({ report }: { report: VerifyReport }) {
  const t = useT()
  const tone = verdictTone(report)
  return (
    <div className="space-y-4">
      <div className={cx('rounded-xl border px-4 py-4', tone === 'good' ? 'border-good/30 bg-good-soft' : tone === 'info' ? 'border-info/30 bg-info-soft' : 'border-bad/30 bg-bad-soft')}>
        <div className="flex flex-wrap items-center gap-3">
          {tone === 'bad' ? <XCircle className="size-7 text-bad" /> : <CheckCircle2 className={cx('size-7', tone === 'good' ? 'text-good' : 'text-info')} />}
          <div>
            <div className="text-lg font-bold">{verdictLabel(report, t.lang)}</div>
            <div className="text-sm text-muted">
              {t('الوضع', 'Mode')}: {report.mode === 'strict' ? t('صارم (مع إصلاح الثغرات)', 'strict (holes fixed)') : t('كلاسيكي (مطابق لمدقّق Lean حرفيًا)', 'classic (exactly the Lean verifier)')}
              {report.rejectReason && (
                <>
                  {' '}
                  · {t('السبب', 'Reason')}: {t.pick(report.rejectReason)}
                </>
              )}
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
          <Stat label={t('متغيرات', 'Variables')} value={report.stats.vars} hint={`${report.stats.intVars} ${t('صحيح', 'integer')}`} />
          <Stat label={t('قيود', 'Rows')} value={report.stats.rows} hint={`${fmtNum(report.stats.nnz, 0)} ${t('معامل', 'nonzeros')}`} />
          <Stat label={t('عقد الشجرة', 'Tree nodes')} value={fmtNum(report.stats.tree.nodes, 0)} hint={`${t('عمق', 'depth')} ${report.stats.tree.maxDepth}`} />
          <Stat label={t('أوراق D / DI / F / E', 'Leaves D / DI / F / E')} value={`${report.stats.tree.D}/${report.stats.tree.DI}/${report.stats.tree.F}/${report.stats.tree.E}`} />
          <Stat label="Sx" value={report.sx && report.sx.length > 14 ? report.sx.slice(0, 6) + '…e' + (report.sx.length - 1) : report.sx} />
          <Stat label={t('الفجوة النسبية eps/obj', 'Relative gap eps/obj')} value={fmtPct(report.relGap, 8)} tone={report.relGap === 0 ? 'good' : 'warn'} />
          <Stat label={t('هدف الشهادة (بالوحدات الأصلية)', 'Certificate objective (original units)')} value={report.claimedObjective ?? '—'} tone="accent" />
          <Stat label={t('زمن التدقيق', 'Verification time')} value={fmtMs(report.timings.totalMs)} hint={`${t('النواة', 'kernel')} ${fmtMs(report.timings.kernelMs)}`} />
        </div>
      )}

      <Card title={t('خطوات التدقيق', 'Verification steps')} pad={false}>
        <ol className="divide-y divide-line">
          {report.checks.map((c) => (
            <li key={c.id} className="flex items-start gap-3 px-4 py-2.5">
              {c.status === 'pass' && <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-good" />}
              {c.status === 'fail' && <XCircle className="mt-0.5 size-5 shrink-0 text-bad" />}
              {c.status === 'warn' && <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warn" />}
              {c.status === 'skip' && <CircleSlash className="mt-0.5 size-5 shrink-0 text-faint" />}
              <div className="min-w-0">
                <div className="text-sm">{t.pick(c.label)}</div>
                {c.detail && (
                  <div className="text-xs break-words text-muted" dir="auto">
                    {t.pick(c.detail)}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </Card>

      {report.epsOriginal && report.eps !== '0' && (
        <div className="flex items-start gap-2 rounded-lg border border-line bg-surface px-4 py-3 text-sm text-muted">
          <Info className="mt-0.5 size-4 shrink-0 text-info" />
          <span>
            {t('هذه الشهادة تُثبت أن الحل ضمن', 'This certificate proves the solution is within')} <Mono>{report.epsOriginal}</Mono>{' '}
            {t('(بوحدات الهدف الأصلية) من الأمثل، وليس «أمثل مطلق». الفجوة النسبية', '(in original objective units) of the optimum — not an exact optimum. Relative gap')} <Mono>{fmtPct(report.relGap, 8)}</Mono>.
          </span>
        </div>
      )}

      {report.mpsIssues.length > 0 && (
        <Card
          title={`${t('ملاحظات على ملف MPS', 'MPS file notes')} (${report.mpsIssues.length})`}
          subtitle={t('أجزاء يُسقطها مدقّق Lean بصمت — الوضع الصارم يرفضها', 'Parts the Lean verifier silently drops — strict mode rejects them')}
          pad={false}
        >
          <ul className="max-h-72 divide-y divide-line overflow-y-auto">
            {report.mpsIssues.map((i, k) => (
              <li key={k} className="flex items-start gap-3 px-4 py-2 text-sm">
                <Badge tone={i.level === 'error' ? 'bad' : i.level === 'warn' ? 'warn' : 'neutral'}>{i.code}</Badge>
                <span className="min-w-0 flex-1">{t.pick(i.message)}</span>
                {i.line > 0 && <span className="num font-mono text-xs text-faint">L{i.line}</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
