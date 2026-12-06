import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { translateError } from '../lib/errors.js';
import GoldButton from '../components/GoldButton.jsx';
import './Login.css';

export default function Login() {
  const { signInWithLogin, isSupabaseConfigured } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!isSupabaseConfigured) {
      setError('Бэкенд проекта ещё не настроен (нет .env с ключами Supabase). Это нормально на этапе разработки.');
      return;
    }

    setSubmitting(true);
    try {
      await signInWithLogin(login, password);
      navigate(location.state?.from?.pathname ?? '/cabinet', { replace: true });
    } catch (err) {
      setError(err.message === 'Invalid login credentials' ? 'Неверный логин или пароль.' : translateError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login fade-in">
      <div className="login__card">
        <h1>Вход в Хогвартс</h1>
        <form onSubmit={handleSubmit} className="login__form">
          <label className="login__field">
            Логин
            <input
              type="text"
              autoComplete="username"
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              required
            />
          </label>
          <label className="login__field">
            Пароль
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          {error && <p className="login__error" role="alert">{error}</p>}
          <GoldButton type="submit" disabled={submitting}>
            {submitting ? 'Входим…' : 'Войти'}
          </GoldButton>
        </form>
      </div>
    </main>
  );
}
