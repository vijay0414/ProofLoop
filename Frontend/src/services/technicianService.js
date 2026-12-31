import { apiClient } from '../lib/api';

export const technicianService = {
  async list(params = {}) {
    const response = await apiClient.get('/technicians', { params });
    return response.data;
  },

  async getById(id) {
    const response = await apiClient.get(`/technicians/${id}`);
    return response.data?.data ?? null;
  },

  async getJobs(id) {
    const response = await apiClient.get(`/technicians/${id}/jobs`);
    return response.data?.data ?? [];
  },

  async create(payload) {
    const response = await apiClient.post('/technicians', payload);
    return response.data;
  },

  async invite(payload) {
    const response = await apiClient.post('/technicians/invite', payload);
    return response.data;
  },

  async resendInvitation(id) {
    const response = await apiClient.post(`/technicians/${id}/resend-invitation`);
    return response.data;
  },

  async revokeInvitation(id) {
    const response = await apiClient.post(`/technicians/${id}/revoke-invitation`);
    return response.data;
  },

  async update(id, payload) {
    const response = await apiClient.patch(`/technicians/${id}`, payload);
    return response.data;
  },

  async remove(id) {
    const response = await apiClient.delete(`/technicians/${id}`);
    return response.data;
  },
};
