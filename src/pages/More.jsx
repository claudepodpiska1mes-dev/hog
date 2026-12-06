import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import './More.css';

const LINKS = [
  { to: '/shop', icon: '💰', label: 'Магазин звёзд' },
  { to: '/history', icon: '📖', label: 'История операций' },
  { to: '/profile', icon: '🪄', label: 'Профиль' },
];

/** Пункт нижней навигации "Ещё" — остальные разделы, не влезающие в 5 слотов панели. */
export default function More() {
  const { signOut } = useAuth();

  return (
    <div className="more container fade-in">
      <nav className="more__list">
        {LINKS.map((link) => (
          <NavLink key={link.to} to={link.to} className="more__item">
            <span aria-hidden="true">{link.icon}</span>
            {link.label}
          </NavLink>
        ))}
        <button type="button" className="more__item more__item--danger" onClick={signOut}>
          <span aria-hidden="true">🚪</span>
          Выйти
        </button>
      </nav>
    </div>
  );
}
