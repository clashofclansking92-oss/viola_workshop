import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import { ErrorBox, Loading } from '../../components/Common'
import { FormError, FormField, Input } from '../../components/Form'
import { Modal } from '../../components/Modal'
import { useData } from '../../hooks/useData'
import { useToast } from '../../hooks/useToast'
import { notificationsService } from '../../services/notifications'
import { settingsService } from '../../services/settings'
import { splitError } from '../../utils/forms'

/** Finestra "Prova ora": invia un promemoria di esempio per verificare la configurazione email. */
export function TestEmailModal({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const { data, loading, error, reload } = useData(() => settingsService.get(), [])
  const [to, setTo] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (data) setTo(data.email)
  }, [data])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSending(true)
    setFieldError(undefined)
    setFormError(null)
    try {
      await notificationsService.testEmail(to.trim())
      toast.success(`Email di prova inviata a ${to.trim()}`)
      onClose()
    } catch (err) {
      const r = splitError(err)
      setFieldError(r.fields.to)
      setFormError(r.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <Modal
      open
      title="Prova invio email"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Chiudi
          </Button>
          <Button type="submit" form="test-email" loading={sending} disabled={!data?.email_enabled || !to.trim()}>
            Invia prova
          </Button>
        </>
      }
    >
      {loading && !data && <Loading />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && (
        <form id="test-email" onSubmit={submit} className="space-y-4" noValidate>
          <p className="text-sm text-slate-600">Invia un promemoria con dati di esempio all'indirizzo indicato. I clienti non ricevono nulla.</p>
          {!data.email_enabled && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
              L'invio email non è ancora configurato: compilare le variabili SMTP_* nel file .env e riavviare i container.
            </p>
          )}
          <FormError message={formError} />
          <FormField label="Indirizzo email" error={fieldError}>
            <Input type="email" value={to} onChange={(e) => setTo(e.target.value)} invalid={!!fieldError} />
          </FormField>
        </form>
      )}
    </Modal>
  )
}
