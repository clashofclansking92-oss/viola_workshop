// Dashboard essenziale: su cosa si sta lavorando e il prossimo appuntamento.

import { Link } from 'react-router-dom'
import { LinkButton } from '../components/Button'
import { ErrorBox, Loading } from '../components/Common'
import { StatusBadge } from '../components/StatusBadge'
import { useData } from '../hooks/useData'
import { dashboardService } from '../services/reports'
import type { AppointmentOut, WorkOrderListItem } from '../types'
import { addDays, todayIso } from '../utils/dates'
import { formatDate, formatTime, MONTHS, WEEKDAYS, WEEKDAYS_SHORT } from '../utils/format'

// Prima i lavori in corso, poi quelli in attesa, infine quelli appena aperti.
const STATUS_ORDER: Record<string, number> = {
  in_lavorazione: 0,
  attesa_ricambi: 1,
  attesa_autorizzazione: 2,
  aperto: 3,
}

function dayLabel(iso: string, short = false): string {
  const today = todayIso()
  if (iso === today) return 'Oggi'
  if (iso === addDays(today, 1)) return 'Domani'
  const d = new Date(`${iso}T00:00:00`)
  const wd = (d.getDay() + 6) % 7
  const month = MONTHS[d.getMonth()].toLowerCase()
  return short ? `${WEEKDAYS_SHORT[wd]} ${d.getDate()} ${month.slice(0, 3)}` : `${WEEKDAYS[wd]} ${d.getDate()} ${month}`
}

function isNow(a: AppointmentOut): boolean {
  if (a.date !== todayIso()) return false
  const now = new Date()
  const minutes = now.getHours() * 60 + now.getMinutes()
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
  return toMin(a.start_time) <= minutes && minutes < toMin(a.end_time)
}

function SectionTitle({ children, count, to, linkLabel }: { children: string; count?: number; to: string; linkLabel: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="text-lg font-semibold text-slate-900">
        {children}
        {count !== undefined && <span className="ml-2 text-base font-normal text-slate-500 tabular-nums">{count}</span>}
      </h2>
      <Link to={to} className="link text-sm whitespace-nowrap">
        {linkLabel}
      </Link>
    </div>
  )
}

function NextAppointment({ items }: { items: AppointmentOut[] }) {
  if (!items.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center">
        <p className="text-sm text-slate-500">Nessun appuntamento in programma.</p>
        <LinkButton to="/appuntamenti?nuovo=1" className="mt-3">
          Nuovo appuntamento
        </LinkButton>
      </div>
    )
  }
  const [next, ...rest] = items
  const now = isNow(next)
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      <Link to={`/appuntamenti?data=${next.date}&id=${next.id}`} className="block border-l-4 border-blue-600 px-5 py-5 hover:bg-slate-50">
        <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-blue-700">
          {now ? (
            <span className="rounded-full bg-blue-700 px-2 py-0.5 text-xs font-semibold text-white">In corso</span>
          ) : (
            <span>{dayLabel(next.date)}</span>
          )}
          <span className="tabular-nums">
            {formatTime(next.start_time)}–{formatTime(next.end_time)}
          </span>
        </div>
        <div className="mt-2 text-xl font-semibold text-slate-900">{next.customer.display_name}</div>
        <div className="mt-0.5 text-sm text-slate-600">
          <span className="font-mono font-medium text-slate-800">{next.vehicle.plate}</span> · {next.vehicle.description}
        </div>
        {next.description && <p className="mt-3 line-clamp-2 text-sm text-slate-700">{next.description}</p>}
        {next.technician && <p className="mt-2 text-xs text-slate-500">Tecnico: {next.technician}</p>}
      </Link>
      {next.customer.phone && (
        <div className="border-t border-slate-100 px-5 py-2.5 text-sm">
          <a href={`tel:${next.customer.phone}`} className="link">
            Chiama {next.customer.phone}
          </a>
        </div>
      )}
      {rest.length > 0 && (
        <ul className="divide-y divide-slate-100 border-t border-slate-200 bg-slate-50/60">
          {rest.map((a) => (
            <li key={a.id}>
              <Link to={`/appuntamenti?data=${a.date}&id=${a.id}`} className="flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-slate-100">
                <span className="w-32 shrink-0 whitespace-nowrap text-slate-500">
                  {dayLabel(a.date, true)} · <span className="tabular-nums">{formatTime(a.start_time)}</span>
                </span>
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium text-slate-800">{a.customer.display_name}</span>
                  <span className="text-slate-500"> · {a.vehicle.plate}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function JobCard({ wo }: { wo: WorkOrderListItem }) {
  const late = !!wo.expected_completion_date && wo.expected_completion_date < todayIso()
  return (
    <li>
      <Link
        to={`/interventi/${wo.id}`}
        className={`flex h-full flex-col rounded-xl border bg-white px-4 py-3.5 shadow-xs hover:border-blue-300 hover:bg-slate-50 ${wo.status === 'in_lavorazione' ? 'border-blue-200' : 'border-slate-200'}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="font-mono text-base font-semibold text-slate-900">{wo.vehicle.plate}</div>
          <StatusBadge kind="work_order" status={wo.status} />
        </div>
        <div className="truncate text-sm text-slate-600">{wo.vehicle.description}</div>
        {wo.complaint && <p className="mt-2 line-clamp-2 text-sm text-slate-700">{wo.complaint}</p>}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-3 text-xs text-slate-500">
          <span className="truncate">{wo.customer.display_name}</span>
          {wo.expected_completion_date && (
            <span className={late ? 'font-semibold text-red-600' : ''}>
              {late ? 'In ritardo · ' : 'Consegna '}
              {formatDate(wo.expected_completion_date)}
            </span>
          )}
        </div>
      </Link>
    </li>
  )
}

export default function DashboardPage() {
  const { data, loading, error, reload } = useData(() => dashboardService.get(), [])
  const now = new Date()
  const today = `${WEEKDAYS[(now.getDay() + 6) % 7]} ${now.getDate()} ${MONTHS[now.getMonth()].toLowerCase()}`

  const jobs = data
    ? [...data.in_progress, ...data.to_complete].sort(
        (a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) || a.entry_date.localeCompare(b.entry_date),
      )
    : []

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">{today}</p>
          <h1 className="text-2xl font-semibold text-slate-900">Buon lavoro</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <LinkButton to="/appuntamenti?nuovo=1">Nuovo appuntamento</LinkButton>
          <LinkButton to="/interventi/nuovo" variant="primary">
            Nuovo intervento
          </LinkButton>
        </div>
      </div>

      {loading && !data && <Loading />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_26rem]">
          <section className="min-w-0 lg:order-2">
            <SectionTitle to="/appuntamenti" linkLabel="Calendario">
              Prossimo appuntamento
            </SectionTitle>
            <NextAppointment items={data.upcoming_appointments} />
          </section>

          <section className="min-w-0 lg:order-1">
            <SectionTitle count={jobs.length} to="/interventi" linkLabel="Tutti gli interventi">
              Su cosa sto lavorando
            </SectionTitle>
            {jobs.length ? (
              <ul className="grid gap-3 sm:grid-cols-2">
                {jobs.map((wo) => (
                  <JobCard key={wo.id} wo={wo} />
                ))}
              </ul>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center text-sm text-slate-500">
                Nessun lavoro aperto in officina.
              </div>
            )}
          </section>
        </div>
      )}
    </>
  )
}
