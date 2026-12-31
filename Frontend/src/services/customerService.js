import { apiClient } from '../lib/api';

export const customerService = {
  async list(params = {}) {
    const response = await apiClient.get('/customers', { params });
    return response.data;
  },

  async getById(id) {
    const response = await apiClient.get(`/customers/${id}`);
    return response.data?.data ?? null;
  },

  async getServiceHistory(id) {
    const response = await apiClient.get(`/customers/${id}/service-history`);
    return response.data?.data ?? [];
  },

  async create(payload) {
    const response = await apiClient.post('/customers', payload);
    return response.data;
  },

  async update(id, payload) {
    const response = await apiClient.patch(`/customers/${id}`, payload);
    return response.data;
  },

  async remove(id) {
    const response = await apiClient.delete(`/customers/${id}`);
    return response.data;
  },
};
