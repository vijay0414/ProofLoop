import { apiClient } from '../lib/api';

/**
 * Auth API service wired to Backend /api/auth/* endpoints.
 * Note: Backend auth routes will be implemented in the backend auth phase.
 */
export const authService = {
  async login(credentials) {
    const response = await apiClient.post('/auth/login', credentials);
    return response.data;
  },

  async register(payload) {
    const response = await apiClient.post('/auth/register', payload);
    return response.data;
  },

  async forgotPassword(payload) {
    const response = await apiClient.post('/auth/forgot-password', payload);
    return response.data;
  },

  async resetPassword(payload) {
    const response = await apiClient.post('/auth/reset-password', payload);
    return response.data;
  },

  async acceptInvitation(payload) {
    const response = await apiClient.post('/auth/accept-invitation', payload);
    return response.data;
  },

  async provisionAdmin(payload) {
    const response = await apiClient.post('/auth/admins', payload);
    return response.data;
  },

  async getCurrentUser() {
    const response = await apiClient.get('/auth/me');
    return response.data;
  },

  async logout() {
    const response = await apiClient.post('/auth/logout');
    return response.data;
  },
};
