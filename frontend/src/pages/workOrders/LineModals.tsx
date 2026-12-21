// Finestre di modifica per lavorazioni, ricambi e altri costi di un intervento.

import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import { Money } from '../../components/Common'
import { FormError, FormField, Input, Select, Textarea } from '../../components/Form'
import { Modal } from '../../components/Modal'
import type { Category, OtherCostIn, OtherCostOut, PartIn, PartOut, TaskIn, TaskOut, TaskStatus, WorkOrderDetail } from '../../types'
import { multiply, normalizeDecimal, toCents } from '../../utils/decimal'
import { s, splitError, type FieldErrors } from '../../utils/forms'
import { TASK_STATUS, options } from '../../utils/labels'

function validDecimal(v: string, required = true): boolean {
  if (!v.trim()) return !required
  const c = toCents(v)
  return c !== null && c >= 0n && /^\d*([.,]\d{0,2})?$/.test(v.trim())
}

function Footer({ formId, busy, onClose }: { formId: string; busy: boolean; onClose: () => void }) {
  return (
    <>
      <Button variant="secondary" onClick={onClose}>
        Annulla
      </Button>
      <Button type="submit" form={formId} loading={busy}>
        Salva
      </Button>
    </>
  )
}

function useSubmit(onSaved: (wo: WorkOrderDetail) => void) {
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<WorkOrderDetail>) => {
    setBusy(true)
    setFormError(null)
    try {
      onSaved(await fn())
    } catch (err) {
      const r = splitError(err)
      setErrors(r.fields)
      setFormError(r.message)
    } finally {
      setBusy(false)
    }
  }
  const reset = () => {
    setErrors({})
    setFormError(null)
  }
  return { errors, setErrors, formError, busy, run, reset }
}

// ---- Lavorazioni ----

interface TaskModalProps {
  open: boolean
  task: TaskOut | null
  categories: Category[]
  defaultRate: string
  onClose: () => void
  save: (data: TaskIn) => Promise<WorkOrderDetail>
  onSaved: (wo: WorkOrderDetail) => void
}

export function TaskModal({ open, task, categories, defaultRate, onClose, save, onSaved }: TaskModalProps) {
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('')
  const [estimated, setEstimated] = useState('')
  const [actual, setActual] = useState('')
  const [rate, setRate] = useState('')
  const [status, setStatus] = useState<TaskStatus>('da_fare')
  const [notes, setNotes] = useState('')
  const { errors, setErrors, formError, busy, run, reset } = useSubmit(onSaved)

  useEffect(() => {
    if (!open) return
    reset()
    setDescription(task?.description ?? '')
    setCategory(s(task?.category))
    setEstimated(task?.estimated_hours ?? '1')
    setActual(s(task?.actual_hours))
    setRate(task?.hourly_rate ?? defaultRate)
    setStatus(task?.status ?? 'da_fare')
    setNotes(s(task?.notes))
  }, [open, task, defaultRate])

  const hours = actual.trim() ? actual : estimated
  const preview = multiply(hours || '0', rate || '0')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const errs: FieldErrors = {}
    if (!description.trim()) errs.description = 'La descrizione è obbligatoria.'
    if (!validDecimal(estimated)) errs.estimated_hours = 'Valore non valido (max 2 decimali).'
    if (!validDecimal(actual, false)) errs.actual_hours = 'Valore non valido (max 2 decimali).'
    if (!validDecimal(rate, false)) errs.hourly_rate = 'Importo non valido (max 2 decimali).'
    setErrors(errs)
    if (Object.keys(errs).length) return
    void run(() =>
      save({
        description: description.trim(),
        category,
        estimated_hours: normalizeDecimal(estimated),
        actual_hours: actual.trim() ? normalizeDecimal(actual) : null,
        hourly_rate: rate.trim() ? normalizeDecimal(rate) : null,
        status,
        notes: notes.trim(),
      }),
    )
  }

  const catNames = categories.map((c) => c.name)

  return (
    <Modal open={open} onClose={onClose} title={task ? 'Modifica lavorazione' : 'Nuova lavorazione'} size="lg" footer={<Footer formId="task-form" busy={busy} onClose={onClose} />}>
      <form id="task-form" onSubmit={submit} className="space-y-4" noValidate>
        <FormError message={formError} />
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Descrizione" required error={errors.description} className="sm:col-span-2">
            <Input value={description} onChange={(e) => setDescription(e.target.value)} invalid={!!errors.description} maxLength={255} autoFocus />
          </FormField>
          <FormField label="Categoria" error={errors.category}>
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">—</option>
              {catNames.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
              {category && !catNames.includes(category) && <option value={category}>{category}</option>}
            </Select>
          </FormField>
          <FormField label="Ore stimate" required error={errors.estimated_hours}>
            <Input inputMode="decimal" value={estimated} onChange={(e) => setEstimated(e.target.value)} invalid={!!errors.estimated_hours} />
          </FormField>
          <FormField label="Ore effettive" error={errors.actual_hours}>
            <Input inputMode="decimal" value={actual} onChange={(e) => setActual(e.target.value)} invalid={!!errors.actual_hours} />
          </FormField>
          <FormField label="Tariffa oraria (€)" error={errors.hourly_rate} hint="Vuota = tariffa predefinita">
            <Input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} invalid={!!errors.hourly_rate} />
          </FormField>
          <FormField label="Stato" error={errors.status}>
            <Select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              {options(TASK_STATUS).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </FormField>
        </div>
        <FormField label="Note" error={errors.notes}>
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </FormField>
        <div className="text-right text-sm text-slate-600">
          Totale manodopera (anteprima): <Money value={preview} className="font-semibold text-slate-900" />
          <span className="block text-xs text-slate-400">Calcolato su ore effettive, se indicate, altrimenti su ore stimate.</span>
        </div>
      </form>
    </Modal>
  )
}

// ---- Ricambi ----

interface PartModalProps {
  open: boolean
  part: PartOut | null
  onClose: () => void
  save: (data: PartIn) => Promise<WorkOrderDetail>
  onSaved: (wo: WorkOrderDetail) => void
}

export function PartModal({ open, part, onClose, save, onSaved }: PartModalProps) {
  const [description, setDescription] = useState('')
  const [partNumber, setPartNumber] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [price, setPrice] = useState('')
  const { errors, setErrors, formError, busy, run, reset } = useSubmit(onSaved)

  useEffect(() => {
    if (!open) return
    reset()
    setDescription(part?.description ?? '')
    setPartNumber(s(part?.part_number))
    setQuantity(part?.quantity ?? '1')
    setPrice(part?.unit_price ?? '')
  }, [open, part])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const errs: FieldErrors = {}
    if (!description.trim()) errs.description = 'La descrizione è obbligatoria.'
    if (!validDecimal(quantity)) errs.quantity = 'Quantità non valida.'
    if (!validDecimal(price)) errs.unit_price = 'Prezzo non valido.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    void run(() =>
      save({
        description: description.trim(),
        part_number: partNumber.trim(),
        quantity: normalizeDecimal(quantity),
        unit_price: normalizeDecimal(price),
      }),
    )
  }

  return (
    <Modal open={open} onClose={onClose} title={part ? 'Modifica ricambio' : 'Nuovo ricambio'} footer={<Footer formId="part-form" busy={busy} onClose={onClose} />}>
      <form id="part-form" onSubmit={submit} className="space-y-4" noValidate>
        <FormError message={formError} />
        <FormField label="Descrizione" required error={errors.description}>
          <Input value={description} onChange={(e) => setDescription(e.target.value)} invalid={!!errors.description} maxLength={255} autoFocus />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Codice ricambio" error={errors.part_number}>
            <Input value={partNumber} onChange={(e) => setPartNumber(e.target.value)} maxLength={100} />
          </FormField>
          <FormField label="Quantità" required error={errors.quantity}>
            <Input inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} invalid={!!errors.quantity} />
          </FormField>
          <FormField label="Prezzo unitario (€)" required error={errors.unit_price}>
            <Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} invalid={!!errors.unit_price} />
          </FormField>
        </div>
        <div className="text-right text-sm text-slate-600">
          Totale (anteprima): <Money value={multiply(quantity || '0', price || '0')} className="font-semibold text-slate-900" />
        </div>
      </form>
    </Modal>
  )
}

// ---- Altri costi ----

interface OtherCostModalProps {
  open: boolean
  cost: OtherCostOut | null
  onClose: () => void
  save: (data: OtherCostIn) => Promise<WorkOrderDetail>
  onSaved: (wo: WorkOrderDetail) => void
}

export function OtherCostModal({ open, cost, onClose, save, onSaved }: OtherCostModalProps) {
  const [description, setDescription] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [unitCost, setUnitCost] = useState('')
  const { errors, setErrors, formError, busy, run, reset } = useSubmit(onSaved)

  useEffect(() => {
    if (!open) return
    reset()
    setDescription(cost?.description ?? '')
    setQuantity(cost?.quantity ?? '1')
    setUnitCost(cost?.unit_cost ?? '')
  }, [open, cost])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const errs: FieldErrors = {}
    if (!description.trim()) errs.description = 'La descrizione è obbligatoria.'
    if (!validDecimal(quantity)) errs.quantity = 'Quantità non valida.'
    if (!validDecimal(unitCost)) errs.unit_cost = 'Importo non valido.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    void run(() =>
      save({
        description: description.trim(),
        quantity: normalizeDecimal(quantity),
        unit_cost: normalizeDecimal(unitCost),
      }),
    )
  }

  return (
    <Modal open={open} onClose={onClose} title={cost ? 'Modifica costo' : 'Nuovo costo'} footer={<Footer formId="cost-form" busy={busy} onClose={onClose} />}>
      <form id="cost-form" onSubmit={submit} className="space-y-4" noValidate>
        <FormError message={formError} />
        <FormField label="Descrizione" required error={errors.description}>
          <Input value={description} onChange={(e) => setDescription(e.target.value)} invalid={!!errors.description} maxLength={255} autoFocus />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Quantità" required error={errors.quantity}>
            <Input inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} invalid={!!errors.quantity} />
          </FormField>
          <FormField label="Costo unitario (€)" required error={errors.unit_cost}>
            <Input inputMode="decimal" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} invalid={!!errors.unit_cost} />
          </FormField>
        </div>
        <div className="text-right text-sm text-slate-600">
          Totale (anteprima): <Money value={multiply(quantity || '0', unitCost || '0')} className="font-semibold text-slate-900" />
        </div>
      </form>
    </Modal>
  )
}
