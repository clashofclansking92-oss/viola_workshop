import { useEffect, type ReactNode } from 'react'

interface ModalProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
}

const SIZES = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }

export function Modal({ open, title, onClose, children, footer, size = 'md' }: ModalProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    // Blocca lo scorrimento della pagina sotto la finestra (importante su smartphone).
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-slate-900/50 sm:p-4 sm:py-10">
      {/* Su smartphone la finestra occupa tutto lo schermo; da tablet in su è centrata. */}
      <div role="dialog" aria-modal="true" aria-label={title} className={`flex min-h-dvh w-full flex-col bg-white shadow-xl sm:min-h-0 sm:rounded-xl ${SIZES[size]}`}>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:static sm:rounded-t-xl sm:px-5 sm:py-3.5">
          <h2 className="min-w-0 truncate text-base font-semibold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-2xl leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-700 sm:h-8 sm:w-8 sm:text-xl" aria-label="Chiudi">
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <div className="flex-1 px-4 py-4 sm:px-5">{children}</div>
        {footer && (
          <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:static sm:rounded-b-xl sm:px-5 sm:pb-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
