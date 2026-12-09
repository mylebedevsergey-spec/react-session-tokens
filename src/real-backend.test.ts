// Те же сценарии на настоящем FastAPI из server/. Запуск:
//   cd server && ACCESS_TTL=2 CORS_ORIGINS=http://localhost:3000 uvicorn main:app --port 8000
//   (jsdom в Vitest шлёт запросы с origin http://localhost:3000)
//   VITE_API_URL=http://127.0.0.1:8000 npx vitest run src/real-backend.test.ts
import { api } from './api/client';
import { tokens } from './api/tokens';
import { useAuthStore } from './store/auth';

const store = () => useAuthStore.getState();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe.skipIf(!import.meta.env.VITE_API_URL)('сессия на FastAPI', () => {
  beforeEach(() => localStorage.clear());

  test('вход, токен в запросе, refresh после истечения, выход', async () => {
    expect(await store().login('student', 'react2026')).toBe(true);
    expect(store().user?.name).toBe('Сергей Лебедев');
    const first = tokens.access();
    await sleep(3000); // ACCESS_TTL=2
    const r = await api.get('/secret-notes');
    expect(r.status).toBe(200);
    expect(tokens.access()).not.toBe(first);
    await store().logout();
    expect(tokens.access()).toBeNull();
  }, 15000);

  test('F5: restore по токенам из localStorage', async () => {
    await store().login('student', 'react2026');
    useAuthStore.setState({ user: null, status: 'checking' });
    await store().restore();
    expect(store().status).toBe('authenticated');
  });

  test('испорченный refresh после истечения access отправляет в гости', async () => {
    await store().login('student', 'react2026');
    localStorage.setItem('refresh_token', 'broken');
    await sleep(3000);
    await expect(api.get('/secret-notes')).rejects.toBeTruthy();
    expect(store().status).toBe('anonymous');
    expect(tokens.refresh()).toBeNull();
  }, 15000);
});
