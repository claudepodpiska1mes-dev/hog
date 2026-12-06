import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { supabase } from '../lib/supabase.js';
import { useRealtimeRefresh } from '../lib/useRealtimeRefresh.js';
import Parchment from '../components/Parchment.jsx';
import CandleLoader from '../components/CandleLoader.jsx';
import './Challenges.css';

export default function Challenges() {
  const { profile } = useAuth();
  const [categories, setCategories] = useState(null);
  const [progressByChallenge, setProgressByChallenge] = useState({});
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    // RLS уже отдаёт студенту только открытые категории/задания — здесь ничего
    // дополнительно фильтровать не нужно.
    const [{ data: cats, error: catsErr }, { data: chals, error: chalsErr }, { data: progress, error: progErr }] =
      await Promise.all([
        supabase.from('challenge_categories').select('id, title, position').order('position'),
        supabase.from('challenges').select('id, category_id, title, base_reward, position').order('position'),
        supabase.from('challenge_progress').select('challenge_id, solved_at, reward').eq('user_id', profile.id),
      ]);

    if (catsErr || chalsErr || progErr) {
      setError('Не удалось загрузить испытания.');
      return;
    }

    const progressMap = Object.fromEntries(progress.map((p) => [p.challenge_id, p]));
    setProgressByChallenge(progressMap);
    setCategories(
      cats.map((cat) => ({
        ...cat,
        challenges: chals.filter((c) => c.category_id === cat.id),
      })),
    );
  }, [profile.id]);

  useEffect(() => {
    load();
  }, [load]);

  // Админ открыл/закрыл категорию или задание — список обновляется без перезагрузки страницы.
  useRealtimeRefresh('challenges-page', ['challenges', 'challenge_categories'], load);

  if (error) {
    return (
      <div className="challenges container">
        <Parchment><p>{error}</p></Parchment>
      </div>
    );
  }

  if (!categories) return <CandleLoader label="Открываем свиток с испытаниями…" />;

  const openCategories = categories.filter((c) => c.challenges.length > 0);

  return (
    <div className="challenges container fade-in">
      <h1 className="challenges__title">Испытания</h1>
      {openCategories.length === 0 && (
        <Parchment><p>Пока нет открытых испытаний. Загляни позже.</p></Parchment>
      )}
      {openCategories.map((cat) => (
        <section key={cat.id} className="challenges__category">
          <h2>{cat.title}</h2>
          <div className="challenges__list">
            {cat.challenges.map((ch) => {
              const progress = progressByChallenge[ch.id];
              const solved = Boolean(progress?.solved_at);
              return (
                <Link key={ch.id} to={`/challenges/${ch.id}`} className="challenges__item">
                  <span>{ch.title}</span>
                  <span className={`challenges__status${solved ? ' challenges__status--solved' : ''}`}>
                    {solved ? `✓ +${progress.reward} ⭐` : `${ch.base_reward} ⭐`}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
