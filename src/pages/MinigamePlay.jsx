import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';
import Parchment from '../components/Parchment.jsx';
import CandleLoader from '../components/CandleLoader.jsx';
import GameShell from '../games/GameShell.jsx';
import MemoryGame from '../games/memory/MemoryGame.jsx';
import PotionsGame from '../games/potions/PotionsGame.jsx';
import SymbolsGame from '../games/symbols/SymbolsGame.jsx';
import ArtifactsGame from '../games/artifacts/ArtifactsGame.jsx';
import SpellsGame from '../games/spells/SpellsGame.jsx';
import ChessGame from '../games/chess/ChessGame.jsx';

const GAME_COMPONENTS = {
  memory: MemoryGame,
  potions: PotionsGame,
  symbols: SymbolsGame,
  artifacts: ArtifactsGame,
  spells: SpellsGame,
  chess: ChessGame,
};

export default function MinigamePlay() {
  const { id } = useParams();
  const { profile } = useAuth();
  const [minigame, setMinigame] = useState(null);
  const [attemptsLeft, setAttemptsLeft] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      supabase.from('minigames').select('*').eq('id', id).single(),
      supabase.from('minigame_sessions').select('id', { count: 'exact', head: true }).eq('user_id', profile.id).eq('minigame_id', id),
    ]).then(([g, s]) => {
      if (g.error) {
        setError('Эта мини-игра недоступна.');
        return;
      }
      setMinigame(g.data);
      setAttemptsLeft(Math.max(0, g.data.max_attempts - (s.count ?? 0)));
    });
  }, [id, profile.id]);

  if (error) {
    return (
      <div className="container">
        <Parchment><p>{error}</p></Parchment>
        <Link to="/minigames">← К мини-играм</Link>
      </div>
    );
  }

  if (!minigame) return <CandleLoader label="Загружаем игру…" />;

  const GameComponent = GAME_COMPONENTS[minigame.kind];
  if (!GameComponent) {
    return (
      <div className="container">
        <Parchment><p>Эта мини-игра пока не реализована на фронтенде.</p></Parchment>
        <Link to="/minigames">← К мини-играм</Link>
      </div>
    );
  }

  return (
    <GameShell minigame={minigame} attemptsLeft={attemptsLeft}>
      {({ puzzle, submit, submitting }) => <GameComponent puzzle={puzzle} submit={submit} submitting={submitting} />}
    </GameShell>
  );
}
