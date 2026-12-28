import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { searchKey } from '../utils/vehicleCatalog'

interface SuggestInputProps {
  value: string
  options: string[]
  onChange: (value: string) => void
  /** Scelta di una voce dall'elenco; se assente si usa onChange. */
  onPick?: (value: string) => void
  placeholder?: string
  invalid?: boolean
  maxLength?: number
}

/** Campo di testo con elenco di suggerimenti: si può scegliere una voce o scrivere un valore libero. */
export function SuggestInput({ value, options, onChange, onPick = onChange, placeholder, invalid, maxLength }: SuggestInputProps) {
  const [open, setOpen] = useState(false)
  // Finché non si digita, l'elenco è completo anche se il campo è già compilato.
  const [typed, setTyped] = useState(false)
  const [active, setActive] = useState(-1)
  const listId = useId()
  const list = useRef<HTMLDivElement>(null)

  const matches = typed ? filterOptions(options, value) : options
  const visible = open && matches.length > 0

  useEffect(() => {
    if (visible && active >= 0) list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [visible, active])

  const show = () => {
    if (open) return
    setTyped(false)
    setActive(-1)
    setOpen(true)
  }

  const pick = (option: string) => {
    onPick(option)
    setOpen(false)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!visible) return show()
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((i) => (i < 0 && step < 0 ? matches.length - 1 : (i + step + matches.length) % matches.length))
    } else if (e.key === 'Enter' && visible && active >= 0) {
      e.preventDefault()
      pick(matches[active])
    } else if (e.key === 'Escape' && visible) {
      // Chiude solo l'elenco, non la finestra che contiene il form.
      e.stopPropagation()
      setOpen(false)
    }
  }

  return (
    <div className="relative">
      <input
        type="text"
        role="combobox"
        aria-expanded={visible}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={visible && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={(e) => {
          onChange(e.target.value)
          setTyped(true)
          setActive(-1)
          setOpen(true)
        }}
        onFocus={show}
        onClick={show}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className={`field ${invalid ? 'field-error' : ''}`}
      />
      {visible && (
        <div
          ref={list}
          id={listId}
          role="listbox"
          // Il campo mantiene il focus e l'etichetta che lo contiene non riapre l'elenco.
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => e.preventDefault()}
          className="absolute z-40 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-slate-200 bg-white shadow-lg"
        >
          {matches.map((option, i) => (
            <div
              key={option}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onClick={() => pick(option)}
              className={`cursor-pointer px-3 py-2 text-sm font-medium text-slate-800 hover:bg-blue-50 ${i === active ? 'bg-blue-50' : ''}`}
            >
              {option}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/** Prima le voci che iniziano con il testo cercato, poi quelle che lo contengono. */
function filterOptions(options: string[], text: string): string[] {
  const q = searchKey(text)
  if (!q) return options
  const starts: string[] = []
  const contains: string[] = []
  for (const option of options) {
    const at = searchKey(option).indexOf(q)
    if (at === 0) starts.push(option)
    else if (at > 0) contains.push(option)
  }
  return [...starts, ...contains]
}
