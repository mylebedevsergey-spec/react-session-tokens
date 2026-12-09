import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { USING_MOCK } from '../api/client';
import { useAuthStore } from '../store/auth';

export function LoginPage() {
  const { login, error, status } = useAuthStore();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/profile';
  const [username, setUsername] = useState('student');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  if (status === 'authenticated') return <Navigate to={from} replace />;

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    const ok = await login(username, password);
    setBusy(false);
    if (ok) navigate(from, { replace: true });
  };

  return (
    <form onSubmit={submit} className="card">
      <h1>Вход</h1>
      <label>
        Логин <input value={username} onChange={(e) => setUsername(e.target.value)} />
      </label>
      <label>
        Пароль <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="react2026" />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" disabled={busy}>{busy ? 'Вхожу…' : 'Войти'}</button>
      <p className="hint">
        Учебная учётка student / react2026.{' '}
        {USING_MOCK ? 'Сервер имитируется в браузере.' : 'Запросы идут на FastAPI.'}
      </p>
    </form>
  );
}
