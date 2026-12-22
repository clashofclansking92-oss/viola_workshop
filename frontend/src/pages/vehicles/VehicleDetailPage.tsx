import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button, LinkButton } from '../../components/Button'
import { Card, Empty, ErrorBox, InfoRow, Loading, PageHeader, TableWrap } from '../../components/Common'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { ContactCustomerModal } from '../../components/ContactCustomerModal'
import { AppointmentTable, EstimateTable, ReminderTable, WorkOrderTable } from '../../components/Tables'
import { useData } from '../../hooks/useData'
import { useToast } from '../../hooks/useToast'
import { errorMessage } from '../../services/api'
import { remindersService } from '../../services/reminders'
import { vehiclesService } from '../../services/vehicles'
import type { ReminderOut } from '../../types'
import { formatDate, formatKm } from '../../utils/format'
import { CompleteReminderModal, ReminderFormModal } from '../reminders/ReminderModals'
import { VehicleTiresCard } from '../tires/VehicleTiresCard'
import { VehicleFormModal } from './VehicleFormModal'

export default function VehicleDetailPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const toast = useToast()
  const vehicle = useData(() => vehiclesService.get(id), [id])
  const history = useData(() => vehiclesService.history(id), [id])
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [reminderForm, setReminderForm] = useState<{ open: boolean; reminder: ReminderOut | null }>({ open: false, reminder: null })
  const [completing, setCompleting] = useState<ReminderOut | null>(null)
  const [deletingReminder, setDeletingReminder] = useState<ReminderOut | null>(null)
  const [contactReminder, setContactReminder] = useState<ReminderOut | null>(null)

  if (vehicle.loading && !vehicle.data) return <Loading />
  if (vehicle.error) return <ErrorBox message={vehicle.error} onRetry={vehicle.reload} />
  const v = vehicle.data
  if (!v) return null

  const h = history.data
  const activeReminders = h?.reminders.filter((r) => r.status === 'attivo') ?? []

  const exportCsv = async () => {
    setExporting(true)
    try {
      await vehiclesService.exportHistoryCsv(id)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <PageHeader
        title={
          <span>
            <span className="font-mono">{v.plate}</span> <span className="font-normal text-slate-500">· {v.description}</span>
          </span>
        }
        subtitle={
          <>
            <Link to="/veicoli" className="link">
              Veicoli
            </Link>{' '}
            · proprietario{' '}
            <Link to={`/clienti/${v.customer.id}`} className="link">
              {v.customer.display_name}
            </Link>
          </>
        }
        actions={
          <>
            <Button variant="secondary" onClick={exportCsv} loading={exporting}>
              Esporta storico CSV
            </Button>
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Modifica
            </Button>
            <Button variant="danger" onClick={() => setDeleting(true)}>
              Elimina
            </Button>
          </>
        }
      />

      <div className="mb-6 flex flex-wrap gap-2">
        <LinkButton variant="primary" to={`/interventi/nuovo?vehicle_id=${v.id}`}>
          Nuovo intervento
        </LinkButton>
        <LinkButton to={`/preventivi/nuovo?vehicle_id=${v.id}`}>Nuovo preventivo</LinkButton>
        <LinkButton to={`/appuntamenti?nuovo=1&vehicle_id=${v.id}`}>Nuovo appuntamento</LinkButton>
        <Button variant="secondary" onClick={() => setReminderForm({ open: true, reminder: null })}>
          Nuovo promemoria
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Dati veicolo">
          <dl className="grid grid-cols-2 gap-4">
            <InfoRow label="Marca">{v.brand}</InfoRow>
            <InfoRow label="Modello">{v.model}</InfoRow>
            <InfoRow label="Versione">{v.version}</InfoRow>
            <InfoRow label="Alimentazione">{v.fuel_type}</InfoRow>
            <InfoRow label="Cilindrata">{v.engine_cc ? `${v.engine_cc} cc` : null}</InfoRow>
            <InfoRow label="Anno immatricolazione">{v.registration_year}</InfoRow>
            <InfoRow label="Chilometraggio">{formatKm(v.mileage)}</InfoRow>
            <InfoRow label="Telaio (VIN)">{v.vin}</InfoRow>
            <div className="col-span-2">
              <InfoRow label="Note">{v.notes}</InfoRow>
            </div>
          </dl>
        </Card>
        <Card title="Prossime manutenzioni" className="lg:col-span-2" padded={false}>
          {history.loading && !h && <Loading />}
          {h && (
            <ReminderTable
              items={activeReminders}
              showVehicle={false}
              empty="Nessuna manutenzione programmata."
              actions={(r) => (
                <div className="flex justify-end gap-1">
                  <Button size="sm" variant="success" onClick={() => setCompleting(r)}>
                    Eseguito
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setContactReminder(r)}>
                    Contatta
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setReminderForm({ open: true, reminder: r })}>
                    Modifica
                  </Button>
                  <Button size="sm" variant="ghost" className="text-red-600" onClick={() => setDeletingReminder(r)}>
                    Elimina
                  </Button>
                </div>
              )}
            />
          )}
        </Card>
      </div>

      <div className="mt-6">
        <VehicleTiresCard vehicleId={v.id} onChanged={vehicle.reload} />
      </div>

      {history.error && (
        <div className="mt-6">
          <ErrorBox message={history.error} onRetry={history.reload} />
        </div>
      )}
      {h && (
        <div className="mt-6 space-y-6">
          <Card title={`Interventi precedenti (${h.work_orders.length})`} padded={false}>
            <WorkOrderTable items={h.work_orders} showCustomer={false} />
          </Card>
          <Card title="Storico manutenzioni" padded={false}>
            {h.maintenance_history.length === 0 ? (
              <Empty>Nessuna manutenzione registrata.</Empty>
            ) : (
              <TableWrap>
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Manutenzione</th>
                      <th>Km</th>
                      <th>Note</th>
                      <th>Intervento</th>
                    </tr>
                  </thead>
                  <tbody>
                    {h.maintenance_history.map((m) => (
                      <tr key={m.id}>
                        <td>{formatDate(m.performed_date)}</td>
                        <td className="font-medium">{m.maintenance_type}</td>
                        <td>{formatKm(m.mileage)}</td>
                        <td>{m.notes || '—'}</td>
                        <td>
                          {m.work_order_id ? (
                            <Link to={`/interventi/${m.work_order_id}`} className="link">
                              Apri
                            </Link>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            )}
          </Card>
          <div className="grid gap-6 xl:grid-cols-2">
            <Card title={`Preventivi (${h.estimates.length})`} padded={false}>
              <EstimateTable items={h.estimates} showCustomer={false} />
            </Card>
            <Card title={`Appuntamenti (${h.appointments.length})`} padded={false}>
              <AppointmentTable items={h.appointments} />
            </Card>
          </div>
        </div>
      )}

      <VehicleFormModal
        open={editing}
        vehicle={v}
        onClose={() => setEditing(false)}
        onSaved={(saved) => {
          setEditing(false)
          vehicle.setData(saved)
          toast.success('Veicolo aggiornato.')
        }}
      />
      <ReminderFormModal
        open={reminderForm.open}
        reminder={reminderForm.reminder}
        vehicleId={v.id}
        onClose={() => setReminderForm({ open: false, reminder: null })}
        onSaved={() => {
          setReminderForm({ open: false, reminder: null })
          history.reload()
          toast.success('Promemoria salvato.')
        }}
      />
      <CompleteReminderModal reminder={completing} onClose={() => setCompleting(null)} onCompleted={() => history.reload()} />
      {contactReminder && <ContactCustomerModal open kind="reminder" id={contactReminder.id} onClose={() => setContactReminder(null)} />}
      <ConfirmDialog
        open={!!deletingReminder}
        title="Elimina promemoria"
        message={`Eliminare il promemoria "${deletingReminder?.maintenance_type}"?`}
        confirmLabel="Elimina"
        onClose={() => setDeletingReminder(null)}
        onConfirm={async () => {
          await remindersService.remove(deletingReminder!.id)
          toast.success('Promemoria eliminato.')
          history.reload()
        }}
      />
      <ConfirmDialog
        open={deleting}
        title="Elimina veicolo"
        message={
          <>
            Eliminare definitivamente il veicolo <strong>{v.plate}</strong>? L'operazione non è reversibile.
          </>
        }
        confirmLabel="Elimina"
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          await vehiclesService.remove(v.id)
          toast.success('Veicolo eliminato.')
          navigate(`/clienti/${v.customer.id}`)
        }}
      />
    </>
  )
}
