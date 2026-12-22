import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button } from '../../components/Button'
import { Card, ErrorBox, Loading, PageHeader } from '../../components/Common'
import { Select } from '../../components/Form'
import { AppointmentTable } from '../../components/Tables'
import { useData } from '../../hooks/useData'
import { useToast } from '../../hooks/useToast'
import { appointmentsService } from '../../services/appointments'
import type { AppointmentOut, AppointmentStatus } from '../../types'
import { addDays, firstOfMonth, parseIsoDate, startOfWeek, timeToMinutes, todayIso, toIsoDate } from '../../utils/dates'
import { MONTHS, WEEKDAYS, WEEKDAYS_SHORT, formatDate, formatTime } from '../../utils/format'
import { APPOINTMENT_STATUS, options } from '../../utils/labels'
import { AppointmentDetailModal, AppointmentFormModal, type AppointmentDefaults } from './AppointmentModals'

type View = 'giorno' | 'settimana' | 'elenco'

const DAY_START = 7 * 60
const DAY_END = 20 * 60
const HOUR_PX = 60

const CARD_COLORS: Record<AppointmentStatus, string> = {
  programmato: 'border-slate-400 bg-slate-50',
  confermato: 'border-blue-500 bg-blue-50',
  in_lavorazione: 'border-amber-500 bg-amber-50',
  completato: 'border-green-500 bg-green-50',
  annullato: 'border-red-300 bg-red-50 opacity-60 line-through',
}

function lastOfMonth(iso: string): string {
  const d = parseIsoDate(firstOfMonth(iso))
  d.setMonth(d.getMonth() + 1)
  d.setDate(0)
  return toIsoDate(d)
}

function addMonths(iso: string, n: number): string {
  const d = parseIsoDate(firstOfMonth(iso))
  d.setMonth(d.getMonth() + n)
  return toIsoDate(d)
}

export default function AppointmentsPage() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [view, setView] = useState<View>('giorno')
  const [date, setDate] = useState<string>(params.get('data') || todayIso())
  const [status, setStatus] = useState<AppointmentStatus | ''>('')
  const [form, setForm] = useState<{ open: boolean; appointment: AppointmentOut | null; defaults?: AppointmentDefaults }>({ open: false, appointment: null })
  const [selected, setSelected] = useState<AppointmentOut | null>(null)

  const range = useMemo(() => {
    if (view === 'giorno') return { from: date, to: date }
    if (view === 'settimana') {
      const mon = startOfWeek(date)
      return { from: mon, to: addDays(mon, 6) }
    }
    return { from: firstOfMonth(date), to: lastOfMonth(date) }
  }, [view, date])

  const listStatus = view === 'elenco' ? status : ''
  const { data, loading, error, reload } = useData(
    () => appointmentsService.list({ date_from: range.from, date_to: range.to, status: listStatus }),
    [range.from, range.to, listStatus],
  )

  // Parametri URL: ?nuovo=1&vehicle_id=… apre il form; ?id=… apre la scheda.
  useEffect(() => {
    const nuovo = params.get('nuovo')
    const id = params.get('id')
    if (nuovo) {
      const vid = params.get('vehicle_id')
      setForm({ open: true, appointment: null, defaults: { date: params.get('data') || todayIso(), vehicle_id: vid ? Number(vid) : null } })
    }
    if (id) {
      appointmentsService
        .get(Number(id))
        .then(setSelected)
        .catch(() => toast.error('Appuntamento non trovato.'))
    }
    if (nuovo || id) {
      const next = new URLSearchParams(params)
      next.delete('nuovo')
      next.delete('id')
      next.delete('vehicle_id')
      setParams(next, { replace: true })
    }
  }, [])

  const shift = (dir: number) => {
    if (view === 'giorno') setDate((d) => addDays(d, dir))
    else if (view === 'settimana') setDate((d) => addDays(d, 7 * dir))
    else setDate((d) => addMonths(d, dir))
  }

  const title = useMemo(() => {
    const d = parseIsoDate(date)
    if (view === 'giorno') return `${WEEKDAYS[(d.getDay() + 6) % 7]} ${formatDate(date)}`
    if (view === 'settimana') return `Settimana dal ${formatDate(range.from)} al ${formatDate(range.to)}`
    return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
  }, [view, date, range])

  const openNew = (defaults: AppointmentDefaults = {}) => setForm({ open: true, appointment: null, defaults: { date, ...defaults } })

  const items = data ?? []

  return (
    <>
      <PageHeader title="Appuntamenti" actions={<Button onClick={() => openNew()}>Nuovo appuntamento</Button>} />

      <Card padded={false}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div className="inline-flex rounded-md border border-slate-300 p-0.5">
            {(['giorno', 'settimana', 'elenco'] as View[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`rounded px-3 py-1.5 text-sm font-medium ${view === v ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                {v === 'giorno' ? 'Giorno' : v === 'settimana' ? 'Settimana' : 'Elenco'}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => shift(-1)} aria-label="Precedente">
              ‹
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setDate(todayIso())}>
              Oggi
            </Button>
            <Button variant="secondary" size="sm" onClick={() => shift(1)} aria-label="Successivo">
              ›
            </Button>
            <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="field w-auto py-1" aria-label="Vai alla data" />
            <span className="ml-1 text-sm font-semibold text-slate-800">{title}</span>
          </div>
          {view === 'elenco' && (
            <Select value={status} onChange={(e) => setStatus(e.target.value as AppointmentStatus | '')} className="w-auto">
              <option value="">Tutti gli stati</option>
              {options(APPOINTMENT_STATUS).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          )}
        </div>

        {error && (
          <div className="p-4">
            <ErrorBox message={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading />}
        {data && view === 'giorno' && <DayView items={items} onSelect={setSelected} onSlot={(t) => openNew({ start_time: t })} />}
        {data && view === 'settimana' && (
          <WeekView
            monday={range.from}
            items={items}
            onSelect={setSelected}
            onDay={(d) => {
              setDate(d)
              setView('giorno')
            }}
          />
        )}
        {data && view === 'elenco' && <AppointmentTable items={items} onOpen={setSelected} empty="Nessun appuntamento nel mese selezionato." />}
      </Card>

      <AppointmentFormModal
        open={form.open}
        appointment={form.appointment}
        defaults={form.defaults}
        onClose={() => setForm({ open: false, appointment: null })}
        onSaved={(a) => {
          setForm({ open: false, appointment: null })
          toast.success('Appuntamento salvato.')
          if (a.date !== date && view === 'giorno') setDate(a.date)
          else reload()
          setSelected(null)
        }}
      />
      <AppointmentDetailModal
        appointment={selected}
        onClose={() => setSelected(null)}
        onEdit={(a) => {
          setSelected(null)
          setForm({ open: true, appointment: a })
        }}
        onChanged={() => {
          setSelected(null)
          reload()
        }}
      />
    </>
  )
}

// ---------------------------------------------------------------------------

/** Disposizione in colonne degli appuntamenti sovrapposti nella vista giornaliera. */
function layout(items: AppointmentOut[]) {
  const sorted = [...items].sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time))
  const result: { a: AppointmentOut; col: number; cols: number }[] = []
  let group: { a: AppointmentOut; col: number }[] = []
  let groupEnd = -1
  const flush = () => {
    const cols = Math.max(1, ...group.map((g) => g.col + 1))
    group.forEach((g) => result.push({ ...g, cols }))
    group = []
  }
  for (const a of sorted) {
    const start = timeToMinutes(a.start_time)
    const end = start + a.duration_minutes
    if (group.length && start >= groupEnd) {
      flush()
      groupEnd = -1
    }
    const used = new Set(group.filter((g) => timeToMinutes(g.a.start_time) + g.a.duration_minutes > start).map((g) => g.col))
    let col = 0
    while (used.has(col)) col++
    group.push({ a, col })
    groupEnd = Math.max(groupEnd, end)
  }
  if (group.length) flush()
  return result
}

function DayView({ items, onSelect, onSlot }: { items: AppointmentOut[]; onSelect: (a: AppointmentOut) => void; onSlot: (time: string) => void }) {
  const hours: number[] = []
  for (let h = DAY_START / 60; h < DAY_END / 60; h++) hours.push(h)
  const placed = layout(items)
  const outside = items.filter((a) => {
    const s = timeToMinutes(a.start_time)
    return s < DAY_START || s >= DAY_END
  })

  return (
    <div className="p-4">
      {items.length === 0 && <p className="mb-3 text-sm text-slate-500">Nessun appuntamento in questa giornata. Clicca su un orario per crearne uno.</p>}
      <div className="relative flex">
        {/* Spostamento unico di mezza riga di testo: le etichette restano allineate alle linee orarie. */}
        <div className="-mt-2 w-14 shrink-0">
          {hours.map((h) => (
            <div key={h} style={{ height: HOUR_PX }} className="pr-2 text-right text-xs text-slate-400">
              {String(h).padStart(2, '0')}:00
            </div>
          ))}
        </div>
        <div className="relative flex-1 border-l border-slate-200" style={{ height: hours.length * HOUR_PX }}>
          {hours.map((h, i) => (
            <div key={h} style={{ top: i * HOUR_PX, height: HOUR_PX }} className="absolute inset-x-0 border-t border-slate-100">
              <button type="button" className="block h-1/2 w-full hover:bg-blue-50/60" onClick={() => onSlot(`${String(h).padStart(2, '0')}:00`)} aria-label={`Nuovo alle ${h}:00`} />
              <button type="button" className="block h-1/2 w-full border-t border-dashed border-slate-100 hover:bg-blue-50/60" onClick={() => onSlot(`${String(h).padStart(2, '0')}:30`)} aria-label={`Nuovo alle ${h}:30`} />
            </div>
          ))}
          {placed.map(({ a, col, cols }) => {
            const start = Math.max(DAY_START, timeToMinutes(a.start_time))
            const end = Math.min(DAY_END, timeToMinutes(a.start_time) + a.duration_minutes)
            if (end <= DAY_START || start >= DAY_END) return null
            const top = ((start - DAY_START) / 60) * HOUR_PX
            const height = Math.max(24, ((end - start) / 60) * HOUR_PX - 2)
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => onSelect(a)}
                style={{ top, height, left: `calc(${(col / cols) * 100}% + 4px)`, width: `calc(${100 / cols}% - 8px)` }}
                className={`absolute overflow-hidden rounded-md border-l-4 px-2 py-1 text-left text-xs shadow-xs hover:shadow ${CARD_COLORS[a.status]}`}
              >
                <div className="font-semibold text-slate-800">
                  {formatTime(a.start_time)}–{formatTime(a.end_time)} · {a.vehicle.plate}
                </div>
                <div className="truncate text-slate-600">
                  {a.customer.display_name}
                  {a.technician && ` · ${a.technician}`}
                </div>
                {a.description && <div className="truncate text-slate-500">{a.description}</div>}
              </button>
            )
          })}
        </div>
      </div>
      {outside.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold text-slate-500 uppercase">Fuori orario (prima delle 7:00 o dopo le 20:00)</p>
          <AppointmentTable items={outside} showDate={false} onOpen={onSelect} />
        </div>
      )}
    </div>
  )
}

function WeekView({ monday, items, onSelect, onDay }: { monday: string; items: AppointmentOut[]; onSelect: (a: AppointmentOut) => void; onDay: (d: string) => void }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const today = todayIso()
  return (
    <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-7 md:divide-x md:divide-y-0">
      {days.map((d, i) => {
        const dayItems = items.filter((a) => a.date === d)
        return (
          <div key={d} className="min-h-40">
            <button
              type="button"
              onClick={() => onDay(d)}
              className={`block w-full border-b border-slate-100 px-2 py-2 text-left text-xs font-semibold uppercase hover:bg-slate-50 ${d === today ? 'text-blue-700' : 'text-slate-500'}`}
            >
              {WEEKDAYS_SHORT[i]} {formatDate(d).slice(0, 5)}
              {dayItems.length > 0 && <span className="ml-1 font-normal text-slate-400">({dayItems.length})</span>}
            </button>
            <div className="space-y-1.5 p-1.5">
              {dayItems.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onSelect(a)}
                  className={`block w-full rounded-md border-l-4 px-2 py-1 text-left text-xs hover:shadow ${CARD_COLORS[a.status]}`}
                >
                  <div className="font-semibold text-slate-800">
                    {formatTime(a.start_time)} · {a.vehicle.plate}
                  </div>
                  <div className="truncate text-slate-600">{a.customer.display_name}</div>
                </button>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
