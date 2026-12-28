// Tabelle riutilizzabili per interventi, preventivi, appuntamenti e promemoria.

import type { MouseEvent, ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { AppointmentOut, EstimateListItem, NoticeOut, ReminderOut, WorkOrderListItem } from '../types'
import { formatDate, formatDateTime, formatKm, formatTime } from '../utils/format'
import { Empty, Money, TableWrap } from './Common'
import { StatusBadge } from './StatusBadge'

function stop(e: MouseEvent) {
  e.stopPropagation()
}

export function WorkOrderTable({ items, empty = 'Nessun intervento.', showCustomer = true }: { items: WorkOrderListItem[]; empty?: string; showCustomer?: boolean }) {
  const navigate = useNavigate()
  if (!items.length) return <Empty>{empty}</Empty>
  return (
    <TableWrap>
      <table className="table-base">
        <thead>
          <tr>
            <th>Numero</th>
            {showCustomer && <th>Cliente</th>}
            <th>Veicolo</th>
            <th>Ingresso</th>
            <th>Prev. consegna</th>
            <th>Stato</th>
            <th className="text-right">Totale</th>
          </tr>
        </thead>
        <tbody>
          {items.map((w) => (
            <tr key={w.id} className="clickable" onClick={() => navigate(`/interventi/${w.id}`)}>
              <td>
                <Link to={`/interventi/${w.id}`} className="link" onClick={stop}>
                  {w.number}
                </Link>
              </td>
              {showCustomer && <td>{w.customer.display_name}</td>}
              <td>
                <span className="font-medium">{w.vehicle.plate}</span>
                <span className="block text-xs text-slate-500">{w.vehicle.description}</span>
              </td>
              <td>{formatDate(w.entry_date)}</td>
              <td>{formatDate(w.expected_completion_date)}</td>
              <td>
                <StatusBadge kind="work_order" status={w.status} />
                {w.paid_date && <span className="mt-1 block text-xs text-green-700">Pagato il {formatDate(w.paid_date)}</span>}
              </td>
              <td className="text-right">
                <Money value={w.total} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  )
}

export function EstimateTable({ items, empty = 'Nessun preventivo.', showCustomer = true }: { items: EstimateListItem[]; empty?: string; showCustomer?: boolean }) {
  const navigate = useNavigate()
  if (!items.length) return <Empty>{empty}</Empty>
  return (
    <TableWrap>
      <table className="table-base">
        <thead>
          <tr>
            <th>Numero</th>
            {showCustomer && <th>Cliente</th>}
            <th>Veicolo</th>
            <th>Data</th>
            <th>Valido fino al</th>
            <th>Stato</th>
            <th className="text-right">Totale</th>
          </tr>
        </thead>
        <tbody>
          {items.map((e) => (
            <tr key={e.id} className="clickable" onClick={() => navigate(`/preventivi/${e.id}`)}>
              <td>
                <Link to={`/preventivi/${e.id}`} className="link" onClick={stop}>
                  {e.number}
                </Link>
              </td>
              {showCustomer && <td>{e.customer.display_name}</td>}
              <td>
                <span className="font-medium">{e.vehicle.plate}</span>
                <span className="block text-xs text-slate-500">{e.vehicle.description}</span>
              </td>
              <td>{formatDate(e.issue_date)}</td>
              <td>{formatDate(e.valid_until)}</td>
              <td>
                <StatusBadge kind="estimate" status={e.status} />
                {e.work_order_id && <span className="mt-1 block text-xs text-slate-500">Convertito in intervento</span>}
              </td>
              <td className="text-right">
                <Money value={e.total} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  )
}

export function AppointmentTable({
  items,
  empty = 'Nessun appuntamento.',
  showDate = true,
  onOpen,
}: {
  items: AppointmentOut[]
  empty?: string
  showDate?: boolean
  onOpen?: (a: AppointmentOut) => void
}) {
  const navigate = useNavigate()
  if (!items.length) return <Empty>{empty}</Empty>
  const open = (a: AppointmentOut) => (onOpen ? onOpen(a) : navigate(`/appuntamenti?data=${a.date}&id=${a.id}`))
  return (
    <TableWrap>
      <table className="table-base">
        <thead>
          <tr>
            {showDate && <th>Data</th>}
            <th>Orario</th>
            <th>Cliente</th>
            <th>Veicolo</th>
            <th>Lavoro richiesto</th>
            <th>Tecnico</th>
            <th>Stato</th>
          </tr>
        </thead>
        <tbody>
          {items.map((a) => (
            <tr key={a.id} className="clickable" onClick={() => open(a)}>
              {showDate && <td className="whitespace-nowrap">{formatDate(a.date)}</td>}
              <td className="whitespace-nowrap">
                {formatTime(a.start_time)}–{formatTime(a.end_time)}
              </td>
              <td>
                <Link to={`/clienti/${a.customer_id}`} className="link" onClick={stop}>
                  {a.customer.display_name}
                </Link>
              </td>
              <td>
                <Link to={`/veicoli/${a.vehicle_id}`} className="link" onClick={stop}>
                  {a.vehicle.plate}
                </Link>
                <span className="block text-xs text-slate-500">{a.vehicle.description}</span>
              </td>
              <td className="max-w-xs">{a.description || '—'}</td>
              <td>{a.technician || '—'}</td>
              <td>
                <StatusBadge kind="appointment" status={a.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  )
}

/** Avviso al cliente: stato, data di invio prevista o avvenuta ed eventuale motivo. */
function NoticeCell({ notice: n }: { notice: NoticeOut }) {
  const scheduled = n.send_date && (n.status === 'programmato' ? `Invio il ${formatDate(n.send_date)}` : n.status === 'da_reinviare' ? 'Scaduta senza intervento' : `Nuovo invio il ${formatDate(n.send_date)} se non interviene`)
  const channel = n.channel === 'whatsapp' ? 'WhatsApp' : 'email'
  const last = n.sent_at && (n.status === 'errore' ? `Ultimo tentativo: ${formatDateTime(n.sent_at)}` : `Ultimo avviso: ${channel}, ${formatDateTime(n.sent_at)}`)
  return (
    <>
      <StatusBadge kind="notice" status={n.status} />
      {[scheduled, n.reason, last, n.error].filter(Boolean).map((line, i) => (
        <span key={i} className="mt-0.5 block max-w-60 text-xs break-words whitespace-normal text-slate-500">
          {line}
        </span>
      ))}
    </>
  )
}

export function ReminderTable({
  items,
  empty = 'Nessun promemoria.',
  actions,
  showVehicle = true,
  showNotice = false,
}: {
  items: ReminderOut[]
  empty?: string
  actions?: (r: ReminderOut) => ReactNode
  showVehicle?: boolean
  showNotice?: boolean
}) {
  if (!items.length) return <Empty>{empty}</Empty>
  return (
    <TableWrap>
      <table className="table-base">
        <thead>
          <tr>
            <th>Manutenzione</th>
            {showVehicle && <th>Veicolo</th>}
            {showVehicle && <th>Cliente</th>}
            <th>Ultima</th>
            <th>Prossima</th>
            <th>Stato</th>
            {showNotice && <th>Avviso al cliente</th>}
            {actions && <th className="text-right">Azioni</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((r) => (
            <tr key={r.id}>
              <td className="font-medium">
                {r.maintenance_type}
                {r.notes && <span className="block text-xs font-normal text-slate-500">{r.notes}</span>}
              </td>
              {showVehicle && (
                <td>
                  <Link to={`/veicoli/${r.vehicle.id}`} className="link">
                    {r.vehicle.plate}
                  </Link>
                  <span className="block text-xs text-slate-500">{r.vehicle.description}</span>
                </td>
              )}
              {showVehicle && (
                <td>
                  <Link to={`/clienti/${r.customer.id}`} className="link">
                    {r.customer.display_name}
                  </Link>
                </td>
              )}
              <td className="whitespace-nowrap">
                {formatDate(r.last_date)}
                {r.last_mileage !== null && <span className="block text-xs text-slate-500">{formatKm(r.last_mileage)}</span>}
              </td>
              <td className="whitespace-nowrap">
                {formatDate(r.next_date)}
                {r.next_mileage !== null && <span className="block text-xs text-slate-500">{formatKm(r.next_mileage)}</span>}
              </td>
              <td>
                <StatusBadge kind="due" status={r.due_status} />
              </td>
              {showNotice && <td>{r.notice && <NoticeCell notice={r.notice} />}</td>}
              {actions && <td className="text-right whitespace-nowrap">{actions(r)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  )
}
