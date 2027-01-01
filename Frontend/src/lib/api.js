import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('proofloop-token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const normalized = {
      status: error.response?.status ?? null,
      code: error.response?.data?.error?.code || error.code || 'NETWORK_ERROR',
      message:
        error.code === 'ECONNABORTED'
          ? 'The server is waking up (cold start). Please wait a few seconds and try again.'
          : error.response?.data?.error?.message ||
            error.message ||
            'Unable to reach the ProofLoop API server.',
      details: error.response?.data?.error?.details || null,
    };
    return Promise.reject(normalized);
  }
);

export { API_BASE_URL };
