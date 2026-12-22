import { useEffect, useRef, type ReactNode } from 'react'
import { formatMoney } from '../utils/format'

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-balance text-slate-900 sm:text-2xl">{title}</h1>
        {subtitle && <div className="mt-1 text-sm text-slate-500">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Card({ title, actions, children, className = '', padded = true }: {
  title?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  padded?: boolean
}) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white shadow-xs ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          {title && <h2 className="text-sm font-semibold text-slate-900">{title}</h2>}
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={padded ? 'p-5' : ''}>{children}</div>
    </section>
  )
}

export function Money({ value, className = '' }: { value: string | number | null | undefined; className?: string }) {
  return <span className={`tabular-nums whitespace-nowrap ${className}`}>{formatMoney(value)}</span>
}

export function Loading({ text = 'Caricamento…' }: { text?: string }) {
  return (
    <div className="flex items-center gap-2 py-8 text-sm text-slate-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-blue-700" />
      {text}
    </div>
  )
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      <span className="flex-1">{message}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="font-medium underline">
          Riprova
        </button>
      )}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="py-6 text-center text-sm text-slate-500">{children}</div>
}

/** Coppia etichetta/valore per le schede dettaglio. */
export function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500 uppercase">{label}</dt>
      <dd className="mt-0.5 text-sm break-words whitespace-pre-line text-slate-800">{children || '—'}</dd>
    </div>
  )
}

export function TotalsBox({ rows }: { rows: { label: string; value: string; strong?: boolean }[] }) {
  return (
    <dl className="space-y-1.5 text-sm">
      {rows.map((r) => (
        <div key={r.label} className={`flex justify-between gap-6 ${r.strong ? 'border-t border-slate-200 pt-2 text-base font-semibold text-slate-900' : 'text-slate-600'}`}>
          <dt>{r.label}</dt>
          <dd>
            <Money value={r.value} />
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Contenitore tabella scorrevole orizzontalmente su mobile. */
/** Copia il testo delle intestazioni in data-label su ogni cella del corpo (vista a schede su smartphone). */
function labelCells(root: HTMLElement) {
  for (const table of root.querySelectorAll('table')) {
    const headers = Array.from(table.querySelectorAll('thead th')).map((th) => th.textContent?.trim() ?? '')
    for (const row of table.querySelectorAll('tbody tr')) {
      let col = 0
      for (const cell of Array.from(row.children) as HTMLTableCellElement[]) {
        const label = headers[col] ?? ''
        if (cell.getAttribute('data-label') !== label) cell.setAttribute('data-label', label)
        col += cell.colSpan || 1
      }
    }
    for (const cell of table.querySelectorAll('tfoot td')) {
      if (!cell.hasAttribute('data-label')) cell.setAttribute('data-label', '')
    }
  }
}

export function TableWrap({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    labelCells(el)
    const observer = new MutationObserver(() => labelCells(el))
    observer.observe(el, { childList: true, subtree: true, characterData: true })
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={ref} className="table-stack overflow-x-auto">
      {children}
    </div>
  )
}
