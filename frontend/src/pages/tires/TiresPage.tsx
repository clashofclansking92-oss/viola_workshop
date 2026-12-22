import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/Button'
import { Card, Empty, ErrorBox, Loading, PageHeader, TableWrap } from '../../components/Common'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { ContactCustomerModal } from '../../components/ContactCustomerModal'
import { Select } from '../../components/Form'
import { SearchInput } from '../../components/SearchInput'
import { StatusBadge } from '../../components/StatusBadge'
import { useData, useDebounced } from '../../hooks/useData'
import { useToast } from '../../hooks/useToast'
import { tiresService } from '../../services/tires'
import type { TireChangeOut, TireSeason, TireSetOut, TireStatus } from '../../types'
import { formatDate, formatKm } from '../../utils/format'
import { TIRE_REMOVED_ACTION, TIRE_SEASON } from '../../utils/labels'
import { TireChangeModal, TireSetFormModal, tireLabel } from './TireModals'

type Tab = TireStatus | 'tutte' | 'storico'

const TABS: { value: Tab; label: string }[] = [
  { value: 'in_deposito', label: 'In deposito' },
  { value: 'montato', label: 'Montate' },
  { value: 'tutte', label: 'Tutte le gomme' },
  { value: 'storico', label: 'Storico cambi' },
]

export default function TiresPage() {
  const toast = useToast()
  const [tab, setTab] = useState<Tab>('in_deposito')
  const [season, setSeason] = useState<TireSeason | ''>('')
  const [query, setQuery] = useState('')
  const q = useDebounced(query)
  const [changing, setChanging] = useState(false)
  const [form, setForm] = useState<{ open: boolean; tireSet: TireSetOut | null }>({ open: false, tireSet: null })
  const [deleting, setDeleting] = useState<TireSetOut | null>(null)
  const [contact, setContact] = useState<TireSetOut | null>(null)

  const sets = useData(
    () => (tab === 'storico' ? Promise.resolve(null) : tiresService.listSets({ status: tab === 'tutte' ? '' : tab, season, q })),
    [tab, season, q],
  )
  const changes = useData(() => (tab === 'storico' ? tiresService.listChanges() : Promise.resolve(null)), [tab])
  const reload = () => {
    sets.reload()
    changes.reload()
  }

  const counts = sets.data && tab === 'in_deposito' && !season && !q
    ? { estive: sets.data.filter((t) => t.season === 'estive').length, invernali: sets.data.filter((t) => t.season === 'invernali').length }
    : null

  return (
    <>
      <PageHeader
        title="Gomme"
        subtitle="Gomme estive e invernali dei veicoli, deposito e cambi stagionali."
        actions={
          <>
            <Button variant="secondary" onClick={() => setForm({ open: true, tireSet: null })}>
              Registra gomme
            </Button>
            <Button onClick={() => setChanging(true)}>Cambio gomme</Button>
          </>
        }
      />

      {counts && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-md">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <div className="text-xs font-medium text-amber-800 uppercase">Estive in deposito</div>
            <div className="text-2xl font-semibold text-amber-900 tabular-nums">{counts.estive}</div>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3">
            <div className="text-xs font-medium text-blue-800 uppercase">Invernali in deposito</div>
            <div className="text-2xl font-semibold text-blue-900 tabular-nums">{counts.invernali}</div>
          </div>
        </div>
      )}

      <Card padded={false}>
        <div className="flex flex-wrap gap-1 border-b border-slate-200 p-3">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setTab(t.value)}
              aria-pressed={tab === t.value}
              className={`rounded-md px-3 py-1.5 text-sm font-medium max-sm:min-h-10 ${tab === t.value ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab !== 'storico' && (
          <div className="flex flex-col gap-3 border-b border-slate-200 p-3 sm:flex-row">
            <div className="flex-1">
              <SearchInput value={query} onChange={setQuery} placeholder="Cerca per targa, cliente, marca, codice o posizione…" />
            </div>
            <Select value={season} onChange={(e) => setSeason(e.target.value as TireSeason | '')} aria-label="Stagione" className="sm:w-48">
              <option value="">Tutte le stagioni</option>
              <option value="estive">Estive</option>
              <option value="invernali">Invernali</option>
            </Select>
          </div>
        )}

        {tab === 'storico' ? (
          <>
            {changes.error && (
              <div className="p-4">
                <ErrorBox message={changes.error} onRetry={changes.reload} />
              </div>
            )}
            {changes.loading && !changes.data && <Loading />}
            {changes.data && <TireChangeTable items={changes.data} />}
          </>
        ) : (
          <>
            {sets.error && (
              <div className="p-4">
                <ErrorBox message={sets.error} onRetry={sets.reload} />
              </div>
            )}
            {sets.loading && !sets.data && <Loading />}
            {sets.data && (
              <TireSetTable
                items={sets.data}
                empty={tab === 'in_deposito' ? 'Nessuna gomma in deposito.' : 'Nessuna gomma trovata.'}
                actions={(t) => (
                  <div className="flex flex-wrap justify-end gap-1 sm:flex-nowrap">
                    {t.status === 'in_deposito' && (
                      <Button size="sm" variant="secondary" onClick={() => setContact(t)}>
                        Contatta
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => setForm({ open: true, tireSet: t })}>
                      Modifica
                    </Button>
                    <Button size="sm" variant="ghost" className="text-red-600" onClick={() => setDeleting(t)}>
                      Elimina
                    </Button>
                  </div>
                )}
              />
            )}
          </>
        )}
      </Card>

      <TireChangeModal
        open={changing}
        onClose={() => setChanging(false)}
        onDone={() => {
          setChanging(false)
          toast.success('Cambio gomme registrato.')
          reload()
        }}
      />
      <TireSetFormModal
        open={form.open}
        tireSet={form.tireSet}
        onClose={() => setForm({ open: false, tireSet: null })}
        onSaved={() => {
          setForm({ open: false, tireSet: null })
          toast.success('Gomme salvate.')
          reload()
        }}
      />
      {contact && <ContactCustomerModal open kind="tire_set" id={contact.id} onClose={() => setContact(null)} />}
      <ConfirmDialog
        open={!!deleting}
        title="Elimina gomme"
        message={`Eliminare le gomme ${deleting ? tireLabel(deleting) : ''} del veicolo ${deleting?.vehicle.plate}? Lo storico dei cambi viene conservato.`}
        confirmLabel="Elimina"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return
          await tiresService.removeSet(deleting.id)
          toast.success('Gomme eliminate.')
          reload()
        }}
      />
    </>
  )
}

export function TireSetTable({
  items,
  empty = 'Nessuna gomma.',
  actions,
  showVehicle = true,
}: {
  items: TireSetOut[]
  empty?: string
  actions?: (t: TireSetOut) => ReactNode
  showVehicle?: boolean
}) {
  if (!items.length) return <Empty>{empty}</Empty>
  return (
    <TableWrap>
      <table className="table-base">
        <thead>
          <tr>
            <th>Stagione</th>
            <th>Gomme</th>
            <th>Codice</th>
            {showVehicle && <th>Veicolo</th>}
            {showVehicle && <th>Cliente</th>}
            <th>Stato</th>
            <th>Posizione</th>
            {actions && <th className="text-right">Azioni</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((t) => (
            <tr key={t.id}>
              <td>
                <StatusBadge kind="tire_season" status={t.season} />
              </td>
              <td>
                <span className="font-medium">{[t.brand, t.model].filter(Boolean).join(' ')}</span>
                <span className="block text-xs text-slate-500">
                  {t.quantity} pz{t.with_rims ? ' · con cerchi' : ''}
                  {t.dot ? ` · DOT ${t.dot}` : ''}
                  {t.tread_depth_mm ? ` · ${String(t.tread_depth_mm).replace('.', ',')} mm` : ''}
                </span>
              </td>
              <td className="font-mono whitespace-nowrap">{t.code}</td>
              {showVehicle && (
                <td>
                  <Link to={`/veicoli/${t.vehicle.id}`} className="link">
                    {t.vehicle.plate}
                  </Link>
                  <span className="block text-xs text-slate-500">{t.vehicle.description}</span>
                </td>
              )}
              {showVehicle && (
                <td>
                  <Link to={`/clienti/${t.customer.id}`} className="link">
                    {t.customer.display_name}
                  </Link>
                </td>
              )}
              <td>
                <StatusBadge kind="tire" status={t.status} />
              </td>
              <td className="whitespace-nowrap">
                {t.status === 'in_deposito' ? (
                  <>
                    {t.storage_location || '—'}
                    {t.stored_since && <span className="block text-xs text-slate-500">dal {formatDate(t.stored_since)}</span>}
                  </>
                ) : (
                  '—'
                )}
              </td>
              {actions && <td className="text-right whitespace-nowrap">{actions(t)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  )
}

export function TireChangeTable({ items, showVehicle = true }: { items: TireChangeOut[]; showVehicle?: boolean }) {
  if (!items.length) return <Empty>Nessun cambio gomme registrato.</Empty>
  const set = (t: TireChangeOut['mounted_set']) =>
    t ? (
      <>
        <span className="font-medium">{TIRE_SEASON[t.season].label}</span>
        <span className="block text-xs text-slate-500">{tireLabel(t)}</span>
      </>
    ) : (
      '—'
    )
  return (
    <TableWrap>
      <table className="table-base">
        <thead>
          <tr>
            <th>Data</th>
            {showVehicle && <th>Veicolo</th>}
            {showVehicle && <th>Cliente</th>}
            <th>Km</th>
            <th>Montate</th>
            <th>Smontate</th>
            <th>Gomme smontate</th>
          </tr>
        </thead>
        <tbody>
          {items.map((c) => (
            <tr key={c.id}>
              <td className="whitespace-nowrap">{formatDate(c.change_date)}</td>
              {showVehicle && (
                <td>
                  <Link to={`/veicoli/${c.vehicle.id}`} className="link">
                    {c.vehicle.plate}
                  </Link>
                </td>
              )}
              {showVehicle && <td>{c.customer.display_name}</td>}
              <td className="whitespace-nowrap">{formatKm(c.mileage)}</td>
              <td>{set(c.mounted_set)}</td>
              <td>{set(c.removed_set)}</td>
              <td>
                {c.removed_action ? TIRE_REMOVED_ACTION[c.removed_action] : '—'}
                {c.notes && <span className="block text-xs text-slate-500">{c.notes}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  )
}
