import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button, LinkButton } from '../../components/Button'
import { InfoRow } from '../../components/Common'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { ContactCustomerModal } from '../../components/ContactCustomerModal'
import { CustomerSelect } from '../../components/CustomerSelect'
import { FormError, FormField, Input, Select, Textarea } from '../../components/Form'
import { Modal } from '../../components/Modal'
import { StatusBadge } from '../../components/StatusBadge'
import { VehicleSelect } from '../../components/VehicleSelect'
import { useToast } from '../../hooks/useToast'
import { ApiError } from '../../services/api'
import { appointmentsService } from '../../services/appointments'
import { vehiclesService } from '../../services/vehicles'
import type { AppointmentIn, AppointmentOut, AppointmentStatus } from '../../types'
import { formatDate, formatDuration, formatKm, formatTime } from '../../utils/format'
import { splitError, type FieldErrors } from '../../utils/forms'
import { APPOINTMENT_STATUS, options } from '../../utils/labels'

export interface AppointmentDefaults {
  date?: string
  start_time?: string
  vehicle_id?: number | null
}

interface FormProps {
  open: boolean
  appointment?: AppointmentOut | null
  defaults?: AppointmentDefaults
  onClose: () => void
  onSaved: (a: AppointmentOut) => void
}

interface FormState {
  customer_id: number | null
  vehicle_id: number | null
  date: string
  start_time: string
  duration_minutes: string
  description: string
  technician: string
  status: AppointmentStatus
}

const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480]

export function AppointmentFormModal({ open, appointment, defaults, onClose, onSaved }: FormProps) {
  const [form, setForm] = useState<FormState>(blank(defaults))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [overlap, setOverlap] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setErrors({})
    setFormError(null)
    setOverlap(null)
    if (appointment) {
      setForm({
        customer_id: appointment.customer_id,
        vehicle_id: appointment.vehicle_id,
        date: appointment.date,
        start_time: formatTime(appointment.start_time),
        duration_minutes: String(appointment.duration_minutes),
        description: appointment.description ?? '',
        technician: appointment.technician ?? '',
        status: appointment.status,
      })
      return
    }
    setForm(blank(defaults))
    if (defaults?.vehicle_id) {
      vehiclesService
        .get(defaults.vehicle_id)
        .then((v) => setForm((f) => ({ ...f, customer_id: v.customer_id, vehicle_id: v.id })))
        .catch(() => undefined)
    }
  }, [open, appointment, defaults])

  const set = (k: keyof FormState) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const payload = (): AppointmentIn | null => {
    const errs: FieldErrors = {}
    if (!form.customer_id) errs.customer_id = 'Seleziona il cliente.'
    if (!form.vehicle_id) errs.vehicle_id = 'Seleziona il veicolo.'
    if (!form.date) errs.date = 'Indica la data.'
    if (!/^\d{2}:\d{2}$/.test(form.start_time)) errs.start_time = "Indica l'orario di inizio."
    const dur = Number(form.duration_minutes)
    if (!Number.isInteger(dur) || dur < 5 || dur > 720) errs.duration_minutes = 'Durata tra 5 e 720 minuti.'
    setErrors(errs)
    if (Object.keys(errs).length) return null
    return {
      customer_id: form.customer_id!,
      vehicle_id: form.vehicle_id!,
      date: form.date,
      start_time: form.start_time,
      duration_minutes: dur,
      description: form.description.trim(),
      technician: form.technician.trim(),
      status: form.status,
    }
  }

  const save = async (force: boolean) => {
    const data = payload()
    if (!data) return
    setBusy(true)
    setFormError(null)
    try {
      const saved = appointment
        ? await appointmentsService.update(appointment.id, data, force)
        : await appointmentsService.create(data, force)
      setOverlap(null)
      onSaved(saved)
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.code === 'overlap') {
        setOverlap(err.message)
      } else {
        const { fields, message } = splitError(err)
        setErrors(fields)
        setFormError(message)
      }
    } finally {
      setBusy(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void save(false)
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={appointment ? 'Modifica appuntamento' : 'Nuovo appuntamento'}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Annulla
            </Button>
            <Button type="submit" form="appointment-form" loading={busy}>
              Salva
            </Button>
          </>
        }
      >
        <form id="appointment-form" onSubmit={submit} className="space-y-4" noValidate>
          <FormError message={formError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Cliente" required error={errors.customer_id}>
              <CustomerSelect
                value={form.customer_id}
                onChange={(id) => setForm((f) => ({ ...f, customer_id: id, vehicle_id: id === f.customer_id ? f.vehicle_id : null }))}
                invalid={!!errors.customer_id}
              />
            </FormField>
            <FormField label="Veicolo" required error={errors.vehicle_id}>
              <VehicleSelect
                customerId={form.customer_id}
                value={form.vehicle_id}
                onChange={(id) => setForm((f) => ({ ...f, vehicle_id: id }))}
                invalid={!!errors.vehicle_id}
              />
            </FormField>
            <FormField label="Data" required error={errors.date}>
              <Input type="date" value={form.date} onChange={set('date')} invalid={!!errors.date} />
            </FormField>
            <div className="grid grid-cols-2 gap-4">
              <FormField label="Ora inizio" required error={errors.start_time}>
                <Input type="time" step={300} value={form.start_time} onChange={set('start_time')} invalid={!!errors.start_time} />
              </FormField>
              <FormField label="Durata stimata" required error={errors.duration_minutes}>
                <Select value={form.duration_minutes} onChange={set('duration_minutes')} invalid={!!errors.duration_minutes}>
                  {!DURATIONS.includes(Number(form.duration_minutes)) && (
                    <option value={form.duration_minutes}>{formatDuration(Number(form.duration_minutes) || 0)}</option>
                  )}
                  {DURATIONS.map((d) => (
                    <option key={d} value={d}>
                      {formatDuration(d)}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
            <FormField label="Tecnico assegnato" error={errors.technician}>
              <Input value={form.technician} onChange={set('technician')} maxLength={100} />
            </FormField>
            <FormField label="Stato" error={errors.status}>
              <Select value={form.status} onChange={set('status')}>
                {options(APPOINTMENT_STATUS).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
          <FormField label="Lavoro richiesto" error={errors.description}>
            <Textarea value={form.description} onChange={set('description')} />
          </FormField>
        </form>
      </Modal>
      <ConfirmDialog
        open={!!overlap}
        title="Sovrapposizione di orario"
        message={
          <>
            <p>L'appuntamento si sovrappone a un altro appuntamento già presente.</p>
            {overlap && <p className="mt-2 text-slate-500">{overlap}</p>}
            <p className="mt-2 font-medium">Salvare comunque?</p>
          </>
        }
        confirmLabel="Salva comunque"
        danger={false}
        onClose={() => setOverlap(null)}
        onConfirm={() => save(true)}
      />
    </>
  )
}

function blank(d?: AppointmentDefaults): FormState {
  return {
    customer_id: null,
    vehicle_id: null,
    date: d?.date ?? '',
    start_time: d?.start_time ?? '08:30',
    duration_minutes: '60',
    description: '',
    technician: '',
    status: 'programmato',
  }
}

// ---------------------------------------------------------------------------

interface DetailProps {
  appointment: AppointmentOut | null
  onClose: () => void
  onEdit: (a: AppointmentOut) => void
  onChanged: () => void
}

/** Scheda appuntamento con accesso rapido a cliente e veicolo. */
export function AppointmentDetailModal({ appointment: a, onClose, onEdit, onChanged }: DetailProps) {
  const toast = useToast()
  const [confirm, setConfirm] = useState<'cancel' | 'delete' | null>(null)
  const [contact, setContact] = useState(false)

  return (
    <>
      <Modal
        open={!!a}
        onClose={onClose}
        title="Appuntamento"
        size="md"
        footer={
          a && (
            <>
              <Button variant="ghost" className="text-red-600" onClick={() => setConfirm('delete')}>
                Elimina
              </Button>
              {a.status !== 'annullato' && (
                <Button variant="secondary" onClick={() => setConfirm('cancel')}>
                  Annulla appuntamento
                </Button>
              )}
              <Button variant="secondary" onClick={() => setContact(true)}>
                Contatta cliente
              </Button>
              <Button onClick={() => onEdit(a)}>Modifica</Button>
            </>
          )
        }
      >
        {a && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-base font-medium text-slate-900">
                {formatDate(a.date)} · {formatTime(a.start_time)}–{formatTime(a.end_time)}
                <span className="ml-2 text-sm font-normal text-slate-500">({formatDuration(a.duration_minutes)})</span>
              </div>
              <StatusBadge kind="appointment" status={a.status} />
            </div>
            <dl className="grid gap-4 sm:grid-cols-2">
              <InfoRow label="Cliente">
                <Link to={`/clienti/${a.customer_id}`} className="link">
                  {a.customer.display_name}
                </Link>
                {a.customer.phone && (
                  <a href={`tel:${a.customer.phone}`} className="block text-slate-600">
                    {a.customer.phone}
                  </a>
                )}
              </InfoRow>
              <InfoRow label="Veicolo">
                <Link to={`/veicoli/${a.vehicle_id}`} className="link">
                  {a.vehicle.plate}
                </Link>
                <span className="block text-slate-600">
                  {a.vehicle.description}
                  {a.vehicle.mileage !== null && ` · ${formatKm(a.vehicle.mileage)}`}
                </span>
              </InfoRow>
              <InfoRow label="Tecnico">{a.technician}</InfoRow>
              <div className="sm:col-span-2">
                <InfoRow label="Lavoro richiesto">{a.description}</InfoRow>
              </div>
            </dl>
            <LinkButton size="sm" to={`/interventi/nuovo?vehicle_id=${a.vehicle_id}&appointment_id=${a.id}`}>
              Apri intervento per questo veicolo
            </LinkButton>
          </div>
        )}
      </Modal>
      {a && contact && <ContactCustomerModal open kind="appointment" id={a.id} onClose={() => setContact(false)} />}
      <ConfirmDialog
        open={confirm === 'cancel'}
        title="Annulla appuntamento"
        message="Vuoi annullare questo appuntamento? Resterà nello storico con stato Annullato."
        confirmLabel="Annulla appuntamento"
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (!a) return
          await appointmentsService.cancel(a.id)
          toast.success('Appuntamento annullato.')
          onChanged()
        }}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        title="Elimina appuntamento"
        message="Eliminare definitivamente questo appuntamento?"
        confirmLabel="Elimina"
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (!a) return
          await appointmentsService.remove(a.id)
          toast.success('Appuntamento eliminato.')
          onChanged()
        }}
      />
    </>
  )
}
