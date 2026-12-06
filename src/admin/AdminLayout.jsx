import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { hasPerm } from '../lib/permissions.js';
import './AdminLayout.css';

const SECTIONS = [
  { to: '/admin/event', label: 'Мероприятие', perm: 'event' },
  { to: '/admin/players', label: 'Игроки', perm: 'players' },
  { to: '/admin/sorting', label: 'Распределение', perm: 'sorting' },
  { to: '/admin/challenges', label: 'Испытания', perm: 'challenges' },
  { to: '/admin/minigames', label: 'Мини-игры', perm: 'minigames' },
  { to: '/admin/shop', label: 'Магазин', perm: 'shop' },
  { to: '/admin/stats', label: 'Статистика', perm: 'stats' },
  { to: '/admin/admins', label: 'Админы', perm: 'admins' },
];

export default function AdminLayout() {
  const { profile, signOut } = useAuth();
  const visible = SECTIONS.filter((s) => hasPerm(profile, s.perm));

  return (
    <div className="admin-layout">
      <nav className="admin-layout__nav" aria-label="Разделы администратора">
        <p className="admin-layout__brand">Админ-панель</p>
        {visible.map((s) => (
          <NavLink key={s.to} to={s.to} className={({ isActive }) => `admin-layout__link${isActive ? ' admin-layout__link--active' : ''}`}>
            {s.label}
          </NavLink>
        ))}
        <button type="button" className="admin-layout__link admin-layout__signout" onClick={signOut}>
          Выйти
        </button>
      </nav>
      <main className="admin-layout__content">
        <Outlet />
      </main>
    </div>
  );
}
