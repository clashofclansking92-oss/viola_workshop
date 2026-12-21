// Client HTTP minimale basato su fetch. Tutte le chiamate passano per /api (URL relativo).

const TOKEN_KEY = 'officina_token'
const EXPIRES_KEY = 'officina_expires_at'

export interface FieldError {
  field: string
  message: string
}

export class ApiError extends Error {
  status: number
  code: string | null
  fieldErrors: FieldError[]

  constructor(status: number, message: string, code: string | null = null, fieldErrors: FieldError[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }

  /** Restituisce gli errori per campo come mappa field → messaggio. */
  fieldMap(): Record<string, string> {
    const map: Record<string, string> = {}
    for (const e of this.fieldErrors) {
      if (!map[e.field]) map[e.field] = e.message
    }
    return map
  }
}

/** Messaggio di errore leggibile in italiano per qualsiasi eccezione. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message
  return 'Si è verificato un errore imprevisto.'
}

// ---- Gestione token ----
export const tokenStore = {
  get(): string | null {
    const token = localStorage.getItem(TOKEN_KEY)
    const exp = localStorage.getItem(EXPIRES_KEY)
    if (!token || !exp) return null
    if (new Date(exp).getTime() <= Date.now()) {
      this.clear()
      return null
    }
    return token
  },
  expiresAt(): Date | null {
    const exp = localStorage.getItem(EXPIRES_KEY)
    return exp ? new Date(exp) : null
  },
  set(token: string, expiresAt: string) {
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem(EXPIRES_KEY, expiresAt)
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(EXPIRES_KEY)
  },
}

type UnauthorizedHandler = () => void
let onUnauthorized: UnauthorizedHandler | null = null

/** Registrato dall'AuthProvider: chiamato su qualsiasi risposta 401. */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  onUnauthorized = handler
}

type QueryValue = string | number | boolean | null | undefined
export type Query = Record<string, QueryValue>

function buildUrl(path: string, query?: Query): string {
  const url = `/api${path}`
  if (!query) return url
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === '') continue
    params.append(k, String(v))
  }
  const qs = params.toString()
  return qs ? `${url}?${qs}` : url
}

async function parseError(res: Response): Promise<ApiError> {
  let detail = ''
  let code: string | null = null
  let errors: FieldError[] = []
  try {
    const data: unknown = await res.json()
    if (data && typeof data === 'object') {
      const d = data as Record<string, unknown>
      if (typeof d.detail === 'string') detail = d.detail
      if (typeof d.code === 'string') code = d.code
      if (Array.isArray(d.errors)) {
        errors = d.errors
          .filter((e): e is FieldError => !!e && typeof e === 'object' && 'field' in e && 'message' in e)
          .map((e) => ({ field: String(e.field), message: String(e.message) }))
      }
    }
  } catch {
    // corpo non JSON
  }
  if (!detail) detail = defaultMessage(res.status)
  return new ApiError(res.status, detail, code, errors)
}

function defaultMessage(status: number): string {
  switch (status) {
    case 400:
      return 'Richiesta non valida.'
    case 401:
      return 'Sessione scaduta, accedi di nuovo.'
    case 403:
      return 'Operazione non consentita.'
    case 404:
      return 'Elemento non trovato.'
    case 409:
      return 'Operazione in conflitto con i dati esistenti.'
    case 422:
      return 'Dati non validi.'
    case 429:
      return 'Troppi tentativi. Riprova più tardi.'
    case 502:
    case 503:
    case 504:
      return 'Il server non è raggiungibile. Riprova tra poco.'
    default:
      return `Errore del server (${status}).`
  }
}

interface RequestOptions {
  query?: Query
  body?: unknown
  /** Se false, un 401 non provoca il logout (usato per il login). */
  handle401?: boolean
}

async function rawRequest(method: string, path: string, opts: RequestOptions = {}): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`
  let body: BodyInit | undefined
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(opts.body)
  }
  let res: Response
  try {
    res = await fetch(buildUrl(path, opts.query), { method, headers, body })
  } catch {
    throw new ApiError(0, 'Impossibile contattare il server. Controlla la connessione.')
  }
  if (!res.ok) {
    const err = await parseError(res)
    if (res.status === 401 && opts.handle401 !== false) {
      tokenStore.clear()
      onUnauthorized?.()
    }
    throw err
  }
  return res
}

async function request<T>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await rawRequest(method, path, opts)
  if (res.status === 204) return undefined as T
  const text = await res.text()
  return (text ? JSON.parse(text) : undefined) as T
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>('GET', path, { query }),
  post: <T>(path: string, body?: unknown, query?: Query, handle401 = true) =>
    request<T>('POST', path, { body, query, handle401 }),
  put: <T>(path: string, body?: unknown, query?: Query) => request<T>('PUT', path, { body, query }),
  del: <T = void>(path: string) => request<T>('DELETE', path),
}

// ---- Download di file con autenticazione ----

async function fetchBlob(path: string, query?: Query): Promise<{ blob: Blob; filename: string | null }> {
  const res = await rawRequest('GET', path, { query })
  const blob = await res.blob()
  const cd = res.headers.get('Content-Disposition') || ''
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd)
  return { blob, filename: match ? decodeURIComponent(match[1]) : null }
}

/** Apre un PDF in una nuova scheda. La scheda viene aperta subito per evitare il blocco popup. */
export async function openPdf(path: string): Promise<void> {
  const win = window.open('', '_blank')
  try {
    const { blob } = await fetchBlob(path)
    const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }))
    if (win) {
      win.location.href = url
    } else {
      window.location.href = url
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (err) {
    win?.close()
    throw err
  }
}

/** Scarica un file CSV. */
export async function downloadCsv(path: string, query: Query = {}, fallbackName = 'report.csv'): Promise<void> {
  const { blob, filename } = await fetchBlob(path, { ...query, format: 'csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename || fallbackName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
