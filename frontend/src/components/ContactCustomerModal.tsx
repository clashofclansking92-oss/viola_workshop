import { useEffect, useState } from 'react'
import { errorMessage } from '../services/api'
import { notificationsService } from '../services/notifications'
import { remindersService } from '../services/reminders'
import { useToast } from '../hooks/useToast'
import type { MessageOut, NotificationKind } from '../types'
import { Button } from './Button'
import { Loading, ErrorBox } from './Common'
import { FormField, Input, Textarea } from './Form'
import { Modal } from './Modal'

interface ContactCustomerModalProps {
  open: boolean
  kind: NotificationKind
  id: number
  onClose: () => void
  /** Chiamata dopo l'invio di un'email o l'apertura di WhatsApp. */
  onSent?: () => void
}

/** Finestra "Contatta cliente": invio email tramite server o apertura di WhatsApp nel browser. */
export function ContactCustomerModal({ open, kind, id, onClose, onSent }: ContactCustomerModalProps) {
  const toast = useToast()
  const [msg, setMsg] = useState<MessageOut | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [subject, setSubject] = useState('')
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    let active = true
    setMsg(null)
    setLoadError(null)
    setSendError(null)
    notificationsService
      .message(kind, id)
      .then((m) => {
        if (!active) return
        setMsg(m)
        setSubject(m.subject)
        setText(m.text)
      })
      .catch((e) => active && setLoadError(errorMessage(e)))
    return () => {
      active = false
    }
  }, [open, kind, id])

  const emailReason = !msg
    ? null
    : !msg.email_enabled
      ? "L'invio email non è configurato sul server (variabili SMTP_* nel file .env)."
      : !msg.email
        ? 'Il cliente non ha un indirizzo email in anagrafica.'
        : null

  const sendEmail = async () => {
    setSending(true)
    setSendError(null)
    try {
      await notificationsService.sendEmail(kind, id, subject.trim(), text.trim())
      toast.success(`Email inviata a ${msg?.email}`)
      onSent?.()
      onClose()
    } catch (e) {
      setSendError(errorMessage(e))
    } finally {
      setSending(false)
    }
  }

  const openWhatsapp = async () => {
    if (!msg?.whatsapp_phone) return
    const url = `https://wa.me/${msg.whatsapp_phone}?text=${encodeURIComponent(text)}`
    window.open(url, '_blank', 'noopener,noreferrer')
    if (kind !== 'reminder') return
    try {
      await remindersService.whatsappOpened(id)
      onSent?.()
    } catch (e) {
      setSendError(`Invio manuale non registrato: ${errorMessage(e)}`)
    }
  }

  return (
    <Modal
      open={open}
      title="Contatta cliente"
      onClose={onClose}
      size="lg"
      footer={
        msg && (
          <>
            <Button variant="secondary" onClick={onClose}>
              Chiudi
            </Button>
            <Button
              variant="success"
              onClick={openWhatsapp}
              disabled={!msg.whatsapp_phone || !text.trim()}
              title={msg.whatsapp_phone ? undefined : 'Il cliente non ha un numero di telefono'}
            >
              Apri WhatsApp
            </Button>
            <Button onClick={sendEmail} loading={sending} disabled={!!emailReason || !subject.trim() || !text.trim()}>
              Invia email
            </Button>
          </>
        )
      }
    >
      {loadError && <ErrorBox message={loadError} />}
      {!msg && !loadError && <Loading />}
      {msg && (
        <div className="space-y-4">
          <div className="grid gap-2 rounded-md bg-slate-50 p-3 text-sm sm:grid-cols-2">
            <div>
              <span className="text-slate-500">Email: </span>
              {msg.email || <span className="text-slate-400">non presente</span>}
            </div>
            <div>
              <span className="text-slate-500">Telefono: </span>
              {msg.phone || <span className="text-slate-400">non presente</span>}
            </div>
          </div>
          <FormField label="Oggetto (email)">
            <Input value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} />
          </FormField>
          <FormField label="Messaggio" hint={`${text.length}/5000 caratteri`}>
            <Textarea rows={9} value={text} maxLength={5000} onChange={(e) => setText(e.target.value)} />
          </FormField>
          {msg.attachment && (
            <p className="text-sm text-slate-600">
              All'email verrà allegato il PDF <span className="font-medium">{msg.attachment}</span>.
            </p>
          )}
          {emailReason && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">{emailReason}</p>}
          {!msg.whatsapp_phone && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
              WhatsApp non disponibile: il cliente non ha un numero di telefono valido.
            </p>
          )}
          {sendError && <ErrorBox message={sendError} />}
        </div>
      )}
    </Modal>
  )
}
