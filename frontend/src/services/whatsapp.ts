import { api } from './api'
import type { WhatsAppMessage, WhatsAppSettings, WhatsAppSettingsIn } from '../types'

export const whatsappService = {
  settings: () => api.get<WhatsAppSettings>('/whatsapp/settings'),
  update: (data: WhatsAppSettingsIn) => api.put<WhatsAppSettings>('/whatsapp/settings', data),
  messages: () => api.get<WhatsAppMessage[]>('/whatsapp/messages'),
  test: (phone: string) => api.post<WhatsAppMessage>('/whatsapp/test', { phone }),
}
