import { apiClient } from '../lib/api';

export const evidenceService = {
  async list(params = {}) {
    const response = await apiClient.get('/evidence', { params });
    return response.data;
  },

  async uploadEvidence(formData, onUploadProgress) {
    const response = await apiClient.post('/evidence', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress: (event) => {
        if (onUploadProgress && event.total) {
          const percent = Math.round((event.loaded * 100) / event.total);
          onUploadProgress(percent);
        }
      },
    });
    return response.data;
  },

  async listObservations(params = {}) {
    const response = await apiClient.get('/evidence/observations', { params });
    return response.data?.data ?? [];
  },

  async createObservation(payload) {
    const response = await apiClient.post('/evidence/observations', payload);
    return response.data;
  },
};
