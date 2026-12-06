import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import CandleLoader from './CandleLoader.jsx';

const ADMIN_ROLES = ['admin', 'superadmin'];

/** Нужен вошедший пользователь с загруженным профилем (любая роль). */
export function RequireAuth() {
  const { user, profile, loading } = useAuth();
  const location = useLocation();

  if (loading) return <CandleLoader label="Открываем ворота замка…" />;
  if (!user || !profile) return <Navigate to="/login" state={{ from: location }} replace />;

  return <Outlet />;
}

/** Внутри RequireAuth: отправляет админов в /admin, студентов — дальше по маршруту. */
export function RequireStudent() {
  const { profile } = useAuth();
  if (ADMIN_ROLES.includes(profile.role)) return <Navigate to="/admin" replace />;
  return <Outlet />;
}

/** Внутри RequireAuth: только admin/superadmin, иначе — в кабинет студента. */
export function RequireAdmin() {
  const { profile } = useAuth();
  if (!ADMIN_ROLES.includes(profile.role)) return <Navigate to="/cabinet" replace />;
  return <Outlet />;
}
