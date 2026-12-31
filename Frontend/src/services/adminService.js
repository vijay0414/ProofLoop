import { apiClient } from '../lib/api';

export const adminService = {
  async listUsers(params = {}) {
    const response = await apiClient.get('/admin/users', { params });
    return response.data;
  },

  async updateUserStatus(id, status) {
    const response = await apiClient.patch(`/admin/users/${id}/status`, { status });
    return response.data;
  },

  async deleteUser(id) {
    const response = await apiClient.delete(`/admin/users/${id}`);
    return response.data;
  },

  async listAuditLogs(limit = 20) {
    const response = await apiClient.get('/admin/audit-logs', { params: { limit } });
    return response.data?.data ?? [];
  },
};
