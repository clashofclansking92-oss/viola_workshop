// Utility per date locali in formato "YYYY-MM-DD" (senza librerie esterne).

const pad = (n: number) => String(n).padStart(2, '0')

export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function todayIso(): string {
  return toIsoDate(new Date())
}

export function parseIsoDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function addDays(iso: string, days: number): string {
  const d = parseIsoDate(iso)
  d.setDate(d.getDate() + days)
  return toIsoDate(d)
}

/** Stesso giorno dopo N anni (29 febbraio → 28 febbraio negli anni non bisestili). */
export function addYears(iso: string, years: number): string {
  const d = parseIsoDate(iso)
  const month = d.getMonth()
  d.setFullYear(d.getFullYear() + years)
  if (d.getMonth() !== month) d.setDate(0)
  return toIsoDate(d)
}

/** Lunedì della settimana che contiene la data. */
export function startOfWeek(iso: string): string {
  const d = parseIsoDate(iso)
  const dow = (d.getDay() + 6) % 7 // 0 = lunedì
  d.setDate(d.getDate() - dow)
  return toIsoDate(d)
}

export function firstOfMonth(iso: string): string {
  return iso.slice(0, 8) + '01'
}

/** Minuti dalla mezzanotte da "HH:MM[:SS]". */
export function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}
