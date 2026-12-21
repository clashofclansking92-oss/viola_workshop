import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/Button'
import { Card, ErrorBox, Loading, Money, PageHeader, TableWrap, TotalsBox } from '../../components/Common'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { ContactCustomerModal } from '../../components/ContactCustomerModal'
import { CustomerSelect } from '../../components/CustomerSelect'
import { FormError, FormField, Input, Select, Textarea } from '../../components/Form'
import { StatusBadge } from '../../components/StatusBadge'
import { VehicleSelect } from '../../components/VehicleSelect'
import { useData } from '../../hooks/useData'
import { useToast } from '../../hooks/useToast'
import { errorMessage } from '../../services/api'
import { estimatesService } from '../../services/estimates'
import { categoriesService, settingsService } from '../../services/settings'
import { vehiclesService } from '../../services/vehicles'
import type { EstimateDetail, EstimateIn, EstimateItemType, EstimateStatus } from '../../types'
import { multiply, normalizeDecimal, sum, toCents } from '../../utils/decimal'
import { todayIso } from '../../utils/dates'
import { formatDateTime, formatNumber } from '../../utils/format'
import { s, splitError, type FieldErrors } from '../../utils/forms'
import { ESTIMATE_STATUS, ITEM_TYPE, options } from '../../utils/labels'

interface ItemRow {
  key: number
  item_type: EstimateItemType
  description: string
  part_number: string
  category: string
  quantity: string
  unit_price: string
}

interface FormState {
  customer_id: number | null
  vehicle_id: number | null
  issue_date: string
  valid_until: string
  description: string
  notes: string
  status: EstimateStatus
  vat_rate: string
  items: ItemRow[]
}

let rowKey = 1

function fromDetail(e: EstimateDetail): FormState {
  return {
    customer_id: e.customer_id,
    vehicle_id: e.vehicle_id,
    issue_date: e.issue_date,
    valid_until: s(e.valid_until),
    description: s(e.description),
    notes: s(e.notes),
    status: e.status,
    vat_rate: s(e.vat_rate),
    items: e.items.map((i) => ({
      key: rowKey++,
      item_type: i.item_type,
      description: i.description,
      part_number: s(i.part_number),
      category: s(i.category),
      quantity: i.quantity,
      unit_price: i.unit_price,
    })),
  }
}

function blank(): FormState {
  return {
    customer_id: null,
    vehicle_id: null,
    issue_date: todayIso(),
    valid_until: '',
    description: '',
    notes: '',
    status: 'bozza',
    vat_rate: '',
    items: [],
  }
}

const decOk = (v: string) => /^\d+([.,]\d{1,2})?$/.test(v.trim()) && toCents(v) !== null

export default function EstimateEditorPage() {
  const { id: idParam } = useParams()
  const id = idParam ? Number(idParam) : null
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const settings = useData(() => settingsService.get(), [])
  const cats = useData(() => categoriesService.list(), [])
  const est = useData<EstimateDetail | null>(() => (id ? estimatesService.get(id) : Promise.resolve(null)), [id])
  const [form, setForm] = useState<FormState>(blank)
  const [saved, setSaved] = useState<string>(JSON.stringify(blank()))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<'convert' | 'delete' | null>(null)
  const [contact, setContact] = useState(false)
  const [printing, setPrinting] = useState(false)

  useEffect(() => {
    if (est.data) {
      const f = fromDetail(est.data)
      setForm(f)
      setSaved(JSON.stringify({ ...f, items: f.items.map(({ key: _k, ...r }) => r) }))
    }
  }, [est.data])

  // Precompilazione da ?vehicle_id=
  useEffect(() => {
    if (id) return
    const vid = params.get('vehicle_id')
    if (!vid) return
    vehiclesService
      .get(Number(vid))
      .then((v) => setForm((f) => ({ ...f, customer_id: v.customer_id, vehicle_id: v.id })))
      .catch(() => undefined)
  }, [id, params])

  const lineTotals = useMemo(() => form.items.map((i) => multiply(i.quantity || '0', i.unit_price || '0')), [form.items])
  const previewSubtotal = sum(lineTotals)
  const current = JSON.stringify({ ...form, items: form.items.map(({ key: _k, ...r }) => r) })
  const dirty = id ? current !== saved : true

  if (id && est.loading && !est.data) return <Loading />
  if (id && est.error) return <ErrorBox message={est.error} onRetry={est.reload} />

  const e = est.data
  const locked = !!e?.work_order_id
  const defaultRate = settings.data?.default_hourly_rate ?? ''

  const set = (k: keyof FormState) => (ev: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: ev.target.value }))

  const setItem = (key: number, patch: Partial<ItemRow>) =>
    setForm((f) => ({ ...f, items: f.items.map((i) => (i.key === key ? { ...i, ...patch } : i)) }))

  const addItem = (type: EstimateItemType) =>
    setForm((f) => ({
      ...f,
      items: [
        ...f.items,
        { key: rowKey++, item_type: type, description: '', part_number: '', category: '', quantity: '1', unit_price: type === 'manodopera' ? defaultRate : '' },
      ],
    }))

  const removeItem = (key: number) => setForm((f) => ({ ...f, items: f.items.filter((i) => i.key !== key) }))

  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    const errs: FieldErrors = {}
    if (!form.customer_id) errs.customer_id = 'Seleziona il cliente.'
    if (!form.vehicle_id) errs.vehicle_id = 'Seleziona il veicolo.'
    if (!form.issue_date) errs.issue_date = 'Indica la data.'
    if (form.vat_rate.trim() && !/^\d{1,2}([.,]\d{1,2})?$/.test(form.vat_rate.trim())) errs.vat_rate = 'Aliquota non valida.'
    form.items.forEach((i, idx) => {
      if (!i.description.trim()) errs[`items.${idx}.description`] = 'Descrizione obbligatoria.'
      if (!decOk(i.quantity)) errs[`items.${idx}.quantity`] = 'Valore non valido.'
      if (!decOk(i.unit_price)) errs[`items.${idx}.unit_price`] = 'Importo non valido.'
    })
    setErrors(errs)
    if (Object.keys(errs).length) {
      setFormError('Controlla i campi evidenziati.')
      return
    }
    const data: EstimateIn = {
      customer_id: form.customer_id!,
      vehicle_id: form.vehicle_id!,
      issue_date: form.issue_date,
      valid_until: form.valid_until || null,
      description: form.description.trim(),
      notes: form.notes.trim(),
      status: form.status,
      vat_rate: form.vat_rate.trim() ? normalizeDecimal(form.vat_rate) : null,
      items: form.items.map((i) => ({
        item_type: i.item_type,
        description: i.description.trim(),
        part_number: i.part_number.trim(),
        category: i.category,
        quantity: normalizeDecimal(i.quantity),
        unit_price: normalizeDecimal(i.unit_price),
      })),
    }
    setBusy(true)
    setFormError(null)
    try {
      if (id) {
        const updated = await estimatesService.update(id, data)
        est.setData(updated)
        toast.success('Preventivo salvato.')
      } else {
        const created = await estimatesService.create(data)
        toast.success(`Preventivo ${created.number} creato.`)
        navigate(`/preventivi/${created.id}`, { replace: true })
      }
    } catch (err) {
      const r = splitError(err)
      setErrors(r.fields)
      setFormError(r.message)
    } finally {
      setBusy(false)
    }
  }

  const printPdf = async () => {
    if (!id) return
    setPrinting(true)
    try {
      await estimatesService.openPdf(id)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setPrinting(false)
    }
  }

  const canConvert = !!e && e.status === 'approvato' && !e.work_order_id
  const catNames = (cats.data ?? []).map((c) => c.name)

  return (
    <>
      <PageHeader
        title={
          e ? (
            <span className="flex flex-wrap items-center gap-3">
              Preventivo {e.number} <StatusBadge kind="estimate" status={e.status} />
            </span>
          ) : (
            'Nuovo preventivo'
          )
        }
        subtitle={
          <>
            <Link to="/preventivi" className="link">
              Preventivi
            </Link>
            {e && (
              <>
                {' '}
                ·{' '}
                <Link to={`/clienti/${e.customer_id}`} className="link">
                  {e.customer.display_name}
                </Link>{' '}
                ·{' '}
                <Link to={`/veicoli/${e.vehicle_id}`} className="link">
                  {e.vehicle.plate}
                </Link>
              </>
            )}
          </>
        }
        actions={
          e && (
            <>
              <Button variant="secondary" onClick={() => setContact(true)}>
                Contatta cliente
              </Button>
              <Button variant="secondary" onClick={printPdf} loading={printing}>
                Stampa PDF
              </Button>
              <Button
                variant="success"
                disabled={!canConvert || dirty}
                title={!canConvert ? 'Disponibile solo per preventivi approvati e non ancora convertiti' : dirty ? 'Salva prima le modifiche' : undefined}
                onClick={() => setConfirm('convert')}
              >
                Converti in intervento
              </Button>
              {!locked && (
                <Button variant="danger" onClick={() => setConfirm('delete')}>
                  Elimina
                </Button>
              )}
            </>
          )
        }
      />

      {e?.work_order_id && (
        <div className="mb-6 rounded-md border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800">
          Preventivo convertito nell'intervento{' '}
          <Link to={`/interventi/${e.work_order_id}`} className="font-semibold underline">
            {e.work_order_number ?? `#${e.work_order_id}`}
          </Link>
          . Non è più modificabile.
        </div>
      )}

      <form onSubmit={submit} noValidate>
        <fieldset disabled={locked} className="space-y-6">
          <FormError message={formError} />
          <div className="grid gap-6 xl:grid-cols-3">
            <Card title="Dati preventivo" className="xl:col-span-2">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Cliente" required error={errors.customer_id}>
                  <CustomerSelect
                    value={form.customer_id}
                    disabled={locked}
                    onChange={(cid) => setForm((f) => ({ ...f, customer_id: cid, vehicle_id: cid === f.customer_id ? f.vehicle_id : null }))}
                    invalid={!!errors.customer_id}
                  />
                </FormField>
                <FormField label="Veicolo" required error={errors.vehicle_id}>
                  <VehicleSelect customerId={form.customer_id} value={form.vehicle_id} onChange={(vid) => setForm((f) => ({ ...f, vehicle_id: vid }))} invalid={!!errors.vehicle_id} />
                </FormField>
                <FormField label="Data" required error={errors.issue_date}>
                  <Input type="date" value={form.issue_date} onChange={set('issue_date')} invalid={!!errors.issue_date} />
                </FormField>
                <FormField label="Valido fino al" error={errors.valid_until}>
                  <Input type="date" value={form.valid_until} onChange={set('valid_until')} />
                </FormField>
                <FormField label="Stato" error={errors.status}>
                  <Select value={form.status} onChange={set('status')}>
                    {options(ESTIMATE_STATUS).map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField label="Aliquota IVA (%)" error={errors.vat_rate} hint={!id ? `Vuota = aliquota predefinita (${formatNumber(settings.data?.vat_rate)}%)` : undefined}>
                  <Input inputMode="decimal" value={form.vat_rate} onChange={set('vat_rate')} invalid={!!errors.vat_rate} />
                </FormField>
                <FormField label="Descrizione del lavoro" error={errors.description} className="sm:col-span-2">
                  <Textarea value={form.description} onChange={set('description')} />
                </FormField>
                <FormField label="Note" error={errors.notes} className="sm:col-span-2">
                  <Textarea rows={2} value={form.notes} onChange={set('notes')} />
                </FormField>
              </div>
            </Card>
            <Card title="Totali">
              {e ? (
                <TotalsBox
                  rows={[
                    { label: 'Manodopera', value: e.totals.labor },
                    { label: 'Ricambi', value: e.totals.parts },
                    { label: 'Altri costi', value: e.totals.other },
                    { label: 'Imponibile', value: e.totals.subtotal },
                    { label: `IVA ${formatNumber(e.totals.vat_rate)}%`, value: e.totals.vat },
                    { label: 'Totale', value: e.totals.total, strong: true },
                  ]}
                />
              ) : (
                <p className="text-sm text-slate-500">I totali con IVA vengono calcolati al salvataggio.</p>
              )}
              {dirty && (
                <p className="mt-4 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Anteprima imponibile non salvato: <Money value={previewSubtotal} className="font-semibold" />
                </p>
              )}
              {e && <p className="mt-4 text-xs text-slate-400">Creato il {formatDateTime(e.created_at)}</p>}
            </Card>
          </div>

          <Card
            title="Voci del preventivo"
            padded={false}
            actions={
              !locked && (
                <>
                  <Button size="sm" variant="secondary" onClick={() => addItem('manodopera')}>
                    + Manodopera
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => addItem('ricambio')}>
                    + Ricambio
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => addItem('altro')}>
                    + Altro
                  </Button>
                </>
              )
            }
          >
            {form.items.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">Nessuna voce. Aggiungi manodopera, ricambi o altri costi.</p>
            ) : (
              <TableWrap>
                <table className="table-base">
                  <thead>
                    <tr>
                      <th className="w-36">Tipo</th>
                      <th>Descrizione</th>
                      <th className="w-40">Codice / Categoria</th>
                      <th className="w-24 text-right">Q.tà / Ore</th>
                      <th className="w-32 text-right">Prezzo unit. (€)</th>
                      <th className="w-28 text-right">Totale</th>
                      <th className="w-10"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {form.items.map((i, idx) => (
                      <tr key={i.key}>
                        <td>
                          <Select value={i.item_type} onChange={(ev) => setItem(i.key, { item_type: ev.target.value as EstimateItemType })} aria-label="Tipo voce">
                            {(Object.keys(ITEM_TYPE) as EstimateItemType[]).map((t) => (
                              <option key={t} value={t}>
                                {ITEM_TYPE[t]}
                              </option>
                            ))}
                          </Select>
                        </td>
                        <td>
                          <Input
                            value={i.description}
                            onChange={(ev) => setItem(i.key, { description: ev.target.value })}
                            invalid={!!errors[`items.${idx}.description`]}
                            title={errors[`items.${idx}.description`]}
                            aria-label="Descrizione"
                            maxLength={255}
                          />
                          {errors[`items.${idx}.description`] && <span className="text-xs text-red-600">{errors[`items.${idx}.description`]}</span>}
                        </td>
                        <td>
                          {i.item_type === 'manodopera' ? (
                            <Select value={i.category} onChange={(ev) => setItem(i.key, { category: ev.target.value })} aria-label="Categoria">
                              <option value="">—</option>
                              {catNames.map((n) => (
                                <option key={n} value={n}>
                                  {n}
                                </option>
                              ))}
                              {i.category && !catNames.includes(i.category) && <option value={i.category}>{i.category}</option>}
                            </Select>
                          ) : i.item_type === 'ricambio' ? (
                            <Input value={i.part_number} onChange={(ev) => setItem(i.key, { part_number: ev.target.value })} placeholder="Codice" aria-label="Codice ricambio" maxLength={100} />
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td>
                          <Input
                            inputMode="decimal"
                            className="text-right"
                            value={i.quantity}
                            onChange={(ev) => setItem(i.key, { quantity: ev.target.value })}
                            invalid={!!errors[`items.${idx}.quantity`]}
                            title={errors[`items.${idx}.quantity`]}
                            aria-label={i.item_type === 'manodopera' ? 'Ore' : 'Quantità'}
                          />
                        </td>
                        <td>
                          <Input
                            inputMode="decimal"
                            className="text-right"
                            value={i.unit_price}
                            onChange={(ev) => setItem(i.key, { unit_price: ev.target.value })}
                            invalid={!!errors[`items.${idx}.unit_price`]}
                            title={errors[`items.${idx}.unit_price`]}
                            aria-label={i.item_type === 'manodopera' ? 'Tariffa oraria' : 'Prezzo unitario'}
                          />
                        </td>
                        <td className="text-right font-medium">
                          <Money value={lineTotals[idx]} />
                        </td>
                        <td className="text-right">
                          {!locked && (
                            <button type="button" onClick={() => removeItem(i.key)} className="rounded px-2 py-1 text-lg leading-none text-red-600 hover:bg-red-50" aria-label="Rimuovi voce">
                              ×
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            )}
          </Card>

          {!locked && (
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => (e ? setForm(fromDetail(e)) : navigate('/preventivi'))} disabled={busy}>
                {e ? 'Annulla modifiche' : 'Annulla'}
              </Button>
              <Button type="submit" loading={busy} disabled={!dirty}>
                {e ? 'Salva preventivo' : 'Crea preventivo'}
              </Button>
            </div>
          )}
        </fieldset>
      </form>

      {e && contact && <ContactCustomerModal open kind="estimate" id={e.id} onClose={() => setContact(false)} />}
      <ConfirmDialog
        open={confirm === 'convert'}
        title="Converti in intervento"
        message="Verrà creato un nuovo intervento con tutte le voci di questo preventivo. Il preventivo non sarà più modificabile. Continuare?"
        confirmLabel="Converti"
        danger={false}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (!e) return
          const wo = await estimatesService.convert(e.id)
          toast.success(`Intervento ${wo.number} creato dal preventivo.`)
          navigate(`/interventi/${wo.id}`)
        }}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        title="Elimina preventivo"
        message={`Eliminare definitivamente il preventivo ${e?.number ?? ''}?`}
        confirmLabel="Elimina"
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (!e) return
          await estimatesService.remove(e.id)
          toast.success('Preventivo eliminato.')
          navigate('/preventivi')
        }}
      />
    </>
  )
}
