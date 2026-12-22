// Sito pubblico di Autofficina Viola (percorso "/").
// Nessun cookie, nessun tracciamento, nessuna risorsa esterna: la mappa Google viene
// caricata solo se il visitatore lo chiede.

import '@fontsource-variable/archivo/wdth.css'
import { useEffect, useState, type ReactNode } from 'react'
import { BUSINESS, DAY_NAMES, formatSlots, HOURS, LINKS, nowInRome, openStatus, WEEK_ORDER } from './business'
import {
  IconArrow,
  IconCard,
  IconClock,
  IconCpu,
  IconDroplet,
  IconFacebook,
  IconGauge,
  IconGoogle,
  IconHeart,
  IconInstagram,
  IconLinkedIn,
  IconMail,
  IconMenu,
  IconMoto,
  IconPhone,
  IconPin,
  IconShield,
  IconTarget,
  IconTyre,
  IconWhatsApp,
  IconWrench,
} from './icons'

const NAV = [
  { href: '#servizi', label: 'Servizi' },
  { href: '#metodo', label: 'Il metodo' },
  { href: '#prenota', label: 'Come prenotare' },
  { href: '#contatti', label: 'Orari e contatti' },
]

const SERVICES = [
  {
    icon: IconGauge,
    title: 'Manutenzione ordinaria e straordinaria',
    text: 'Tagliandi, controlli periodici e interventi programmati per un veicolo affidabile e sicuro, chilometro dopo chilometro.',
  },
  {
    icon: IconCpu,
    title: 'Diagnosi elettronica',
    text: 'Lettura delle centraline e ricerca guasti con strumenti dedicati, per capire subito dove intervenire.',
  },
  {
    icon: IconWrench,
    title: 'Riparazioni meccaniche',
    text: 'Dalla piccola riparazione all’intervento più impegnativo, con spiegazioni chiare su cosa serve e perché.',
  },
  {
    icon: IconDroplet,
    title: 'Cambio olio e filtri',
    text: 'Olio e filtri adatti al tuo motore, secondo le indicazioni del costruttore.',
  },
  {
    icon: IconTyre,
    title: 'Gommista',
    text: 'Vendita e montaggio pneumatici, cambio gomme stagionale estivo e invernale.',
  },
  {
    icon: IconMoto,
    title: 'Assistenza moto',
    text: 'Non solo auto: manutenzione e riparazioni anche per la tua moto.',
  },
]

const METHOD = [
  {
    word: 'Cura',
    icon: IconHeart,
    text: 'Attenzione ai dettagli in ogni intervento, dal tagliando alla riparazione più complessa.',
  },
  {
    word: 'Tecnica',
    icon: IconTarget,
    text: 'Diagnosi elettronica e competenza meccanica su auto e moto di tutte le marche.',
  },
  {
    word: 'Passione',
    icon: IconShield,
    text: 'L’amore per i motori di un’officina di Valle Camonica che vuole farti tornare in strada sereno.',
  },
]

const STEPS = [
  {
    title: 'Contattaci',
    text: `Scrivici su WhatsApp o chiamaci al ${BUSINESS.phoneDisplay} e raccontaci di cosa ha bisogno il tuo veicolo.`,
  },
  {
    title: 'Fissiamo l’appuntamento',
    text: 'Ti proponiamo giorno e orario. Ti consigliamo di prenotare per evitare attese.',
  },
  {
    title: 'Porta il veicolo',
    text: `Ti aspettiamo in ${BUSINESS.street} a Piamborno, a pochi minuti da Artogne.`,
  },
]

// --- Elementi riutilizzabili ------------------------------------------------------------

const btnBase =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-base font-semibold transition-[background-color,color,border-color,transform] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 motion-safe:active:scale-[0.98]'
const btnPrimary = `${btnBase} bg-brand-600 text-white hover:bg-brand-700 focus-visible:outline-brand-600`
const btnOutline = `${btnBase} border-2 border-ink text-ink hover:bg-ink hover:text-white focus-visible:outline-ink`

function Logo({ className = '', priority = false }: { className?: string; priority?: boolean }) {
  return (
    <picture>
      <source srcSet="/landing/logo.webp" type="image/webp" />
      <img
        src="/landing/logo.png"
        alt="Autofficina Viola"
        width={1000}
        height={437}
        className={`h-auto ${className}`}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding="async"
      />
    </picture>
  )
}

function Eyebrow({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return (
    <p className={`flex items-center gap-3 text-xs font-semibold tracking-[0.25em] uppercase ${light ? 'text-brand-300' : 'text-brand-700'}`}>
      <span className={`h-px w-8 ${light ? 'bg-brand-300' : 'bg-brand-600'}`} aria-hidden="true" />
      {children}
    </p>
  )
}

function SectionTitle({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return (
    <h2 className={`mt-4 font-display text-3xl leading-[1.1] font-extrabold tracking-tight text-balance [font-stretch:110%] sm:text-4xl lg:text-5xl ${light ? 'text-white' : 'text-ink'}`}>
      {children}
    </h2>
  )
}

/** Ingranaggio decorativo (richiama il logo). */
function Gear({ className = '' }: { className?: string }) {
  const teeth = 8
  const outer = 50
  const inner = 41
  const pts: string[] = []
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2
    const step = (Math.PI * 2) / teeth
    const seq: [number, number][] = [
      [inner, a - step * 0.32],
      [outer, a - step * 0.2],
      [outer, a + step * 0.2],
      [inner, a + step * 0.32],
    ]
    for (const [r, ang] of seq) pts.push(`${(60 + r * Math.cos(ang)).toFixed(2)},${(60 + r * Math.sin(ang)).toFixed(2)}`)
  }
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true" focusable="false">
      <path d={`M${pts.join('L')}Z M60,32 a28,28 0 1,0 0.01,0Z`} fillRule="evenodd" fill="currentColor" />
    </svg>
  )
}

function useOpenStatus() {
  const [status, setStatus] = useState(() => openStatus())
  useEffect(() => {
    const id = window.setInterval(() => setStatus(openStatus()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return status
}

function OpenBadge({ className = '' }: { className?: string }) {
  const { open, label } = useOpenStatus()
  return (
    <p className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium ${open ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-slate-50 text-slate-700'} ${className}`} aria-live="polite">
      <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
        {open && <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-60 motion-safe:animate-ping" />}
        <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${open ? 'bg-emerald-500' : 'bg-slate-400'}`} />
      </span>
      {label}
    </p>
  )
}

// --- Sezioni ------------------------------------------------------------------------------

function Header() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:h-20 sm:px-6">
        <a href="#top" className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-600" aria-label="Autofficina Viola, torna all'inizio">
          <Logo className="w-28 sm:w-36" />
        </a>

        <nav aria-label="Navigazione principale" className="hidden md:block">
          <ul className="flex items-center gap-1">
            {NAV.map((n) => (
              <li key={n.href}>
                <a href={n.href} className="rounded-full px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-brand-50 hover:text-brand-800 focus-visible:outline-2 focus-visible:outline-brand-600">
                  {n.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <a href={LINKS.whatsapp} target="_blank" rel="noopener noreferrer" className={`${btnPrimary} hidden min-h-11 px-5 text-sm sm:inline-flex`}>
            <IconWhatsApp className="h-5 w-5" />
            Prenota
          </a>
          <button
            type="button"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand-600 md:hidden"
            aria-expanded={open}
            aria-controls="menu-sito"
            aria-label={open ? 'Chiudi il menu' : 'Apri il menu'}
            onClick={() => setOpen((o) => !o)}
          >
            <IconMenu open={open} />
          </button>
        </div>
      </div>

      {open && (
        <nav id="menu-sito" aria-label="Navigazione principale" className="border-t border-slate-200 bg-white md:hidden">
          <ul className="mx-auto max-w-6xl px-4 py-2">
            {NAV.map((n) => (
              <li key={n.href}>
                <a href={n.href} onClick={() => setOpen(false)} className="flex min-h-12 items-center justify-between border-b border-slate-100 text-lg font-semibold text-ink last:border-0">
                  {n.label}
                  <IconArrow className="h-5 w-5 text-brand-600" />
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  )
}

function Hero() {
  return (
    <section id="top" className="relative overflow-hidden bg-white">
      <Gear className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 text-brand-50 sm:h-[28rem] sm:w-[28rem] lg:-right-10 lg:h-[36rem] lg:w-[36rem] motion-safe:animate-[spin-in_1.4s_cubic-bezier(.2,.8,.2,1)_both]" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pt-10 pb-14 sm:px-6 sm:pt-16 lg:grid-cols-[1.15fr_1fr] lg:gap-12 lg:pt-20 lg:pb-24">
        <div className="motion-safe:animate-[rise_.7s_ease-out_both]">
          <Eyebrow>Officina meccanica · Gommista · Piancogno (BS)</Eyebrow>
          <h1 className="mt-5 font-display text-[2.6rem] leading-[1.02] font-extrabold tracking-tight text-balance text-ink [font-stretch:112%] sm:text-6xl lg:text-7xl">
            Cura, tecnica e <span className="text-brand-600">passione</span> per la tua auto.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-pretty text-slate-600">
            Manutenzione, diagnosi elettronica, riparazioni meccaniche e gommista per auto e moto di ogni marca. Ti aspettiamo a Piamborno, in {BUSINESS.area}, a pochi minuti da Artogne.
          </p>

          <OpenBadge className="mt-6" />

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a href={LINKS.whatsapp} target="_blank" rel="noopener noreferrer" className={btnPrimary}>
              <IconWhatsApp className="h-5 w-5" />
              Prenota su WhatsApp
            </a>
            <a href={LINKS.tel} className={btnOutline}>
              <IconPhone className="h-5 w-5" />
              <span>
                Chiama <span className="tabular-nums whitespace-nowrap">{BUSINESS.phoneDisplay}</span>
              </span>
            </a>
          </div>

          <ul className="mt-8 flex flex-wrap gap-2 text-sm text-slate-700" aria-label="In breve">
            {['Auto e moto', 'Tutte le marche', 'Diagnosi elettronica', 'Pneumatici'].map((t) => (
              <li key={t} className="rounded-full border border-slate-200 bg-white px-3 py-1">
                {t}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative mx-auto w-full max-w-md lg:max-w-none motion-safe:animate-[rise_.9s_.1s_ease-out_both]">
          <div className="absolute inset-0 translate-x-3 translate-y-3 rounded-[2rem] bg-brand-600 sm:translate-x-5 sm:translate-y-5" aria-hidden="true" />
          <div className="relative rounded-[2rem] border-2 border-ink bg-white px-6 py-10 sm:px-10 sm:py-14">
            <Logo className="w-full" priority />
            <p className="mt-6 text-center text-xs font-semibold tracking-[0.3em] text-slate-500 uppercase">dal cuore della {BUSINESS.area}</p>
          </div>
        </div>
      </div>
    </section>
  )
}

function InfoBand() {
  const today = nowInRome().day
  const items = [
    { icon: IconPin, label: 'Dove siamo', value: `${BUSINESS.street}, Piancogno (BS)`, href: LINKS.directions, external: true },
    { icon: IconPhone, label: 'Telefono e WhatsApp', value: BUSINESS.phoneDisplay, href: LINKS.tel },
    { icon: IconClock, label: `Oggi, ${DAY_NAMES[today].toLowerCase()}`, value: formatSlots(HOURS[today]) },
    { icon: IconCard, label: 'Pagamenti', value: BUSINESS.payments },
  ]
  return (
    <section aria-label="Informazioni rapide" className="bg-ink text-white">
      <ul className="mx-auto grid max-w-6xl grid-cols-1 divide-y divide-white/10 px-4 sm:grid-cols-2 sm:divide-y-0 sm:px-6 lg:grid-cols-4">
        {items.map(({ icon: Icon, label, value, href, external }) => {
          const content = (
            <>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-600/25 text-brand-200">
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs tracking-wider text-white/60 uppercase">{label}</span>
                <span className="mt-0.5 block font-semibold tabular-nums">{value}</span>
              </span>
            </>
          )
          return (
            <li key={label} className="py-5 sm:py-7">
              {href ? (
                <a href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="group flex items-center gap-4 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-300">
                  {content}
                </a>
              ) : (
                <div className="flex items-center gap-4">{content}</div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Services() {
  return (
    <section id="servizi" className="scroll-mt-20 bg-slate-50 py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <Eyebrow>Servizi</Eyebrow>
            <SectionTitle>Tutto quello che serve alla tua auto. E alla tua moto.</SectionTitle>
          </div>
          <p className="max-w-md text-slate-600">
            Officina e gommista <strong className="font-semibold text-ink">multimarca</strong>: un unico punto di riferimento per la manutenzione e le riparazioni del tuo veicolo.
          </p>
        </div>

        <ul className="mt-10 grid gap-4 sm:mt-14 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="group relative flex flex-col rounded-2xl border border-slate-200 bg-white p-6 transition-[border-color,transform] duration-200 hover:border-brand-400 motion-safe:hover:-translate-y-1 sm:p-7">
              <div className="flex items-start justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-600 group-hover:text-white">
                  <Icon className="h-6 w-6" />
                </span>
                <span className="font-display text-sm font-bold text-slate-300 tabular-nums" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
              </div>
              <h3 className="mt-5 text-lg font-bold text-ink">{title}</h3>
              <p className="mt-2 leading-relaxed text-slate-600">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Method() {
  return (
    <section id="metodo" className="relative scroll-mt-20 overflow-hidden bg-brand-950 py-16 text-white sm:py-24">
      <Gear className="pointer-events-none absolute -bottom-32 -left-32 h-96 w-96 text-white/[0.04]" />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <Eyebrow light>Il nostro metodo</Eyebrow>
        <SectionTitle light>Tre parole che diventano un modo di lavorare.</SectionTitle>
        <ol className="mt-12 grid gap-10 sm:mt-16 md:grid-cols-3 md:gap-8">
          {METHOD.map(({ word, icon: Icon, text }) => (
            <li key={word} className="border-t border-white/15 pt-6">
              <Icon className="h-7 w-7 text-brand-300" />
              <p className="mt-4 font-display text-5xl font-extrabold tracking-tight text-white [font-stretch:115%] lg:text-6xl">{word}</p>
              <p className="mt-4 leading-relaxed text-white/75">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function Booking() {
  return (
    <section id="prenota" className="scroll-mt-20 bg-white py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Eyebrow>Come prenotare</Eyebrow>
        <SectionTitle>Prenotare è semplice.</SectionTitle>
        <ol className="mt-10 grid gap-4 sm:mt-14 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative rounded-2xl bg-slate-50 p-6 sm:p-8">
              <span className="font-display text-6xl leading-none font-extrabold text-brand-600 [font-stretch:115%]" aria-hidden="true">
                {i + 1}
              </span>
              <h3 className="mt-4 text-xl font-bold text-ink">
                <span className="sr-only">Passo {i + 1}: </span>
                {s.title}
              </h3>
              <p className="mt-2 leading-relaxed text-slate-600">{s.text}</p>
            </li>
          ))}
        </ol>

        <div className="mt-10 flex flex-col items-start justify-between gap-6 rounded-3xl bg-brand-600 p-8 text-white sm:mt-14 sm:p-10 lg:flex-row lg:items-center">
          <div>
            <p className="font-display text-2xl font-extrabold text-balance [font-stretch:110%] sm:text-3xl">Hai bisogno di un intervento?</p>
            <p className="mt-2 text-white/85">Scrivici ora: ti rispondiamo appena possibile negli orari di apertura.</p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <a href={LINKS.whatsapp} target="_blank" rel="noopener noreferrer" className={`${btnBase} bg-white text-brand-800 hover:bg-brand-50 focus-visible:outline-white`}>
              <IconWhatsApp className="h-5 w-5" />
              Scrivi su WhatsApp
            </a>
            <a href={LINKS.tel} className={`${btnBase} border-2 border-white/70 text-white hover:bg-white/10 focus-visible:outline-white`}>
              <IconPhone className="h-5 w-5" />
              Chiama
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}

function MapBox() {
  const [show, setShow] = useState(false)
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
      {show ? (
        <iframe
          title={`Mappa: ${BUSINESS.name}, ${BUSINESS.street}, Piancogno`}
          src={LINKS.mapEmbed}
          className="block aspect-[4/3] w-full sm:aspect-[16/9]"
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        />
      ) : (
        <div className="flex aspect-[4/3] flex-col items-center justify-center gap-4 p-6 text-center sm:aspect-[16/9]">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-600 text-white">
            <IconPin className="h-7 w-7" />
          </span>
          <p className="max-w-xs text-sm text-slate-600">
            {BUSINESS.street} – {BUSINESS.zip} Piamborno, Piancogno (BS)
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={() => setShow(true)} className={`${btnOutline} min-h-11 px-5 text-sm`}>
              Mostra la mappa
            </button>
            <a href={LINKS.directions} target="_blank" rel="noopener noreferrer" className={`${btnPrimary} min-h-11 px-5 text-sm`}>
              Indicazioni stradali
            </a>
          </div>
          <p className="max-w-sm text-xs text-slate-500">La mappa è fornita da Google: caricandola, Google potrebbe raccogliere dati di navigazione.</p>
        </div>
      )}
    </div>
  )
}

function HoursAndContacts() {
  const today = nowInRome().day
  return (
    <section id="contatti" className="scroll-mt-20 bg-slate-50 py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Eyebrow>Orari e contatti</Eyebrow>
        <SectionTitle>Vieni a trovarci.</SectionTitle>

        <div className="mt-10 grid gap-6 sm:mt-14 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xl font-bold text-ink">Orari di apertura</h3>
              <OpenBadge />
            </div>
            <dl className="mt-6 divide-y divide-slate-100">
              {WEEK_ORDER.map((d) => {
                const isToday = d === today
                return (
                  <div key={d} className={`flex items-center justify-between gap-4 py-3 ${isToday ? '-mx-3 rounded-lg bg-brand-50 px-3' : ''}`}>
                    <dt className={`font-medium ${isToday ? 'text-brand-800' : 'text-slate-700'}`}>
                      {DAY_NAMES[d]}
                      {isToday && <span className="ml-2 rounded-full bg-brand-600 px-2 py-0.5 text-xs font-semibold text-white">Oggi</span>}
                    </dt>
                    <dd className={`flex flex-col items-end gap-x-3 text-right tabular-nums sm:flex-row ${HOURS[d].length ? 'text-ink' : 'text-slate-400'} ${isToday ? 'font-semibold' : ''}`}>
                      {HOURS[d].length ? HOURS[d].map((slot) => <span key={slot[0]} className="whitespace-nowrap">{formatSlots([slot])}</span>) : 'Chiuso'}
                    </dd>
                  </div>
                )
              })}
            </dl>
            <p className="mt-5 text-sm text-slate-500">Nei giorni festivi gli orari possono variare: contattaci per conferma. Si consiglia di prenotare.</p>
          </div>

          <div className="flex flex-col gap-6">
            <ul className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
              <ContactRow icon={IconPin} label="Indirizzo" href={LINKS.directions} external>
                {BUSINESS.street}
                <br />
                {BUSINESS.zip} Piamborno, Piancogno (BS)
              </ContactRow>
              <ContactRow icon={IconPhone} label="Telefono" href={LINKS.tel}>
                <span className="tabular-nums">{BUSINESS.phoneDisplay}</span>
              </ContactRow>
              <ContactRow icon={IconWhatsApp} label="WhatsApp" href={LINKS.whatsapp} external>
                Scrivici un messaggio
              </ContactRow>
              <ContactRow icon={IconMail} label="Email" href={LINKS.mail}>
                <span translate="no" className="break-all">
                  {BUSINESS.email}
                </span>
              </ContactRow>
              <ContactRow icon={IconCard} label="Pagamenti">
                {BUSINESS.payments}
              </ContactRow>
            </ul>
            <MapBox />
          </div>
        </div>
      </div>
    </section>
  )
}

function ContactRow({ icon: Icon, label, href, external, children }: { icon: (p: { className?: string }) => ReactNode; label: string; href?: string; external?: boolean; children: ReactNode }) {
  const inner = (
    <>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold tracking-wider text-slate-500 uppercase">{label}</span>
        <span className="mt-0.5 block font-medium text-ink">{children}</span>
      </span>
      {href && <IconArrow className="h-5 w-5 shrink-0 text-slate-300 transition-[color,transform] group-hover:text-brand-600 motion-safe:group-hover:translate-x-0.5" />}
    </>
  )
  return (
    <li>
      {href ? (
        <a href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="group flex items-center gap-4 rounded-xl p-2 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-brand-600">
          {inner}
        </a>
      ) : (
        <div className="flex items-center gap-4 p-2">{inner}</div>
      )}
    </li>
  )
}

function Footer() {
  const socials = [
    { href: BUSINESS.social.facebook, label: 'Facebook', icon: IconFacebook },
    { href: BUSINESS.social.instagram, label: 'Instagram', icon: IconInstagram },
    { href: BUSINESS.social.linkedin, label: 'LinkedIn', icon: IconLinkedIn },
    { href: BUSINESS.social.google, label: 'Google', icon: IconGoogle },
  ]
  return (
    <footer className="bg-ink text-white/80">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.2fr_1fr_1fr]">
        <div>
          <div className="inline-block rounded-2xl bg-white p-4">
            <Logo className="w-44" />
          </div>
          <p className="mt-5 max-w-xs font-display text-lg font-bold text-white [font-stretch:108%]">{BUSINESS.tagline}</p>
        </div>
        <div>
          <h2 className="text-xs font-semibold tracking-[0.2em] text-white/50 uppercase">Contatti</h2>
          <address className="mt-4 space-y-2 not-italic">
            <p>
              {BUSINESS.street}
              <br />
              {BUSINESS.zip} Piamborno, Piancogno (BS)
            </p>
            <p>
              <a href={LINKS.tel} className="tabular-nums hover:text-white hover:underline">
                {BUSINESS.phoneDisplay}
              </a>
            </p>
            <p>
              <a href={LINKS.mail} className="break-all hover:text-white hover:underline" translate="no">
                {BUSINESS.email}
              </a>
            </p>
          </address>
        </div>
        <div>
          <h2 className="text-xs font-semibold tracking-[0.2em] text-white/50 uppercase">Seguici</h2>
          <ul className="mt-4 flex gap-3">
            {socials.map(({ href, label, icon: Icon }) => (
              <li key={label}>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${BUSINESS.name} su ${label}`}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:border-brand-400 hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-brand-300"
                >
                  <Icon className="h-5 w-5" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-6xl px-4 py-6 text-sm text-white/50 sm:px-6">
          © {new Date().getFullYear()} {BUSINESS.legalName} · {BUSINESS.street}, {BUSINESS.zip} Piancogno (BS)
        </p>
      </div>
    </footer>
  )
}

/** Barra fissa in basso su smartphone: chiamata e WhatsApp sempre a portata di pollice. */
function MobileActionBar() {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
      <div className="grid grid-cols-2 gap-2">
        <a href={LINKS.tel} className={`${btnOutline} min-h-12 px-3 text-sm`}>
          <IconPhone className="h-5 w-5" />
          Chiama
        </a>
        <a href={LINKS.whatsapp} target="_blank" rel="noopener noreferrer" className={`${btnPrimary} min-h-12 px-3 text-sm`}>
          <IconWhatsApp className="h-5 w-5" />
          WhatsApp
        </a>
      </div>
    </div>
  )
}

function NotFound() {
  useEffect(() => {
    document.title = `Pagina non trovata · ${BUSINESS.name}`
  }, [])
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-white px-6 text-center">
      <Logo className="w-56" />
      <p className="mt-10 font-display text-7xl font-extrabold text-brand-600 [font-stretch:115%]">404</p>
      <h1 className="mt-2 text-2xl font-bold text-ink">Pagina non trovata</h1>
      <p className="mt-2 text-slate-600">La pagina che cerchi non esiste o è stata spostata.</p>
      <a href="/" className={`${btnPrimary} mt-8`}>
        Torna alla home
      </a>
    </main>
  )
}

export default function LandingPage() {
  const path = window.location.pathname
  if (path !== '/' && path !== '/index.html') return <NotFound />

  return (
    <div className="bg-white pb-[calc(4.5rem+env(safe-area-inset-bottom))] font-sans text-slate-800 md:pb-0">
      <a href="#contenuto" className="sr-only z-50 rounded-md bg-brand-600 px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Vai al contenuto
      </a>
      <Header />
      <main id="contenuto">
        <Hero />
        <InfoBand />
        <Services />
        <Method />
        <Booking />
        <HoursAndContacts />
      </main>
      <Footer />
      <MobileActionBar />
    </div>
  )
}
