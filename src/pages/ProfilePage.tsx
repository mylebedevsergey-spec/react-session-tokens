import { useState } from 'react';
import { api } from '../api/client';
import { tokens } from '../api/tokens';
import { useAuthStore } from '../store/auth';

interface Note {
  id: number;
  text: string;
}

export function ProfilePage() {
  const { user, logout } = useAuthStore();
  const [notes, setNotes] = useState<Note[]>([]);
  const [log, setLog] = useState<string[]>([]);

  const load = async () => {
    const before = tokens.access();
    try {
      const { data } = await api.get<Note[]>('/secret-notes');
      setNotes(data);
      const refreshed = before !== tokens.access();
      setLog((l) => [`${new Date().toLocaleTimeString()} заметки получены${refreshed ? ', access-токен обновлён через refresh' : ''}`, ...l]);
    } catch {
      setLog((l) => [`${new Date().toLocaleTimeString()} запрос не прошёл`, ...l]);
    }
  };

  return (
    <section className="card">
      <h1>Профиль</h1>
      <p data-testid="user">
        {user?.name} ({user?.username}), id {user?.id}
      </p>
      <p className="hint">Access-токен живёт 20 секунд. Подождите и нажмите кнопку, токен обновится сам.</p>
      <div className="row">
        <button onClick={load}>Загрузить заметки</button>
        <button onClick={() => void logout()}>Выйти</button>
      </div>
      <ul>{notes.map((n) => <li key={n.id}>{n.text}</li>)}</ul>
      <ul className="log">{log.map((l, i) => <li key={i}>{l}</li>)}</ul>
    </section>
  );
}
