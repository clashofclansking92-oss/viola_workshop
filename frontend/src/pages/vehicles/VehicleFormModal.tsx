import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import { CustomerSelect } from '../../components/CustomerSelect'
import { FormError, FormField, Input, Select, Textarea } from '../../components/Form'
import { Modal } from '../../components/Modal'
import { SuggestInput } from '../../components/SuggestInput'
import { vehiclesService } from '../../services/vehicles'
import type { VehicleIn, VehicleListItem, VehicleOut } from '../../types'
import { intOrNull, numToStr, s, splitError, strOrNull, type FieldErrors } from '../../utils/forms'
import { FUEL_TYPES } from '../../utils/labels'
import { modelForMake, modelsOf, VEHICLE_MAKES } from '../../utils/vehicleCatalog'

interface Props {
  open: boolean
  vehicle?: VehicleOut | null
  /** Cliente preimpostato (es. aggiunta veicolo dalla scheda cliente). */
  customerId?: number | null
  lockCustomer?: boolean
  onClose: () => void
  onSaved: (v: VehicleListItem) => void
}

interface FormState {
  customer_id: number | null
  plate: string
  brand: string
  model: string
  version: string
  fuel_type: string
  engine_cc: string
  registration_year: string
  vin: string
  mileage: string
  notes: string
}

export function VehicleFormModal({ open, vehicle, customerId = null, lockCustomer, onClose, onSaved }: Props) {
  const [form, setForm] = useState<FormState>(() => blank(customerId))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setErrors({})
    setFormError(null)
    setForm(
      vehicle
        ? {
            customer_id: vehicle.customer_id,
            plate: vehicle.plate,
            brand: vehicle.brand,
            model: vehicle.model,
            version: s(vehicle.version),
            fuel_type: s(vehicle.fuel_type),
            engine_cc: numToStr(vehicle.engine_cc),
            registration_year: numToStr(vehicle.registration_year),
            vin: s(vehicle.vin),
            mileage: numToStr(vehicle.mileage),
            notes: s(vehicle.notes),
          }
        : blank(customerId),
    )
  }, [open, vehicle, customerId])

  const set = (k: keyof FormState) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs: FieldErrors = {}
    if (!form.customer_id) errs.customer_id = 'Seleziona il cliente.'
    if (!form.plate.trim()) errs.plate = 'La targa è obbligatoria.'
    if (!form.brand.trim()) errs.brand = 'La marca è obbligatoria.'
    if (!form.model.trim()) errs.model = 'Il modello è obbligatorio.'
    const year = intOrNull(form.registration_year)
    if (form.registration_year.trim() && (year === null || year < 1900 || year > new Date().getFullYear() + 1)) {
      errs.registration_year = 'Anno non valido.'
    }
    setErrors(errs)
    if (Object.keys(errs).length) return

    const data: VehicleIn = {
      customer_id: form.customer_id!,
      plate: form.plate.trim().toUpperCase().replace(/\s+/g, ''),
      brand: form.brand.trim(),
      model: form.model.trim(),
      version: form.version.trim(),
      fuel_type: form.fuel_type,
      engine_cc: intOrNull(form.engine_cc),
      registration_year: year,
      vin: strOrNull(form.vin.toUpperCase()),
      mileage: intOrNull(form.mileage),
      notes: form.notes.trim(),
    }
    setBusy(true)
    setFormError(null)
    try {
      const saved = vehicle ? await vehiclesService.update(vehicle.id, data) : await vehiclesService.create(data)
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
      title={vehicle ? 'Modifica veicolo' : 'Nuovo veicolo'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annulla
          </Button>
          <Button type="submit" form="vehicle-form" loading={busy}>
            Salva
          </Button>
        </>
      }
    >
      <form id="vehicle-form" onSubmit={submit} className="space-y-4" noValidate>
        <FormError message={formError} />
        <FormField label="Cliente" required error={errors.customer_id}>
          <CustomerSelect
            value={form.customer_id}
            onChange={(id) => setForm((f) => ({ ...f, customer_id: id }))}
            invalid={!!errors.customer_id}
            disabled={lockCustomer}
          />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Targa" required error={errors.plate}>
            <Input value={form.plate} onChange={set('plate')} invalid={!!errors.plate} maxLength={20} className="uppercase" />
          </FormField>
          <FormField label="Marca" required error={errors.brand}>
            <SuggestInput
              value={form.brand}
              options={VEHICLE_MAKES}
              onChange={(brand) => setForm((f) => ({ ...f, brand }))}
              onPick={(brand) => setForm((f) => ({ ...f, brand, model: modelForMake(f.model, brand) }))}
              placeholder="Cerca o scrivi la marca"
              invalid={!!errors.brand}
              maxLength={60}
            />
          </FormField>
          <FormField label="Modello" required error={errors.model}>
            <SuggestInput
              value={form.model}
              options={modelsOf(form.brand)}
              onChange={(model) => setForm((f) => ({ ...f, model }))}
              placeholder={form.brand.trim() ? 'Cerca o scrivi il modello' : 'Scegli prima la marca'}
              invalid={!!errors.model}
              maxLength={60}
            />
          </FormField>
          <FormField label="Versione" error={errors.version}>
            <Input value={form.version} onChange={set('version')} maxLength={100} />
          </FormField>
          <FormField label="Alimentazione" error={errors.fuel_type}>
            <Select value={form.fuel_type} onChange={set('fuel_type')}>
              <option value="">—</option>
              {FUEL_TYPES.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
              {form.fuel_type && !FUEL_TYPES.includes(form.fuel_type) && <option value={form.fuel_type}>{form.fuel_type}</option>}
            </Select>
          </FormField>
          <FormField label="Cilindrata (cc)" error={errors.engine_cc}>
            <Input inputMode="numeric" value={form.engine_cc} onChange={set('engine_cc')} invalid={!!errors.engine_cc} />
          </FormField>
          <FormField label="Anno immatricolazione" error={errors.registration_year}>
            <Input inputMode="numeric" value={form.registration_year} onChange={set('registration_year')} invalid={!!errors.registration_year} maxLength={4} />
          </FormField>
          <FormField label="Chilometraggio attuale" error={errors.mileage}>
            <Input inputMode="numeric" value={form.mileage} onChange={set('mileage')} invalid={!!errors.mileage} />
          </FormField>
          <FormField label="Numero di telaio (VIN)" error={errors.vin}>
            <Input value={form.vin} onChange={set('vin')} invalid={!!errors.vin} maxLength={17} className="uppercase" />
          </FormField>
        </div>
        <FormField label="Note" error={errors.notes}>
          <Textarea value={form.notes} onChange={set('notes')} />
        </FormField>
      </form>
    </Modal>
  )
}

function blank(customerId: number | null): FormState {
  return {
    customer_id: customerId,
    plate: '',
    brand: '',
    model: '',
    version: '',
    fuel_type: '',
    engine_cc: '',
    registration_year: '',
    vin: '',
    mileage: '',
    notes: '',
  }
}
