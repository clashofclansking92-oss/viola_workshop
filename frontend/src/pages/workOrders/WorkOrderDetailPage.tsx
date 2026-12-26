import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button } from '../../components/Button'
import { Card, Empty, ErrorBox, Loading, Money, PageHeader, TableWrap, TotalsBox } from '../../components/Common'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { ContactCustomerModal } from '../../components/ContactCustomerModal'
import { FormError, FormField, Input, Select, Textarea } from '../../components/Form'
import { StatusBadge } from '../../components/StatusBadge'
import { useData } from '../../hooks/useData'
import { useToast } from '../../hooks/useToast'
import { errorMessage } from '../../services/api'
import { categoriesService, settingsService } from '../../services/settings'
import { workOrdersService } from '../../services/workOrders'
import type { Category, NextReminderIn, OtherCostOut, PartOut, TaskOut, WorkOrderDetail, WorkOrderStatus } from '../../types'
import { normalizeDecimal } from '../../utils/decimal'
import { todayIso } from '../../utils/dates'
import { formatDate, formatDateTime, formatKm, formatNumber } from '../../utils/format'
import { intOrNull, numToStr, s, splitError, type FieldErrors } from '../../utils/forms'
import { WORK_ORDER_STATUS, options } from '../../utils/labels'
import { OtherCostModal, PartModal, TaskModal } from './LineModals'
import { PaymentModal } from './PaymentModal'

interface MainForm {
  status: WorkOrderStatus
  entry_date: string
  expected_completion_date: string
  completion_date: string
  paid_date: string
  mileage: string
  complaint: string
  diagnosis: string
  work_performed: string
  internal_notes: string
  vat_rate: string
}

function toForm(wo: WorkOrderDetail): MainForm {
  return {
    status: wo.status,
    entry_date: wo.entry_date,
    expected_completion_date: s(wo.expected_completion_date),
    completion_date: s(wo.completion_date),
    paid_date: s(wo.paid_date),
    mileage: numToStr(wo.mileage),
    complaint: s(wo.complaint),
    diagnosis: s(wo.diagnosis),
    work_performed: s(wo.work_performed),
    internal_notes: s(wo.internal_notes),
    vat_rate: s(wo.vat_rate),
  }
}

type Deleting =
  | { kind: 'task'; item: TaskOut }
  | { kind: 'part'; item: PartOut }
  | { kind: 'cost'; item: OtherCostOut }
  | { kind: 'order' }
  | null

export default function WorkOrderDetailPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const toast = useToast()
  const { data: wo, loading, error, reload, setData } = useData(() => workOrdersService.get(id), [id])
  const settings = useData(() => settingsService.get(), [])
  const cats = useData<Category[]>(() => categoriesService.list(), [])

  const [form, setForm] = useState<MainForm | null>(null)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [taskEdit, setTaskEdit] = useState<{ open: boolean; item: TaskOut | null }>({ open: false, item: null })
  const [partEdit, setPartEdit] = useState<{ open: boolean; item: PartOut | null }>({ open: false, item: null })
  const [costEdit, setCostEdit] = useState<{ open: boolean; item: OtherCostOut | null }>({ open: false, item: null })
  const [deleting, setDeleting] = useState<Deleting>(null)
  const [paying, setPaying] = useState<string | null>(null)
  const [contact, setContact] = useState(false)
  const [printing, setPrinting] = useState(false)

  useEffect(() => {
    if (wo) setForm(toForm(wo))
  }, [wo])

  if (loading && !wo) return <Loading />
  if (error) return <ErrorBox message={error} onRetry={reload} />
  if (!wo || !form) return null

  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(wo))
  const set = (k: keyof MainForm) => (e: { target: { value: string } }) => setForm((f) => (f ? { ...f, [k]: e.target.value } : f))

  const validate = (f: MainForm): boolean => {
    const errs: FieldErrors = {}
    if (!f.entry_date) errs.entry_date = 'Indica la data di ingresso.'
    if (f.vat_rate.trim() && !/^\d{1,2}([.,]\d{1,2})?$/.test(f.vat_rate.trim())) errs.vat_rate = 'Aliquota non valida.'
    setErrors(errs)
    return Object.keys(errs).length === 0
  }

  const update = async (f: MainForm, next_reminder: NextReminderIn | null) => {
    const updated = await workOrdersService.update(wo.id, {
      customer_id: wo.customer_id,
      vehicle_id: wo.vehicle_id,
      entry_date: f.entry_date,
      expected_completion_date: f.expected_completion_date || null,
      completion_date: f.completion_date || null,
      paid_date: f.paid_date || null,
      mileage: intOrNull(f.mileage),
      complaint: f.complaint.trim(),
      diagnosis: f.diagnosis.trim(),
      work_performed: f.work_performed.trim(),
      internal_notes: f.internal_notes.trim(),
      status: f.status,
      vat_rate: f.vat_rate.trim() ? normalizeDecimal(f.vat_rate) : null,
      next_reminder,
    })
    setData(updated)
  }

  const openPayment = (date: string) => {
    if (validate(form)) setPaying(date)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    // Pagamento inserito a mano: stessa finestra del pulsante, con il promemoria.
    if (form.paid_date && !wo.paid_date) return openPayment(form.paid_date)
    if (!validate(form)) return
    setSaving(true)
    setFormError(null)
    try {
      await update(form, null)
      toast.success('Intervento salvato.')
    } catch (err) {
      const r = splitError(err)
      setErrors(r.fields)
      setFormError(r.message)
    } finally {
      setSaving(false)
    }
  }

  const printPdf = async () => {
    setPrinting(true)
    try {
      await workOrdersService.openPdf(wo.id)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setPrinting(false)
    }
  }

  const lineSaved = (msg: string) => (updated: WorkOrderDetail) => {
    setData(updated)
    setTaskEdit({ open: false, item: null })
    setPartEdit({ open: false, item: null })
    setCostEdit({ open: false, item: null })
    toast.success(msg)
  }

  const t = wo.totals

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            Intervento {wo.number} <StatusBadge kind="work_order" status={wo.status} />
          </span>
        }
        subtitle={
          <>
            <Link to="/interventi" className="link">
              Interventi
            </Link>{' '}
            ·{' '}
            <Link to={`/clienti/${wo.customer_id}`} className="link">
              {wo.customer.display_name}
            </Link>{' '}
            ·{' '}
            <Link to={`/veicoli/${wo.vehicle_id}`} className="link">
              {wo.vehicle.plate}
            </Link>{' '}
            {wo.vehicle.description}
            {wo.estimate_id && (
              <>
                {' '}
                · da preventivo{' '}
                <Link to={`/preventivi/${wo.estimate_id}`} className="link">
                  {wo.estimate_number ?? `#${wo.estimate_id}`}
                </Link>
              </>
            )}
          </>
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => setContact(true)}>
              Contatta cliente
            </Button>
            <Button variant="secondary" onClick={printPdf} loading={printing}>
              Stampa PDF
            </Button>
            <Button variant="danger" onClick={() => setDeleting({ kind: 'order' })}>
              Elimina
            </Button>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Dati intervento" className="xl:col-span-2">
          <form onSubmit={submit} className="space-y-4" noValidate>
            <FormError message={formError} />
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField label="Stato" error={errors.status}>
                <Select value={form.status} onChange={set('status')}>
                  {options(WORK_ORDER_STATUS).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Data ingresso" required error={errors.entry_date}>
                <Input type="date" value={form.entry_date} onChange={set('entry_date')} invalid={!!errors.entry_date} />
              </FormField>
              <FormField label="Consegna prevista" error={errors.expected_completion_date}>
                <Input type="date" value={form.expected_completion_date} onChange={set('expected_completion_date')} />
              </FormField>
              <FormField label="Data completamento" error={errors.completion_date} hint="Impostata a oggi se lo stato diventa Completato/Consegnato.">
                <Input type="date" value={form.completion_date} onChange={set('completion_date')} />
              </FormField>
              <FormField label="Km" error={errors.mileage} hint={wo.vehicle.mileage !== null ? `Veicolo: ${formatKm(wo.vehicle.mileage)}` : undefined}>
                <Input inputMode="numeric" value={form.mileage} onChange={set('mileage')} invalid={!!errors.mileage} />
              </FormField>
              <FormField label="Aliquota IVA (%)" error={errors.vat_rate}>
                <Input inputMode="decimal" value={form.vat_rate} onChange={set('vat_rate')} invalid={!!errors.vat_rate} />
              </FormField>
            </div>
            <FormField label="Richiesta del cliente" error={errors.complaint}>
              <Textarea value={form.complaint} onChange={set('complaint')} />
            </FormField>
            <FormField label="Diagnosi" error={errors.diagnosis}>
              <Textarea value={form.diagnosis} onChange={set('diagnosis')} />
            </FormField>
            <FormField label="Lavori eseguiti" error={errors.work_performed}>
              <Textarea value={form.work_performed} onChange={set('work_performed')} />
            </FormField>
            <FormField label="Note interne" error={errors.internal_notes} hint="Non vengono stampate sul documento per il cliente.">
              <Textarea value={form.internal_notes} onChange={set('internal_notes')} />
            </FormField>
            <div className="flex flex-wrap items-center justify-end gap-3">
              {dirty && <span className="text-xs text-amber-700">Modifiche non salvate</span>}
              <Button variant="secondary" disabled={!dirty || saving} onClick={() => setForm(toForm(wo))}>
                Annulla modifiche
              </Button>
              <Button type="submit" loading={saving} disabled={!dirty}>
                Salva modifiche
              </Button>
            </div>
          </form>
        </Card>

        <div className="space-y-6">
          <Card title="Totali">
            <TotalsBox
              rows={[
                { label: 'Manodopera', value: t.labor },
                { label: 'Ricambi', value: t.parts },
                { label: 'Altri costi', value: t.other },
                { label: 'Imponibile', value: t.subtotal },
                { label: `IVA ${formatNumber(t.vat_rate)}%`, value: t.vat },
                { label: 'Totale', value: t.total, strong: true },
              ]}
            />
          </Card>
          <Card title="Pagamento">
            <div className="space-y-3">
              <FormField label="Data pagamento" error={errors.paid_date}>
                <Input type="date" value={form.paid_date} onChange={set('paid_date')} />
              </FormField>
              {wo.paid_date ? (
                <p className="text-sm text-green-700">Pagato il {formatDate(wo.paid_date)}</p>
              ) : (
                <Button variant="success" className="w-full" disabled={saving} onClick={() => openPayment(form.paid_date || todayIso())}>
                  Registra pagamento
                </Button>
              )}
              <p className="text-xs text-slate-500">La data di pagamento determina gli incassi nei report. Salva le modifiche dopo averla cambiata.</p>
            </div>
          </Card>
          <Card title="Prossima manutenzione">
            {wo.reminder ? (
              <div className="space-y-1 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{wo.reminder.maintenance_type}</span> <StatusBadge kind="reminder" status={wo.reminder.status} />
                </div>
                <p className="text-slate-600">
                  {formatDate(wo.reminder.next_date)}
                  {wo.reminder.next_mileage !== null && ` o ${formatKm(wo.reminder.next_mileage)}`}
                </p>
                <Link to="/promemoria" className="link">
                  Vai ai promemoria
                </Link>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Nessun promemoria: verrà proposto al momento del pagamento.</p>
            )}
          </Card>
          <p className="text-xs text-slate-400">Creato il {formatDateTime(wo.created_at)}</p>
        </div>
      </div>

      <div className="mt-6 space-y-6">
        <LineCard title="Lavorazioni" onAdd={() => setTaskEdit({ open: true, item: null })} addLabel="Aggiungi lavorazione" total={t.labor} totalLabel="Totale manodopera">
          {wo.tasks.length === 0 ? (
            <Empty>Nessuna lavorazione.</Empty>
          ) : (
            <table className="table-base">
              <thead>
                <tr>
                  <th>Descrizione</th>
                  <th>Categoria</th>
                  <th className="text-right">Ore stim.</th>
                  <th className="text-right">Ore eff.</th>
                  <th className="text-right">Tariffa</th>
                  <th>Stato</th>
                  <th className="text-right">Totale</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {wo.tasks.map((task) => (
                  <tr key={task.id}>
                    <td className="font-medium">
                      {task.description}
                      {task.notes && <span className="block text-xs font-normal text-slate-500">{task.notes}</span>}
                    </td>
                    <td>{task.category || '—'}</td>
                    <td className="text-right tabular-nums">{formatNumber(task.estimated_hours)}</td>
                    <td className="text-right tabular-nums">{formatNumber(task.actual_hours)}</td>
                    <td className="text-right">
                      <Money value={task.hourly_rate} />
                    </td>
                    <td>
                      <StatusBadge kind="task" status={task.status} />
                    </td>
                    <td className="text-right font-medium">
                      <Money value={task.labor_total} />
                    </td>
                    <RowActions onEdit={() => setTaskEdit({ open: true, item: task })} onDelete={() => setDeleting({ kind: 'task', item: task })} />
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </LineCard>

        <LineCard title="Ricambi" onAdd={() => setPartEdit({ open: true, item: null })} addLabel="Aggiungi ricambio" total={t.parts} totalLabel="Totale ricambi">
          {wo.parts.length === 0 ? (
            <Empty>Nessun ricambio.</Empty>
          ) : (
            <table className="table-base">
              <thead>
                <tr>
                  <th>Descrizione</th>
                  <th>Codice</th>
                  <th className="text-right">Quantità</th>
                  <th className="text-right">Prezzo unit.</th>
                  <th className="text-right">Totale</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {wo.parts.map((p) => (
                  <tr key={p.id}>
                    <td className="font-medium">{p.description}</td>
                    <td>{p.part_number || '—'}</td>
                    <td className="text-right tabular-nums">{formatNumber(p.quantity)}</td>
                    <td className="text-right">
                      <Money value={p.unit_price} />
                    </td>
                    <td className="text-right font-medium">
                      <Money value={p.total} />
                    </td>
                    <RowActions onEdit={() => setPartEdit({ open: true, item: p })} onDelete={() => setDeleting({ kind: 'part', item: p })} />
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </LineCard>

        <LineCard title="Altri costi" onAdd={() => setCostEdit({ open: true, item: null })} addLabel="Aggiungi costo" total={t.other} totalLabel="Totale altri costi">
          {wo.other_costs.length === 0 ? (
            <Empty>Nessun altro costo.</Empty>
          ) : (
            <table className="table-base">
              <thead>
                <tr>
                  <th>Descrizione</th>
                  <th className="text-right">Quantità</th>
                  <th className="text-right">Costo unit.</th>
                  <th className="text-right">Totale</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {wo.other_costs.map((c) => (
                  <tr key={c.id}>
                    <td className="font-medium">{c.description}</td>
                    <td className="text-right tabular-nums">{formatNumber(c.quantity)}</td>
                    <td className="text-right">
                      <Money value={c.unit_cost} />
                    </td>
                    <td className="text-right font-medium">
                      <Money value={c.total} />
                    </td>
                    <RowActions onEdit={() => setCostEdit({ open: true, item: c })} onDelete={() => setDeleting({ kind: 'cost', item: c })} />
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </LineCard>
      </div>

      <TaskModal
        open={taskEdit.open}
        task={taskEdit.item}
        categories={cats.data ?? []}
        defaultRate={settings.data?.default_hourly_rate ?? ''}
        onClose={() => setTaskEdit({ open: false, item: null })}
        save={(data) => (taskEdit.item ? workOrdersService.updateTask(wo.id, taskEdit.item.id, data) : workOrdersService.addTask(wo.id, data))}
        onSaved={lineSaved('Lavorazione salvata.')}
      />
      <PartModal
        open={partEdit.open}
        part={partEdit.item}
        onClose={() => setPartEdit({ open: false, item: null })}
        save={(data) => (partEdit.item ? workOrdersService.updatePart(wo.id, partEdit.item.id, data) : workOrdersService.addPart(wo.id, data))}
        onSaved={lineSaved('Ricambio salvato.')}
      />
      <OtherCostModal
        open={costEdit.open}
        cost={costEdit.item}
        onClose={() => setCostEdit({ open: false, item: null })}
        save={(data) => (costEdit.item ? workOrdersService.updateOtherCost(wo.id, costEdit.item.id, data) : workOrdersService.addOtherCost(wo.id, data))}
        onSaved={lineSaved('Costo salvato.')}
      />
      {paying !== null && (
        <PaymentModal
          workOrder={wo}
          initialDate={paying}
          currentKm={intOrNull(form.mileage) ?? wo.vehicle.mileage}
          onClose={() => setPaying(null)}
          save={async (paid_date, reminder) => {
            await update({ ...form, paid_date }, reminder)
            setPaying(null)
            toast.success('Pagamento registrato.')
          }}
        />
      )}
      {contact && <ContactCustomerModal open kind="work_order" id={wo.id} onClose={() => setContact(false)} />}
      <ConfirmDialog
        open={!!deleting}
        title={deleting?.kind === 'order' ? 'Elimina intervento' : 'Elimina riga'}
        message={
          deleting?.kind === 'order' ? (
            <>
              Eliminare definitivamente l'intervento <strong>{wo.number}</strong> con tutte le sue righe?
            </>
          ) : (
            <>
              Eliminare la riga <strong>{deleting && 'item' in deleting ? deleting.item.description : ''}</strong>?
            </>
          )
        }
        confirmLabel="Elimina"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return
          if (deleting.kind === 'order') {
            await workOrdersService.remove(wo.id)
            toast.success('Intervento eliminato.')
            navigate('/interventi')
            return
          }
          const updated =
            deleting.kind === 'task'
              ? await workOrdersService.removeTask(wo.id, deleting.item.id)
              : deleting.kind === 'part'
                ? await workOrdersService.removePart(wo.id, deleting.item.id)
                : await workOrdersService.removeOtherCost(wo.id, deleting.item.id)
          if (updated) setData(updated)
          else reload()
          toast.success('Riga eliminata.')
        }}
      />
    </>
  )
}

function LineCard({ title, onAdd, addLabel, total, totalLabel, children }: { title: string; onAdd: () => void; addLabel: string; total: string; totalLabel: string; children: ReactNode }) {
  return (
    <Card
      title={title}
      padded={false}
      actions={
        <Button size="sm" onClick={onAdd}>
          {addLabel}
        </Button>
      }
    >
      <TableWrap>{children}</TableWrap>
      <div className="flex justify-end gap-4 border-t border-slate-100 px-4 py-2.5 text-sm">
        <span className="text-slate-500">{totalLabel}</span>
        <Money value={total} className="font-semibold text-slate-900" />
      </div>
    </Card>
  )
}

function RowActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <td className="text-right whitespace-nowrap">
      <Button size="sm" variant="ghost" onClick={onEdit}>
        Modifica
      </Button>
      <Button size="sm" variant="ghost" className="text-red-600" onClick={onDelete}>
        Elimina
      </Button>
    </td>
  )
}
