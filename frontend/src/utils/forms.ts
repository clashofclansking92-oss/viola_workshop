import { ApiError, errorMessage } from '../services/api'

export type FieldErrors = Record<string, string>

/**
 * Converte un errore dell'API in errori per campo + messaggio generale.
 * I campi annidati (es. "items.0.description") restano come chiave completa.
 */
export function splitError(err: unknown): { fields: FieldErrors; message: string } {
  if (err instanceof ApiError && err.fieldErrors.length) {
    return { fields: err.fieldMap(), message: err.message }
  }
  return { fields: {}, message: errorMessage(err) }
}

export const strOrNull = (v: string): string | null => (v.trim() === '' ? null : v.trim())

export const intOrNull = (v: string): number | null => {
  const s = v.trim().replace(/\./g, '')
  if (s === '') return null
  const n = Number.parseInt(s, 10)
  return Number.isFinite(n) ? n : null
}

export const numToStr = (v: number | null | undefined): string => (v === null || v === undefined ? '' : String(v))

export const s = (v: string | null | undefined): string => v ?? ''
