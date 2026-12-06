import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import './AppNav.css';

const MOBILE_ITEMS = [
  { to: '/cabinet', icon: '🏰', label: 'Главная' },
  { to: '/challenges', icon: '📜', label: 'Испытания' },
  { to: '/minigames', icon: '🎲', label: 'Игры' },
  { to: '/leaderboard', icon: '🏆', label: 'Рейтинг' },
  { to: '/more', icon: '⋯', label: 'Ещё' },
];

const DESKTOP_ITEMS = [
  { to: '/cabinet', icon: '🏰', label: 'Главная' },
  { to: '/challenges', icon: '📜', label: 'Испытания' },
  { to: '/minigames', icon: '🎲', label: 'Мини-игры' },
  { to: '/shop', icon: '💰', label: 'Магазин' },
  { to: '/leaderboard', icon: '🏆', label: 'Рейтинг' },
  { to: '/history', icon: '📖', label: 'История' },
  { to: '/profile', icon: '🪄', label: 'Профиль' },
];

function NavItem({ to, icon, label }) {
  return (
    <NavLink to={to} className={({ isActive }) => `app-nav__item${isActive ? ' app-nav__item--active' : ''}`}>
      <span className="app-nav__icon" aria-hidden="true">{icon}</span>
      <span className="app-nav__label">{label}</span>
    </NavLink>
  );
}

/** Единая точка истины по разметке: < 1024px — нижняя панель, >= 1024px — боковое меню. */
export default function AppNav() {
  const { signOut } = useAuth();

  return (
    <>
      <nav className="app-nav app-nav--bottom" aria-label="Основная навигация">
        {MOBILE_ITEMS.map((item) => (
          <NavItem key={item.to} {...item} />
        ))}
      </nav>
      <nav className="app-nav app-nav--side" aria-label="Основная навигация">
        {DESKTOP_ITEMS.map((item) => (
          <NavItem key={item.to} {...item} />
        ))}
        <button type="button" className="app-nav__item app-nav__item--signout" onClick={signOut}>
          <span className="app-nav__icon" aria-hidden="true">🚪</span>
          <span className="app-nav__label">Выйти</span>
        </button>
      </nav>
    </>
  );
}
