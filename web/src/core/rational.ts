// Exact rationals over BigInt, mirroring `ExactRat` in zero_trust_verifier/proofs/ARBC_VerifyCLI.lean.

export interface Rat {
  num: bigint
  den: bigint
}

export const ratZero: Rat = { num: 0n, den: 1n }

export const absBig = (a: bigint): bigint => (a < 0n ? -a : a)

export function gcd(a: bigint, b: bigint): bigint {
  a = absBig(a)
  b = absBig(b)
  while (b !== 0n) {
    const t = a % b
    a = b
    b = t
  }
  return a
}

export function ratAdd(a: Rat, b: Rat): Rat {
  const n = a.num * b.den + b.num * a.den
  const d = a.den * b.den
  const g = gcd(n, d)
  if (g === 0n) return ratZero
  return { num: n / g, den: d / g }
}

export const ratNeg = (a: Rat): Rat => ({ num: -a.num, den: a.den })

export function ratMul(a: Rat, b: Rat): Rat {
  const n = a.num * b.num
  const d = a.den * b.den
  const g = gcd(n, d)
  if (g === 0n) return ratZero
  const r = { num: n / g, den: d / g }
  return r.den < 0n ? { num: -r.num, den: -r.den } : r
}

export function ratDiv(a: Rat, b: Rat): Rat {
  if (b.num === 0n) throw new Error('division by zero')
  return ratMul(a, { num: b.den, den: b.num })
}

/** Lean `String.toNat?`: non-empty, ASCII digits only. */
export function parseNat(s: string | undefined): bigint | null {
  if (s === undefined || s.length === 0 || !/^[0-9]+$/.test(s)) return null
  return BigInt(s)
}

/** Lean `String.toInt?`: optional leading '-', then `toNat?`. */
export function parseInt_(s: string | undefined): bigint | null {
  if (s === undefined) return null
  if (s.startsWith('-')) {
    const v = parseNat(s.slice(1))
    return v === null ? null : -v
  }
  return parseNat(s)
}

const MAX_EXP = 100_000

/**
 * Exact decimal / scientific parser, a line-by-line port of `parseExactRat?`.
 * One deliberate difference: exponents above ±100000 are refused instead of
 * hanging (the Lean version recurses `pow10` that many times).
 */
export function parseExactRat(raw: string): Rat | null {
  const s = raw.trim()
  if (s.length === 0) return null
  const parts = s.includes('e') ? s.split('e') : s.split('E')
  if (parts.length > 2) return null
  const mant = parts[0]
  let expVal = 0n
  if (parts.length === 2) {
    const es = parts[1]
    const esClean = es.startsWith('+') ? es.slice(1) : es
    const e = parseInt_(esClean)
    if (e === null) return null
    expVal = e
  }
  const neg = mant.startsWith('-')
  const body = neg || mant.startsWith('+') ? mant.slice(1) : mant
  const dotParts = body.split('.')
  if (dotParts.length > 2) return null
  const intStr = dotParts[0]
  const fracStr = dotParts.length === 2 ? dotParts[1] : ''
  const digitsStr = intStr + fracStr
  if (digitsStr.length === 0) return null
  const digits = parseNat(digitsStr)
  if (digits === null) return null
  const signedNum = neg ? -digits : digits
  const totalExp = expVal - BigInt(fracStr.length)
  if (totalExp > BigInt(MAX_EXP) || totalExp < BigInt(-MAX_EXP)) return null
  let num: bigint
  let den: bigint
  if (totalExp >= 0n) {
    num = signedNum * 10n ** totalExp
    den = 1n
  } else {
    num = signedNum
    den = 10n ** -totalExp
  }
  const g = gcd(num, den)
  if (g === 0n) return ratZero
  return { num: num / g, den: den / g }
}

/** Decimal rendering of an exact rational with `digits` significant fractional digits. */
export function ratToDecimal(r: Rat, digits = 6): string {
  const neg = r.num < 0n !== r.den < 0n && r.num !== 0n
  const n = absBig(r.num)
  const d = absBig(r.den)
  const scale = 10n ** BigInt(digits)
  const scaled = (n * scale + d / 2n) / d
  const ip = scaled / scale
  let fp = (scaled % scale).toString().padStart(digits, '0').replace(/0+$/, '')
  const intStr = ip.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  if (fp.length > 0) fp = '.' + fp
  return (neg ? '-' : '') + intStr + fp
}

/** Float approximation (for display / comparisons only), safe for huge numerators and denominators. */
export const ratToNumber = (r: Rat): number => Number(ratToDecimal(r, 15).replace(/,/g, ''))
