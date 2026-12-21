import { useEffect, useRef, useState } from 'react'
import { useDebounced } from '../hooks/useData'

export interface SearchOption<T> {
  id: number
  label: string
  sublabel?: string
  item: T
}

interface SearchSelectProps<T> {
  /** Etichetta dell'elemento selezionato (null = nessuna selezione). */
  selectedLabel: string | null
  search: (q: string) => Promise<SearchOption<T>[]>
  onSelect: (option: SearchOption<T>) => void
  onClear: () => void
  placeholder?: string
  invalid?: boolean
  disabled?: boolean
}

/** Campo di ricerca con elenco a discesa: usato per scegliere clienti e veicoli. */
export function SearchSelect<T>({ selectedLabel, search, onSelect, onClear, placeholder = 'Cerca…', invalid, disabled }: SearchSelectProps<T>) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [options, setOptions] = useState<SearchOption<T>[]>([])
  const [loading, setLoading] = useState(false)
  const debounced = useDebounced(query, 250)
  const box = useRef<HTMLDivElement>(null)
  const searchRef = useRef(search)
  searchRef.current = search

  useEffect(() => {
    if (!open) return
    let active = true
    setLoading(true)
    searchRef
      .current(debounced)
      .then((o) => active && setOptions(o))
      .catch(() => active && setOptions([]))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [debounced, open])

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  if (selectedLabel !== null) {
    return (
      <div className={`field flex items-center justify-between gap-2 ${disabled ? 'bg-slate-100' : ''}`}>
        <span className="truncate">{selectedLabel}</span>
        {!disabled && (
          <button type="button" onClick={onClear} className="shrink-0 text-xs font-medium text-blue-700 hover:underline">
            Cambia
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="relative" ref={box}>
      <input
        type="text"
        value={query}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        className={`field ${invalid ? 'field-error' : ''}`}
      />
      {open && (
        <div className="absolute z-40 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-slate-200 bg-white shadow-lg">
          {loading && <div className="px-3 py-2 text-sm text-slate-500">Ricerca…</div>}
          {!loading && options.length === 0 && <div className="px-3 py-2 text-sm text-slate-500">Nessun risultato</div>}
          {!loading &&
            options.map((o) => (
              <button
                type="button"
                key={o.id}
                onClick={() => {
                  onSelect(o)
                  setOpen(false)
                  setQuery('')
                }}
                className="block w-full px-3 py-2 text-left text-sm hover:bg-blue-50"
              >
                <span className="font-medium text-slate-800">{o.label}</span>
                {o.sublabel && <span className="ml-2 text-xs text-slate-500">{o.sublabel}</span>}
              </button>
            ))}
        </div>
      )}
    </div>
  )
}
