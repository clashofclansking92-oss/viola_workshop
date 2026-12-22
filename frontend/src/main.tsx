import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/wght.css'
import './index.css'
import { applyTheme, preferredTheme } from './hooks/useTheme'

// Due applicazioni separate nello stesso sito:
//   /administrator/...  -> gestionale (protetto da login)
//   tutto il resto      -> sito pubblico dell'officina
const path = window.location.pathname
const isAdmin = path === '/administrator' || path.startsWith('/administrator/')

// Tema del gestionale applicato prima del primo disegno (niente lampo bianco).
if (isAdmin) applyTheme(preferredTheme())

const Root = lazy(() => (isAdmin ? import('./AdminRoot') : import('./landing/LandingPage')))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={null}>
      <Root />
    </Suspense>
  </StrictMode>,
)
