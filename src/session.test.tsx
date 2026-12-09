// Тесты на имитации сервера в браузере (mockAdapter). Запуск: npm test
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { api } from './api/client';
import { MOCK_ACCESS_TTL_MS, revokeAllMockRefresh } from './api/mockAdapter';
import { tokens } from './api/tokens';
import { AppRoutes } from './App';
import { useAuthStore } from './store/auth';

const store = () => useAuthStore.getState();
const login = () => store().login('student', 'react2026');

describe.skipIf(!!import.meta.env.VITE_API_URL)('сессия на mockAdapter', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({ user: null, status: 'anonymous', error: null });
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => vi.useRealTimers());

  test('вход сохраняет access и refresh', async () => {
    expect(await login()).toBe(true);
    expect(tokens.access()).toMatch(/^mock-access\./);
    expect(tokens.refresh()).toMatch(/^mock-refresh\./);
    expect(store().status).toBe('authenticated');
    expect(store().user?.username).toBe('student');
  });

  test('неверный пароль не сохраняет токены', async () => {
    expect(await store().login('student', 'nope')).toBe(false);
    expect(tokens.access()).toBeNull();
    expect(store().error).toBe('Неверный логин или пароль');
  });

  test('интерсептор ставит Authorization в каждый запрос', async () => {
    await login();
    const r = await api.get('/secret-notes');
    expect(String(r.config.headers.Authorization)).toBe(`Bearer ${tokens.access()}`);
  });

  test('истёкший access обновляется через refresh, запрос повторяется', async () => {
    await login();
    const oldAccess = tokens.access();
    const oldRefresh = tokens.refresh();
    vi.setSystemTime(Date.now() + MOCK_ACCESS_TTL_MS + 1000);
    const r = await api.get('/secret-notes');
    expect(r.status).toBe(200);
    expect(tokens.access()).not.toBe(oldAccess);
    expect(tokens.refresh()).not.toBe(oldRefresh);
  });

  test('параллельные 401 делают один refresh', async () => {
    await login();
    vi.setSystemTime(Date.now() + MOCK_ACCESS_TTL_MS + 1000);
    const results = await Promise.all([api.get('/secret-notes'), api.get('/auth/me'), api.get('/secret-notes')]);
    expect(results.every((r) => r.status === 200)).toBe(true);
    // refresh одноразовый: если бы ушло три refresh, два из них получили бы 401
  });

  test('недействительный refresh чистит сессию', async () => {
    await login();
    revokeAllMockRefresh();
    vi.setSystemTime(Date.now() + MOCK_ACCESS_TTL_MS + 1000);
    await expect(api.get('/secret-notes')).rejects.toBeTruthy();
    expect(tokens.access()).toBeNull();
    expect(tokens.refresh()).toBeNull();
    expect(store().status).toBe('anonymous');
  });

  test('после F5 сессия восстанавливается по токенам из localStorage', async () => {
    await login();
    useAuthStore.setState({ user: null, status: 'checking' });
    await store().restore();
    expect(store().status).toBe('authenticated');
    expect(store().user?.name).toBe('Сергей Лебедев');
  });

  test('без токенов restore оставляет гостем', async () => {
    useAuthStore.setState({ status: 'checking' });
    await store().restore();
    expect(store().status).toBe('anonymous');
  });

  test('выход удаляет оба токена и сбрасывает состояние', async () => {
    await login();
    await store().logout();
    expect(tokens.access()).toBeNull();
    expect(tokens.refresh()).toBeNull();
    expect(store().user).toBeNull();
    expect(store().status).toBe('anonymous');
  });

  test('гостя с /profile уводит на страницу входа', () => {
    render(
      <MemoryRouter initialEntries={['/profile']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Вход' })).toBeTruthy();
  });
});
