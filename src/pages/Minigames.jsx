import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { supabase } from '../lib/supabase.js';
import { useRealtimeRefresh } from '../lib/useRealtimeRefresh.js';
import Parchment from '../components/Parchment.jsx';
import GoldButton from '../components/GoldButton.jsx';
import CandleLoader from '../components/CandleLoader.jsx';
import './Minigames.css';

const IMPLEMENTED_KINDS = ['memory', 'potions', 'symbols', 'artifacts', 'spells', 'chess'];

export default function Minigames() {
  const { profile } = useAuth();
  const [games, setGames] = useState(null);
  const [attemptsUsed, setAttemptsUsed] = useState({});
  const [error, setError] = useState('');

  const load = useCallback(() => {
    Promise.all([
      supabase.from('minigames').select('*').order('position'),
      supabase.from('minigame_sessions').select('minigame_id').eq('user_id', profile.id),
    ]).then(([g, s]) => {
      if (g.error || s.error) {
        setError('Не удалось загрузить мини-игры.');
        return;
      }
      setGames(g.data);
      const counts = {};
      for (const row of s.data) counts[row.minigame_id] = (counts[row.minigame_id] ?? 0) + 1;
      setAttemptsUsed(counts);
    });
  }, [profile.id]);

  useEffect(() => {
    load();
  }, [load]);

  // Админ включил/выключил игру — список обновляется без перезагрузки страницы.
  useRealtimeRefresh('minigames-page', ['minigames'], load);

  if (error) return <div className="container"><Parchment><p>{error}</p></Parchment></div>;
  if (!games) return <CandleLoader label="Открываем сундук с играми…" />;

  const implemented = games.filter((g) => IMPLEMENTED_KINDS.includes(g.kind));

  return (
    <div className="minigames container fade-in">
      <h1 className="minigames__title">Мини-игры</h1>
      {implemented.length === 0 && <Parchment><p>Администратор пока не включил ни одной мини-игры.</p></Parchment>}
      <div className="minigames__grid">
        {implemented.map((g) => {
          const used = attemptsUsed[g.id] ?? 0;
          const left = g.max_attempts - used;
          return (
            <Parchment key={g.id} className="minigames__card">
              <div className="minigames__card-head">
                <img className="minigames__icon" src={`${import.meta.env.BASE_URL}minigame-icons/${g.kind}.png`} alt="" aria-hidden="true" />
                <h2>{g.title}</h2>
              </div>
              {g.description && <p>{g.description}</p>}
              <p className="minigames__meta">{g.reward} ⭐ · жизней осталось: {Math.max(0, left)}</p>
              {left > 0 ? (
                <GoldButton as={Link} to={`/minigames/${g.id}`}>Играть</GoldButton>
              ) : (
                <GoldButton disabled>Жизни закончились</GoldButton>
              )}
            </Parchment>
          );
        })}
      </div>
    </div>
  );
}
