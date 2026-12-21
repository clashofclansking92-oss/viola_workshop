import { useEffect, useState } from 'react'
import { customersService } from '../services/customers'
import type { CustomerOut } from '../types'
import { SearchSelect } from './SearchSelect'

interface CustomerSelectProps {
  value: number | null
  onChange: (id: number | null) => void
  invalid?: boolean
  disabled?: boolean
}

/** Selettore cliente con ricerca per nome, cognome, telefono o email. */
export function CustomerSelect({ value, onChange, invalid, disabled }: CustomerSelectProps) {
  const [label, setLabel] = useState<string | null>(null)

  useEffect(() => {
    if (value === null) {
      setLabel(null)
      return
    }
    let active = true
    customersService
      .get(value)
      .then((c) => active && setLabel(c.display_name))
      .catch(() => active && setLabel(`Cliente #${value}`))
    return () => {
      active = false
    }
  }, [value])

  return (
    <SearchSelect<CustomerOut>
      selectedLabel={value === null ? null : label ?? 'Caricamento…'}
      placeholder="Cerca cliente per nome, telefono, email…"
      invalid={invalid}
      disabled={disabled}
      search={async (q) => {
        const res = await customersService.list(q, 20, 0)
        return res.items.map((c) => ({ id: c.id, label: c.display_name, sublabel: c.phone || c.email || undefined, item: c }))
      }}
      onSelect={(o) => {
        setLabel(o.label)
        onChange(o.id)
      }}
      onClear={() => onChange(null)}
    />
  )
}
