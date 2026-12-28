import { api } from './api'
import type { MessageOut, NotificationKind } from '../types'

export const notificationsService = {
  message: (kind: NotificationKind, id: number) => api.get<MessageOut>(`/notifications/${kind}/${id}/message`),
  sendEmail: (kind: NotificationKind, id: number, subject: string, text: string) =>
    api.post<void>(`/notifications/${kind}/${id}/email`, { subject, text }),
  testEmail: (to: string) => api.post<void>('/notifications/email/test', { to }),
}
