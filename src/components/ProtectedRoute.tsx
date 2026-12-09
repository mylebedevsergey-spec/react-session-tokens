import type { ReactElement } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/auth';

export function ProtectedRoute({ children }: { children: ReactElement }) {
  const status = useAuthStore((s) => s.status);
  const location = useLocation();
  if (status === 'checking') return <p>Проверяю сессию…</p>;
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}
