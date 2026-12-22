// Area riservata (gestionale), servita sotto /administrator.
// Caricata solo quando si apre quel percorso: chi visita il sito pubblico non scarica questo codice.

import { useEffect } from 'react'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './hooks/useAuth'
import { ToastProvider } from './hooks/useToast'

export const ADMIN_BASE = '/administrator'

export default function AdminRoot() {
  useEffect(() => {
    document.title = 'Gestionale · Autofficina Viola'
    // L'area riservata non deve essere indicizzata (anche lato server: X-Robots-Tag).
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])

  return (
    <BrowserRouter basename={ADMIN_BASE}>
      <ToastProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
