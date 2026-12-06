import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { translateError } from '../lib/errors.js';
import Parchment from '../components/Parchment.jsx';
import GoldButton from '../components/GoldButton.jsx';
import CandleLoader from '../components/CandleLoader.jsx';
import './GameShell.css';

/**
 * Общая оболочка мини-игры: старт сессии, таймер, сдача решения, экран результата.
 * Конкретная игра получает (puzzle, submit, timeLeft) и сама рисует поле.
 */
export default function GameShell({ minigame, children }) {
  const [session, setSession] = useState(null); // {session_id, puzzle, time_limit_sec}
  const [startError, setStartError] = useState('');
  const [timeLeft, setTimeLeft] = useState(null);
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const submittedRef = useRef(false);
  const startedRef = useRef(false);

  useEffect(() => {
    // Защита от двойного вызова: start_minigame — не идемпотентный side-effect
    // (создаёт сессию и тратит попытку на сервере), а StrictMode в dev-режиме
    // намеренно монтирует/размонтирует/монтирует эффекты заново, чтобы ловить
    // именно такие нарушения. Без ref-guard каждое открытие игры в dev тратило
    // лишнюю попытку впустую (найдено живым тестированием на реальном Supabase).
    if (startedRef.current) return;
    startedRef.current = true;
    supabase.rpc('start_minigame', { p_minigame_id: minigame.id }).then(({ data, error }) => {
      if (error) {
        setStartError(translateError(error));
        return;
      }
      setSession(data);
      if (data.time_limit_sec) setTimeLeft(data.time_limit_sec);
    });
  }, [minigame.id]);

  useEffect(() => {
    if (timeLeft === null || result) return;
    if (timeLeft <= 0) {
      submit({ timed_out: true });
      return;
    }
    const t = setTimeout(() => setTimeLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [timeLeft, result]);

  async function submit(solution) {
    if (submittedRef.current || !session) return;
    submittedRef.current = true;
    setSubmitting(true);
    const { data, error } = await supabase.rpc('finish_minigame', {
      p_session_id: session.session_id,
      p_solution: solution,
    });
    setSubmitting(false);
    if (error) {
      setStartError(translateError(error));
      return;
    }
    setResult(data);
  }

  if (startError) {
    return (
      <div className="game-shell container">
        <Parchment><p>{startError}</p></Parchment>
        <Link to="/minigames">← К мини-играм</Link>
      </div>
    );
  }

  if (!session) return <CandleLoader label="Готовим игру…" />;

  if (result) {
    return (
      <div className="game-shell container fade-in">
        <Parchment className={result.success ? 'game-shell__result--win' : 'game-shell__result--lose'}>
          <h1>{result.success ? 'Победа!' : 'Не получилось'}</h1>
          <p>
            {result.success
              ? `Награда: +${result.reward} ⭐`
              : 'Попробуй ещё раз, если остались попытки.'}
          </p>
          <GoldButton as={Link} to="/minigames">К мини-играм</GoldButton>
        </Parchment>
      </div>
    );
  }

  return (
    <div className="game-shell container fade-in">
      <header className="game-shell__header">
        <h1>{minigame.title}</h1>
        {timeLeft !== null && <span className="game-shell__timer">⏳ {timeLeft}с</span>}
      </header>
      {minigame.rules && <p className="game-shell__rules">{minigame.rules}</p>}
      {children({ puzzle: session.puzzle, submit, submitting })}
    </div>
  );
}
