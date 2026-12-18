import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { HOUSES } from '../lib/houses.js';
import GoldButton from '../components/GoldButton.jsx';
import './AdminSorting.css';

const HOUSE_IDS = Object.keys(HOUSES);

export default function AdminSorting() {
  const [questions, setQuestions] = useState(null);
  const [options, setOptions] = useState({});
  const [error, setError] = useState('');
  const [newQuestionText, setNewQuestionText] = useState('');

  const load = useCallback(async () => {
    const [{ data: qs, error: qErr }, { data: opts, error: oErr }] = await Promise.all([
      supabase.from('sorting_questions').select('*').order('position'),
      supabase.from('sorting_options').select('*').order('position'),
    ]);
    if (qErr || oErr) {
      setError('Не удалось загрузить распределение.');
      return;
    }
    setQuestions(qs);
    const grouped = {};
    for (const o of opts) {
      (grouped[o.question_id] ??= []).push(o);
    }
    setOptions(grouped);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function addQuestion() {
    if (!newQuestionText.trim()) return;
    const position = (questions?.length ?? 0) + 1;
    const { error: err } = await supabase.from('sorting_questions').insert({ text: newQuestionText, position });
    if (err) setError('Не удалось добавить вопрос.');
    else {
      setNewQuestionText('');
      load();
    }
  }

  async function toggleActive(q) {
    await supabase.from('sorting_questions').update({ is_active: !q.is_active }).eq('id', q.id);
    load();
  }

  async function deleteQuestion(id) {
    if (!window.confirm('Удалить вопрос вместе с вариантами?')) return;
    await supabase.from('sorting_questions').delete().eq('id', id);
    load();
  }

  async function addOption(questionId) {
    const text = window.prompt('Текст варианта ответа:');
    if (!text) return;
    const points = {};
    for (const h of HOUSE_IDS) {
      const v = window.prompt(`Баллы для «${HOUSES[h].nameRu}» (0, если не влияет):`, '0');
      points[h] = Number(v) || 0;
    }
    const position = (options[questionId]?.length ?? 0) + 1;
    const { error: err } = await supabase.from('sorting_options').insert({ question_id: questionId, text, points, position });
    if (err) setError('Не удалось добавить вариант.');
    else load();
  }

  async function deleteOption(id) {
    await supabase.from('sorting_options').delete().eq('id', id);
    load();
  }

  if (!questions) return <p>{error || 'Загрузка…'}</p>;

  return (
    <div className="admin-sorting">
      <h1>Распределение</h1>
      {error && <p className="admin-sorting__error">{error}</p>}

      <div className="admin-sorting__add">
        <input
          placeholder="Текст нового вопроса"
          value={newQuestionText}
          onChange={(e) => setNewQuestionText(e.target.value)}
        />
        <GoldButton onClick={addQuestion}>Добавить вопрос</GoldButton>
      </div>

      {questions.map((q) => (
        <section key={q.id} className="admin-sorting__question">
          <header>
            <h2>{q.text}</h2>
            <div className="admin-sorting__question-actions">
              <GoldButton size="sm" variant="secondary" onClick={() => toggleActive(q)}>
                {q.is_active ? 'Скрыть' : 'Показать'}
              </GoldButton>
              <GoldButton size="sm" variant="danger" onClick={() => deleteQuestion(q.id)}>Удалить</GoldButton>
            </div>
          </header>
          <ul>
            {(options[q.id] ?? []).map((o) => (
              <li key={o.id}>
                {o.text} — {Object.entries(o.points).filter(([, v]) => v).map(([h, v]) => `${HOUSES[h]?.nameRu ?? h}: ${v}`).join(', ') || 'без баллов'}
                <button onClick={() => deleteOption(o.id)}>✕</button>
              </li>
            ))}
          </ul>
          <GoldButton size="sm" variant="secondary" className="admin-sorting__add-option" onClick={() => addOption(q.id)}>
            + Вариант ответа
          </GoldButton>
        </section>
      ))}
    </div>
  );
}
