import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../lib/api';

export function useHealthCheck() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const checkHealth = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await apiClient.get('/health');
      setData(response.data?.data ?? null);
    } catch (err) {
      setData(null);
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  return { data, error, isLoading, refetch: checkHealth };
}
