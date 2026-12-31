import { apiClient } from '../lib/api';

export const templateService = {
  async list(params = {}) {
    const response = await apiClient.get('/templates', { params });
    return response.data;
  },

  async getById(id) {
    const response = await apiClient.get(`/templates/${id}`);
    return response.data?.data ?? null;
  },

  async preview(id) {
    const response = await apiClient.get(`/templates/${id}/preview`);
    return response.data?.data ?? null;
  },

  async create(payload) {
    const response = await apiClient.post('/templates', payload);
    return response.data;
  },

  async createNewVersion(id, payload) {
    const response = await apiClient.post(`/templates/${id}/new-version`, payload);
    return response.data;
  },

  async update(id, payload) {
    const response = await apiClient.patch(`/templates/${id}`, payload);
    return response.data;
  },

  async remove(id) {
    const response = await apiClient.delete(`/templates/${id}`);
    return response.data;
  },
};
