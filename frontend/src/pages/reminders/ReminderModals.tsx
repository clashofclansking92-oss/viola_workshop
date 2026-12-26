import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import { Checkbox, FormError, FormField, Input, Select, Textarea } from '../../components/Form'
import { Modal } from '../../components/Modal'
import { StatusBadge } from '../../components/StatusBadge'
import { VehicleSelect } from '../../components/VehicleSelect'
import { remindersService } from '../../services/reminders'
import type { ReminderCompleteOut, ReminderIn, ReminderOut } from '../../types'
import { todayIso } from '../../utils/dates'
import { formatDate, formatKm } from '../../utils/format'
import { intOrNull, numToStr, s, splitError, type FieldErrors } from '../../utils/forms'

const CUSTOM = '__custom__'

let typesCache: string[] | null = null

export function useReminderTypes(): string[] {
  const [types, setTypes] = useState<string[]>(typesCache ?? [])
  useEffect(() => {
    if (typesCache) return
    remindersService
      .types()
      .then((t) => {
        typesCache = t
        setTypes(t)
      })
      .catch(() => setTypes([]))
  }, [])
  return types
}

interface FormProps {
  open: boolean
  reminder?: ReminderOut | null
  vehicleId?: number | null
  onClose: () => void
  onSaved: (r: ReminderOut) => void
}

interface FormState {
  vehicle_id: number | null
  typeChoice: string
  customType: string
  last_date: string
  last_mileage: string
  next_date: string
  next_mileage: string
  interval_months: string
  interval_km: string
  notes: string
}

export function ReminderFormModal({ open, reminder, vehicleId = null, onClose, onSaved }: FormProps) {
  const types = useReminderTypes()
  const [form, setForm] = useState<FormState>(blank(vehicleId))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setErrors({})
    setFormError(null)
    setForm(
      reminder
        ? {
            vehicle_id: reminder.vehicle_id,
            typeChoice: reminder.maintenance_type,
            customType: '',
            last_date: s(reminder.last_date),
            last_mileage: numToStr(reminder.last_mileage),
            next_date: s(reminder.next_date),
            next_mileage: numToStr(reminder.next_mileage),
            interval_months: numToStr(reminder.interval_months),
            interval_km: numToStr(reminder.interval_km),
            notes: s(reminder.notes),
          }
        : blank(vehicleId),
    )
  }, [open, reminder, vehicleId])

  // Un tipo salvato che non è tra quelli standard viene mostrato come personalizzato.
  useEffect(() => {
    if (!types.length) return
    setForm((f) =>
      f.typeChoice && f.typeChoice !== CUSTOM && !types.includes(f.typeChoice)
        ? { ...f, customType: f.typeChoice, typeChoice: CUSTOM }
        : f,
    )
  }, [types, open])

  const set = (k: keyof FormState) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const type = form.typeChoice === CUSTOM ? form.customType.trim() : form.typeChoice
    const errs: FieldErrors = {}
    if (!form.vehicle_id) errs.vehicle_id = 'Seleziona il veicolo.'
    if (!type) errs.maintenance_type = 'Indica il tipo di manutenzione.'
    if (!form.next_date && !form.next_mileage.trim()) errs.next_date = 'Indica almeno la data o i km della prossima manutenzione.'
    setErrors(errs)
    if (Object.keys(errs).length) return

    const data: ReminderIn = {
      vehicle_id: form.vehicle_id!,
      maintenance_type: type,
      last_date: form.last_date || null,
      last_mileage: intOrNull(form.last_mileage),
      next_date: form.next_date || null,
      next_mileage: intOrNull(form.next_mileage),
      interval_months: intOrNull(form.interval_months),
      interval_km: intOrNull(form.interval_km),
      notes: form.notes.trim(),
    }
    setBusy(true)
    setFormError(null)
    try {
      const saved = reminder ? await remindersService.update(reminder.id, data) : await remindersService.create(data)
      onSaved(saved)
    } catch (err) {
      const { fields, message } = splitError(err)
      setErrors(fields)
      setFormError(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={reminder ? 'Modifica promemoria' : 'Nuovo promemoria'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annulla
          </Button>
          <Button type="submit" form="reminder-form" loading={busy}>
            Salva
          </Button>
        </>
      }
    >
      <form id="reminder-form" onSubmit={submit} className="space-y-4" noValidate>
        <FormError message={formError} />
        <FormField label="Veicolo" required error={errors.vehicle_id}>
          <VehicleSelect value={form.vehicle_id} onChange={(id) => setForm((f) => ({ ...f, vehicle_id: id }))} invalid={!!errors.vehicle_id} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Tipo di manutenzione" required error={errors.maintenance_type}>
            <Select value={form.typeChoice} onChange={set('typeChoice')} invalid={!!errors.maintenance_type}>
              <option value="">Seleziona…</option>
              {types.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
              {form.typeChoice && form.typeChoice !== CUSTOM && !types.includes(form.typeChoice) && (
                <option value={form.typeChoice}>{form.typeChoice}</option>
              )}
              <option value={CUSTOM}>Personalizzato…</option>
            </Select>
          </FormField>
          {form.typeChoice === CUSTOM && (
            <FormField label="Descrizione manutenzione personalizzata" required>
              <Input value={form.customType} onChange={set('customType')} maxLength={100} autoFocus />
            </FormField>
          )}
        </div>
        <fieldset className="grid gap-4 rounded-lg border border-slate-200 p-4 sm:grid-cols-2">
          <legend className="px-1 text-xs font-semibold text-slate-500 uppercase">Ultima manutenzione</legend>
          <FormField label="Data" error={errors.last_date}>
            <Input type="date" value={form.last_date} onChange={set('last_date')} />
          </FormField>
          <FormField label="Km" error={errors.last_mileage}>
            <Input inputMode="numeric" value={form.last_mileage} onChange={set('last_mileage')} />
          </FormField>
        </fieldset>
        <fieldset className="grid gap-4 rounded-lg border border-slate-200 p-4 sm:grid-cols-2">
          <legend className="px-1 text-xs font-semibold text-slate-500 uppercase">Prossima manutenzione</legend>
          <FormField label="Data" error={errors.next_date}>
            <Input type="date" value={form.next_date} onChange={set('next_date')} invalid={!!errors.next_date} />
          </FormField>
          <FormField label="Km" error={errors.next_mileage}>
            <Input inputMode="numeric" value={form.next_mileage} onChange={set('next_mileage')} invalid={!!errors.next_mileage} />
          </FormField>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Intervallo (mesi)" error={errors.interval_months} hint="Usato per programmare automaticamente il prossimo promemoria.">
            <Input inputMode="numeric" value={form.interval_months} onChange={set('interval_months')} />
          </FormField>
          <FormField label="Intervallo (km)" error={errors.interval_km}>
            <Input inputMode="numeric" value={form.interval_km} onChange={set('interval_km')} />
          </FormField>
        </div>
        <FormField label="Note" error={errors.notes}>
          <Textarea value={form.notes} onChange={set('notes')} />
        </FormField>
      </form>
    </Modal>
  )
}

function blank(vehicleId: number | null): FormState {
  return {
    vehicle_id: vehicleId,
    typeChoice: '',
    customType: '',
    last_date: '',
    last_mileage: '',
    next_date: '',
    next_mileage: '',
    interval_months: '',
    interval_km: '',
    notes: '',
  }
}

// ---------------------------------------------------------------------------

interface CompleteProps {
  reminder: ReminderOut | null
  onClose: () => void
  onCompleted: (res: ReminderCompleteOut) => void
}

/** Dialogo "Segna come eseguito". Dopo il salvataggio mostra il prossimo promemoria creato. */
export function CompleteReminderModal({ reminder, onClose, onCompleted }: CompleteProps) {
  const [date, setDate] = useState(todayIso())
  const [mileage, setMileage] = useState('')
  const [notes, setNotes] = useState('')
  const [scheduleNext, setScheduleNext] = useState(true)
  const [nextDate, setNextDate] = useState('')
  const [nextMileage, setNextMileage] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ReminderCompleteOut | null>(null)

  useEffect(() => {
    if (!reminder) return
    setDate(todayIso())
    setMileage(numToStr(reminder.vehicle.mileage))
    setNotes('')
    setScheduleNext(true)
    setNextDate('')
    setNextMileage('')
    setErrors({})
    setFormError(null)
    setResult(null)
  }, [reminder])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!reminder) return
    if (!date) {
      setErrors({ performed_date: 'Indica la data di esecuzione.' })
      return
    }
    setBusy(true)
    setFormError(null)
    setErrors({})
    try {
      const res = await remindersService.complete(reminder.id, {
        performed_date: date,
        mileage: intOrNull(mileage),
        notes: notes.trim(),
        schedule_next: scheduleNext,
        next_date: scheduleNext && nextDate ? nextDate : null,
        next_mileage: scheduleNext ? intOrNull(nextMileage) : null,
        work_order_id: null,
      })
      setResult(res)
      onCompleted(res)
    } catch (err) {
      const { fields, message } = splitError(err)
      setErrors(fields)
      setFormError(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={!!reminder}
      onClose={onClose}
      title="Segna manutenzione come eseguita"
      footer={
        result ? (
          <Button onClick={onClose}>Chiudi</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              Annulla
            </Button>
            <Button type="submit" form="complete-form" variant="success" loading={busy}>
              Segna come eseguito
            </Button>
          </>
        )
      }
    >
      {reminder && !result && (
        <form id="complete-form" onSubmit={submit} className="space-y-4" noValidate>
          <div className="rounded-md bg-slate-50 px-3 py-2 text-sm">
            <span className="font-medium">{reminder.maintenance_type}</span> · {reminder.vehicle.plate} {reminder.vehicle.description}
          </div>
          <FormError message={formError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Data esecuzione" required error={errors.performed_date}>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} invalid={!!errors.performed_date} />
            </FormField>
            <FormField label="Km al momento" error={errors.mileage}>
              <Input inputMode="numeric" value={mileage} onChange={(e) => setMileage(e.target.value)} />
            </FormField>
          </div>
          <FormField label="Note" error={errors.notes}>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </FormField>
          <Checkbox label="Programma il prossimo automaticamente" checked={scheduleNext} onChange={(e) => setScheduleNext(e.target.checked)} />
          {scheduleNext && (
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Prossima data (facoltativa)" error={errors.next_date} hint="Se vuota, calcolata dall'intervallo in mesi.">
                <Input type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} />
              </FormField>
              <FormField label="Prossimi km (facoltativi)" error={errors.next_mileage} hint="Se vuoti, calcolati dall'intervallo in km.">
                <Input inputMode="numeric" value={nextMileage} onChange={(e) => setNextMileage(e.target.value)} />
              </FormField>
            </div>
          )}
        </form>
      )}
      {result && (
        <div className="space-y-3 text-sm">
          <p className="rounded-md bg-green-50 px-3 py-2 text-green-800">Manutenzione registrata come eseguita.</p>
          {result.next ? (
            <div className="rounded-md border border-slate-200 p-3">
              <div className="mb-1 font-medium text-slate-800">Prossimo promemoria programmato</div>
              <div>
                {result.next.maintenance_type} · scadenza {formatDate(result.next.next_date)}
                {result.next.next_mileage !== null && ` · ${formatKm(result.next.next_mileage)}`}{' '}
                <StatusBadge kind="due" status={result.next.due_status} />
              </div>
            </div>
          ) : (
            <p className="text-slate-600">Nessun nuovo promemoria programmato.</p>
          )}
        </div>
      )}
    </Modal>
  )
}
