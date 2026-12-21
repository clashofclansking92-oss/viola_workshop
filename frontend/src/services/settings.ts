import { api } from './api'
import type { Category, SettingsIn, SettingsOut } from '../types'

export const settingsService = {
  get: () => api.get<SettingsOut>('/settings'),
  update: (data: SettingsIn) => api.put<SettingsOut>('/settings', data),
}

export const categoriesService = {
  list: () => api.get<Category[]>('/categories'),
  create: (name: string) => api.post<Category>('/categories', { name }),
  remove: (id: number) => api.del(`/categories/${id}`),
}
