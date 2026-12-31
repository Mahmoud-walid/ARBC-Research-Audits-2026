import type { Lang } from './i18n'

const STATUS_AR: Record<number, string> = {
  0: 'لم يُحدَّد', 1: 'خطأ في التحميل', 2: 'خطأ في النموذج', 3: 'خطأ في Presolve', 4: 'خطأ في الحل', 5: 'خطأ في Postsolve',
  6: 'نموذج فارغ', 7: 'أمثل (Optimal)', 8: 'غير قابل للحل', 9: 'غير محدود أو غير قابل للحل', 10: 'غير محدود', 11: 'حد الهدف',
  12: 'هدف مُحقَّق', 13: 'انتهى الوقت', 14: 'حد التكرارات', 15: 'غير معروف', 16: 'حد الحلول', 17: 'أُوقف', 18: 'حد الذاكرة', 19: 'أوقفه HiGHS',
}

/** Localized HiGHS model status; `fallback` is the English name from the worker. */
export const statusLabel = (code: number | undefined, fallback: string | undefined, lang: Lang) =>
  lang === 'ar' && code !== undefined ? STATUS_AR[code] ?? fallback ?? '' : fallback ?? ''
