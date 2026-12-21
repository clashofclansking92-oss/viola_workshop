import { api, downloadCsv } from './api'
import type { Paginated, VehicleHistory, VehicleIn, VehicleListItem } from '../types'

export const vehiclesService = {
  list: (params: { q?: string; customer_id?: number; limit?: number; offset?: number } = {}) =>
    api.get<Paginated<VehicleListItem>>('/vehicles', { limit: 50, offset: 0, ...params }),
  get: (id: number) => api.get<VehicleListItem>(`/vehicles/${id}`),
  create: (data: VehicleIn) => api.post<VehicleListItem>('/vehicles', data),
  update: (id: number, data: VehicleIn) => api.put<VehicleListItem>(`/vehicles/${id}`, data),
  remove: (id: number) => api.del(`/vehicles/${id}`),
  history: (id: number) => api.get<VehicleHistory>(`/vehicles/${id}/history`),
  exportHistoryCsv: (id: number) => downloadCsv(`/reports/vehicle-history/${id}`, {}, `storico-veicolo-${id}.csv`),
}
