import { apiClient } from '../lib/api';

/**
 * Dashboard API service wired to planned Backend analytics & overview routes.
 * Returns raw backend responses; callers handle 404/network states honestly
 * without substituting mock data.
 */
export const dashboardService = {
  async getAdminOverview() {
    const response = await apiClient.get('/admin/dashboard/overview');
    return response.data?.data ?? null;
  },

  async getAdminActivities(params = {}) {
    const response = await apiClient.get('/admin/dashboard/activities', { params });
    return response.data?.data ?? null;
  },

  async getAdminCategoryDistribution() {
    const response = await apiClient.get('/admin/dashboard/categories');
    return response.data?.data ?? null;
  },

  async getAdminMonthlyStats(params = {}) {
    const response = await apiClient.get('/admin/dashboard/monthly-stats', { params });
    return response.data?.data ?? null;
  },

  async getTechnicianOverview(params = {}) {
    const response = await apiClient.get('/technician/dashboard/overview', { params });
    return response.data?.data ?? null;
  },

  async getTechnicianJobs(params = {}) {
    const response = await apiClient.get('/technician/jobs', { params });
    return response.data?.data ?? null;
  },

  async getTechnicianReports(params = {}) {
    const response = await apiClient.get('/technician/reports', { params });
    return response.data?.data ?? null;
  },

  async getNotifications() {
    const response = await apiClient.get('/notifications');
    return response.data?.data ?? null;
  },
};
