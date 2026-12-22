import { api, tokenStore } from './api'
import type { LoginResponse, User } from '../types'

export const authService = {
  login: (username: string, password: string) =>
    api.post<LoginResponse>('/auth/login', { username, password }, undefined, false),
  me: () => api.get<User>('/auth/me'),
  /** Cambia la password. Le altre sessioni vengono invalidate: si salva il nuovo token restituito. */
  changePassword: async (current_password: string, new_password: string) => {
    // handle401=false: una password attuale errata non deve provocare il logout.
    const res = await api.post<LoginResponse>('/auth/change-password', { current_password, new_password }, undefined, false)
    tokenStore.set(res.access_token, res.expires_at)
  },
}
