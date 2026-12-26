import { useState, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import { FormError, FormField, Input } from '../../components/Form'
import { Modal } from '../../components/Modal'
import type { NextReminderIn, WorkOrderDetail } from '../../types'
import { splitError, type FieldErrors } from '../../utils/forms'
import { NextReminderFields, buildNextReminder, initialNextReminder } from './NextReminderFields'

interface Props {
  workOrder: WorkOrderDetail
  initialDate: string
  currentKm: number | null
  onClose: () => void
  /** Salva l'intervento; gli errori vengono mostrati in questa finestra. */
  save: (paidDate: string, reminder: NextReminderIn | null) => Promise<void>
}

/** Registra il pagamento e propone il promemoria della prossima manutenzione. */
export function PaymentModal({ workOrder, initialDate, currentKm, onClose, save }: Props) {
  const [date, setDate] = useState(initialDate)
  const [reminder, setReminder] = useState(() => initialNextReminder(workOrder.reminder))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const built = buildNextReminder(reminder, date, currentKm)
    const errs = { ...built.errors }
    if (!date) errs.paid_date = 'Indica la data di pagamento.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    setFormError(null)
    try {
      await save(date, built.data)
    } catch (err) {
      const r = splitError(err)
      setErrors(r.fields)
      setFormError(r.message)
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Pagamento intervento ${workOrder.number}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annulla
          </Button>
          <Button type="submit" form="payment-form" variant="success" loading={busy}>
            Registra pagamento
          </Button>
        </>
      }
    >
      <form id="payment-form" onSubmit={submit} className="space-y-4" noValidate>
        <FormError message={formError} />
        <FormField label="Data pagamento" required error={errors.paid_date}>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} invalid={!!errors.paid_date} />
        </FormField>
        <NextReminderFields
          value={reminder}
          onChange={setReminder}
          baseDate={date}
          currentKm={currentKm}
          errors={errors}
          existing={workOrder.reminder?.status === 'attivo'}
        />
      </form>
    </Modal>
  )
}
