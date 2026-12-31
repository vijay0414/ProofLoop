import { apiClient } from '../lib/api';

export const categoryService = {
  async list(params = {}) {
    const response = await apiClient.get('/categories', { params });
    return response.data;
  },

  async getById(id) {
    const response = await apiClient.get(`/categories/${id}`);
    return response.data?.data ?? null;
  },

  async create(payload) {
    const response = await apiClient.post('/categories', payload);
    return response.data;
  },

  async update(id, payload) {
    const response = await apiClient.patch(`/categories/${id}`, payload);
    return response.data;
  },

  async remove(id) {
    const response = await apiClient.delete(`/categories/${id}`);
    return response.data;
  },
};
