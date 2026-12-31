import { apiClient } from '../lib/api';

export const healthService = {
  async getStatus() {
    const response = await apiClient.get('/health');
    return response.data?.data ?? null;
  },
};
