import { Button } from '../../components/Button'
import { Checkbox, FormField, Input, Select } from '../../components/Form'
import type { NextReminderIn, NextReminderOut } from '../../types'
import { addYears } from '../../utils/dates'
import { formatDate, formatKm } from '../../utils/format'
import { intOrNull, type FieldErrors } from '../../utils/forms'
import { useReminderTypes } from '../reminders/ReminderModals'

const YEARS = [1, 2, 4]
const DEFAULT_KM = '15000'

export interface NextReminderState {
  enabled: boolean
  type: string
  mode: 'tempo' | 'km'
  /** Anni scelti con i pulsanti; null se la data è stata scelta dal calendario. */
  years: number | null
  date: string
  km: string
}

export function initialNextReminder(existing?: NextReminderOut | null): NextReminderState {
  const base: NextReminderState = { enabled: true, type: 'Tagliando', mode: 'tempo', years: 1, date: '', km: DEFAULT_KM }
  if (!existing) return base
  // Già eseguito a parte: non se ne propone un altro senza una scelta esplicita.
  if (existing.status !== 'attivo') return { ...base, enabled: false, type: existing.maintenance_type }
  const years = existing.interval_months !== null && existing.interval_months % 12 === 0 ? existing.interval_months / 12 : null
  const custom = existing.next_date && (years === null || !YEARS.includes(years))
  return {
    enabled: true,
    type: existing.maintenance_type,
    mode: existing.next_mileage !== null ? 'km' : 'tempo',
    years: custom ? null : (years ?? 1),
    date: custom ? existing.next_date! : '',
    km: existing.interval_km !== null ? String(existing.interval_km) : DEFAULT_KM,
  }
}

const nextDate = (v: NextReminderState, baseDate: string) => (v.years !== null ? (baseDate ? addYears(baseDate, v.years) : '') : v.date)

export function buildNextReminder(v: NextReminderState, baseDate: string, currentKm: number | null): { data: NextReminderIn | null; errors: FieldErrors } {
  const errors: FieldErrors = {}
  if (!v.enabled) return { data: null, errors }
  const date = nextDate(v, baseDate)
  const km = v.mode === 'km' ? intOrNull(v.km) : null
  if (!date) errors['next_reminder.next_date'] = 'Indica la data del promemoria.'
  else if (baseDate && date <= baseDate) errors['next_reminder.next_date'] = 'La data deve essere successiva a quella dell’intervento.'
  if (v.mode === 'km') {
    if (!km || km < 1) errors['next_reminder.interval_km'] = 'Indica dopo quanti km.'
    else if (!currentKm) errors['next_reminder.interval_km'] = 'Inserisci prima i km attuali del veicolo.'
  }
  if (Object.keys(errors).length) return { data: null, errors }
  return {
    data: {
      maintenance_type: v.type,
      next_date: date,
      interval_months: v.years !== null ? v.years * 12 : null,
      next_mileage: km && currentKm ? currentKm + km : null,
      interval_km: km,
    },
    errors,
  }
}

interface Props {
  value: NextReminderState
  onChange: (v: NextReminderState) => void
  baseDate: string
  currentKm: number | null
  errors: FieldErrors
  /** Presente se l'intervento ha già un promemoria attivo, che verrà aggiornato. */
  existing?: boolean
}

/** Promemoria della prossima manutenzione, a tempo (predefinito) oppure a chilometri. */
export function NextReminderFields({ value: v, onChange, baseDate, currentKm, errors, existing }: Props) {
  const types = useReminderTypes()
  const set = (patch: Partial<NextReminderState>) => onChange({ ...v, ...patch })
  const date = nextDate(v, baseDate)
  const km = intOrNull(v.km)

  return (
    <fieldset className="min-w-0 space-y-4 rounded-lg border border-slate-200 p-4">
      <legend className="px-1 text-xs font-semibold text-slate-500 uppercase">Prossima manutenzione</legend>
      <Checkbox
        label={existing ? 'Aggiorna il promemoria di questo intervento' : 'Crea un promemoria per il cliente'}
        checked={v.enabled}
        onChange={(e) => set({ enabled: e.target.checked })}
      />
      {v.enabled && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Tipo di manutenzione" error={errors['next_reminder.maintenance_type']}>
              <Select value={v.type} onChange={(e) => set({ type: e.target.value })}>
                {!types.includes(v.type) && <option value={v.type}>{v.type}</option>}
                {types.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </FormField>
            <div role="group" aria-label="Avvisa in base a">
              <span className="mb-1 block text-sm font-medium text-slate-700">Avvisa in base a</span>
              <div className="flex gap-2">
                <Choice active={v.mode === 'tempo'} onClick={() => set({ mode: 'tempo' })}>
                  Tempo
                </Choice>
                <Choice active={v.mode === 'km'} onClick={() => set({ mode: 'km' })}>
                  Chilometri
                </Choice>
              </div>
            </div>
          </div>
          {v.mode === 'km' && (
            <FormField
              label="Dopo quanti km"
              required
              error={errors['next_reminder.interval_km'] ?? errors['next_reminder.next_mileage']}
              hint={km && currentKm ? `Promemoria a ${formatKm(currentKm + km)}` : 'Servono i km attuali del veicolo.'}
            >
              <Input inputMode="numeric" value={v.km} onChange={(e) => set({ km: e.target.value })} invalid={!!errors['next_reminder.interval_km']} />
            </FormField>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div role="group" aria-label={v.mode === 'km' ? 'Comunque entro' : 'Tra'}>
              <span className="mb-1 block text-sm font-medium text-slate-700">{v.mode === 'km' ? 'Comunque entro' : 'Tra'}</span>
              <div className="flex flex-wrap gap-2">
                {YEARS.map((y) => (
                  <Choice key={y} active={v.years === y} onClick={() => set({ years: y, date: '' })}>
                    {y === 1 ? '1 anno' : `${y} anni`}
                  </Choice>
                ))}
              </div>
            </div>
            <FormField label="Oppure scegli la data" error={errors['next_reminder.next_date']}>
              <Input type="date" value={date} onChange={(e) => set({ years: null, date: e.target.value })} invalid={!!errors['next_reminder.next_date']} />
            </FormField>
          </div>
          <p className="text-xs text-slate-500">
            {v.mode === 'km'
              ? 'I km si aggiornano solo quando il veicolo torna in officina: la data garantisce che il cliente venga avvisato comunque.'
              : date && `Promemoria per il ${formatDate(date)}.`}{' '}
            Un promemoria precedente dello stesso tipo per questo veicolo viene chiuso.
          </p>
        </>
      )}
    </fieldset>
  )
}

function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <Button variant={active ? 'primary' : 'secondary'} aria-pressed={active} onClick={onClick}>
      {children}
    </Button>
  )
}
