import { ArrowLeft, Bug, Cpu, FlaskConical, Layers, Lock, ShieldCheck, TriangleAlert } from 'lucide-react'
import { useManifest } from '../components/ModelPicker'
import { Badge, Card, Mono } from '../components/ui'
import { href, type Route } from '../lib/router'
import { HW_CORES, useSettings } from '../lib/store'

const ACTIONS: { route: Route; icon: typeof Cpu; title: string; body: string }[] = [
  { route: 'studio', icon: FlaskConical, title: 'استوديو الحل', body: 'حمّل نموذجًا من الأبحاث أو من جهازك، عدّل أي خيار من 100 خيار في HiGHS، وتابع السجل والحدود لحظيًا، ثم استكشف كل متغير وقيد.' },
  { route: 'batch', icon: Layers, title: 'الحل الجماعي', body: 'أعد إنتاج مئات النتائج المنشورة على كل أنوية جهازك وقارن كل قيمة بـ cert.json الخاص بـ ARBC.' },
  { route: 'verify', icon: ShieldCheck, title: 'المدقّق المستقل', body: 'دقّق شهادات .arbcproof بحساب كسري دقيق — كلاسيكي (مطابق لـ Lean) أو صارم (مُصلَح).' },
  { route: 'lab', icon: Bug, title: 'مختبر الثغرات', body: 'ست شهادات ملفّقة يقبلها المدقّق الأصلي. شغّلها وشاهد المدقّق الصارم يرفضها وHiGHS يكشف الإجابة الحقيقية.' },
  { route: 'device', icon: Cpu, title: 'الجهاز والأداء', body: 'كل ما يكشفه المتصفح عن معالجك وذاكرتك وGPU، واختبار يقيس التسريع الفعلي مع كل نواة.' },
]

export default function Home() {
  const { manifest } = useManifest()
  const { cores } = useSettings()
  const total = manifest?.studies.reduce((s, x) => s + x.models.length, 0) ?? 0
  const certs = manifest?.studies.reduce((s, x) => s + x.models.filter((m) => m.proof).length, 0) ?? 0
  const pub = manifest?.studies.reduce((s, x) => s + x.models.filter((m) => m.published?.objective !== undefined).length, 0) ?? 0

  return (
    <div className="space-y-8">
      <section className="bg-grid relative overflow-hidden rounded-2xl border border-line bg-surface px-6 py-10 md:px-10 md:py-14">
        <div className="max-w-3xl space-y-4">
          <Badge tone="accent">يعمل بالكامل داخل المتصفح · بدون خادم</Badge>
          <h1 className="text-3xl leading-tight font-bold md:text-4xl">
            مختبر تفاعلي لنماذج أبحاث ARBC:
            <br />
            <span className="text-accent">حُلّ، قارن، ودقّق بنفسك.</span>
          </h1>
          <p className="text-lg leading-relaxed text-muted">
            كل نموذج <Mono>.mps</Mono> وكل شهادة <Mono>.arbcproof</Mono> في المستودع متاحة هنا. الحل يتم بمحلّل HiGHS المفتوح المصدر مُترجمًا إلى WebAssembly، والتدقيق بنسخة مطابقة لمدقّق Lean، والتوازي على <b className="num text-ink">{cores}</b> من <b className="num text-ink">{HW_CORES}</b> نواة في جهازك.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <a href={href('studio')} className="inline-flex h-11 items-center gap-2 rounded-lg bg-accent px-5 font-semibold text-accent-ink hover:brightness-110">
              ابدأ الحل
              <ArrowLeft className="size-4" />
            </a>
            <a href={href('lab')} className="inline-flex h-11 items-center gap-2 rounded-lg border border-line px-5 hover:bg-surface-2">
              <Bug className="size-4 text-bad" />
              شاهد الثغرات
            </a>
          </div>
        </div>
        <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ['دراسات', manifest?.studies.length ?? '…'],
            ['نماذج MPS', total || '…'],
            ['شهادات قابلة للتدقيق', certs || '…'],
            ['نتائج منشورة للمقارنة', pub || '…'],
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
            <h3 className="mb-1 font-semibold group-hover:text-accent">{a.title}</h3>
            <p className="text-sm leading-relaxed text-muted">{a.body}</p>
          </a>
        ))}
        <div className="rounded-xl border border-warn/30 bg-warn-soft p-5">
          <Lock className="mb-3 size-6 text-warn" />
          <h3 className="mb-1 font-semibold">عن محرك ARBC نفسه</h3>
          <p className="text-sm leading-relaxed text-muted">
            المستودع لا يحتوي محرك <Mono>arbc.exe</Mono> — صاحبه يحتفظ به كملكية خاصة. لذلك المحلّل هنا هو HiGHS، وتُقارَن نتائجه بالأرقام التي نشرها ARBC، وتُدقَّق شهادات ARBC نفسها.
          </p>
        </div>
      </div>

      <Card title={<span className="flex items-center gap-2"><TriangleAlert className="size-4 text-warn" />أهم نتائج تدقيق المستودع</span>}>
        <ul className="grid gap-3 text-sm leading-relaxed md:grid-cols-2">
          <li className="rounded-lg border border-line p-3">
            <b className="text-bad">ثغرات في المدقّق:</b> ست حالات يقبل فيها <Mono>arbc_verify</Mono> شهادة خاطئة (RANGES، صفوف فارغة، SOS/QUADOBJ، SC، أوراق DI مع متغيرات مستمرة).{' '}
            <a className="text-accent hover:underline" href={href('lab')}>جرّبها ←</a>
          </li>
          <li className="rounded-lg border border-line p-3">
            <b className="text-warn">ليست كل الشهادات «أمثل مطلق»:</b> كل شهادات MILP (30) تحمل eps ≠ 0 بفجوة نسبية ≈ 10⁻⁸. الشهادات الخطية (428) هي eps = 0 فعلًا.
          </li>
          <li className="rounded-lg border border-line p-3">
            <b className="text-warn">براهين Lean في المجلدات 02 و04 و06</b> تثبت عمليات حسابية على أرقام مكتوبة باليد ولا تتحقق من أي نموذج.
          </li>
          <li className="rounded-lg border border-line p-3">
            <b className="text-good">ما صمد:</b> النظرية الصورية في Lean سليمة، وكل شهادات المستودع الـ 458 (بما فيها 366 يومية) تجتاز المدقّق في الوضعين.
          </li>
        </ul>
      </Card>

      {manifest && (
        <Card title="المكتبة" pad={false}>
          <div className="divide-y divide-line">
            {manifest.studies.map((s) => (
              <a key={s.id} href={href('studio', { model: s.models[0]?.id ?? '' })} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-surface-2/50">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{s.title}</div>
                  <div className="text-xs text-faint">{s.org}</div>
                </div>
                <Badge>{s.kind}</Badge>
                <Badge tone="info">{s.models.length} نموذج</Badge>
                {s.models.some((m) => m.proof) && <Badge tone="accent">{s.models.filter((m) => m.proof).length} شهادة</Badge>}
              </a>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
