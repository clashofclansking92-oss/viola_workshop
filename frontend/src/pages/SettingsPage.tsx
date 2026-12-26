import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../components/Button'
import { Card, ErrorBox, Loading, PageHeader } from '../components/Common'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { FormError, FormField, Input, Textarea } from '../components/Form'
import { Badge } from '../components/StatusBadge'
import { useAuth } from '../hooks/useAuth'
import { useData } from '../hooks/useData'
import { useToast } from '../hooks/useToast'
import { authService } from '../services/auth'
import { categoriesService, settingsService } from '../services/settings'
import type { Category, SettingsIn } from '../types'
import { normalizeDecimal } from '../utils/decimal'
import { s, splitError, type FieldErrors } from '../utils/forms'
import { WhatsAppCard } from './WhatsAppCard'

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Impostazioni" />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <WorkshopSettings />
          <WhatsAppCard />
        </div>
        <div className="space-y-6">
          <CategoriesCard />
          <PasswordCard />
        </div>
      </div>
    </>
  )
}

const emptySettings: SettingsIn = {
  workshop_name: '',
  address: '',
  phone: '',
  email: '',
  vat_number: '',
  vat_rate: '22.00',
  default_hourly_rate: '',
  document_notes: '',
}

function WorkshopSettings() {
  const toast = useToast()
  const { data, loading, error, reload, setData } = useData(() => settingsService.get(), [])
  const [form, setForm] = useState<SettingsIn>(emptySettings)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (data)
      setForm({
        workshop_name: data.workshop_name,
        address: s(data.address),
        phone: s(data.phone),
        email: s(data.email),
        vat_number: s(data.vat_number),
        vat_rate: s(data.vat_rate),
        default_hourly_rate: s(data.default_hourly_rate),
        document_notes: s(data.document_notes),
      })
  }, [data])

  const set = (k: keyof SettingsIn) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs: FieldErrors = {}
    if (!form.workshop_name.trim()) errs.workshop_name = "Il nome dell'officina è obbligatorio."
    if (!/^\d{1,2}([.,]\d{1,2})?$/.test(form.vat_rate.trim())) errs.vat_rate = 'Aliquota non valida (es. 22).'
    if (!/^\d+([.,]\d{1,2})?$/.test(form.default_hourly_rate.trim())) errs.default_hourly_rate = 'Importo non valido (es. 45,00).'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    setFormError(null)
    try {
      const saved = await settingsService.update({
        workshop_name: form.workshop_name.trim(),
        address: form.address.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        vat_number: form.vat_number.trim(),
        vat_rate: normalizeDecimal(form.vat_rate),
        default_hourly_rate: normalizeDecimal(form.default_hourly_rate),
        document_notes: form.document_notes.trim(),
      })
      setData(saved)
      toast.success('Impostazioni salvate.')
    } catch (err) {
      const r = splitError(err)
      setErrors(r.fields)
      setFormError(r.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="Dati dell'officina">
      {loading && !data && <Loading />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormError message={formError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nome officina" required error={errors.workshop_name} className="sm:col-span-2">
              <Input value={form.workshop_name} onChange={set('workshop_name')} invalid={!!errors.workshop_name} maxLength={200} />
            </FormField>
            <FormField label="Indirizzo" error={errors.address} className="sm:col-span-2">
              <Input value={form.address} onChange={set('address')} maxLength={255} />
            </FormField>
            <FormField label="Telefono" error={errors.phone}>
              <Input type="tel" value={form.phone} onChange={set('phone')} maxLength={50} />
            </FormField>
            <FormField label="Email" error={errors.email}>
              <Input type="email" value={form.email} onChange={set('email')} maxLength={200} />
            </FormField>
            <FormField label="Partita IVA" error={errors.vat_number}>
              <Input value={form.vat_number} onChange={set('vat_number')} maxLength={32} />
            </FormField>
            <div className="grid grid-cols-2 gap-4">
              <FormField label="Aliquota IVA (%)" required error={errors.vat_rate}>
                <Input inputMode="decimal" value={form.vat_rate} onChange={set('vat_rate')} invalid={!!errors.vat_rate} />
              </FormField>
              <FormField label="Tariffa oraria (€)" required error={errors.default_hourly_rate}>
                <Input inputMode="decimal" value={form.default_hourly_rate} onChange={set('default_hourly_rate')} invalid={!!errors.default_hourly_rate} />
              </FormField>
            </div>
            <FormField label="Note in calce ai documenti" error={errors.document_notes} className="sm:col-span-2" hint="Stampate in fondo a preventivi e riepiloghi intervento.">
              <Textarea rows={3} value={form.document_notes} onChange={set('document_notes')} />
            </FormField>
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={busy}>
              Salva impostazioni
            </Button>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="mb-1 flex items-center gap-2 font-medium text-slate-800">
              Invio email ai clienti
              {data.email_enabled ? <Badge color="green">Configurato</Badge> : <Badge color="slate">Non configurato</Badge>}
            </div>
            <p className="text-slate-600">
              {data.email_enabled
                ? 'Le email (promemoria, preventivi, riepiloghi intervento) vengono inviate tramite il server SMTP configurato.'
                : "Per abilitare l'invio delle email imposta le variabili SMTP_* nel file .env e riavvia i container."}{' '}
              Il pulsante WhatsApp di «Contatta cliente» apre il messaggio nel browser e non richiede configurazione.
            </p>
          </div>
        </form>
      )}
    </Card>
  )
}

function CategoriesCard() {
  const toast = useToast()
  const { data, loading, error, reload } = useData<Category[]>(() => categoriesService.list(), [])
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<Category | null>(null)

  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    setAddError(null)
    try {
      await categoriesService.create(name.trim())
      setName('')
      toast.success('Categoria aggiunta.')
      reload()
    } catch (err) {
      setAddError(splitError(err).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="Categorie lavorazioni">
      {loading && !data && <Loading />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      <form onSubmit={add} className="mb-3 flex gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nuova categoria" maxLength={100} aria-label="Nuova categoria" />
        <Button type="submit" loading={busy} disabled={!name.trim()}>
          Aggiungi
        </Button>
      </form>
      <FormError message={addError} />
      {data && (
        <ul className="divide-y divide-slate-100 text-sm">
          {data.length === 0 && <li className="py-2 text-slate-500">Nessuna categoria.</li>}
          {data.map((c) => (
            <li key={c.id} className="flex items-center justify-between py-1.5">
              <span>{c.name}</span>
              <Button size="sm" variant="ghost" className="text-red-600" onClick={() => setDeleting(c)}>
                Elimina
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={!!deleting}
        title="Elimina categoria"
        message={`Eliminare la categoria "${deleting?.name}"? Le lavorazioni esistenti mantengono il nome della categoria.`}
        confirmLabel="Elimina"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return
          await categoriesService.remove(deleting.id)
          toast.success('Categoria eliminata.')
          reload()
        }}
      />
    </Card>
  )
}

function PasswordCard() {
  const toast = useToast()
  const { user } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs: FieldErrors = {}
    if (!current) errs.current_password = 'Inserisci la password attuale.'
    if (next.length < 12) errs.new_password = 'La nuova password deve avere almeno 12 caratteri.'
    else if (next === current) errs.new_password = 'La nuova password deve essere diversa da quella attuale.'
    if (confirm !== next) errs.confirm = 'Le password non coincidono.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    setFormError(null)
    try {
      await authService.changePassword(current, next)
      setCurrent('')
      setNext('')
      setConfirm('')
      toast.success('Password aggiornata.')
    } catch (err) {
      const r = splitError(err)
      setErrors(r.fields)
      setFormError(r.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="Cambia password">
      <form onSubmit={submit} className="space-y-3" noValidate>
        <input type="text" autoComplete="username" value={user?.username ?? ''} readOnly hidden />
        <FormError message={formError} />
        <FormField label="Password attuale" error={errors.current_password}>
          <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} invalid={!!errors.current_password} />
        </FormField>
        <FormField label="Nuova password" error={errors.new_password} hint="Almeno 12 caratteri. Le altre sessioni aperte verranno chiuse.">
          <Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} invalid={!!errors.new_password} />
        </FormField>
        <FormField label="Conferma nuova password" error={errors.confirm}>
          <Input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} invalid={!!errors.confirm} />
        </FormField>
        <div className="flex justify-end">
          <Button type="submit" loading={busy}>
            Aggiorna password
          </Button>
        </div>
      </form>
    </Card>
  )
}
