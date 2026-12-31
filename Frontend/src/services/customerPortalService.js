import { apiClient } from '../lib/api';

export const customerPortalService = {
  async getProfile() {
    const response = await apiClient.get('/customer/profile');
    return response.data?.data ?? null;
  },

  async createServiceRequest(payload) {
    const response = await apiClient.post('/customer/service-requests', payload);
    return response.data;
  },

  async listServiceRequests(params = {}) {
    const response = await apiClient.get('/customer/service-requests', { params });
    return response.data;
  },

  async getServiceRequestById(id) {
    const response = await apiClient.get(`/customer/service-requests/${id}`);
    return response.data?.data ?? null;
  },
  async getDashboard() {
    const response = await apiClient.get('/customer/dashboard');
    return response.data?.data ?? null;
  },

  async updateProfile(payload) {
    const response = await apiClient.patch('/customer/profile', payload);
    return response.data;
  },

  async cancelServiceRequest(id) {
    const response = await apiClient.post(`/customer/service-requests/${id}/cancel`);
    return response.data;
  },

  async listApprovedReports() {
    const response = await apiClient.get('/customer/reports');
    return response.data?.data ?? [];
  },

  async listPayments(params = {}) {
    const response = await apiClient.get('/customer/payments', { params });
    return response.data?.data ?? [];
  },

  async listFeedback() {
    const response = await apiClient.get('/customer/feedback');
    return response.data?.data ?? { feedback: [], eligibleRequests: [] };
  },

  async submitFeedback(payload) {
    const response = await apiClient.post('/customer/feedback', payload);
    return response.data;
  },
};
