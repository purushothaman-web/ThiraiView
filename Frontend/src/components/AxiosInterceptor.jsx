import { useEffect, useRef } from 'react';
import axios from 'axios';
import apiClient from '../api/axiosInstance';
import { useToastNotifications } from '../hooks/useToast';

const AxiosInterceptor = () => {
  const { showError } = useToastNotifications();
  const interceptorId = useRef(null);

  useEffect(() => {
    interceptorId.current = apiClient.interceptors.response.use(
      (response) => response,
      (error) => {
        if (axios.isCancel(error) || error?.code === 'ERR_CANCELED') {
          return Promise.reject(error);
        }
        if (error?.config?.suppressToast) {
          return Promise.reject(error);
        }
        if (!error?.response) {
          showError('Network connection unavailable. Please retry.');
        } else if (error.response.status === 429) {
          const retryAfter = error.response.data?.retryAfter;
          showError(retryAfter ? `Too many requests. Try again in ${retryAfter}s.` : 'Rate limit reached. Please wait a moment.');
        }
        return Promise.reject(error);
      }
    );

    return () => {
      if (interceptorId.current !== null) {
        apiClient.interceptors.response.eject(interceptorId.current);
      }
    };
  }, [showError]);

  return null;
};

export default AxiosInterceptor;
