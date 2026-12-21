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
  remove: (id: number) => api.del(`/reminders/${id}`),
  complete: (id: number, data: ReminderCompleteIn) =>
    api.post<ReminderCompleteOut>(`/reminders/${id}/complete`, data),
}
