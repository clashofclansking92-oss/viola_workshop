import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react'
import { errorMessage } from '../services/api'

interface DataState<T> {
  data: T | null
  loading: boolean
  error: string | null
  reload: () => void
  setData: (data: T) => void
}

/** Carica dati asincroni e li ricarica quando cambiano le dipendenze. */
export function useData<T>(loader: () => Promise<T>, deps: DependencyList): DataState<T> {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const loaderRef = useRef(loader)
  loaderRef.current = loader

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    loaderRef
      .current()
      .then((d) => active && setData(d))
      .catch((e) => active && setError(errorMessage(e)))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [...deps, tick])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { data, loading, error, reload, setData }
}

/** Restituisce il valore dopo un ritardo (per la ricerca durante la digitazione). */
export function useDebounced<T>(value: T, delay = 300): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), delay)
    return () => window.clearTimeout(t)
  }, [value, delay])
  return v
}
