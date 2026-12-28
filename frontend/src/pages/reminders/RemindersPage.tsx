import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/Button'
import { Card, ErrorBox, Loading, PageHeader } from '../../components/Common'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { ContactCustomerModal } from '../../components/ContactCustomerModal'
import { ReminderTable } from '../../components/Tables'
import { useData } from '../../hooks/useData'
import { useToast } from '../../hooks/useToast'
import { errorMessage } from '../../services/api'
import { remindersService } from '../../services/reminders'
import type { DueStatus, ReminderOut } from '../../types'
import { CompleteReminderModal, ReminderFormModal } from './ReminderModals'
import { TestEmailModal } from './TestEmailModal'

type Filter = '' | DueStatus

const FILTERS: { value: Filter; label: string }[] = [
  { value: '', label: 'Tutti' },
  { value: 'scaduta', label: 'Scaduti' },
  { value: 'in_scadenza', label: 'In scadenza' },
  { value: 'programmata', label: 'Programmati' },
  { value: 'completata', label: 'Completati' },
]

export default function RemindersPage() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<Filter>('')
  const [form, setForm] = useState<{ open: boolean; reminder: ReminderOut | null; vehicleId: number | null }>({ open: false, reminder: null, vehicleId: null })
  const [completing, setCompleting] = useState<ReminderOut | null>(null)
  const [deleting, setDeleting] = useState<ReminderOut | null>(null)
  const [testingEmail, setTestingEmail] = useState(false)
  const [contact, setContact] = useState<ReminderOut | null>(null)

  const { data, loading, error, reload } = useData(
    () =>
      filter === 'completata'
        ? remindersService.list({ include_completed: true }).then((r) => r.filter((x) => x.status === 'completato'))
        : remindersService.list({ due_status: filter }),
    [filter],
  )

  useEffect(() => {
    if (params.get('nuovo')) {
      const vid = params.get('vehicle_id')
      setForm({ open: true, reminder: null, vehicleId: vid ? Number(vid) : null })
      setParams({}, { replace: true })
    }
  }, [])

  const toggleBlock = async (r: ReminderOut) => {
    try {
      await remindersService.setBlocked(r.id, !r.notice?.blocked)
      toast.success(r.notice?.blocked ? 'Avviso automatico sbloccato.' : 'Avviso automatico bloccato.')
      reload()
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <>
      <PageHeader
        title="Promemoria manutenzione"
        actions={
          <>
            <Button variant="secondary" title="Invia un'email di prova" onClick={() => setTestingEmail(true)}>
              Prova ora
            </Button>
            <Button onClick={() => setForm({ open: true, reminder: null, vehicleId: null })}>Nuovo promemoria</Button>
          </>
        }
      />
      {data?.some((r) => r.notice?.status === 'disattivato') && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          L'invio automatico dei promemoria è disattivato: i clienti non vengono avvisati.{' '}
          <Link to="/impostazioni" className="link">
            Attivalo nelle Impostazioni
          </Link>
          .
        </p>
      )}
      <Card padded={false}>
        <div className="flex flex-wrap gap-1 border-b border-slate-200 p-3">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setFilter(f.value)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${filter === f.value ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        {error && (
          <div className="p-4">
            <ErrorBox message={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading />}
        {data && (
          <ReminderTable
            items={data}
            showNotice
            empty="Nessun promemoria per il filtro selezionato."
            actions={(r) => (
              <div className="ml-auto flex w-60 flex-wrap justify-end gap-1">
                {r.status === 'attivo' && (
                  <Button size="sm" variant="success" onClick={() => setCompleting(r)}>
                    Segna come eseguito
                  </Button>
                )}
                <Button size="sm" variant="secondary" onClick={() => setContact(r)}>
                  Contatta
                </Button>
                {r.status === 'attivo' && (
                  <Button size="sm" variant="ghost" title="Avviso automatico al cliente" onClick={() => toggleBlock(r)}>
                    {r.notice?.blocked ? 'Sblocca invio' : 'Blocca invio'}
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => setForm({ open: true, reminder: r, vehicleId: null })}>
                  Modifica
                </Button>
                <Button size="sm" variant="ghost" className="text-red-600" onClick={() => setDeleting(r)}>
                  Elimina
                </Button>
              </div>
            )}
          />
        )}
      </Card>

      <ReminderFormModal
        open={form.open}
        reminder={form.reminder}
        vehicleId={form.vehicleId}
        onClose={() => setForm({ open: false, reminder: null, vehicleId: null })}
        onSaved={() => {
          setForm({ open: false, reminder: null, vehicleId: null })
          toast.success('Promemoria salvato.')
          reload()
        }}
      />
      <CompleteReminderModal reminder={completing} onClose={() => setCompleting(null)} onCompleted={() => reload()} />
      {testingEmail && <TestEmailModal onClose={() => setTestingEmail(false)} />}
      {contact && <ContactCustomerModal open kind="reminder" id={contact.id} onClose={() => setContact(null)} onSent={reload} />}
      <ConfirmDialog
        open={!!deleting}
        title="Elimina promemoria"
        message={`Eliminare il promemoria "${deleting?.maintenance_type}" per ${deleting?.vehicle.plate}?`}
        confirmLabel="Elimina"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return
          await remindersService.remove(deleting.id)
          toast.success('Promemoria eliminato.')
          reload()
        }}
      />
    </>
  )
}
