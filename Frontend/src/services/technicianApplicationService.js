import { apiClient } from '../lib/api';

export const technicianApplicationService = {
  async apply(payload) {
    const response = await apiClient.post('/technician-applications', payload);
    return response.data;
  },

  async verifyEmail(token) {
    const response = await apiClient.post('/technician-applications/verify-email', { token });
    return response.data;
  },

  async list(params = {}) {
    const response = await apiClient.get('/technician-applications', { params });
    return response.data?.data ?? [];
  },

  async approve(id) {
    const response = await apiClient.post(`/technician-applications/${id}/approve`);
    return response.data;
  },

  async reject(id, reason) {
    const response = await apiClient.post(`/technician-applications/${id}/reject`, { reason });
    return response.data;
  },
};
