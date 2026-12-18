import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { createUser, createUsersBatch, resetPassword, blockUser, unblockUser } from '../lib/adminUsers.js';
import { parsePlayersCsv } from '../lib/csv.js';
import GoldButton from '../components/GoldButton.jsx';
import './AdminPlayers.css';

export default function AdminPlayers() {
  const [players, setPlayers] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const [singleLogin, setSingleLogin] = useState('');
  const [singleName, setSingleName] = useState('');
  const [csvText, setCsvText] = useState('');
  const [createResults, setCreateResults] = useState(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('profiles')
      .select('id, login, display_name, house, is_blocked, sorting_allowed')
      .eq('role', 'student')
      .order('display_name');
    if (err) {
      setError('Не удалось загрузить список игроков.');
      return;
    }
    setPlayers(data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreateSingle(e) {
    e.preventDefault();
    setCreating(true);
    setError('');
    try {
      const res = await createUser({ login: singleLogin, display_name: singleName });
      setCreateResults([res]);
      setSingleLogin('');
      setSingleName('');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function handleCreateBatch() {
    setCreating(true);
    setError('');
    try {
      const rows = parsePlayersCsv(csvText);
      if (rows.length === 0) {
        setError('Не нашёл ни одной строки вида login,Имя');
        return;
      }
      const { results } = await createUsersBatch(rows);
      setCreateResults(results);
      setCsvText('');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function handleAction(id, action) {
    setBusyId(id);
    setError('');
    try {
      if (action === 'block') await blockUser(id);
      if (action === 'unblock') await unblockUser(id);
      if (action === 'reset') {
        const { new_password } = await resetPassword(id);
        setCreateResults([{ login: players.find((p) => p.id === id)?.login, ok: true, password: new_password }]);
      }
      if (action === 'resort') {
        const { error: err } = await supabase.rpc('admin_allow_resort', { p_user_id: id });
        if (err) throw err;
      }
      if (action === 'stars') {
        const amountStr = window.prompt('На сколько звёзд изменить баланс? (отрицательное число — списать)');
        if (amountStr === null) return;
        const amount = Number(amountStr.replace(',', '.'));
        if (!Number.isFinite(amount) || amount === 0) {
          setError('Нужно ненулевое число.');
          return;
        }
        const reason = window.prompt('Причина (покажется игроку в истории):') || 'Корректировка администратора';
        const countsForRating = window.confirm('Засчитывать в рейтинг? ОК — да, Отмена — нет (как бонус за покупку)');
        const { error: err } = await supabase.rpc('admin_adjust_stars', {
          p_user_id: id,
          p_amount: amount,
          p_reason: reason,
          p_counts_for_rating: countsForRating,
        });
        if (err) throw err;
      }
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="admin-players">
      <h1>Игроки</h1>
      {error && <p className="admin-players__error">{error}</p>}

      <section className="admin-players__create">
        <h2>Создать одного</h2>
        <form onSubmit={handleCreateSingle} className="admin-players__create-form">
          <input placeholder="Логин" value={singleLogin} onChange={(e) => setSingleLogin(e.target.value)} required />
          <input placeholder="Имя" value={singleName} onChange={(e) => setSingleName(e.target.value)} required />
          <GoldButton type="submit" disabled={creating}>Создать</GoldButton>
        </form>

        <h2>Создать списком (CSV)</h2>
        <p className="admin-players__hint">Одна строка на игрока: <code>логин,Имя</code> (пароль необязателен третьим полем).</p>
        <textarea
          rows={5}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder={'harry,Гарри Поттер\nhermione,Гермиона Грейнджер'}
        />
        <GoldButton onClick={handleCreateBatch} disabled={creating || !csvText.trim()}>
          Загрузить список
        </GoldButton>

        {createResults && (
          <div className="admin-players__results">
            <h3>Результат — сохрани пароли, они больше не показываются:</h3>
            <ul>
              {createResults.map((r, i) => (
                <li key={i}>
                  {r.ok ? `${r.login}: пароль ${r.password}` : `${r.login}: ошибка — ${r.error}`}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section>
        <h2>Все игроки {players ? `(${players.length})` : ''}</h2>
        {!players ? (
          <p>Загрузка…</p>
        ) : (
          <div className="admin-players__table-wrap">
            <table className="admin-players__table">
              <thead>
                <tr>
                  <th>Имя</th>
                  <th>Логин</th>
                  <th>Факультет</th>
                  <th>Статус</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {players.map((p) => (
                  <tr key={p.id}>
                    <td>{p.display_name}</td>
                    <td>{p.login}</td>
                    <td>{p.house ?? '—'}</td>
                    <td>{p.is_blocked ? 'Блокирован' : 'Активен'}</td>
                    <td className="admin-players__actions">
                      <GoldButton
                        size="sm"
                        variant={p.is_blocked ? 'secondary' : 'danger'}
                        disabled={busyId === p.id}
                        onClick={() => handleAction(p.id, p.is_blocked ? 'unblock' : 'block')}
                      >
                        {p.is_blocked ? 'Разблокировать' : 'Блокировать'}
                      </GoldButton>
                      <GoldButton size="sm" variant="secondary" disabled={busyId === p.id} onClick={() => handleAction(p.id, 'reset')}>
                        Сбросить пароль
                      </GoldButton>
                      <GoldButton size="sm" variant="secondary" disabled={busyId === p.id} onClick={() => handleAction(p.id, 'stars')}>
                        Звёзды
                      </GoldButton>
                      {p.house && !p.sorting_allowed && (
                        <GoldButton size="sm" variant="secondary" disabled={busyId === p.id} onClick={() => handleAction(p.id, 'resort')}>
                          Разрешить пересортировку
                        </GoldButton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
