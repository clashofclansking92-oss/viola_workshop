import { api } from './api'
import type { TireChangeIn, TireChangeOut, TireSeason, TireSetIn, TireSetOut, TireStatus } from '../types'

export interface TireSetFilters {
  vehicle_id?: number
  status?: TireStatus | ''
  season?: TireSeason | ''
  q?: string
}

export const tiresService = {
  listSets: (filters: TireSetFilters = {}) => api.get<TireSetOut[]>('/tires/sets', { ...filters }),
  createSet: (data: TireSetIn) => api.post<TireSetOut>('/tires/sets', data),
  updateSet: (id: number, data: TireSetIn) => api.put<TireSetOut>(`/tires/sets/${id}`, data),
  removeSet: (id: number) => api.del(`/tires/sets/${id}`),
  listChanges: (vehicle_id?: number) => api.get<TireChangeOut[]>('/tires/changes', { vehicle_id }),
  change: (data: TireChangeIn) => api.post<TireChangeOut>('/tires/changes', data),
}
