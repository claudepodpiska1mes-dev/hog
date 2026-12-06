import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { createAdmin } from '../lib/adminUsers.js';
import GoldButton from '../components/GoldButton.jsx';
import './AdminAdmins.css';

const PERMS = ['players', 'stars', 'sorting', 'challenges', 'minigames', 'shop', 'event', 'stats', 'admins'];

export default function AdminAdmins() {
  const [admins, setAdmins] = useState(null);
  const [error, setError] = useState('');
  const [login, setLogin] = useState('');
  const [name, setName] = useState('');
  const [perms, setPerms] = useState([]);
  const [creating, setCreating] = useState(false);
  const [createdPassword, setCreatedPassword] = useState(null);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('profiles')
      .select('id, login, display_name, role, admin_permissions')
      .in('role', ['admin', 'superadmin'])
      .order('display_name');
    if (err) {
      setError('Не удалось загрузить список админов.');
      return;
    }
    setAdmins(data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e) {
    e.preventDefault();
    setCreating(true);
    setError('');
    setCreatedPassword(null);
    try {
      const res = await createAdmin({ login, display_name: name, admin_permissions: perms });
      setCreatedPassword(res.password);
      setLogin('');
      setName('');
      setPerms([]);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function updatePerms(adminId, perm, checked) {
    const admin = admins.find((a) => a.id === adminId);
    const next = checked ? [...admin.admin_permissions, perm] : admin.admin_permissions.filter((p) => p !== perm);
    const { error: err } = await supabase.from('profiles').update({ admin_permissions: next }).eq('id', adminId);
    if (err) setError('Не удалось изменить права.');
    else load();
  }

  if (!admins) return <p>{error || 'Загрузка…'}</p>;

  return (
    <div className="admin-admins">
      <h1>Админы</h1>
      {error && <p className="admin-admins__error">{error}</p>}

      <form onSubmit={handleCreate} className="admin-admins__create">
        <h2>Новый админ</h2>
        <input placeholder="Логин" value={login} onChange={(e) => setLogin(e.target.value)} required />
        <input placeholder="Имя" value={name} onChange={(e) => setName(e.target.value)} required />
        <div className="admin-admins__perms">
          {PERMS.map((p) => (
            <label key={p}>
              <input
                type="checkbox"
                checked={perms.includes(p)}
                onChange={(e) => setPerms((prev) => (e.target.checked ? [...prev, p] : prev.filter((x) => x !== p)))}
              />
              {p}
            </label>
          ))}
        </div>
        <GoldButton type="submit" disabled={creating}>Создать</GoldButton>
        {createdPassword && <p className="admin-admins__password">Пароль (сохрани сейчас): <strong>{createdPassword}</strong></p>}
      </form>

      <section>
        <h2>Существующие админы</h2>
        <ul className="admin-admins__list">
          {admins.map((a) => (
            <li key={a.id}>
              <div className="admin-admins__row-head">
                <strong>{a.display_name}</strong> ({a.login}) — {a.role}
              </div>
              {a.role === 'superadmin' ? (
                <span className="admin-admins__all">все права</span>
              ) : (
                <div className="admin-admins__perms">
                  {PERMS.map((p) => (
                    <label key={p}>
                      <input
                        type="checkbox"
                        checked={a.admin_permissions.includes(p)}
                        onChange={(e) => updatePerms(a.id, p, e.target.checked)}
                      />
                      {p}
                    </label>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
