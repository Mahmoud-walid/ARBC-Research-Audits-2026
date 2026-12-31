import { ArrowRight, BookOpen, Bug, Cpu, FlaskConical, Layers, Lock, ShieldCheck, TriangleAlert } from 'lucide-react'
import { useManifest } from '../components/ModelPicker'
import { Badge, Card, Mono } from '../components/ui'
import { href, type Route } from '../lib/router'
import { HW_CORES, useSettings } from '../lib/store'
import { L, useT } from '../lib/i18n'

const ACTIONS: { route: Route; icon: typeof Cpu; title: L; body: L }[] = [
  {
    route: 'studio',
    icon: FlaskConical,
    title: L('استوديو الحل', 'Solver studio'),
    body: L(
      'حمّل نموذجًا من الأبحاث أو من جهازك، عدّل أي خيار من 100 خيار في HiGHS، وتابع السجل والحدود لحظيًا، ثم استكشف كل متغير وقيد.',
      'Load a research model or your own, tune any of the 100 HiGHS options, follow the log and bounds live, then explore every variable and constraint.',
    ),
  },
  {
    route: 'batch',
    icon: Layers,
    title: L('الحل الجماعي', 'Batch solve'),
    body: L('أعد إنتاج مئات النتائج المنشورة على كل أنوية جهازك وقارن كل قيمة بـ cert.json الخاص بـ ARBC.', "Reproduce hundreds of published results on all your cores and compare each value with ARBC's cert.json."),
  },
  {
    route: 'verify',
    icon: ShieldCheck,
    title: L('المدقّق المستقل', 'Independent verifier'),
    body: L('دقّق شهادات .arbcproof بحساب كسري دقيق — كلاسيكي (مطابق لـ Lean) أو صارم (مُصلَح).', 'Check .arbcproof certificates in exact rational arithmetic — classic (same as Lean) or strict (fixed).'),
  },
  {
    route: 'lab',
    icon: Bug,
    title: L('مختبر الثغرات', 'Attack lab'),
    body: L('ست شهادات ملفّقة يقبلها المدقّق الأصلي. شغّلها وشاهد المدقّق الصارم يرفضها وHiGHS يكشف الإجابة الحقيقية.', 'Six crafted certificates the original verifier accepts. Run them, watch strict mode reject them and HiGHS reveal the real answer.'),
  },
  {
    route: 'device',
    icon: Cpu,
    title: L('الجهاز والأداء', 'Device & performance'),
    body: L('كل ما يكشفه المتصفح عن معالجك وذاكرتك وGPU، واختبار يقيس التسريع الفعلي مع كل نواة.', 'Everything the browser reveals about your CPU, memory and GPU, and a test that measures the real speed-up per core.'),
  },
]

export default function Home() {
  const t = useT()
  const { manifest } = useManifest()
  const { cores } = useSettings()
  const total = manifest?.studies.reduce((s, x) => s + x.models.length, 0) ?? 0
  const certs = manifest?.studies.reduce((s, x) => s + x.models.filter((m) => m.proof).length, 0) ?? 0
  const pub = manifest?.studies.reduce((s, x) => s + x.models.filter((m) => m.published?.objective !== undefined).length, 0) ?? 0

  return (
    <div className="space-y-8">
      <section className="bg-grid relative overflow-hidden rounded-2xl border border-line bg-surface px-6 py-10 md:px-10 md:py-14">
        <div className="max-w-3xl space-y-4">
          <Badge tone="accent">{t('يعمل بالكامل داخل المتصفح · بدون خادم', 'Runs entirely in your browser · no server')}</Badge>
          <h1 className="text-3xl leading-tight font-bold md:text-4xl">
            {t('مختبر تفاعلي لنماذج أبحاث ARBC:', 'An interactive lab for the ARBC research models:')}
            <br />
            <span className="text-accent">{t('حُلّ، قارن، ودقّق بنفسك.', 'solve, compare and verify yourself.')}</span>
          </h1>
          <p className="text-lg leading-relaxed text-muted">
            {t('كل نموذج', 'Every')} <Mono>.mps</Mono> {t('وكل شهادة', 'model and every')} <Mono>.arbcproof</Mono>{' '}
            {t(
              `في المستودع متاحة هنا. الحل يتم بمحلّل HiGHS المفتوح المصدر مُترجمًا إلى WebAssembly، والتدقيق بنسخة مطابقة لمدقّق Lean، والتوازي على ${cores} من ${HW_CORES} نواة في جهازك.`,
              `certificate in the repository is here. Solving uses the open-source HiGHS solver compiled to WebAssembly, verification uses a port that matches the Lean verifier, and work runs in parallel on ${cores} of your ${HW_CORES} cores.`,
            )}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <a href={href('studio')} className="inline-flex h-11 items-center gap-2 rounded-lg bg-accent px-5 font-semibold text-accent-ink hover:brightness-110">
              {t('ابدأ الحل', 'Start solving')}
              <ArrowRight className="size-4 rtl:-scale-x-100" />
            </a>
            <a href={href('lab')} className="inline-flex h-11 items-center gap-2 rounded-lg border border-line px-5 hover:bg-surface-2">
              <Bug className="size-4 text-bad" />
              {t('شاهد الثغرات', 'See the holes')}
            </a>
            <a href={href('guide')} className="inline-flex h-11 items-center gap-2 rounded-lg border border-line px-5 hover:bg-surface-2">
              <BookOpen className="size-4 text-accent" />
              {t('دليل الاستخدام', 'User guide')}
            </a>
          </div>
        </div>
        <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            [t('دراسات', 'Studies'), manifest?.studies.length ?? '…'],
            [t('نماذج MPS', 'MPS models'), total || '…'],
            [t('شهادات قابلة للتدقيق', 'Verifiable certificates'), certs || '…'],
            [t('نتائج منشورة للمقارنة', 'Published results to compare'), pub || '…'],
          ].map(([l, v]) => (
            <div key={String(l)} className="rounded-xl border border-line bg-bg/60 px-4 py-3">
              <div className="num font-mono text-2xl font-bold">{v}</div>
              <div className="text-sm text-muted">{l}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {ACTIONS.map((a) => (
          <a key={a.route} href={href(a.route)} className="group rounded-xl border border-line bg-surface p-5 transition-colors hover:border-accent/50">
            <a.icon className="mb-3 size-6 text-accent" />
            <h3 className="mb-1 font-semibold group-hover:text-accent">{t.pick(a.title)}</h3>
            <p className="text-sm leading-relaxed text-muted">{t.pick(a.body)}</p>
          </a>
        ))}
        <div className="rounded-xl border border-warn/30 bg-warn-soft p-5">
          <Lock className="mb-3 size-6 text-warn" />
          <h3 className="mb-1 font-semibold">{t('عن محرك ARBC نفسه', 'About the ARBC engine itself')}</h3>
          <p className="text-sm leading-relaxed text-muted">
            {t(
              'المستودع لا يحتوي محرك arbc.exe — صاحبه يحتفظ به كملكية خاصة. لذلك المحلّل هنا هو HiGHS، وتُقارَن نتائجه بالأرقام التي نشرها ARBC، وتُدقَّق شهادات ARBC نفسها.',
              "The repository does not contain the arbc.exe engine — its author keeps it proprietary. So the solver here is HiGHS; its results are compared with the numbers ARBC published, and ARBC's own certificates are verified.",
            )}
          </p>
        </div>
      </div>

      <Card
        title={
          <span className="flex items-center gap-2">
            <TriangleAlert className="size-4 text-warn" />
            {t('أهم نتائج تدقيق المستودع', 'Key findings of the repository audit')}
          </span>
        }
      >
        <ul className="grid gap-3 text-sm leading-relaxed md:grid-cols-2">
          <li className="rounded-lg border border-line p-3">
            <b className="text-bad">{t('ثغرات في المدقّق:', 'Holes in the verifier:')}</b>{' '}
            {t(
              'ست حالات يقبل فيها arbc_verify شهادة خاطئة (RANGES، صفوف فارغة، SOS/QUADOBJ، SC، أوراق DI مع متغيرات مستمرة).',
              'six cases where arbc_verify accepts a wrong certificate (RANGES, empty rows, SOS/QUADOBJ, SC, DI leaves over continuous variables).',
            )}{' '}
            <a className="text-accent hover:underline" href={href('lab')}>
              {t('جرّبها ←', 'Try them →')}
            </a>
          </li>
          <li className="rounded-lg border border-line p-3">
            <b className="text-warn">{t('ليست كل الشهادات «أمثل مطلق»:', 'Not every certificate is an exact optimum:')}</b>{' '}
            {t(
              'كل شهادات MILP (30) تحمل eps ≠ 0 بفجوة نسبية ≈ 10⁻⁸. الشهادات الخطية (428) هي eps = 0 فعلًا.',
              'all 30 MILP certificates carry eps ≠ 0 with a relative gap ≈ 10⁻⁸. The 428 LP certificates really are eps = 0.',
            )}
          </li>
          <li className="rounded-lg border border-line p-3">
            <b className="text-warn">{t('براهين Lean في المجلدات 02 و04 و06', 'The Lean proofs in folders 02, 04 and 06')}</b>{' '}
            {t('تثبت عمليات حسابية على أرقام مكتوبة باليد ولا تتحقق من أي نموذج.', 'prove arithmetic about hand-typed numbers and check no model.')}
          </li>
          <li className="rounded-lg border border-line p-3">
            <b className="text-good">{t('ما صمد:', 'What held up:')}</b>{' '}
            {t(
              'النظرية الصورية في Lean سليمة، وكل شهادات المستودع الـ 458 (بما فيها 366 يومية) تجتاز المدقّق في الوضعين.',
              'the formal Lean theorem is sound, and all 458 repository certificates (including the 366 daily ones) pass the verifier in both modes.',
            )}
          </li>
        </ul>
      </Card>

      {manifest && (
        <Card title={t('المكتبة', 'Library')} pad={false}>
          <div className="divide-y divide-line">
            {manifest.studies.map((s) => (
              <a key={s.id} href={href('studio', { model: s.models[0]?.id ?? '' })} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-surface-2/50">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{t.pick(s.title)}</div>
                  <div className="text-xs text-faint">{t.pick(s.org)}</div>
                </div>
                <Badge>{s.kind}</Badge>
                <Badge tone="info">
                  {s.models.length} {t('نموذج', 'models')}
                </Badge>
                {s.models.some((m) => m.proof) && (
                  <Badge tone="accent">
                    {s.models.filter((m) => m.proof).length} {t('شهادة', 'certificates')}
                  </Badge>
                )}
              </a>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
