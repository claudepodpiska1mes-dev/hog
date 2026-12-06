import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import './AdminStats.css';

const LABELS = {
  total_players: 'Всего игроков',
  blocked_players: 'Заблокировано',
  active_last_24h: 'Активны за 24ч',
  solved_challenges: 'Испытаний решено',
  successful_minigames: 'Мини-игр пройдено',
  pending_purchases: 'Заявок на покупку',
};

export default function AdminStats() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.rpc('admin_stats').then(({ data, error: err }) => {
      if (err) {
        setError('Не удалось загрузить статистику.');
        return;
      }
      setStats(data);
    });
  }, []);

  if (error) return <p>{error}</p>;
  if (!stats) return <p>Загрузка…</p>;

  return (
    <div className="admin-stats">
      <h1>Статистика</h1>
      <div className="admin-stats__grid">
        {Object.entries(LABELS).map(([key, label]) => (
          <div key={key} className="admin-stats__tile">
            <strong>{stats[key]}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <div className="admin-stats__houses">
        <h2>По факультетам</h2>
        <ul>
          {Object.entries(stats.by_house ?? {}).map(([house, count]) => (
            <li key={house}>{house}: {count}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
