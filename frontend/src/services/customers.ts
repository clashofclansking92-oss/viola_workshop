import { api, downloadCsv } from './api'
import type { CustomerDetail, CustomerHistory, CustomerIn, CustomerOut, Paginated } from '../types'

export const customersService = {
  list: (q = '', limit = 50, offset = 0) => api.get<Paginated<CustomerOut>>('/customers', { q, limit, offset }),
  get: (id: number) => api.get<CustomerDetail>(`/customers/${id}`),
  create: (data: CustomerIn) => api.post<CustomerDetail>('/customers', data),
  update: (id: number, data: CustomerIn) => api.put<CustomerDetail>(`/customers/${id}`, data),
  remove: (id: number) => api.del(`/customers/${id}`),
  history: (id: number) => api.get<CustomerHistory>(`/customers/${id}/history`),
  exportHistoryCsv: (id: number) =>
    downloadCsv(`/reports/customer-history/${id}`, {}, `storico-cliente-${id}.csv`),
}
