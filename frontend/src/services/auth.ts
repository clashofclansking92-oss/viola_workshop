import { api } from './api'
import type { LoginResponse, User } from '../types'

export const authService = {
  login: (username: string, password: string) =>
    api.post<LoginResponse>('/auth/login', { username, password }, undefined, false),
  me: () => api.get<User>('/auth/me'),
  changePassword: (current_password: string, new_password: string) =>
    // handle401=false: una password attuale errata non deve provocare il logout.
    api.post<void>('/auth/change-password', { current_password, new_password }, undefined, false),
}
