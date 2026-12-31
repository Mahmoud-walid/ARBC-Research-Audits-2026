// Tiny persisted store (settings + run history) with a React hook.

import { useSyncExternalStore } from 'react'

export const HW_CORES = Math.max(1, typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 1 : 1)

export interface Settings {
  lang: 'ar' | 'en'
  cores: number
  theme: 'dark' | 'light'
  verifyMode: 'classic' | 'strict'
  allowOversubscribe: boolean
}

export interface HistoryEntry {
  id: string
  at: number
  kind: 'solve' | 'portfolio' | 'batch' | 'verify'
  title: string
  status: string
  objective?: number | null
  wallMs: number
  cores: number
  details?: Record<string, string | number | null | undefined>
}

const SETTINGS_KEY = 'arbc-lab:settings'
const HISTORY_KEY = 'arbc-lab:history'

function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key)
    return v ? { ...fallback, ...JSON.parse(v) } : fallback
  } catch {
    return fallback
  }
}

const defaults: Settings = {
  lang: 'ar',
  cores: Math.max(1, HW_CORES > 2 ? HW_CORES - 1 : HW_CORES),
  theme: 'dark',
  verifyMode: 'strict',
  allowOversubscribe: false,
}

let settings: Settings = load(SETTINGS_KEY, defaults)
// A shared link can force the language: https://…/?lang=en
const urlLang = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('lang') : null
if (urlLang === 'ar' || urlLang === 'en') {
  settings = { ...settings, lang: urlLang }
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
    const u = new URL(location.href)
    u.searchParams.delete('lang')
    window.history.replaceState(null, '', u.pathname + u.search + u.hash)
  } catch {
    /* storage unavailable */
  }
}
let history: HistoryEntry[] = (() => {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]') as HistoryEntry[]
  } catch {
    return []
  }
})()

const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const maxCores = () => (settings.allowOversubscribe ? Math.max(32, HW_CORES * 2) : HW_CORES)

export function setSettings(patch: Partial<Settings>) {
  settings = { ...settings, ...patch }
  settings.cores = Math.min(Math.max(1, Math.round(settings.cores)), maxCores())
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  emit()
}

export const getSettings = () => settings
export const useSettings = () => useSyncExternalStore(subscribe, () => settings)

export function addHistory(e: Omit<HistoryEntry, 'id' | 'at'>) {
  history = [{ ...e, id: crypto.randomUUID(), at: Date.now() }, ...history].slice(0, 200)
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history))
  emit()
}
export function clearHistory() {
  history = []
  localStorage.removeItem(HISTORY_KEY)
  emit()
}
export const useHistory = () => useSyncExternalStore(subscribe, () => history)
