import { apiClient } from '../lib/api';

export const serviceRequestService = {
  async list(params = {}) {
    const response = await apiClient.get('/service-requests', { params });
    return response.data;
  },

  async getById(id) {
    const response = await apiClient.get(`/service-requests/${id}`);
    return response.data?.data ?? null;
  },

  async create(payload) {
    const response = await apiClient.post('/service-requests', payload);
    return response.data;
  },

  async update(id, payload) {
    const response = await apiClient.patch(`/service-requests/${id}`, payload);
    return response.data;
  },

  async transitionStatus(id, payload) {
    const response = await apiClient.patch(`/service-requests/${id}/status`, payload);
    return response.data;
  },

  async reopen(id, reason) {
    const response = await apiClient.post(`/service-requests/${id}/reopen`, { reason });
    return response.data;
  },

  async getChecklist(id) {
    const response = await apiClient.get(`/service-requests/${id}/checklist`);
    return response.data?.data ?? null;
  },

  async saveChecklist(id, responses) {
    const response = await apiClient.put(`/service-requests/${id}/checklist`, { responses });
    return response.data;
  },
};
