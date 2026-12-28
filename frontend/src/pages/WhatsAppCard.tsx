import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../components/Button'
import { Card, Empty, ErrorBox, Loading, TableWrap } from '../components/Common'
import { Checkbox, FormError, FormField, Input, Select } from '../components/Form'
import { Badge } from '../components/StatusBadge'
import { useData } from '../hooks/useData'
import { useToast } from '../hooks/useToast'
import { errorMessage } from '../services/api'
import { whatsappService } from '../services/whatsapp'
import type { WhatsAppMessage, WhatsAppSettingsIn } from '../types'
import { MONTHS, formatDateTime } from '../utils/format'
import { intOrNull, splitError, type FieldErrors } from '../utils/forms'
import type { BadgeColor } from '../utils/labels'

const STATUS: Record<WhatsAppMessage['status'], { label: string; color: BadgeColor }> = {
  inviato: { label: 'Inviato', color: 'green' },
  errore: { label: 'Errore', color: 'red' },
  in_invio: { label: 'Esito incerto', color: 'amber' },
}
const KIND: Record<WhatsAppMessage['kind'], string> = { reminder: 'Manutenzione', tires: 'Cambio gomme', test: 'Prova' }

interface FormState {
  wa_auto_reminders: boolean
  wa_auto_tires: boolean
  wa_days_before: string
  tire_winter_day: string
  tire_winter_month: string
  tire_summer_day: string
  tire_summer_month: string
}

export function WhatsAppCard() {
  const toast = useToast()
  const { data, loading, error, reload, setData } = useData(() => whatsappService.settings(), [])
  const log = useData(() => whatsappService.messages(), [])
  const [form, setForm] = useState<FormState | null>(null)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [phone, setPhone] = useState('')
  const [testing, setTesting] = useState(false)

  useEffect(() => {
    if (data)
      setForm({
        wa_auto_reminders: data.wa_auto_reminders,
        wa_auto_tires: data.wa_auto_tires,
        wa_days_before: String(data.wa_days_before),
        tire_winter_day: String(data.tire_winter_day),
        tire_winter_month: String(data.tire_winter_month),
        tire_summer_day: String(data.tire_summer_day),
        tire_summer_month: String(data.tire_summer_month),
      })
  }, [data])

  const set = (patch: Partial<FormState>) => setForm((f) => (f ? { ...f, ...patch } : f))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form) return
    const days = intOrNull(form.wa_days_before)
    if (days === null) {
      setErrors({ wa_days_before: 'Inserire un numero intero.' })
      return
    }
    const payload: WhatsAppSettingsIn = {
      wa_auto_reminders: form.wa_auto_reminders,
      wa_auto_tires: form.wa_auto_tires,
      wa_days_before: days,
      tire_winter_day: Number(form.tire_winter_day),
      tire_winter_month: Number(form.tire_winter_month),
      tire_summer_day: Number(form.tire_summer_day),
      tire_summer_month: Number(form.tire_summer_month),
    }
    setBusy(true)
    setErrors({})
    setFormError(null)
    try {
      setData(await whatsappService.update(payload))
      toast.success('Impostazioni dei promemoria salvate.')
    } catch (err) {
      const r = splitError(err)
      setErrors(r.fields)
      setFormError(r.message)
    } finally {
      setBusy(false)
    }
  }

  const sendTest = async (e: FormEvent) => {
    e.preventDefault()
    setTesting(true)
    try {
      await whatsappService.test(phone.trim())
      toast.success('Messaggio di prova accettato da WhatsApp.')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setTesting(false)
      log.reload()
    }
  }

  return (
    <Card title="Promemoria automatici" actions={data && (data.configured || data.email_configured ? <Badge color="green">Configurato</Badge> : <Badge color="slate">Non configurato</Badge>)}>
      {loading && !data && <Loading />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && form && (
        <div className="space-y-6">
          {!data.configured && !data.email_configured && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              Per l'invio automatico serve WhatsApp Cloud API di Meta (variabili WHATSAPP_*) oppure una casella email (variabili SMTP_*): compila il file .env e riavvia i container (vedi README).
              Fino ad allora nessun messaggio parte da solo.
            </p>
          )}
          <form onSubmit={submit} className="space-y-4" noValidate>
            <FormError message={formError} />
            <div className="flex flex-col gap-2">
              <Checkbox label="Invia i promemoria di manutenzione (WhatsApp, in alternativa email)" checked={form.wa_auto_reminders} onChange={(e) => set({ wa_auto_reminders: e.target.checked })} />
              <Checkbox label="Invia i promemoria del cambio gomme (solo WhatsApp)" checked={form.wa_auto_tires} onChange={(e) => set({ wa_auto_tires: e.target.checked })} />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField label="Giorni di anticipo" error={errors.wa_days_before} hint="Prima della scadenza della manutenzione.">
                <Input inputMode="numeric" value={form.wa_days_before} onChange={(e) => set({ wa_days_before: e.target.value })} invalid={!!errors.wa_days_before} />
              </FormField>
              <DayMonth
                label="Gomme invernali"
                hint="Avvisa chi ha le estive montate."
                day={form.tire_winter_day}
                month={form.tire_winter_month}
                onDay={(d) => set({ tire_winter_day: d })}
                onMonth={(m) => set({ tire_winter_month: m })}
              />
              <DayMonth
                label="Gomme estive"
                hint="Avvisa chi ha le invernali montate."
                day={form.tire_summer_day}
                month={form.tire_summer_month}
                onDay={(d) => set({ tire_summer_day: d })}
                onMonth={(m) => set({ tire_summer_month: m })}
              />
            </div>
            <p className="text-xs text-slate-500">
              I messaggi partono tra le 9 e le 19, solo ai clienti con il consenso nella loro scheda (ora: {data.customers_with_consent} WhatsApp, {data.customers_with_email_consent} email). Se la scadenza passa senza un intervento parte un
              secondo avviso. Ogni messaggio WhatsApp ha un costo stabilito da Meta.
            </p>
            <div className="flex justify-end">
              <Button type="submit" loading={busy}>
                Salva impostazioni promemoria
              </Button>
            </div>
          </form>

          {data.configured && (
            <form onSubmit={sendTest} className="flex flex-wrap items-end gap-2 border-t border-slate-200 pt-4">
              <FormField label="Numero per il messaggio di prova">
                <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={50} />
              </FormField>
              <Button type="submit" variant="secondary" loading={testing} disabled={!phone.trim()}>
                Invia prova
              </Button>
            </form>
          )}

          <div className="border-t border-slate-200 pt-4">
            <h3 className="mb-2 text-sm font-semibold text-slate-900">Ultimi messaggi</h3>
            {log.error && <ErrorBox message={log.error} onRetry={log.reload} />}
            {log.data?.length === 0 && <Empty>Nessun messaggio inviato.</Empty>}
            {!!log.data?.length && (
              <TableWrap>
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Tipo</th>
                      <th>Canale</th>
                      <th>Cliente</th>
                      <th>Targa</th>
                      <th>Esito</th>
                    </tr>
                  </thead>
                  <tbody>
                    {log.data.map((m) => (
                      <tr key={m.id}>
                        <td>{formatDateTime(m.attempted_at)}</td>
                        <td>{KIND[m.kind]}</td>
                        <td>
                          {m.channel === 'email' ? 'Email' : 'WhatsApp'}
                          {m.manual && ' (manuale)'}
                        </td>
                        <td>{m.customer_name ?? (m.phone || m.email)}</td>
                        <td>{m.plate ?? '—'}</td>
                        <td>
                          <Badge color={STATUS[m.status].color}>{STATUS[m.status].label}</Badge>
                          {m.error && <span className="mt-1 block text-xs text-slate-500">{m.error}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            )}
            <p className="mt-2 text-xs text-slate-500">«Inviato» significa accettato da WhatsApp o dal provider email: la consegna al cliente non viene verificata.</p>
          </div>
        </div>
      )}
    </Card>
  )
}

function DayMonth({ label, hint, day, month, onDay, onMonth }: { label: string; hint: string; day: string; month: string; onDay: (v: string) => void; onMonth: (v: string) => void }) {
  return (
    <div role="group" aria-label={label}>
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      <div className="flex gap-2">
        <Select aria-label={`${label}: giorno`} className="w-20" value={day} onChange={(e) => onDay(e.target.value)}>
          {Array.from({ length: 31 }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </Select>
        <Select aria-label={`${label}: mese`} value={month} onChange={(e) => onMonth(e.target.value)}>
          {MONTHS.map((m, i) => (
            <option key={m} value={i + 1}>
              {m}
            </option>
          ))}
        </Select>
      </div>
      <span className="mt-1 block text-xs text-slate-500">{hint}</span>
    </div>
  )
}
