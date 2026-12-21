import { api } from './api'
import type { AppointmentIn, AppointmentOut, AppointmentStatus } from '../types'

export interface AppointmentFilters {
  date_from?: string
  date_to?: string
  status?: AppointmentStatus | ''
  customer_id?: number
  vehicle_id?: number
}

export const appointmentsService = {
  list: (filters: AppointmentFilters = {}) => api.get<AppointmentOut[]>('/appointments', { ...filters }),
  get: (id: number) => api.get<AppointmentOut>(`/appointments/${id}`),
  create: (data: AppointmentIn, force = false) => api.post<AppointmentOut>('/appointments', data, { force }),
  update: (id: number, data: AppointmentIn, force = false) =>
    api.put<AppointmentOut>(`/appointments/${id}`, data, { force }),
  cancel: (id: number) => api.post<AppointmentOut>(`/appointments/${id}/cancel`),
  remove: (id: number) => api.del(`/appointments/${id}`),
}
