import { useState } from 'react'
import { Button } from '../../components/Button'
import { Card, ErrorBox, Loading } from '../../components/Common'
import { ContactCustomerModal } from '../../components/ContactCustomerModal'
import { useData } from '../../hooks/useData'
import { useToast } from '../../hooks/useToast'
import { tiresService } from '../../services/tires'
import type { TireSetOut } from '../../types'
import { TireChangeModal, TireSetFormModal } from './TireModals'
import { TireChangeTable, TireSetTable } from './TiresPage'

/** Scheda "Gomme" nel dettaglio veicolo: gomme montate, in deposito e storico dei cambi. */
export function VehicleTiresCard({ vehicleId, onChanged }: { vehicleId: number; onChanged?: () => void }) {
  const toast = useToast()
  const data = useData(
    () => Promise.all([tiresService.listSets({ vehicle_id: vehicleId }), tiresService.listChanges(vehicleId)]),
    [vehicleId],
  )
  const [changing, setChanging] = useState(false)
  const [form, setForm] = useState<{ open: boolean; tireSet: TireSetOut | null }>({ open: false, tireSet: null })
  const [contact, setContact] = useState<TireSetOut | null>(null)

  const [sets, changes] = data.data ?? [null, null]
  // Prima le montate, poi in deposito, poi le altre.
  const order = { montato: 0, in_deposito: 1, riconsegnato: 2, smaltito: 3 }
  const sorted = sets ? [...sets].sort((a, b) => order[a.status] - order[b.status]) : null

  return (
    <>
      <Card
        title="Gomme"
        padded={false}
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={() => setForm({ open: true, tireSet: null })}>
              Registra gomme
            </Button>
            <Button size="sm" onClick={() => setChanging(true)}>
              Cambio gomme
            </Button>
          </>
        }
      >
        {data.error && (
          <div className="p-4">
            <ErrorBox message={data.error} onRetry={data.reload} />
          </div>
        )}
        {data.loading && !data.data && <Loading />}
        {sorted && (
          <TireSetTable
            items={sorted}
            showVehicle={false}
            empty="Nessuna gomma registrata per questo veicolo."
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
              </div>
            )}
          />
        )}
        {changes && changes.length > 0 && (
          <div className="border-t border-slate-200">
            <h3 className="px-5 pt-4 pb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Storico cambi gomme</h3>
            <TireChangeTable items={changes} showVehicle={false} />
          </div>
        )}
      </Card>

      <TireChangeModal
        open={changing}
        vehicleId={vehicleId}
        onClose={() => setChanging(false)}
        onDone={() => {
          setChanging(false)
          toast.success('Cambio gomme registrato.')
          data.reload()
          onChanged?.()
        }}
      />
      <TireSetFormModal
        open={form.open}
        tireSet={form.tireSet}
        vehicleId={vehicleId}
        onClose={() => setForm({ open: false, tireSet: null })}
        onSaved={() => {
          setForm({ open: false, tireSet: null })
          toast.success('Gomme salvate.')
          data.reload()
        }}
      />
      {contact && <ContactCustomerModal open kind="tire_set" id={contact.id} onClose={() => setContact(null)} />}
    </>
  )
}
