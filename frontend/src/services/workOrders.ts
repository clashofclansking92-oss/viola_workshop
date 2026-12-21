import { api, openPdf } from './api'
import type {
  OtherCostIn,
  Paginated,
  PartIn,
  TaskIn,
  WorkOrderDetail,
  WorkOrderIn,
  WorkOrderListItem,
} from '../types'

export interface WorkOrderFilters {
  q?: string
  status?: string // codici separati da virgola
  customer_id?: number
  vehicle_id?: number
  limit?: number
  offset?: number
}

const base = (id: number) => `/work-orders/${id}`

export const workOrdersService = {
  list: (filters: WorkOrderFilters = {}) =>
    api.get<Paginated<WorkOrderListItem>>('/work-orders', { limit: 50, offset: 0, ...filters }),
  get: (id: number) => api.get<WorkOrderDetail>(base(id)),
  create: (data: WorkOrderIn) => api.post<WorkOrderDetail>('/work-orders', data),
  update: (id: number, data: WorkOrderIn) => api.put<WorkOrderDetail>(base(id), data),
  remove: (id: number) => api.del(base(id)),

  addTask: (id: number, data: TaskIn) => api.post<WorkOrderDetail>(`${base(id)}/tasks`, data),
  updateTask: (id: number, taskId: number, data: TaskIn) =>
    api.put<WorkOrderDetail>(`${base(id)}/tasks/${taskId}`, data),
  removeTask: (id: number, taskId: number) => api.del<WorkOrderDetail>(`${base(id)}/tasks/${taskId}`),

  addPart: (id: number, data: PartIn) => api.post<WorkOrderDetail>(`${base(id)}/parts`, data),
  updatePart: (id: number, partId: number, data: PartIn) =>
    api.put<WorkOrderDetail>(`${base(id)}/parts/${partId}`, data),
  removePart: (id: number, partId: number) => api.del<WorkOrderDetail>(`${base(id)}/parts/${partId}`),

  addOtherCost: (id: number, data: OtherCostIn) => api.post<WorkOrderDetail>(`${base(id)}/other-costs`, data),
  updateOtherCost: (id: number, costId: number, data: OtherCostIn) =>
    api.put<WorkOrderDetail>(`${base(id)}/other-costs/${costId}`, data),
  removeOtherCost: (id: number, costId: number) =>
    api.del<WorkOrderDetail>(`${base(id)}/other-costs/${costId}`),

  openPdf: (id: number) => openPdf(`${base(id)}/pdf`),
}
