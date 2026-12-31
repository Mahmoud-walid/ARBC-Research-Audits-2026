// Everything the browser is willing to tell us about this machine.

export interface DeviceInfo {
  cores: number
  memoryGB?: number
  jsHeapLimitMB?: number
  platform?: string
  platformVersion?: string
  architecture?: string
  bitness?: string
  model?: string
  mobile?: boolean
  browser: string
  userAgent: string
  language: string
  timezone: string
  screen: string
  dpr: number
  colorDepth: number
  touchPoints: number
  gpuVendor?: string
  gpuRenderer?: string
  webgl2: boolean
  webgpu?: string
  storageQuotaMB?: number
  storageUsedMB?: number
  connection?: string
  batteryLevel?: number
  charging?: boolean
  wasm: boolean
  wasmSimd: boolean
  wasmThreads: boolean
  wasmBigInt: boolean
  crossOriginIsolated: boolean
  sharedArrayBuffer: boolean
  offscreenCanvas: boolean
  decompressionStream: boolean
  online: boolean
}

// (module (func (result v128) i32.const 0 i8x16.splat i8x16.popcnt))
const SIMD_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])
// (module (memory 1 1 shared))
const THREADS_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 5, 4, 1, 3, 1, 1])
// (module (func (param i64)) (export "f" (func 0)))
const BIGINT_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 1, 126, 0, 3, 2, 1, 0, 7, 5, 1, 1, 102, 0, 0, 10, 4, 1, 2, 0, 11])

const validates = (b: Uint8Array) => {
  try {
    return typeof WebAssembly === 'object' && WebAssembly.validate(b as BufferSource)
  } catch {
    return false
  }
}

function browserName(ua: string): string {
  const m =
    ua.match(/(Edg|OPR|Firefox|SamsungBrowser|Chrome|CriOS|FxiOS)\/([\d.]+)/) ?? ua.match(/Version\/([\d.]+).*Safari/)
  if (!m) return '—'
  if (m.length === 2) return `Safari ${m[1]}`
  const names: Record<string, string> = { Edg: 'Edge', OPR: 'Opera', CriOS: 'Chrome iOS', FxiOS: 'Firefox iOS', SamsungBrowser: 'Samsung Internet' }
  return `${names[m[1]] ?? m[1]} ${m[2].split('.').slice(0, 2).join('.')}`
}

type NavExtra = Navigator & {
  deviceMemory?: number
  userAgentData?: {
    mobile: boolean
    platform: string
    brands: { brand: string; version: string }[]
    getHighEntropyValues(h: string[]): Promise<Record<string, string>>
  }
  connection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean }
  getBattery?: () => Promise<{ level: number; charging: boolean }>
  gpu?: { requestAdapter(): Promise<{ info?: { vendor?: string; architecture?: string; description?: string } } | null> }
}

export async function collectDeviceInfo(): Promise<DeviceInfo> {
  const nav = navigator as NavExtra
  const ua = navigator.userAgent
  const info: DeviceInfo = {
    cores: navigator.hardwareConcurrency || 1,
    memoryGB: nav.deviceMemory,
    browser: browserName(ua),
    userAgent: ua,
    language: navigator.language,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    screen: `${screen.width}×${screen.height}`,
    dpr: devicePixelRatio,
    colorDepth: screen.colorDepth,
    touchPoints: navigator.maxTouchPoints ?? 0,
    webgl2: false,
    wasm: typeof WebAssembly === 'object',
    wasmSimd: validates(SIMD_PROBE),
    wasmThreads: validates(THREADS_PROBE) && typeof SharedArrayBuffer !== 'undefined',
    wasmBigInt: validates(BIGINT_PROBE),
    crossOriginIsolated: globalThis.crossOriginIsolated === true,
    sharedArrayBuffer: typeof SharedArrayBuffer !== 'undefined',
    offscreenCanvas: typeof OffscreenCanvas !== 'undefined',
    decompressionStream: typeof DecompressionStream !== 'undefined',
    online: navigator.onLine,
  }
  const mem = (performance as Performance & { memory?: { jsHeapSizeLimit: number } }).memory
  if (mem) info.jsHeapLimitMB = Math.round(mem.jsHeapSizeLimit / 2 ** 20)

  const tasks: Promise<void>[] = []
  if (nav.userAgentData) {
    info.mobile = nav.userAgentData.mobile
    info.platform = nav.userAgentData.platform
    tasks.push(
      nav.userAgentData
        .getHighEntropyValues(['platformVersion', 'architecture', 'bitness', 'model'])
        .then((h) => {
          info.platformVersion = h.platformVersion
          info.architecture = h.architecture
          info.bitness = h.bitness
          info.model = h.model || undefined
        })
        .catch(() => {}),
    )
  } else {
    info.platform = /Mac/.test(ua) ? 'macOS' : /Win/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Linux/.test(ua) ? 'Linux' : undefined
  }
  try {
    const c = document.createElement('canvas')
    const gl = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null
    info.webgl2 = !!c.getContext('webgl2')
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      info.gpuVendor = String(ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR))
      info.gpuRenderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
    }
  } catch {
    /* no WebGL */
  }
  if (nav.gpu) {
    tasks.push(
      nav.gpu
        .requestAdapter()
        .then((a) => {
          if (a) info.webgpu = [a.info?.vendor, a.info?.architecture, a.info?.description].filter(Boolean).join(' · ') || 'WebGPU'
        })
        .catch(() => {}),
    )
  }
  if (navigator.storage?.estimate) {
    tasks.push(
      navigator.storage
        .estimate()
        .then((e) => {
          if (e.quota) info.storageQuotaMB = Math.round(e.quota / 2 ** 20)
          if (e.usage !== undefined) info.storageUsedMB = Math.round(e.usage / 2 ** 20)
        })
        .catch(() => {}),
    )
  }
  if (nav.connection) {
    const c = nav.connection
    info.connection = [c.effectiveType, c.downlink ? `${c.downlink} Mbps` : '', c.rtt ? `RTT ${c.rtt}ms` : ''].filter(Boolean).join(' · ')
  }
  if (nav.getBattery) {
    tasks.push(
      nav
        .getBattery()
        .then((b) => {
          info.batteryLevel = Math.round(b.level * 100)
          info.charging = b.charging
        })
        .catch(() => {}),
    )
  }
  await Promise.all(tasks)
  return info
}
