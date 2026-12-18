import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { supabase } from '../lib/supabase.js';
import { useRealtimeRefresh } from '../lib/useRealtimeRefresh.js';
import Parchment from '../components/Parchment.jsx';
import StarBadge from '../components/StarBadge.jsx';
import HouseCrest from '../components/HouseCrest.jsx';
import GoldButton from '../components/GoldButton.jsx';
import './Cabinet.css';

export default function Cabinet() {
  const { profile } = useAuth();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    Promise.all([
      supabase.from('star_transactions').select('amount').eq('user_id', profile.id),
      supabase.from('leaderboard_players').select('rank').eq('id', profile.id).maybeSingle(),
      supabase.from('challenge_progress').select('id', { count: 'exact', head: true }).eq('user_id', profile.id).not('solved_at', 'is', null),
      supabase.from('minigame_sessions').select('id', { count: 'exact', head: true }).eq('user_id', profile.id).eq('success', true),
    ]).then(([tx, rank, solved, minigames]) => {
      if (tx.error) {
        setError('Не удалось загрузить данные кабинета.');
        return;
      }
      setStats({
        balance: tx.data.reduce((sum, row) => sum + row.amount, 0),
        rank: rank.data?.rank ?? null,
        solvedChallenges: solved.count ?? 0,
        completedMinigames: minigames.count ?? 0,
      });
    });
  }, [profile.id]);

  useEffect(() => {
    load();
  }, [load]);

  // Админ начислил/списал звёзды (или это произошло через другое действие в другой вкладке) —
  // баланс и место в рейтинге обновляются без перезагрузки страницы.
  useRealtimeRefresh('cabinet-page', ['star_transactions'], load);

  return (
    <div className="cabinet container fade-in">
      <h1 className="cabinet__title">Привет, {profile.display_name}!</h1>

      {profile.house ? (
        <Parchment className="cabinet__house">
          <HouseCrest house={profile.house} size="lg" />
          <div>
            <h2>Твой факультет</h2>
            <p>Распределение пройдено.</p>
          </div>
        </Parchment>
      ) : (
        <Parchment className="cabinet__house">
          <div>
            <h2>Распределение ждёт тебя</h2>
            <p>Пройди тест и узнай свой факультет.</p>
          </div>
          <GoldButton as={Link} to="/sorting">
            Пройти распределение
          </GoldButton>
        </Parchment>
      )}

      {error && <p className="cabinet__error">{error}</p>}
      {stats && (
        <div className="cabinet__grid">
          <Parchment className="cabinet__tile">
            <StarBadge amount={stats.balance} title="Текущий баланс звёзд" />
            <span className="cabinet__tile-label">баланс звёзд</span>
          </Parchment>
          <Parchment className="cabinet__tile">
            <strong>{stats.rank ?? '—'}</strong>
            <span className="cabinet__tile-label">место в рейтинге</span>
          </Parchment>
          <Parchment className="cabinet__tile">
            <strong>{stats.solvedChallenges}</strong>
            <span className="cabinet__tile-label">испытаний решено</span>
          </Parchment>
          <Parchment className="cabinet__tile">
            <strong>{stats.completedMinigames}</strong>
            <span className="cabinet__tile-label">мини-игр пройдено</span>
          </Parchment>
        </div>
      )}
    </div>
  );
}
