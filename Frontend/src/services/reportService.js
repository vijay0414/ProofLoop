import { apiClient } from '../lib/api';

export const reportService = {
  async list(params = {}) {
    const response = await apiClient.get('/reports', { params });
    return response.data;
  },

  async getById(id) {
    const response = await apiClient.get(`/reports/${id}`);
    return response.data?.data ?? null;
  },

  async create(payload) {
    const response = await apiClient.post('/reports', payload);
    return response.data;
  },

  async update(id, payload) {
    const response = await apiClient.patch(`/reports/${id}`, payload);
    return response.data;
  },
};
