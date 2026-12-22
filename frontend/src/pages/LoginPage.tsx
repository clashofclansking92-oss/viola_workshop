import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Button } from '../components/Button'
import { FormError, FormField, Input } from '../components/Form'
import { useAuth } from '../hooks/useAuth'
import { errorMessage } from '../services/api'

export default function LoginPage() {
  const { user, login, notice, clearNotice } = useAuth()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (user) {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from && from !== '/login' ? from : '/'} replace />
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!username.trim() || !password) {
      setError('Inserisci nome utente e password.')
      return
    }
    setBusy(true)
    setError(null)
    clearNotice()
    try {
      await login(username.trim(), password)
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-white px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3">
          {/* Il logo ha lo sfondo bianco: resta su un riquadro bianco anche con il tema scuro. */}
          <div className="rounded-xl bg-[#fff] p-3">
            <img src="/landing/logo.webp" alt="Autofficina Viola" width={1000} height={437} className="h-auto w-56" />
          </div>
          <h1 className="text-xl font-semibold text-slate-900">Area riservata</h1>
        </div>
        <form onSubmit={submit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-800">Accedi</h2>
          {notice && !error && (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{notice}</div>
          )}
          <FormError message={error} />
          <FormField label="Nome utente">
            <Input autoComplete="username" name="username" spellCheck={false} autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} />
          </FormField>
          <FormField label="Password">
            <Input type="password" name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </FormField>
          <Button type="submit" loading={busy} className="w-full">
            Accedi
          </Button>
        </form>
        <p className="mt-6 text-center text-sm">
          <a href="/" className="link">
            ← Torna al sito
          </a>
        </p>
      </div>
    </div>
  )
}
