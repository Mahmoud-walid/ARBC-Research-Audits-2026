// Minimal bilingual support: every UI string is written in place as an (Arabic, English) pair.
import { useSettings } from './store'

export type Lang = 'ar' | 'en'

/** A localized string. */
export interface L {
  ar: string
  en: string
}

export const L = (ar: string, en: string): L => ({ ar, en })

export const pick = (v: L | string | undefined, lang: Lang): string => (v === undefined ? '' : typeof v === 'string' ? v : v[lang])

export const dirOf = (lang: Lang) => (lang === 'ar' ? 'rtl' : 'ltr')

export function useLang(): Lang {
  return useSettings().lang
}

/** `const t = useT(); t('نص', 'text')` */
export function useT() {
  const lang = useLang()
  const t = (ar: string, en: string) => (lang === 'ar' ? ar : en)
  t.lang = lang
  t.pick = (v: L | string | undefined) => pick(v, lang)
  return t
}

export const dateLocale = (lang: Lang) => (lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB')
