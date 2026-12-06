import { Outlet } from 'react-router-dom';
import AppNav from './AppNav.jsx';
import './AppLayout.css';

/** Оболочка авторизованных страниц игрока: контент + отзывчивая навигация. */
export default function AppLayout() {
  return (
    <div className="app-layout">
      <AppNav />
      <main className="app-layout__content">
        <Outlet />
      </main>
    </div>
  );
}
