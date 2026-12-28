import { api } from './api'
import type { DueStatus, ReminderCompleteIn, ReminderCompleteOut, ReminderIn, ReminderOut } from '../types'

export interface ReminderFilters {
  vehicle_id?: number
  due_status?: DueStatus | ''
  include_completed?: boolean
}

export const remindersService = {
  list: (filters: ReminderFilters = {}) => api.get<ReminderOut[]>('/reminders', { ...filters }),
  types: () => api.get<string[]>('/reminders/types'),
  get: (id: number) => api.get<ReminderOut>(`/reminders/${id}`),
  create: (data: ReminderIn) => api.post<ReminderOut>('/reminders', data),
  update: (id: number, data: ReminderIn) => api.put<ReminderOut>(`/reminders/${id}`, data),
  setBlocked: (id: number, blocked: boolean) => api.post<ReminderOut>(`/reminders/${id}/block`, { blocked }),
  /** Registra il messaggio aperto in WhatsApp Web / Desktop come avviso manuale. */
  whatsappOpened: (id: number) => api.post<void>(`/reminders/${id}/manual-notice`, { channel: 'whatsapp' }),
  remove: (id: number) => api.del(`/reminders/${id}`),
  complete: (id: number, data: ReminderCompleteIn) =>
    api.post<ReminderCompleteOut>(`/reminders/${id}/complete`, data),
}
