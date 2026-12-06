import { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { supabase } from '../lib/supabase.js';
import { translateError } from '../lib/errors.js';
import Parchment from '../components/Parchment.jsx';
import GoldButton from '../components/GoldButton.jsx';
import CandleLoader from '../components/CandleLoader.jsx';
import AnswerInput from '../components/AnswerInput.jsx';
import './ChallengeView.css';

export default function ChallengeView() {
  const { id } = useParams();
  const { profile } = useAuth();

  const [challenge, setChallenge] = useState(null);
  const [progress, setProgress] = useState(null);
  const [hints, setHints] = useState([]);
  const [answer, setAnswer] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [{ data: ch, error: chErr }, { data: prog }, { data: hintsData, error: hintsErr }] = await Promise.all([
      supabase.from('challenges').select('*').eq('id', id).single(),
      supabase.from('challenge_progress').select('*').eq('user_id', profile.id).eq('challenge_id', id).maybeSingle(),
      supabase.rpc('get_my_hints', { p_challenge_id: id }),
    ]);
    if (chErr) {
      setLoadError('Испытание не найдено или сейчас закрыто.');
      return;
    }
    setChallenge(ch);
    setProgress(prog);
    if (!hintsErr) setHints(hintsData);
  }, [id, profile.id]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleBuyHint(hintNo) {
    setActionError('');
    setBusy(true);
    try {
      const { error } = await supabase.rpc('buy_hint', { p_challenge_id: id, p_hint_no: hintNo });
      if (error) throw error;
      await load();
    } catch (err) {
      setActionError(translateError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setActionError('');
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('submit_answer', { p_challenge_id: id, p_answer: answer });
      if (error) throw error;
      setResult(data);
      await load();
    } catch (err) {
      setActionError(translateError(err));
    } finally {
      setBusy(false);
    }
  }

  if (loadError) {
    return (
      <div className="challenge-view container">
        <Parchment><p>{loadError}</p></Parchment>
        <Link to="/challenges">← Ко всем испытаниям</Link>
      </div>
    );
  }

  if (!challenge) return <CandleLoader label="Открываем испытание…" />;

  const solved = Boolean(progress?.solved_at) || result?.correct;
  const hintsUsed = progress?.hints_used ?? 0;

  return (
    <div className="challenge-view container fade-in">
      <Link to="/challenges" className="challenge-view__back">← Ко всем испытаниям</Link>
      <Parchment>
        <h1>{challenge.title}</h1>
        <p>{challenge.body}</p>
      </Parchment>

      {challenge.max_hints > 0 && (
        <Parchment className="challenge-view__hints">
          <h2>Подсказки</h2>
          {hints.map((h) => (
            <p key={h.hint_no}>
              <strong>Подсказка {h.hint_no}:</strong> {h.hint_text}
            </p>
          ))}
          {!solved && hintsUsed < challenge.max_hints && (
            <GoldButton
              variant="secondary"
              disabled={busy}
              onClick={() => handleBuyHint(hintsUsed + 1)}
            >
              Купить подсказку {hintsUsed + 1} (−{challenge.hint_cost} ⭐)
            </GoldButton>
          )}
        </Parchment>
      )}

      {solved ? (
        <Parchment className="challenge-view__result challenge-view__result--success">
          <p>Испытание решено! {result?.reward != null ? `Награда: +${result.reward} ⭐` : ''}</p>
        </Parchment>
      ) : (
        <Parchment>
          <form onSubmit={handleSubmit} className="challenge-view__form">
            <AnswerInput type={challenge.type} options={challenge.options} value={answer} onChange={setAnswer} />
            {actionError && <p className="challenge-view__error" role="alert">{actionError}</p>}
            {result && !result.correct && <p className="challenge-view__error">Неверно. Попробуй ещё раз.</p>}
            <GoldButton type="submit" disabled={busy || answer == null}>
              {busy ? 'Проверяем…' : 'Ответить'}
            </GoldButton>
          </form>
        </Parchment>
      )}
    </div>
  );
}
