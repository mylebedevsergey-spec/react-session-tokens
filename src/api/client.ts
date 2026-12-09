import axios, { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { mockAdapter } from './mockAdapter';
import { tokens, type TokenPair } from './tokens';

export const API_URL = import.meta.env.VITE_API_URL ?? '';
export const USING_MOCK = !API_URL;

const base = { baseURL: API_URL || '/api', adapter: USING_MOCK ? mockAdapter : undefined };

// Основной клиент с интерсепторами
export const api: AxiosInstance = axios.create(base);
// Отдельный клиент для refresh, чтобы не уйти в бесконечный цикл интерсепторов
const bare: AxiosInstance = axios.create(base);

let onAuthFailure: () => void = () => {};
export const setOnAuthFailure = (fn: () => void) => {
  onAuthFailure = fn;
};

// 1. Каждый запрос получает access-токен в заголовке Authorization
api.interceptors.request.use((config) => {
  const access = tokens.access();
  if (access) config.headers.set('Authorization', `Bearer ${access}`);
  return config;
});

// Несколько параллельных 401 ждут один и тот же запрос /auth/refresh
let refreshing: Promise<string> | null = null;

async function refreshAccess(): Promise<string> {
  const refresh = tokens.refresh();
  if (!refresh) throw new Error('нет refresh-токена');
  const { data } = await bare.post<TokenPair>('/auth/refresh', { refresh_token: refresh });
  tokens.save(data);
  return data.access_token;
}

type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean };

// 2. На 401 пробуем обновить access-токен и повторить исходный запрос один раз
api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const original = error.config as RetryConfig | undefined;
    const isAuthCall = original?.url?.includes('/auth/login') || original?.url?.includes('/auth/refresh');
    if (error.response?.status !== 401 || !original || original._retry || isAuthCall) {
      throw error;
    }
    original._retry = true;
    try {
      refreshing ??= refreshAccess().finally(() => {
        refreshing = null;
      });
      const access = await refreshing;
      original.headers.set('Authorization', `Bearer ${access}`);
      return api(original);
    } catch {
      // Обновить не вышло: чистим сессию, защищённые маршруты отправят на /login
      tokens.clear();
      onAuthFailure();
      throw error;
    }
  },
);

export { bare as authClient };
