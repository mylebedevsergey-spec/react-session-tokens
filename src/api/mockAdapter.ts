import { AxiosError, AxiosHeaders, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';

// Имитация бэкенда из папки server/ прямо в браузере.
// Нужна только для страницы на GitHub Pages, где Python-сервер не запустить.
// Логика та же: access живёт 20 секунд, refresh одноразовый.
export const MOCK_ACCESS_TTL_MS = 20_000;
const USER = { id: 1, name: 'Сергей Лебедев', username: 'student', password: 'react2026' };
// «База» выданных refresh-токенов. Хранится в localStorage, чтобы имитация сервера
// переживала перезагрузку страницы так же, как настоящий сервер.
const DB_KEY = 'mock-server-refresh';
const liveRefresh = {
  read: (): string[] => JSON.parse(localStorage.getItem(DB_KEY) ?? '[]') as string[],
  add(t: string) {
    localStorage.setItem(DB_KEY, JSON.stringify([...this.read(), t]));
  },
  delete(t: string) {
    const all = this.read();
    localStorage.setItem(DB_KEY, JSON.stringify(all.filter((x) => x !== t)));
    return all.includes(t);
  },
  clear: () => localStorage.removeItem(DB_KEY),
};

function issue() {
  const rnd = Math.random().toString(36).slice(2);
  const refresh = `mock-refresh.${rnd}`;
  liveRefresh.add(refresh);
  return { access_token: `mock-access.${Date.now() + MOCK_ACCESS_TTL_MS}.${rnd}`, refresh_token: refresh, token_type: 'bearer' };
}

function reply(config: InternalAxiosRequestConfig, status: number, data: unknown): AxiosResponse {
  const response: AxiosResponse = { data, status, statusText: String(status), headers: new AxiosHeaders(), config };
  if (status >= 400) {
    throw new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', config, null, response);
  }
  return response;
}

function accessValid(config: InternalAxiosRequestConfig) {
  const header = String(config.headers?.Authorization ?? '');
  const m = /^Bearer mock-access\.(\d+)\./.exec(header);
  return !!m && Number(m[1]) > Date.now();
}

export const mockAdapter: AxiosAdapter = async (config) => {
  await new Promise((r) => setTimeout(r, 150));
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : (config.data ?? {});
  const url = config.url ?? '';
  if (url.endsWith('/auth/login')) {
    return body.username === USER.username && body.password === USER.password
      ? reply(config, 200, issue())
      : reply(config, 401, { detail: 'wrong username or password' });
  }
  if (url.endsWith('/auth/refresh')) {
    if (!liveRefresh.delete(body.refresh_token)) return reply(config, 401, { detail: 'refresh token revoked' });
    return reply(config, 200, issue());
  }
  if (url.endsWith('/auth/logout')) {
    liveRefresh.delete(body.refresh_token);
    return reply(config, 204, null);
  }
  if (!accessValid(config)) return reply(config, 401, { detail: 'token expired' });
  if (url.endsWith('/auth/me')) return reply(config, 200, { id: USER.id, name: USER.name, username: USER.username });
  if (url.endsWith('/secret-notes')) {
    return reply(config, 200, [
      { id: 1, text: `Заметка для ${USER.name}` },
      { id: 2, text: `Время в браузере ${Math.floor(Date.now() / 1000)}` },
    ]);
  }
  return reply(config, 404, { detail: 'not found' });
};

// Для тестов: сделать refresh-токены недействительными
export const revokeAllMockRefresh = () => liveRefresh.clear();
