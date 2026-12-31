<div dir="rtl">

# 🇪🇬 الأرشيف البحثي والتدقيق الرياضي المستقل لمحرك `ARBC` (2026)
### ملفات الأبحاث الأصلية + التقارير العربية التفصيلية + النماذج الرياضية (`.mps`) + براهين **`Lean 4.36.0 Zero-Trust`**

**الباحث ومطوّر محرك `ARBC`:** **محمد أحمد خضر (Mohamed Ahmed Khedr)**  
**الانتماء الأكاديمي:** معهد العجمي العالي للعلوم الإدارية — الإسكندرية، جمهورية مصر العربية  
**حساب GitHub:** [@Figo1v9](https://github.com/Figo1v9)  
**تاريخ الإصدار والتوثيق:** ديسمبر 2026

---

## 🎯 الهدف من هذا المستودع (مبدأ الشفافية الكاملة `Zero-Trust`)

يجمع هذا المستودع العام **جميع الأبحاث الأصلية المفتوحة، والبيانات الحقيقية، والتقارير العربية المفصّلة، والنماذج الرياضية القياسية (`.mps`)، وشهادات الحل، وبراهين التحقق الصوري في نواة `Lean 4.36.0`** لكل الدراسات والأبحاث المذكورة في منشور الإنجاز العلمي لمحرك **`ARBC`**.

> **فلسفة التدقيق المستقل (`Zero-Trust Verification`):**  
> لا يُطلب من أي باحث أو أستاذ جامعة أو مؤسسة أن «يثق» في كلامنا أو في الكود الداخلي لمحرك `ARBC` تحقق بنفسك لو كنت شاكك . كل نتيجة هنا مرفق معها:
> 1. **البحث الأصلي المنشور (`original_paper/`)** والبيانات الخام الأصلية بدون أي تغيير.
> 2. **التقرير العربي الشامل (`README.md` / `.pdf`)** بكل الجداول والمقارنات قبل وبعد.
> 3. **النموذج الرياضي القياسي (`.mps`)** القابل للتشغيل على أي محرك آخر في العالم (`Gurobi` / `HiGHS` / `CPLEX` / `OR-Tools`).
> 4. **شهادات التحقق المستقل ومدقّق `Lean 4.36.0` مفتوح المصدر** داخل مجلد [`zero_trust_verifier/`](./zero_trust_verifier/) للتحقق الرياضي الصارم من كل رقم وكل قيد (صفر `sorry`، صفر `native_decide`).
>
> *(ملاحظة لحماية الملكية الفكرية: يحتوي هذا المستودع على الأبحاث والتقارير والنماذج والشهادات ومدقّق `Lean 4` المستقل فقط؛ بينما تبقى الشفرة المصدرية الداخلية لمحرك `ARBC` محفوظة كملكية فكرية خاصة.)*

---

## 🏆 أولاً: الاعتماد الدولي الرسمي — 10 أرقام قياسية عالمية (`ScheduleOpt / JSPLib`)

تمت مراجعة واعتماد **10 أرقام قياسية عالمية جديدة** لمحرك **`ARBC2026`** رسمياً على كامل مجموعة المصانع العملاقة **`tai_1000_1000_1..10`** (`10 × 1,000,000` عملية = `10 ملايين` عملية) بمراجعة واعتماد **`Diego Olivier Fernandez Pons`** (الشريك المؤسس لمحرك `OptalCP`، والمطور السابق في `IBM / ILOG`، ومشرف السجل العالمي):

- 🌐 **الموقع العالمي الرسمي (لوحة الشرف):** https://scheduleopt.github.io/benchmarks/jsplib *(ابحث عن `Mohamed Ahmed Khedr` أو `ARBC2026`)*
- ✅ **الـ Commit الرسمي للاعتماد:** https://github.com/ScheduleOpt/benchmarks/commit/29c32bc
- 📄 **تقرير الاعتماد ومناقشة المشرف (`Issue #33`):** https://github.com/ScheduleOpt/benchmarks/issues/33
- 📦 **مستودع الجداول الـ 10 الكاملة وأداة التحقق وبرهان `Lean 4`:** https://github.com/Figo1v9/ARBC-JSPLib-World-Records-2026
- 📖 **الملخص العربي المفصل ومقارنة `Cold-Start` ضد `IBM` و`Google`:** [`00_JSPLib_World_Records_2026/README.md`](./00_JSPLib_World_Records_2026/README.md)

---

## 📚 ثانياً: فهرس جميع الأبحاث والدراسات الموثّقة في هذا المستودع

| # | البحث / الدراسة والجهة الأصلية | أبرز النتائج والملاحظات المكتشفة | التقرير العربي المفصّل | البحث الأصلي والبيانات |
| :-: | :--- | :--- | :--- | :--- |
| **1** | **سلسلة إمداد الحديد والصلب في مصر**<br>هندسة **جامعة القاهرة** (*MDPI Logistics*، يونيو 2026) | كشف 7 ملاحظات وفجوات رياضية (فجوة `5%` سبّبت هدراً `741M–1.5B ج.م/سنة`) · **توفير `8.63 مليار ج.م/سنة`** ضد `ERP` · تفوّق **`+226.2M ج.م`** فوق `Google OR-Tools` · **15/17 شهادة `Lean 4 Zero-Trust`** | [التقرير العربي (MD)](./01_Egypt_Steel_SupplyChain_CairoUniv_2026/README.md) · [نسخة PDF](./01_Egypt_Steel_SupplyChain_CairoUniv_2026/Report_Egypt_Steel_SupplyChain_ARBC_2026.pdf) | [البحث الأصلي (PDF)](./01_Egypt_Steel_SupplyChain_CairoUniv_2026/original_paper/egypt_steel_2026_abdelmaguid.pdf) · [النماذج والبراهين](./01_Egypt_Steel_SupplyChain_CairoUniv_2026/mps_and_proofs/) |
| **2** | **التركيب المحصولي والمياه في مصر**<br>**جامعة الإسكندرية / EKB** (يناير–مارس 2026) | كشف **مخالفة قيد مياه `+210 مليون م³`** في نموذج البحث الأول · **زيادة عائد `+58.37 مليون ج.م/سنة`** فوق أفضل نموذج بالبحث و**`+5.65 مليار ج.م/سنة`** فوق الوضع الحالي · برهان **`Lean 4`** | [التقرير العربي (MD)](./02_Egypt_Water_CropMix_AlexUniv_2026/README.md) · [نسخة PDF](./02_Egypt_Water_CropMix_AlexUniv_2026/Report_Egypt_CropMix_ARBC_2026.pdf) | [البحث الأصلي (PDF)](./02_Egypt_Water_CropMix_AlexUniv_2026/original_paper/ASEJAIQJSAE_Volume_47_Issue_1_Pages_29-41.pdf) · [البراهين](./02_Egypt_Water_CropMix_AlexUniv_2026/lean4_proof/) |
| **3** | **غرف العمليات وأسرّة العناية بالمستشفيات**<br>**الجامعة المصرية اليابانية `E-JUST`** (*MDPI ASI*، يناير 2026) | تنفيذ **`100%` من العمليات (`50/50`)** بصفر ساعات إضافية في **`0.14` ثانية** مقابل ساعة بالبحث · **توفير متوسط `8.94 مليون ج.م/سنة`** (حتى **`14.56M ج.م/سنة`**) للمستشفى (`5` غرف) · برهان **`Lean 4`** | [التقرير العربي (MD)](./03_Egypt_OperatingRoom_EJUST_2026/README.md) | [البحث الأصلي (PDF)](./03_Egypt_OperatingRoom_EJUST_2026/original_paper/asi_9_2_30_2026.pdf) · [المدقق المستقل](./03_Egypt_OperatingRoom_EJUST_2026/verify_all.py) |
| **4** | **ساحات الحاويات بميناء الإسكندرية**<br>حاسبات **جامعة عين شمس** (`arXiv:1501.06802`) | `12` سفينة حقيقية (`9,531 TEU`) × `15` ساحة (`15,666 TEU`) · خفض زمن التفريغ من `11,353` إلى **`6,641.4` دقيقة** = **تقليص `41.5%`** (**توفير `78.5` ساعة/أسبوع**) · برهان **`Lean 4`** | [التقرير العربي (MD)](./04_Alexandria_Port_AinShams/README.md) | [البحث الأصلي (PDF)](./04_Alexandria_Port_AinShams/original_paper/alexandria_port_ssap_1501_06802.pdf) · [نموذج MPS](./04_Alexandria_Port_AinShams/alexandria_port_ssap.mps) |
| **5** | **الطاقة النظيفة وخفض الكربون العالمي**<br>**جامعة نيوكاسل، بريطانيا** (*Elsevier Neurocomputing* 2025) | `8,784` ساعة حقيقية + `WattTime CO₂` · تفوّق `ARBC` على كل الـ 7 شبكات ذكاء اصطناعي (`D3QN`) و`PSO/GA` في كل الأهداف الـ 4: مال **`+11.8%` / `+32.7%`**، كربون **`+18.5%`**، بطارية **`-28.4%`** · **440/440 شهادة `Lean 4 Zero-Trust`** | [التقرير العربي (MD)](./05_Climate_Microgrid_Carbon_Newcastle_2025/README.md) | [البحث الأصلي arXiv (PDF)](./05_Climate_Microgrid_Carbon_Newcastle_2025/original_paper/yao_2025_neurocomputing_arxiv_2403_01013.pdf) · [البيانات الخام CSV](./05_Climate_Microgrid_Carbon_Newcastle_2025/data/) |
| **6** | **الشبكة القومية للكهرباء في مصر**<br>بيانات **معهد الموارد العالمي `WRI`** (`62` محطة حقيقية) | `62` محطة كهرباء مصرية (`34,183.5 MW`) · **إمكانية توفير `11.31 مليار ج.م/سنة`** (`-4.25%`) مقارنة بالتشغيل اليدوي وتفوّق على `SCIP` بـ `1.63M ج.م/سنة` · برهان **`Lean 4`** | [التقرير العربي (MD)](./06_Egypt_Electricity_Grid_WRI/README.md) | [بيانات الـ 62 محطة JSON](./06_Egypt_Electricity_Grid_WRI/data/wri_egypt_real_power_plants.json) · [نموذج MPS](./06_Egypt_Electricity_Grid_WRI/data/egypt_real_grid_uc_2026.mps) |

---

## 🧪 ARBC Lab — واجهة تفاعلية داخل المتصفح

مجلد [`web/`](./web/) يحتوي واجهة ويب كاملة (بدون خادم) لحل كل نماذج `.mps` هنا بمحلّل HiGHS المفتوح المصدر (WebAssembly) على عدد أنوية تختاره، ومقارنة النتائج بأرقام ARBC المنشورة، وتدقيق كل شهادات `.arbcproof` بنسخة مطابقة لمدقّق Lean مع وضع صارم يسد الثغرات المكتشفة، وعرض إمكانيات جهازك واختبار أدائه. التفاصيل وخطوات النشر المجاني في [`web/README.md`](./web/README.md).

- 🌐 **الموقع:** https://mahmoud-walid.github.io/ARBC-Research-Audits-2026/
- 📘 **دليل الاستخدام:** [`web/USER_GUIDE.md`](./web/USER_GUIDE.md) · [English](./web/USER_GUIDE.en.md)

---

## 🔍 كيف تدقّق كل رقم بنفسك في دقائق؟ (التدقيق المستقل الكامل)

### 1. التحقق من البراهين الصورية المباشرة في `Lean 4.36.0`
```bash
# تدقيق براهين المياه والمحاصيل، غرف العمليات، ميناء الإسكندرية، وشبكة الكهرباء:
lean 02_Egypt_Water_CropMix_AlexUniv_2026/lean4_proof/ARBC_EKB_CropMix_Proof.lean
lean 03_Egypt_OperatingRoom_EJUST_2026/lean4_proof/ARBC_OperatingRoom_2026.lean
lean 04_Alexandria_Port_AinShams/lean4_proof/ARBC_Alexandria_Port_Proof.lean
lean 06_Egypt_Electricity_Grid_WRI/lean4_proof/ARBC_Egypt_Grid_Proof.lean
```

### 2. بناء وتشغيل مدقّق `Zero-Trust` المستقل على ملفات `.mps` + `.arbcproof`
يدقّق هذا البرنامج (المبني مباشرةً من [`zero_trust_verifier/`](./zero_trust_verifier/)) مطابقة النموذج الأصلي `.mps` مع شهادة البرهان `.arbcproof` بأعداد كسرية دقيقة (`0` أعداد عائمة، `0 sorry`):
```bash
cd zero_trust_verifier
lake build arbc_verify

# مثال 1: تدقيق نموذج الحديد والصلب لجامعة القاهرة (S1_Cost_Min):
.lake/build/bin/arbc_verify ../01_Egypt_Steel_SupplyChain_CairoUniv_2026/mps_and_proofs/S1_Cost_Min.mps \
                            ../01_Egypt_Steel_SupplyChain_CairoUniv_2026/mps_and_proofs/S1_Cost_Min.arbcproof

# مثال 2: تدقيق نموذج المياه والزراعة لجامعة الإسكندرية:
.lake/build/bin/arbc_verify ../02_Egypt_Water_CropMix_AlexUniv_2026/data/arbc_strict_water_max_return.mps \
                            ../02_Egypt_Water_CropMix_AlexUniv_2026/lean4_proof/egypt_water_2026.arbcproof

# مثال 3: تدقيق شهادة الطاقة النظيفة الأسبوعية (جامعة نيوكاسل):
.lake/build/bin/arbc_verify ../05_Climate_Microgrid_Carbon_Newcastle_2025/mps_and_proofs/suite1_weekly/W01.mps \
                            ../05_Climate_Microgrid_Carbon_Newcastle_2025/mps_and_proofs/suite1_weekly/W01.arbcproof
```
*(ملاحظة: شهادة الاختبار التفصيلي للمخازن المخصصة `Val_Sec61_DedicatedBays.arbcproof.gz` مضغوطة لتسريع التنزيل من `39.7 MB` إلى `0.89 MB`، ويمكن فك ضغطها بـ `gzip -dk`؛ كما تم تجميع شهادات الـ 366 يوماً اليومية لدراسة المناخ داخل `suite2_daily24h_366days_mps_and_proofs.zip`.)*

### 3. التحقق من سلامة جميع الملفات وبصمات `SHA-256`
```bash
sha256sum -c SHA256SUMS.txt
```

---

## 🗂️ شجرة المستودع

```text
ARBC-Research-Audits-2026/
├── README.md                                          # هذا الدليل العربي الشامل
├── SHA256SUMS.txt                                     # بصمات التشفير SHA-256 لجميع الملفات
├── 00_JSPLib_World_Records_2026/                      # ملخص وروابط الـ 10 أرقام القياسية المعتمدة عالمياً
├── 01_Egypt_Steel_SupplyChain_CairoUniv_2026/         # بحث الحديد والصلب (هندسة القاهرة 2026) + البحث الأصلي + 17 نموذجاً وبرهاناً
├── 02_Egypt_Water_CropMix_AlexUniv_2026/              # بحث المياه والمحاصيل (جامعة الإسكندرية 2026) + البحث الأصلي + البراهين
├── 03_Egypt_OperatingRoom_EJUST_2026/                 # بحث غرف العمليات (الجامعة اليابانية E-JUST 2026) + البحث الأصلي + المدقق
├── 04_Alexandria_Port_AinShams/                       # بحث ميناء الإسكندرية (جامعة عين شمس) + البحث الأصلي + نموذج MPS وبرهان Lean 4
├── 05_Climate_Microgrid_Carbon_Newcastle_2025/        # بحث الطاقة النظيفة والكربون (جامعة نيوكاسل 2025) + البحث + 440 شهادة Lean 4
├── 06_Egypt_Electricity_Grid_WRI/                     # الشبكة القومية للكهرباء (62 محطة مصرية حقيقية WRI) + نموذج MPS وبرهان Lean 4
└── zero_trust_verifier/                               # مدقّق Lean 4.36.0 Zero-Trust مفتوح المصدر (صفر sorry)
```

---

## 📅 سجل التحديثات (`History`)
- **2026-12-25:** نشر الأرشيف البحثي والتدقيق المستقل الكامل لجميع الأبحاث والدراسات الـ 6 + توثيق الاعتماد الرسمي للـ 10 أرقام القياسية العالمية (`ARBC2026` على `ScheduleOpt / JSPLib` بـ commit `29c32bc`) + التحقق المباشر من جميع براهين `Lean 4.36.0` وتوليد بصمات `SHA-256`.

</div>
