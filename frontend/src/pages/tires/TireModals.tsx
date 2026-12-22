import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import { Checkbox, FormError, FormField, Input, Select, Textarea } from '../../components/Form'
import { Modal } from '../../components/Modal'
import { StatusBadge } from '../../components/StatusBadge'
import { VehicleSelect } from '../../components/VehicleSelect'
import { tiresService } from '../../services/tires'
import type { TireRemovedAction, TireSeason, TireSetData, TireSetIn, TireSetOut, TireStatus } from '../../types'
import { todayIso } from '../../utils/dates'
import { formatDate } from '../../utils/format'
import { intOrNull, numToStr, s, splitError, type FieldErrors } from '../../utils/forms'
import { TIRE_REMOVED_ACTION, TIRE_SEASON, TIRE_STATUS } from '../../utils/labels'

/** Descrizione breve di un treno: "Michelin Primacy 4 · 205/55 R16 91V". */
export function tireLabel(t: { brand: string; model: string; code: string }): string {
  return `${[t.brand, t.model].filter(Boolean).join(' ')} · ${t.code}`
}

/** Icona sole / fiocco di neve. */
export function SeasonIcon({ season, className = 'h-4 w-4' }: { season: TireSeason; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className={className} aria-hidden="true">
      {season === 'invernali' ? (
        <path d="M12 2v20M4.9 4.9l14.2 14.2M2 12h20M4.9 19.1L19.1 4.9M9 3l3 3 3-3M9 21l3-3 3 3M3 9l3 3-3 3M21 9l-3 3 3 3" />
      ) : (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      )}
    </svg>
  )
}

/** Stagione proposta per un nuovo treno: opposta a quella montata, altrimenti in base al mese. */
function suggestedSeason(mounted?: TireSeason): TireSeason {
  if (mounted) return mounted === 'estive' ? 'invernali' : 'estive'
  const month = new Date().getMonth() + 1
  return month >= 10 || month <= 3 ? 'invernali' : 'estive'
}

// --- Campi descrittivi comuni ---------------------------------------------------------

interface SetFields {
  season: TireSeason
  brand: string
  model: string
  code: string
  dot: string
  quantity: string
  with_rims: boolean
  tread_depth_mm: string
  notes: string
}

const blankFields = (season: TireSeason): SetFields => ({
  season,
  brand: '',
  model: '',
  code: '',
  dot: '',
  quantity: '4',
  with_rims: false,
  tread_depth_mm: '',
  notes: '',
})

function fieldsFrom(t: TireSetOut): SetFields {
  return {
    season: t.season,
    brand: t.brand,
    model: s(t.model),
    code: t.code,
    dot: s(t.dot),
    quantity: numToStr(t.quantity),
    with_rims: t.with_rims,
    tread_depth_mm: s(t.tread_depth_mm),
    notes: s(t.notes),
  }
}

function validateFields(f: SetFields, prefix = ''): FieldErrors {
  const errs: FieldErrors = {}
  if (!f.brand.trim()) errs[`${prefix}brand`] = 'Indica la marca.'
  if (!f.code.trim()) errs[`${prefix}code`] = 'Indica il codice (misura) del pneumatico.'
  const q = intOrNull(f.quantity)
  if (q === null || q < 1 || q > 10) errs[`${prefix}quantity`] = 'Da 1 a 10.'
  return errs
}

function toData(f: SetFields): TireSetData {
  const tread = f.tread_depth_mm.trim().replace(',', '.')
  return {
    season: f.season,
    brand: f.brand.trim(),
    model: f.model.trim(),
    code: f.code.trim(),
    dot: f.dot.trim(),
    quantity: intOrNull(f.quantity) ?? 4,
    with_rims: f.with_rims,
    tread_depth_mm: tread === '' ? null : tread,
    notes: f.notes.trim(),
  }
}

function TireSetFieldset({ value, onChange, errors, prefix = '' }: { value: SetFields; onChange: (v: SetFields) => void; errors: FieldErrors; prefix?: string }) {
  const set = (k: keyof SetFields) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value })
  const err = (k: string) => errors[`${prefix}${k}`]
  return (
    <div className="space-y-4">
      <FormField label="Stagione" required>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Stagione">
          {(Object.keys(TIRE_SEASON) as TireSeason[]).map((season) => (
            <button
              key={season}
              type="button"
              role="radio"
              aria-checked={value.season === season}
              onClick={() => onChange({ ...value, season })}
              className={`min-h-11 rounded-md border px-3 text-sm font-medium ${
                value.season === season
                  ? season === 'invernali'
                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                    : 'border-amber-500 bg-amber-50 text-amber-900'
                  : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <SeasonIcon season={season} />
                {TIRE_SEASON[season].label}
              </span>
            </button>
          ))}
        </div>
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Marca" required error={err('brand')}>
          <Input value={value.brand} onChange={set('brand')} maxLength={60} placeholder="es. Michelin…" invalid={!!err('brand')} autoComplete="off" />
        </FormField>
        <FormField label="Modello" error={err('model')}>
          <Input value={value.model} onChange={set('model')} maxLength={80} placeholder="es. Alpin 6…" autoComplete="off" />
        </FormField>
        <FormField label="Codice (misura)" required error={err('code')} hint="Come riportato sul fianco, es. 205/55 R16 91H.">
          <Input value={value.code} onChange={set('code')} maxLength={40} placeholder="205/55 R16 91H" invalid={!!err('code')} autoComplete="off" spellCheck={false} className="font-mono uppercase" />
        </FormField>
        <FormField label="DOT / anno di produzione" error={err('dot')}>
          <Input value={value.dot} onChange={set('dot')} maxLength={20} placeholder="es. 3523…" autoComplete="off" spellCheck={false} />
        </FormField>
        <FormField label="Quantità" required error={err('quantity')}>
          <Input inputMode="numeric" value={value.quantity} onChange={set('quantity')} invalid={!!err('quantity')} />
        </FormField>
        <FormField label="Battistrada (mm)" error={err('tread_depth_mm')}>
          <Input inputMode="decimal" value={value.tread_depth_mm} onChange={set('tread_depth_mm')} placeholder="es. 6,5…" />
        </FormField>
      </div>
      <Checkbox label="Con cerchi" checked={value.with_rims} onChange={(e) => onChange({ ...value, with_rims: e.target.checked })} />
      <FormField label="Note" error={err('notes')}>
        <Textarea value={value.notes} onChange={set('notes')} rows={2} />
      </FormField>
    </div>
  )
}

// --- Registra / modifica un treno di gomme ----------------------------------------------

interface SetFormProps {
  open: boolean
  tireSet?: TireSetOut | null
  vehicleId?: number | null
  onClose: () => void
  onSaved: (t: TireSetOut) => void
}

export function TireSetFormModal({ open, tireSet, vehicleId = null, onClose, onSaved }: SetFormProps) {
  const [vehicle, setVehicle] = useState<number | null>(vehicleId)
  const [fields, setFields] = useState<SetFields>(blankFields(suggestedSeason()))
  const [status, setStatus] = useState<TireStatus>('in_deposito')
  const [location, setLocation] = useState('')
  const [storedSince, setStoredSince] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setErrors({})
    setFormError(null)
    if (tireSet) {
      setVehicle(tireSet.vehicle_id)
      setFields(fieldsFrom(tireSet))
      setStatus(tireSet.status)
      setLocation(s(tireSet.storage_location))
      setStoredSince(s(tireSet.stored_since))
    } else {
      setVehicle(vehicleId)
      setFields(blankFields(suggestedSeason()))
      setStatus('in_deposito')
      setLocation('')
      setStoredSince(todayIso())
    }
  }, [open, tireSet, vehicleId])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs = validateFields(fields)
    if (!vehicle) errs.vehicle_id = 'Seleziona il veicolo.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    const data: TireSetIn = {
      ...toData(fields),
      vehicle_id: vehicle!,
      status,
      storage_location: status === 'in_deposito' ? location.trim() : '',
      stored_since: status === 'in_deposito' ? storedSince || null : null,
    }
    setBusy(true)
    setFormError(null)
    try {
      onSaved(tireSet ? await tiresService.updateSet(tireSet.id, data) : await tiresService.createSet(data))
    } catch (err) {
      const r = splitError(err)
      setErrors(r.fields)
      setFormError(r.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tireSet ? 'Modifica gomme' : 'Registra gomme'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annulla
          </Button>
          <Button type="submit" form="tire-set-form" loading={busy}>
            Salva
          </Button>
        </>
      }
    >
      <form id="tire-set-form" onSubmit={submit} className="space-y-4" noValidate>
        <FormError message={formError} />
        {!tireSet && (
          <p className="rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-600">
            Usa questa funzione per registrare gomme già montate o portate in deposito. Per sostituire le gomme di un veicolo usa <strong>Cambio gomme</strong>.
          </p>
        )}
        <FormField label="Veicolo" required error={errors.vehicle_id}>
          <VehicleSelect value={vehicle} onChange={(id) => setVehicle(id)} invalid={!!errors.vehicle_id} disabled={!!tireSet} />
        </FormField>
        <TireSetFieldset value={fields} onChange={setFields} errors={errors} />
        <fieldset className="grid gap-4 rounded-lg border border-slate-200 p-4 sm:grid-cols-3">
          <legend className="px-1 text-xs font-semibold text-slate-500 uppercase">Dove si trovano</legend>
          <FormField label="Stato" error={errors.status}>
            <Select value={status} onChange={(e) => setStatus(e.target.value as TireStatus)}>
              {(Object.keys(TIRE_STATUS) as TireStatus[]).map((k) => (
                <option key={k} value={k}>
                  {TIRE_STATUS[k].label}
                </option>
              ))}
            </Select>
          </FormField>
          {status === 'in_deposito' && (
            <>
              <FormField label="Posizione in deposito" error={errors.storage_location}>
                <Input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={60} placeholder="es. Scaffale A3…" autoComplete="off" />
              </FormField>
              <FormField label="In deposito dal" error={errors.stored_since}>
                <Input type="date" value={storedSince} onChange={(e) => setStoredSince(e.target.value)} />
              </FormField>
            </>
          )}
        </fieldset>
      </form>
    </Modal>
  )
}

// --- Cambio gomme ---------------------------------------------------------------------

const NEW = 'nuovo'

interface ChangeProps {
  open: boolean
  vehicleId?: number | null
  onClose: () => void
  onDone: () => void
}

export function TireChangeModal({ open, vehicleId = null, onClose, onDone }: ChangeProps) {
  const [vehicle, setVehicle] = useState<number | null>(vehicleId)
  const [sets, setSets] = useState<TireSetOut[] | null>(null)
  const [choice, setChoice] = useState<string>(NEW)
  const [fields, setFields] = useState<SetFields>(blankFields(suggestedSeason()))
  const [action, setAction] = useState<TireRemovedAction>('in_deposito')
  const [location, setLocation] = useState('')
  const [date, setDate] = useState(todayIso())
  const [mileage, setMileage] = useState('')
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setVehicle(vehicleId)
    setErrors({})
    setFormError(null)
    setAction('in_deposito')
    setLocation('')
    setDate(todayIso())
    setMileage('')
    setNotes('')
  }, [open, vehicleId])

  // Carica i treni del veicolo scelto e propone quello in deposito da rimontare.
  useEffect(() => {
    if (!open || !vehicle) {
      setSets(null)
      return
    }
    let active = true
    setSets(null)
    tiresService.listSets({ vehicle_id: vehicle }).then((list) => {
      if (!active) return
      setSets(list)
      const mounted = list.find((t) => t.status === 'montato')
      const season = suggestedSeason(mounted?.season)
      const stored = list.find((t) => t.status === 'in_deposito' && t.season === season)
      setChoice(stored ? String(stored.id) : NEW)
      setFields(blankFields(season))
    })
    return () => {
      active = false
    }
  }, [open, vehicle])

  const mounted = sets?.find((t) => t.status === 'montato')
  const mountable = sets?.filter((t) => t.status === 'in_deposito' || t.status === 'riconsegnato') ?? []

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    let errs: FieldErrors = {}
    if (!vehicle) errs.vehicle_id = 'Seleziona il veicolo.'
    if (!date) errs.change_date = 'Indica la data.'
    if (choice === NEW) errs = { ...errs, ...validateFields(fields, 'new_set.') }
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    setFormError(null)
    try {
      await tiresService.change({
        vehicle_id: vehicle!,
        change_date: date,
        mileage: intOrNull(mileage),
        mounted_set_id: choice === NEW ? null : Number(choice),
        new_set: choice === NEW ? toData(fields) : null,
        removed_action: mounted ? action : null,
        storage_location: mounted && action === 'in_deposito' ? location.trim() : '',
        notes: notes.trim(),
      })
      onDone()
    } catch (err) {
      const r = splitError(err)
      setErrors(r.fields)
      setFormError(r.message)
    } finally {
      setBusy(false)
    }
  }

  const option = (value: string, title: string, detail?: string) => (
    <label key={value} className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border p-3 ${choice === value ? 'border-blue-600 bg-blue-50/60' : 'border-slate-200 hover:bg-slate-50'}`}>
      <input type="radio" name="mount" value={value} checked={choice === value} onChange={() => setChoice(value)} className="mt-0.5 h-4 w-4" />
      <span className="min-w-0 text-sm">
        <span className="block font-medium text-slate-800">{title}</span>
        {detail && <span className="block text-xs text-slate-500">{detail}</span>}
      </span>
    </label>
  )

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cambio gomme"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annulla
          </Button>
          <Button type="submit" form="tire-change-form" loading={busy} disabled={!vehicle || !sets}>
            Registra cambio
          </Button>
        </>
      }
    >
      <form id="tire-change-form" onSubmit={submit} className="space-y-5" noValidate>
        <FormError message={formError} />
        <FormField label="Veicolo" required error={errors.vehicle_id}>
          <VehicleSelect value={vehicle} onChange={(id) => setVehicle(id)} invalid={!!errors.vehicle_id} disabled={vehicleId !== null} />
        </FormField>

        {vehicle && !sets && <p className="text-sm text-slate-500">Caricamento gomme del veicolo…</p>}

        {vehicle && sets && (
          <>
            <section>
              <h3 className="mb-2 text-sm font-semibold text-slate-800">1. Gomme da smontare</h3>
              {mounted ? (
                <div className="space-y-3 rounded-lg border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <StatusBadge kind="tire_season" status={mounted.season} />
                    <span className="font-medium">{tireLabel(mounted)}</span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Destinazione gomme smontate">
                    {(Object.keys(TIRE_REMOVED_ACTION) as TireRemovedAction[]).map((a) => (
                      <label key={a} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm ${action === a ? 'border-blue-600 bg-blue-50/60 font-medium' : 'border-slate-200 hover:bg-slate-50'}`}>
                        <input type="radio" name="removed" checked={action === a} onChange={() => setAction(a)} className="h-4 w-4" />
                        {TIRE_REMOVED_ACTION[a]}
                      </label>
                    ))}
                  </div>
                  {action === 'in_deposito' && (
                    <FormField label="Posizione in deposito" hint="Dove vengono riposte, es. scaffale o numero etichetta.">
                      <Input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={60} placeholder="es. Scaffale A3…" autoComplete="off" />
                    </FormField>
                  )}
                </div>
              ) : (
                <p className="rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-600">Nessuna gomma registrata come montata su questo veicolo.</p>
              )}
            </section>

            <section>
              <h3 className="mb-2 text-sm font-semibold text-slate-800">2. Gomme da montare</h3>
              <div className="space-y-2">
                {mountable.map((t) =>
                  option(
                    String(t.id),
                    `${TIRE_SEASON[t.season].label} · ${tireLabel(t)}`,
                    t.status === 'in_deposito'
                      ? `In deposito${t.storage_location ? ` (${t.storage_location})` : ''}${t.stored_since ? ` dal ${formatDate(t.stored_since)}` : ''}`
                      : 'Riconsegnate al cliente, riportate in officina',
                  ),
                )}
                {option(NEW, 'Gomme nuove o non ancora registrate', 'Inserisci marca, codice e stagione.')}
              </div>
              {choice === NEW && (
                <div className="mt-3 rounded-lg border border-slate-200 p-3 sm:p-4">
                  <TireSetFieldset value={fields} onChange={setFields} errors={errors} prefix="new_set." />
                </div>
              )}
            </section>

            <section className="grid gap-4 sm:grid-cols-2">
              <FormField label="Data del cambio" required error={errors.change_date}>
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} invalid={!!errors.change_date} />
              </FormField>
              <FormField label="Km del veicolo" error={errors.mileage}>
                <Input inputMode="numeric" value={mileage} onChange={(e) => setMileage(e.target.value)} placeholder="es. 61.000…" />
              </FormField>
              <FormField label="Note" className="sm:col-span-2" error={errors.notes}>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
              </FormField>
            </section>
          </>
        )}
      </form>
    </Modal>
  )
}
