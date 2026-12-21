import { api, openPdf } from './api'
import type { EstimateDetail, EstimateIn, EstimateListItem, Paginated, WorkOrderDetail } from '../types'

export interface EstimateFilters {
  q?: string
  status?: string
  customer_id?: number
  vehicle_id?: number
  limit?: number
  offset?: number
}

export const estimatesService = {
  list: (filters: EstimateFilters = {}) =>
    api.get<Paginated<EstimateListItem>>('/estimates', { limit: 50, offset: 0, ...filters }),
  get: (id: number) => api.get<EstimateDetail>(`/estimates/${id}`),
  create: (data: EstimateIn) => api.post<EstimateDetail>('/estimates', data),
  update: (id: number, data: EstimateIn) => api.put<EstimateDetail>(`/estimates/${id}`, data),
  remove: (id: number) => api.del(`/estimates/${id}`),
  convert: (id: number) => api.post<WorkOrderDetail>(`/estimates/${id}/convert`),
  openPdf: (id: number) => openPdf(`/estimates/${id}/pdf`),
}
