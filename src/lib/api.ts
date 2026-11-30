import axios, { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { useAuth } from './auth-store';

export const API_BASE_URL = 'https://app.swiftship.sendit.co.in';

interface CapacitorHttpResponse {
  data: unknown;
  status: number;
  headers?: Record<string, string>;
  url?: string;
}

interface CapacitorHttpPlugin {
  request: (options: {
    url: string;
    method?: string;
    headers?: Record<string, string>;
    data?: unknown;
    connectTimeout?: number;
    readTimeout?: number;
  }) => Promise<CapacitorHttpResponse>;
}

interface CapacitorWindow {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      CapacitorHttp?: CapacitorHttpPlugin;
    };
  };
}

export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as CapacitorWindow).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

function getCapacitorHttp(): CapacitorHttpPlugin | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as CapacitorWindow).Capacitor?.Plugins?.CapacitorHttp;
}

const resolvedBaseUrl = isCapacitorNative()
  ? (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || API_BASE_URL
  : '';

const capacitorHttpAdapter = async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
  const capHttp = getCapacitorHttp();
  if (!isCapacitorNative() || !capHttp?.request) {
    return axios.getAdapter(['xhr', 'fetch'])(config);
  }

  const uri = axios.getUri({
    ...config,
    baseURL: config.baseURL || API_BASE_URL,
  });
  const fullUrl = /^https?:\/\//i.test(uri)
    ? uri
    : `${API_BASE_URL}${uri.startsWith('/') ? '' : '/'}${uri}`;

  try {
    const parsed = new URL(fullUrl);
    const host = parsed.hostname.toLowerCase();
    const isAllowedHost =
      host === 'app.swiftship.sendit.co.in' ||
      host.endsWith('.sendit.co.in') ||
      host === 'localhost' ||
      host === '127.0.0.1';

    if (!isAllowedHost) {
      throw new AxiosError(
        'Security policy violation: Outbound request to untrusted host rejected',
        AxiosError.ERR_BAD_REQUEST,
        config
      );
    }
  } catch (err) {
    if (err instanceof AxiosError) throw err;
    throw new AxiosError('Invalid target request URL', AxiosError.ERR_BAD_REQUEST, config);
  }

  const headers: Record<string, string> = {};
  const rawHeaders =
    config.headers && typeof (config.headers as { toJSON?: () => Record<string, unknown> }).toJSON === 'function'
      ? (config.headers as { toJSON: () => Record<string, unknown> }).toJSON()
      : ((config.headers as Record<string, unknown>) ?? {});

  for (const [k, v] of Object.entries(rawHeaders)) {
    if (v !== undefined && v !== null) {
      headers[k] = String(v);
    }
  }
  headers.Origin = API_BASE_URL;

  let payload: unknown = config.data;
  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
      try {
        payload = JSON.parse(payload);
      } catch {
        // Leave string body as-is
      }
    }
  }

  const timeoutMs = config.timeout || 20000;
  let capRes: CapacitorHttpResponse;
  try {
    capRes = await capHttp.request({
      url: fullUrl,
      method: (config.method || 'GET').toUpperCase(),
      headers,
      data: payload,
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
    });
  } catch (err) {
    throw new AxiosError(
      err instanceof Error ? err.message : 'Network Error',
      AxiosError.ERR_NETWORK,
      config
    );
  }

  let parsedData: unknown = capRes.data;
  if (typeof parsedData === 'string') {
    const trimmed = parsedData.trim();
    if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
      try {
        parsedData = JSON.parse(parsedData);
      } catch {
        // Leave raw text as-is
      }
    }
  }

  const response: AxiosResponse = {
    data: parsedData,
    status: capRes.status,
    statusText: String(capRes.status),
    headers: capRes.headers ?? {},
    config,
  };

  const validateStatus = config.validateStatus ?? ((status: number) => status >= 200 && status < 300);
  if (!validateStatus(capRes.status)) {
    throw new AxiosError(
      `Request failed with status code ${capRes.status}`,
      capRes.status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
      config,
      undefined,
      response
    );
  }

  return response;
};

export const api = axios.create({
  baseURL: resolvedBaseUrl,
  timeout: 20000,
  ...(isCapacitorNative() ? { adapter: capacitorHttpAdapter } : {}),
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
    } catch {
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

