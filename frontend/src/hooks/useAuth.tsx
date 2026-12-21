import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { setUnauthorizedHandler, tokenStore } from '../services/api'
import { authService } from '../services/auth'
import type { User } from '../types'

const SESSION_EXPIRED = 'Sessione scaduta, accedi di nuovo'

interface AuthContextValue {
  user: User | null
  loading: boolean
  /** Messaggio da mostrare nella pagina di login (es. sessione scaduta). */
  notice: string | null
  login: (username: string, password: string) => Promise<void>
  logout: (notice?: string) => void
  clearNotice: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

// setTimeout accetta al massimo ~24,8 giorni.
const MAX_TIMEOUT = 2_147_000_000

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<string | null>(null)
  const timer = useRef<number | null>(null)

  const clearTimer = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
  }

  const logout = useCallback((msg?: string) => {
    clearTimer()
    tokenStore.clear()
    setUser(null)
    setNotice(msg ?? null)
  }, [])

  const scheduleExpiry = useCallback(() => {
    clearTimer()
    const exp = tokenStore.expiresAt()
    if (!exp) return
    const ms = exp.getTime() - Date.now()
    if (ms <= 0) {
      logout(SESSION_EXPIRED)
      return
    }
    timer.current = window.setTimeout(() => {
      if (tokenStore.expiresAt() && tokenStore.expiresAt()!.getTime() - Date.now() > 1000) {
        scheduleExpiry()
      } else {
        logout(SESSION_EXPIRED)
      }
    }, Math.min(ms, MAX_TIMEOUT))
  }, [logout])

  useEffect(() => {
    setUnauthorizedHandler(() => logout(SESSION_EXPIRED))
    return () => setUnauthorizedHandler(null)
  }, [logout])

  useEffect(() => {
    let active = true
    if (!tokenStore.get()) {
      setLoading(false)
      return
    }
    authService
      .me()
      .then((u) => {
        if (!active) return
        setUser(u)
        scheduleExpiry()
      })
      .catch(() => {
        if (active) tokenStore.clear()
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
      clearTimer()
    }
  }, [scheduleExpiry])

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await authService.login(username, password)
      tokenStore.set(res.access_token, res.expires_at)
      const u = await authService.me()
      setUser(u)
      setNotice(null)
      scheduleExpiry()
    },
    [scheduleExpiry],
  )

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, notice, login, logout, clearNotice: () => setNotice(null) }),
    [user, loading, notice, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve essere usato dentro AuthProvider')
  return ctx
}
