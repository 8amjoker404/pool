import api from './axios'
import { getErrorMessage } from './apiUtils'

export async function fetchAdminUsers({ search = '', page = 1, limit = 50 } = {}) {
  try {
    const { data } = await api.get('/admin/users', { params: { search, page, limit } })
    return data
  } catch (error) {
    throw new Error(getErrorMessage(error))
  }
}

export async function fetchAdminUser(userId) {
  try {
    const { data } = await api.get(`/admin/users/${userId}`)
    return data.user
  } catch (error) {
    throw new Error(getErrorMessage(error))
  }
}

export async function adjustAdminUserBalance(userId, payload) {
  try {
    const { data } = await api.post(`/admin/users/${userId}/balance-adjustments`, payload)
    return data
  } catch (error) {
    throw new Error(getErrorMessage(error))
  }
}
