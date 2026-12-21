import { useEffect, useState } from 'react'
import { vehiclesService } from '../services/vehicles'
import type { VehicleListItem } from '../types'
import { Select } from './Form'
import { SearchSelect } from './SearchSelect'

interface VehicleSelectProps {
  value: number | null
  onChange: (id: number | null, vehicle?: VehicleListItem) => void
  /** Se indicato, mostra solo i veicoli di questo cliente in un elenco a tendina. */
  customerId?: number | null
  /** Se true e customerId non è indicato, permette la ricerca libera per targa. */
  searchable?: boolean
  invalid?: boolean
  disabled?: boolean
}

const vehicleLabel = (v: VehicleListItem) => `${v.plate} – ${v.description}`

export function VehicleSelect({ value, onChange, customerId, searchable = false, invalid, disabled }: VehicleSelectProps) {
  if (customerId === undefined || (customerId === null && searchable)) {
    return <VehicleSearch value={value} onChange={onChange} invalid={invalid} disabled={disabled} />
  }
  return <CustomerVehicles customerId={customerId} value={value} onChange={onChange} invalid={invalid} disabled={disabled} />
}

function CustomerVehicles({ customerId, value, onChange, invalid, disabled }: Omit<VehicleSelectProps, 'searchable'> & { customerId: number | null }) {
  const [vehicles, setVehicles] = useState<VehicleListItem[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (customerId === null) {
      setVehicles([])
      return
    }
    let active = true
    setLoading(true)
    vehiclesService
      .list({ customer_id: customerId, limit: 200 })
      .then((r) => active && setVehicles(r.items))
      .catch(() => active && setVehicles([]))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [customerId])

  return (
    <Select
      value={value ?? ''}
      invalid={invalid}
      disabled={disabled || customerId === null || loading}
      onChange={(e) => {
        const id = e.target.value ? Number(e.target.value) : null
        onChange(id, vehicles.find((v) => v.id === id))
      }}
    >
      <option value="">
        {customerId === null
          ? 'Seleziona prima il cliente'
          : loading
            ? 'Caricamento…'
            : vehicles.length === 0
              ? 'Nessun veicolo per questo cliente'
              : 'Seleziona veicolo'}
      </option>
      {vehicles.map((v) => (
        <option key={v.id} value={v.id}>
          {vehicleLabel(v)}
        </option>
      ))}
    </Select>
  )
}

function VehicleSearch({ value, onChange, invalid, disabled }: Omit<VehicleSelectProps, 'customerId' | 'searchable'>) {
  const [label, setLabel] = useState<string | null>(null)

  useEffect(() => {
    if (value === null) {
      setLabel(null)
      return
    }
    let active = true
    vehiclesService
      .get(value)
      .then((v) => active && setLabel(`${vehicleLabel(v)} (${v.customer.display_name})`))
      .catch(() => active && setLabel(`Veicolo #${value}`))
    return () => {
      active = false
    }
  }, [value])

  return (
    <SearchSelect<VehicleListItem>
      selectedLabel={value === null ? null : label ?? 'Caricamento…'}
      placeholder="Cerca per targa, marca, modello…"
      invalid={invalid}
      disabled={disabled}
      search={async (q) => {
        const res = await vehiclesService.list({ q, limit: 20 })
        return res.items.map((v) => ({ id: v.id, label: vehicleLabel(v), sublabel: v.customer.display_name, item: v }))
      }}
      onSelect={(o) => {
        setLabel(`${o.label} (${o.item.customer.display_name})`)
        onChange(o.id, o.item)
      }}
      onClear={() => onChange(null)}
    />
  )
}
