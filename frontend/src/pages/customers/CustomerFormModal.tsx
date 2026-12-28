import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import { Checkbox, FormError, FormField, Input, Textarea } from '../../components/Form'
import { Modal } from '../../components/Modal'
import { customersService } from '../../services/customers'
import type { CustomerDetail, CustomerIn, CustomerOut } from '../../types'
import { s, splitError, strOrNull, type FieldErrors } from '../../utils/forms'

interface Props {
  open: boolean
  customer?: CustomerOut | null
  onClose: () => void
  onSaved: (c: CustomerDetail) => void
}

const empty = {
  first_name: '',
  last_name: '',
  company_name: '',
  tax_code: '',
  phone: '',
  email: '',
  address: '',
  postal_code: '',
  city: '',
  notes: '',
  whatsapp_consent: false,
  email_consent: false,
}

type FormState = typeof empty

export function CustomerFormModal({ open, customer, onClose, onSaved }: Props) {
  const [form, setForm] = useState<FormState>(empty)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setErrors({})
    setFormError(null)
    setForm(
      customer
        ? {
            first_name: customer.first_name,
            last_name: customer.last_name,
            company_name: s(customer.company_name),
            tax_code: s(customer.tax_code),
            phone: s(customer.phone),
            email: s(customer.email),
            address: s(customer.address),
            postal_code: s(customer.postal_code),
            city: s(customer.city),
            notes: s(customer.notes),
            whatsapp_consent: customer.whatsapp_consent,
            email_consent: customer.email_consent,
          }
        : empty,
    )
  }, [open, customer])

  const set = (k: keyof FormState) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs: FieldErrors = {}
    if (!form.first_name.trim()) errs.first_name = 'Il nome è obbligatorio.'
    if (!form.last_name.trim()) errs.last_name = 'Il cognome è obbligatorio.'
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = 'Indirizzo email non valido.'
    setErrors(errs)
    if (Object.keys(errs).length) return

    const data: CustomerIn = {
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      company_name: strOrNull(form.company_name),
      tax_code: strOrNull(form.tax_code),
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
      postal_code: form.postal_code.trim(),
      city: form.city.trim(),
      notes: form.notes.trim(),
      whatsapp_consent: form.whatsapp_consent,
      email_consent: form.email_consent,
    }
    setBusy(true)
    setFormError(null)
    try {
      const saved = customer ? await customersService.update(customer.id, data) : await customersService.create(data)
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
      title={customer ? 'Modifica cliente' : 'Nuovo cliente'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annulla
          </Button>
          <Button type="submit" form="customer-form" loading={busy}>
            Salva
          </Button>
        </>
      }
    >
      <form id="customer-form" onSubmit={submit} className="space-y-4" noValidate>
        <FormError message={formError} />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Nome" required error={errors.first_name}>
            <Input value={form.first_name} onChange={set('first_name')} invalid={!!errors.first_name} maxLength={100} />
          </FormField>
          <FormField label="Cognome" required error={errors.last_name}>
            <Input value={form.last_name} onChange={set('last_name')} invalid={!!errors.last_name} maxLength={100} />
          </FormField>
          <FormField label="Ragione sociale" error={errors.company_name}>
            <Input value={form.company_name} onChange={set('company_name')} maxLength={200} />
          </FormField>
          <FormField label="Codice fiscale / Partita IVA" error={errors.tax_code}>
            <Input value={form.tax_code} onChange={set('tax_code')} maxLength={32} />
          </FormField>
          <FormField label="Telefono" error={errors.phone}>
            <Input type="tel" value={form.phone} onChange={set('phone')} invalid={!!errors.phone} maxLength={50} />
          </FormField>
          <FormField label="Email" error={errors.email}>
            <Input type="email" value={form.email} onChange={set('email')} invalid={!!errors.email} maxLength={200} />
          </FormField>
          <FormField label="Indirizzo" error={errors.address} className="sm:col-span-2">
            <Input value={form.address} onChange={set('address')} maxLength={200} />
          </FormField>
          <FormField label="CAP" error={errors.postal_code}>
            <Input value={form.postal_code} onChange={set('postal_code')} maxLength={10} />
          </FormField>
          <FormField label="Città" error={errors.city}>
            <Input value={form.city} onChange={set('city')} maxLength={100} />
          </FormField>
          <div className="flex flex-col gap-2 sm:col-span-2">
            <Checkbox
              label="Il cliente acconsente a ricevere promemoria automatici su WhatsApp"
              checked={form.whatsapp_consent}
              onChange={(e) => setForm((f) => ({ ...f, whatsapp_consent: e.target.checked }))}
            />
            <Checkbox
              label="Il cliente acconsente a ricevere promemoria automatici via email"
              checked={form.email_consent}
              onChange={(e) => setForm((f) => ({ ...f, email_consent: e.target.checked }))}
            />
          </div>
          <FormField label="Note" error={errors.notes} className="sm:col-span-2">
            <Textarea value={form.notes} onChange={set('notes')} />
          </FormField>
        </div>
      </form>
    </Modal>
  )
}
