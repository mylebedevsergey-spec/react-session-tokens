import { create } from 'zustand';
import { api, authClient, setOnAuthFailure } from '../api/client';
import { tokens, type TokenPair } from '../api/tokens';

export interface User {
  id: number;
  name: string;
  username: string;
}

type Status = 'checking' | 'authenticated' | 'anonymous';

interface AuthState {
  user: User | null;
  status: Status;
  error: string | null;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  restore: () => Promise<void>;
  reset: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  status: 'checking',
  error: null,

  async login(username, password) {
    set({ error: null });
    try {
      const { data } = await authClient.post<TokenPair>('/auth/login', { username, password });
      tokens.save(data);
      const me = await api.get<User>('/auth/me');
      set({ user: me.data, status: 'authenticated' });
      return true;
    } catch {
      tokens.clear();
      set({ user: null, status: 'anonymous', error: 'Неверный логин или пароль' });
      return false;
    }
  },

  async logout() {
    const refresh = tokens.refresh();
    tokens.clear();
    set({ user: null, status: 'anonymous', error: null });
    if (refresh) await authClient.post('/auth/logout', { refresh_token: refresh }).catch(() => {});
  },

  // F5: если в localStorage есть токены, спрашиваем /auth/me. Истёкший access обновит интерсептор.
  async restore() {
    if (!tokens.access() && !tokens.refresh()) {
      set({ status: 'anonymous' });
      return;
    }
    try {
      const me = await api.get<User>('/auth/me');
      set({ user: me.data, status: 'authenticated' });
    } catch {
      tokens.clear();
      set({ user: null, status: 'anonymous' });
    }
  },

  reset: () => set({ user: null, status: 'anonymous', error: null }),
}));

setOnAuthFailure(() => useAuthStore.getState().reset());
