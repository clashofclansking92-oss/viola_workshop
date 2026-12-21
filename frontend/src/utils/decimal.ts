// Aritmetica decimale a 2 cifre basata su BigInt, usata solo per l'anteprima lato client.
// I totali definitivi sono sempre quelli calcolati dal server.

const SCALE = 100n

/** Converte "12,5" / "12.50" in centesimi (BigInt). Restituisce null se non valido. */
export function toCents(value: string | null | undefined): bigint | null {
  if (value === null || value === undefined) return null
  const s = String(value).trim().replace(',', '.')
  if (s === '') return 0n
  const m = /^(-)?(\d*)(?:\.(\d*))?$/.exec(s)
  if (!m || (m[2] === '' && (m[3] ?? '') === '')) return null
  const intPart = BigInt(m[2] || '0')
  const fracRaw = (m[3] ?? '').padEnd(3, '0')
  let cents = intPart * SCALE + BigInt(fracRaw.slice(0, 2))
  if (Number(fracRaw[2]) >= 5) cents += 1n
  return m[1] ? -cents : cents
}

export function centsToString(cents: bigint): string {
  const neg = cents < 0n
  const abs = neg ? -cents : cents
  const s = `${abs / SCALE}.${String(abs % SCALE).padStart(2, '0')}`
  return neg ? `-${s}` : s
}

/** quantità × prezzo arrotondato al centesimo (metà per eccesso). */
export function multiply(qty: string, price: string): string {
  const a = toCents(qty)
  const b = toCents(price)
  if (a === null || b === null) return '0.00'
  const prod = a * b // scala 10000
  const neg = prod < 0n
  const abs = neg ? -prod : prod
  let cents = abs / SCALE
  if (abs % SCALE >= 50n) cents += 1n
  return centsToString(neg ? -cents : cents)
}

export function sum(values: string[]): string {
  let total = 0n
  for (const v of values) total += toCents(v) ?? 0n
  return centsToString(total)
}

/** Normalizza l'input utente (virgola → punto) prima dell'invio al server. */
export function normalizeDecimal(value: string): string {
  return value.trim().replace(',', '.')
}
