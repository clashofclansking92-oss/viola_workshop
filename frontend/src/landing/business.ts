// Dati pubblici dell'officina mostrati sul sito. Modificare qui per aggiornarli.

export const BUSINESS = {
  name: 'Autofficina Viola',
  legalName: 'Autofficina Viola di Viola Riccardo',
  tagline: 'Cura, tecnica e passione per la tua auto.',
  street: 'Via Nazionale, 144',
  zip: '25052',
  city: 'Piamborno, Piancogno',
  province: 'BS',
  area: 'Valle Camonica',
  phoneDisplay: '331 349 5932',
  phoneE164: '+393313495932',
  email: 'autofficinaviola@gmail.com',
  whatsappText: 'Buongiorno, vorrei prenotare un intervento in officina.',
  payments: 'Carte di credito e debito',
  social: {
    facebook: 'https://www.facebook.com/people/Autofficina-viola/61594172286385/',
    instagram: 'https://www.instagram.com/autofficina_viola/',
    linkedin: 'https://www.linkedin.com/company/autofficina-viola-di-viola-riccardo',
    google: 'https://share.google/nzpRdCraRH15J2l6d',
  },
} as const

const mapsQuery = encodeURIComponent(`${BUSINESS.name}, ${BUSINESS.street}, ${BUSINESS.zip} Piancogno ${BUSINESS.province}`)

export const LINKS = {
  tel: `tel:${BUSINESS.phoneE164}`,
  whatsapp: `https://wa.me/${BUSINESS.phoneE164.replace('+', '')}?text=${encodeURIComponent(BUSINESS.whatsappText)}`,
  mail: `mailto:${BUSINESS.email}`,
  directions: `https://www.google.com/maps/dir/?api=1&destination=${mapsQuery}`,
  mapEmbed: `https://www.google.com/maps?q=${mapsQuery}&output=embed`,
}

/** Fasce orarie per giorno della settimana (0 = domenica), in minuti dalla mezzanotte. */
type Slot = [number, number]
const h = (hh: number, mm = 0) => hh * 60 + mm

export const HOURS: Record<number, Slot[]> = {
  0: [],
  1: [[h(8), h(12)], [h(14), h(18)]],
  2: [[h(8), h(12)], [h(14), h(18)]],
  3: [[h(8), h(12)], [h(14), h(18)]],
  4: [[h(8), h(12)], [h(14), h(18)]],
  5: [[h(8), h(12)], [h(14), h(18)]],
  6: [[h(9), h(12)]],
}

export const DAY_NAMES = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato']
/** Ordine di visualizzazione: da lunedì a domenica. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]

export function formatMinutes(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export function formatSlots(slots: Slot[]): string {
  if (!slots.length) return 'Chiuso'
  return slots.map(([a, b]) => `${formatMinutes(a)}–${formatMinutes(b)}`).join(' · ')
}

/** Giorno della settimana e minuti correnti nel fuso orario dell'officina. */
export function nowInRome(date = new Date()): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'))
  return { day, minutes: Number(get('hour')) * 60 + Number(get('minute')) }
}

export interface OpenStatus {
  open: boolean
  label: string
}

/** Stato di apertura in tempo reale, es. "Aperto ora · chiude alle 12:00". */
export function openStatus(date = new Date()): OpenStatus {
  const { day, minutes } = nowInRome(date)
  const current = HOURS[day].find(([a, b]) => minutes >= a && minutes < b)
  if (current) return { open: true, label: `Aperto ora · chiude alle ${formatMinutes(current[1])}` }

  const laterToday = HOURS[day].find(([a]) => a > minutes)
  if (laterToday) return { open: false, label: `Chiuso · riapre alle ${formatMinutes(laterToday[0])}` }

  for (let i = 1; i <= 7; i++) {
    const d = (day + i) % 7
    if (HOURS[d].length) {
      const when = i === 1 ? 'domani' : DAY_NAMES[d].toLowerCase()
      return { open: false, label: `Chiuso · riapre ${when} alle ${formatMinutes(HOURS[d][0][0])}` }
    }
  }
  return { open: false, label: 'Chiuso' }
}
