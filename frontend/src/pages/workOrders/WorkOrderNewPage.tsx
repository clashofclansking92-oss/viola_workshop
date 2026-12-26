import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/Button'
import { Card, PageHeader } from '../../components/Common'
import { CustomerSelect } from '../../components/CustomerSelect'
import { FormError, FormField, Input, Select, Textarea } from '../../components/Form'
import { VehicleSelect } from '../../components/VehicleSelect'
import { useToast } from '../../hooks/useToast'
import { appointmentsService } from '../../services/appointments'
import { vehiclesService } from '../../services/vehicles'
import { workOrdersService } from '../../services/workOrders'
import type { WorkOrderStatus } from '../../types'
import { todayIso } from '../../utils/dates'
import { formatKm } from '../../utils/format'
import { intOrNull, splitError, type FieldErrors } from '../../utils/forms'
import { WORK_ORDER_STATUS, options } from '../../utils/labels'
import { NextReminderFields, buildNextReminder, initialNextReminder } from './NextReminderFields'

export default function WorkOrderNewPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [customerId, setCustomerId] = useState<number | null>(null)
  const [vehicleId, setVehicleId] = useState<number | null>(null)
  const [vehicleKm, setVehicleKm] = useState<number | null>(null)
  const [entryDate, setEntryDate] = useState(todayIso())
  const [expected, setExpected] = useState('')
  const [mileage, setMileage] = useState('')
  const [complaint, setComplaint] = useState('')
  const [status, setStatus] = useState<WorkOrderStatus>('aperto')
  const [reminder, setReminder] = useState(() => initialNextReminder())
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const vid = params.get('vehicle_id')
    if (vid) {
      vehiclesService
        .get(Number(vid))
        .then((v) => {
          setCustomerId(v.customer_id)
          setVehicleId(v.id)
          setVehicleKm(v.mileage)
        })
        .catch(() => undefined)
    }
    const aid = params.get('appointment_id')
    if (aid) {
      appointmentsService
        .get(Number(aid))
        .then((a) => a.description && setComplaint(a.description))
        .catch(() => undefined)
    }
  }, [params])

  const currentKm = intOrNull(mileage) ?? vehicleKm

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const next = buildNextReminder(reminder, entryDate, currentKm)
    const errs: FieldErrors = { ...next.errors }
    if (!customerId) errs.customer_id = 'Seleziona il cliente.'
    if (!vehicleId) errs.vehicle_id = 'Seleziona il veicolo.'
    if (!entryDate) errs.entry_date = 'Indica la data di ingresso.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    setFormError(null)
    try {
      const wo = await workOrdersService.create({
        customer_id: customerId!,
        vehicle_id: vehicleId!,
        entry_date: entryDate,
        expected_completion_date: expected || null,
        completion_date: null,
        paid_date: null,
        mileage: intOrNull(mileage),
        complaint: complaint.trim(),
        diagnosis: '',
        work_performed: '',
        internal_notes: '',
        status,
        vat_rate: null,
        next_reminder: next.data,
      })
      toast.success(`Intervento ${wo.number} creato.`)
      navigate(`/interventi/${wo.id}`, { replace: true })
    } catch (err) {
      const { fields, message } = splitError(err)
      setErrors(fields)
      setFormError(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Nuovo intervento"
        subtitle={
          <Link to="/interventi" className="link">
            Interventi
          </Link>
        }
      />
      <Card className="max-w-3xl">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormError message={formError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Cliente" required error={errors.customer_id}>
              <CustomerSelect
                value={customerId}
                onChange={(id) => {
                  if (id !== customerId) {
                    setVehicleId(null)
                    setVehicleKm(null)
                  }
                  setCustomerId(id)
                }}
                invalid={!!errors.customer_id}
              />
            </FormField>
            <FormField label="Veicolo" required error={errors.vehicle_id}>
              <VehicleSelect
                customerId={customerId}
                value={vehicleId}
                onChange={(id, v) => {
                  setVehicleId(id)
                  setVehicleKm(v?.mileage ?? null)
                }}
                invalid={!!errors.vehicle_id}
              />
            </FormField>
            <FormField label="Data ingresso" required error={errors.entry_date}>
              <Input type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} invalid={!!errors.entry_date} />
            </FormField>
            <FormField label="Consegna prevista" error={errors.expected_completion_date}>
              <Input type="date" value={expected} onChange={(e) => setExpected(e.target.value)} />
            </FormField>
            <FormField label="Km attuali" error={errors.mileage} hint={vehicleKm !== null ? `Ultimo rilevato: ${formatKm(vehicleKm)}` : undefined}>
              <Input inputMode="numeric" value={mileage} onChange={(e) => setMileage(e.target.value)} invalid={!!errors.mileage} />
            </FormField>
            <FormField label="Stato" error={errors.status}>
              <Select value={status} onChange={(e) => setStatus(e.target.value as WorkOrderStatus)}>
                {options(WORK_ORDER_STATUS).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
          <FormField label="Richiesta del cliente / difetto lamentato" error={errors.complaint}>
            <Textarea rows={4} value={complaint} onChange={(e) => setComplaint(e.target.value)} />
          </FormField>
          <NextReminderFields value={reminder} onChange={setReminder} baseDate={entryDate} currentKm={currentKm} errors={errors} />
          <p className="text-xs text-slate-500">
            Lavorazioni, ricambi e altri costi si aggiungono dalla scheda dell'intervento dopo il salvataggio. L'aliquota IVA viene presa dalle impostazioni.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => navigate(-1)}>
              Annulla
            </Button>
            <Button type="submit" loading={busy}>
              Crea intervento
            </Button>
          </div>
        </form>
      </Card>
    </>
  )
}
