# КТ 5. Управление сессией: вход, выход, refresh-токены

React 18, TypeScript, Vite, axios, Zustand, react-router-dom. Бэкенд на FastAPI в папке `server/`.
Живая страница https://mylebedevsergey-spec.github.io/react-session-tokens/ (логин student, пароль react2026).

На GitHub Pages Python-сервер не запустить, поэтому там запросы обслуживает `src/api/mockAdapter.ts`,
имитация сервера в браузере с той же логикой. Если задан `VITE_API_URL`, запросы идут на настоящий FastAPI.

| Требование | Где |
|---|---|
| Форма входа, `POST /auth/login`, сохранение access и refresh | `src/pages/LoginPage.tsx`, `src/store/auth.ts`, `src/api/tokens.ts` |
| Request-интерсептор добавляет `Authorization: Bearer` | `src/api/client.ts` |
| Response-интерсептор на 401 вызывает `/auth/refresh` и повторяет запрос, параллельные 401 ждут один refresh | `src/api/client.ts` |
| Refresh не удался, токены чистятся, защищённый маршрут уводит на `/login` | `client.ts`, `src/components/ProtectedRoute.tsx` |
| F5, восстановление сессии по токенам из localStorage | `restore()` в `src/store/auth.ts`, вызов в `src/App.tsx` |
| Выход удаляет оба токена и сбрасывает Zustand | `logout()` в `src/store/auth.ts` |

Access-токен живёт 20 секунд (`ACCESS_TTL`), чтобы обновление было видно руками. Refresh одноразовый.

## Запуск с настоящим бэкендом

```bash
cd server
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --port 8000
# во втором терминале
npm install
VITE_API_URL=http://127.0.0.1:8000 npm run dev
```

## Тесты

```bash
npm test                         # 10 тестов на mockAdapter
cd server && pytest              # 7 тестов бэкенда
# те же сценарии на живом FastAPI
cd server && ACCESS_TTL=2 CORS_ORIGINS=http://localhost:3000 uvicorn main:app --port 8000
VITE_API_URL=http://127.0.0.1:8000 npx vitest run src/real-backend.test.ts
```
