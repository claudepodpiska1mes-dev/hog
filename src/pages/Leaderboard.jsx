import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { supabase } from '../lib/supabase.js';
import { HOUSES } from '../lib/houses.js';
import Parchment from '../components/Parchment.jsx';
import HouseCrest from '../components/HouseCrest.jsx';
import CandleLoader from '../components/CandleLoader.jsx';
import './Leaderboard.css';

// Рейтинг обновляется поллингом, не Realtime — по архитектуре это осознанно (не грузить
// 200 одновременных подключений построчным realtime ради таблицы, которая и так пересчитывает
// RANK() по всем игрокам на каждый запрос).
const POLL_INTERVAL_MS = 20_000;

export default function Leaderboard() {
  const { profile } = useAuth();
  const [tab, setTab] = useState('players');
  const [players, setPlayers] = useState(null);
  const [houses, setHouses] = useState(null);
  const [visible, setVisible] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('event_settings')
      .select('leaderboard_visible')
      .eq('id', true)
      .single();

    if (err) {
      setError('Не удалось загрузить рейтинг.');
      return;
    }
    setVisible(data.leaderboard_visible);
    if (!data.leaderboard_visible) return;

    const [p, h] = await Promise.all([
      supabase.from('leaderboard_players').select('*').order('rank'),
      supabase.from('leaderboard_houses').select('*').order('rank'),
    ]);
    if (p.error || h.error) {
      setError('Не удалось загрузить рейтинг.');
      return;
    }
    setPlayers(p.data);
    setHouses(h.data);
  }, []);

  useEffect(() => {
    load();
    const interval = setInterval(load, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [load]);

  if (visible === false) {
    return (
      <div className="leaderboard container fade-in">
        <h1 className="leaderboard__title">Рейтинг</h1>
        <Parchment><p>Рейтинг временно скрыт администратором мероприятия.</p></Parchment>
      </div>
    );
  }

  return (
    <div className="leaderboard container fade-in">
      <h1 className="leaderboard__title">Рейтинг</h1>
      <div className="leaderboard__tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'players'} onClick={() => setTab('players')}>
          Игроки
        </button>
        <button role="tab" aria-selected={tab === 'houses'} onClick={() => setTab('houses')}>
          Факультеты
        </button>
      </div>

      {error && <Parchment><p>{error}</p></Parchment>}
      {!error && !players && <CandleLoader label="Считаем звёзды…" />}

      {tab === 'players' && players && (
        <ol className="leaderboard__list">
          {players.map((p) => (
            <li key={p.id} className={`leaderboard__row${p.id === profile.id ? ' leaderboard__row--me' : ''}`}>
              <span className="leaderboard__rank">{p.rank}</span>
              {p.house && <HouseCrest house={p.house} size="sm" />}
              <span className="leaderboard__name">{p.display_name}</span>
              <span className="leaderboard__score">{p.earned_stars} ⭐</span>
            </li>
          ))}
        </ol>
      )}

      {tab === 'houses' && houses && (
        <ol className="leaderboard__list">
          {houses.map((h) => (
            <li key={h.id} className="leaderboard__row">
              <span className="leaderboard__rank">{h.rank}</span>
              <HouseCrest house={h.id} crestUrl={h.crest_url} size="sm" />
              <span className="leaderboard__name">{HOUSES[h.id]?.nameRu ?? h.name_ru}</span>
              <span className="leaderboard__score">{h.earned_stars} ⭐</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
