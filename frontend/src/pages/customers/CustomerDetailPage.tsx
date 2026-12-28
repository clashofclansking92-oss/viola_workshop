import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button, LinkButton } from '../../components/Button'
import { Card, Empty, ErrorBox, InfoRow, Loading, PageHeader, TableWrap } from '../../components/Common'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { AppointmentTable, EstimateTable, WorkOrderTable } from '../../components/Tables'
import { useData } from '../../hooks/useData'
import { useToast } from '../../hooks/useToast'
import { errorMessage } from '../../services/api'
import { customersService } from '../../services/customers'
import { formatDate, formatKm } from '../../utils/format'
import { VehicleFormModal } from '../vehicles/VehicleFormModal'
import { CustomerFormModal } from './CustomerFormModal'

type Tab = 'work_orders' | 'estimates' | 'appointments'

export default function CustomerDetailPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const toast = useToast()
  const customer = useData(() => customersService.get(id), [id])
  const history = useData(() => customersService.history(id), [id])
  const [editing, setEditing] = useState(false)
  const [addingVehicle, setAddingVehicle] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [tab, setTab] = useState<Tab>('work_orders')
  const [exporting, setExporting] = useState(false)

  if (customer.loading && !customer.data) return <Loading />
  if (customer.error) return <ErrorBox message={customer.error} onRetry={customer.reload} />
  const c = customer.data
  if (!c) return null

  const exportCsv = async () => {
    setExporting(true)
    try {
      await customersService.exportHistoryCsv(id)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setExporting(false)
    }
  }

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: 'work_orders', label: 'Interventi', count: history.data?.work_orders.length },
    { key: 'estimates', label: 'Preventivi', count: history.data?.estimates.length },
    { key: 'appointments', label: 'Appuntamenti', count: history.data?.appointments.length },
  ]

  return (
    <>
      <PageHeader
        title={c.display_name}
        subtitle={
          <>
            <Link to="/clienti" className="link">
              Clienti
            </Link>{' '}
            · cliente dal {formatDate(c.created_at)}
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

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Dati cliente" className="lg:col-span-1">
          <dl className="grid gap-4">
            <InfoRow label="Nome e cognome">
              {c.first_name} {c.last_name}
            </InfoRow>
            {c.company_name && <InfoRow label="Ragione sociale">{c.company_name}</InfoRow>}
            <InfoRow label="Codice fiscale / P. IVA">{c.tax_code}</InfoRow>
            <InfoRow label="Telefono">{c.phone ? <a href={`tel:${c.phone}`} className="link">{c.phone}</a> : null}</InfoRow>
            <InfoRow label="Promemoria WhatsApp">{c.whatsapp_consent ? 'Consenso dato' : 'Nessun consenso'}</InfoRow>
            <InfoRow label="Promemoria email">{c.email_consent ? 'Consenso dato' : 'Nessun consenso'}</InfoRow>
            <InfoRow label="Email">{c.email ? <a href={`mailto:${c.email}`} className="link">{c.email}</a> : null}</InfoRow>
            <InfoRow label="Indirizzo">{[c.address, [c.postal_code, c.city].filter(Boolean).join(' ')].filter(Boolean).join('\n')}</InfoRow>
            <InfoRow label="Note">{c.notes}</InfoRow>
          </dl>
        </Card>

        <Card
          title={`Veicoli (${c.vehicles.length})`}
          className="lg:col-span-2"
          padded={false}
          actions={
            <Button size="sm" onClick={() => setAddingVehicle(true)}>
              Aggiungi veicolo
            </Button>
          }
        >
          {c.vehicles.length === 0 ? (
            <Empty>Nessun veicolo associato.</Empty>
          ) : (
            <TableWrap>
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Targa</th>
                    <th>Veicolo</th>
                    <th>Alimentazione</th>
                    <th>Anno</th>
                    <th>Km</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {c.vehicles.map((v) => (
                    <tr key={v.id} className="clickable" onClick={() => navigate(`/veicoli/${v.id}`)}>
                      <td>
                        <Link to={`/veicoli/${v.id}`} className="link" onClick={(e) => e.stopPropagation()}>
                          {v.plate}
                        </Link>
                      </td>
                      <td>{v.description}</td>
                      <td>{v.fuel_type || '—'}</td>
                      <td>{v.registration_year ?? '—'}</td>
                      <td>{formatKm(v.mileage)}</td>
                      <td className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <LinkButton size="sm" to={`/interventi/nuovo?vehicle_id=${v.id}`}>
                          Nuovo intervento
                        </LinkButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Card>
      </div>

      <Card title="Storico" className="mt-6" padded={false}>
        <div className="flex gap-1 border-b border-slate-200 px-4">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-medium ${
                tab === t.key ? 'border-blue-700 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.label}
              {t.count !== undefined && <span className="ml-1.5 text-xs text-slate-400">({t.count})</span>}
            </button>
          ))}
        </div>
        {history.loading && !history.data && <Loading />}
        {history.error && (
          <div className="p-4">
            <ErrorBox message={history.error} onRetry={history.reload} />
          </div>
        )}
        {history.data && tab === 'work_orders' && <WorkOrderTable items={history.data.work_orders} showCustomer={false} />}
        {history.data && tab === 'estimates' && <EstimateTable items={history.data.estimates} showCustomer={false} />}
        {history.data && tab === 'appointments' && <AppointmentTable items={history.data.appointments} />}
      </Card>

      <CustomerFormModal
        open={editing}
        customer={c}
        onClose={() => setEditing(false)}
        onSaved={(saved) => {
          setEditing(false)
          customer.setData(saved)
          toast.success('Cliente aggiornato.')
        }}
      />
      <VehicleFormModal
        open={addingVehicle}
        customerId={c.id}
        lockCustomer
        onClose={() => setAddingVehicle(false)}
        onSaved={() => {
          setAddingVehicle(false)
          customer.reload()
          toast.success('Veicolo aggiunto.')
        }}
      />
      <ConfirmDialog
        open={deleting}
        title="Elimina cliente"
        message={
          <>
            Eliminare definitivamente il cliente <strong>{c.display_name}</strong>? L'operazione non è reversibile.
          </>
        }
        confirmLabel="Elimina"
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          await customersService.remove(c.id)
          toast.success('Cliente eliminato.')
          navigate('/clienti')
        }}
      />
    </>
  )
}
