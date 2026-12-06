import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { supabase } from '../lib/supabase.js';
import { translateError } from '../lib/errors.js';
import { HOUSES } from '../lib/houses.js';
import Parchment from '../components/Parchment.jsx';
import GoldButton from '../components/GoldButton.jsx';
import HouseCrest from '../components/HouseCrest.jsx';
import CandleLoader from '../components/CandleLoader.jsx';
import './Sorting.css';

export default function Sorting() {
  const { profile, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [questions, setQuestions] = useState(null);
  const [answers, setAnswers] = useState({});
  const [loadError, setLoadError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    let active = true;
    supabase.rpc('get_sorting_questions').then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setLoadError(translateError(error));
        return;
      }
      setQuestions(data.questions);
    });
    return () => {
      active = false;
    };
  }, []);

  // Уже распределён и повторное распределение не разрешено — здесь ему не место.
  if (!profile.sorting_allowed && !result) {
    return <Navigate to="/cabinet" replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError('');
    setSubmitting(true);
    try {
      const payload = Object.entries(answers).map(([question_id, option_id]) => ({ question_id, option_id }));
      const { data, error } = await supabase.rpc('complete_sorting', { p_answers: payload });
      if (error) throw error;
      setResult(data.house);
      await refreshProfile();
    } catch (err) {
      setSubmitError(translateError(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    const info = HOUSES[result];
    return (
      <main className="sorting sorting--ceremony fade-in">
        <div className="sorting__ceremony-reveal">
          <HouseCrest house={result} size="lg" />
          <h1 style={{ color: info.secondary }}>{info.nameRu}!</h1>
          <p>Распределяющая шляпа выбрала твой факультет. +10 ⭐ на счету.</p>
          <GoldButton onClick={() => navigate('/cabinet', { replace: true })}>В кабинет</GoldButton>
        </div>
      </main>
    );
  }

  if (loadError) {
    return (
      <main className="sorting container">
        <Parchment>
          <h1>Распределение</h1>
          <p>{loadError}</p>
        </Parchment>
      </main>
    );
  }

  if (!questions) {
    return <CandleLoader label="Распределяющая шляпа готовится…" />;
  }

  if (questions.length === 0) {
    return (
      <main className="sorting container">
        <Parchment>
          <h1>Распределение</h1>
          <p>Вопросы распределения пока не добавлены администратором. Загляни позже.</p>
        </Parchment>
      </main>
    );
  }

  const allAnswered = questions.every((q) => answers[q.id]);

  return (
    <main className="sorting container fade-in">
      <h1 className="sorting__title">Распределяющая шляпа</h1>
      <form onSubmit={handleSubmit} className="sorting__form">
        {questions.map((q) => (
          <Parchment key={q.id} className="sorting__question">
            <h2>{q.text}</h2>
            <div className="sorting__options">
              {q.options.map((opt) => (
                <label key={opt.id} className="sorting__option">
                  <input
                    type="radio"
                    name={q.id}
                    value={opt.id}
                    checked={answers[q.id] === opt.id}
                    onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.id }))}
                  />
                  {opt.text}
                </label>
              ))}
            </div>
          </Parchment>
        ))}
        {submitError && <p className="sorting__error" role="alert">{submitError}</p>}
        <GoldButton type="submit" disabled={!allAnswered || submitting}>
          {submitting ? 'Распределяем…' : 'Узнать свой факультет'}
        </GoldButton>
      </form>
    </main>
  );
}
