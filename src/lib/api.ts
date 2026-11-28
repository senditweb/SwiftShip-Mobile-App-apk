import axios from 'axios';
import { useAuth } from './auth-store';

export const API_BASE_URL = 'https://app.swiftship.sendit.co.in';

export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

const resolvedBaseUrl =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() ||
  (isCapacitorNative() ? API_BASE_URL : '');

export const api = axios.create({
  baseURL: resolvedBaseUrl,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

api.interceptors.request.use((config) => {
  let token = useAuth.getState().token;
  if (!token) {
    try {
      token = localStorage.getItem('swiftship_token');
    } catch (e) {
      token = null;
    }
  }
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const requestUrl = error.config?.url ?? '';
      if (!requestUrl.includes('/api/auth/login')) {
        useAuth.getState().logout();
      }
    }
    return Promise.reject(error);
  }
);

export function getApiErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as Record<string, unknown> | undefined;
    if (data && typeof data === 'object') {
      const msg = data.message ?? data.error ?? data.detail;
      if (typeof msg === 'string' && msg.trim()) {
        return msg;
      }
    }
    if (!err.response) {
      return 'Unable to reach https://app.swiftship.sendit.co.in. Check internet connectivity or server CORS policy.';
    }
    return `Request failed (${err.response.status})`;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'An unexpected error occurred.';
}
