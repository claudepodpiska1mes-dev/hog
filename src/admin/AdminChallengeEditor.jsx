import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import GoldButton from '../components/GoldButton.jsx';
import './AdminChallengeEditor.css';

const TYPES = [
  { value: 'text', label: 'Текстовый ответ' },
  { value: 'single', label: 'Один вариант' },
  { value: 'multi', label: 'Несколько вариантов' },
  { value: 'number', label: 'Число' },
  { value: 'codeword', label: 'Кодовое слово' },
  { value: 'decode', label: 'Расшифровка' },
];

const EMPTY = {
  title: '',
  body: '',
  type: 'text',
  base_reward: 10,
  hint_cost: 3,
  hint_penalty: 2,
  max_hints: 3,
  is_open: false,
};

export default function AdminChallengeEditor() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const isNew = id === 'new';

  const [form, setForm] = useState(EMPTY);
  const [options, setOptions] = useState([]); // [{id, text}] для single/multi
  const [answersText, setAnswersText] = useState(''); // по строке на вариант (text/codeword/decode/number)
  const [singleCorrect, setSingleCorrect] = useState('');
  const [multiCorrect, setMultiCorrect] = useState([]);
  const [hints, setHints] = useState(['', '', '']);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isNew) return;
    (async () => {
      const [{ data: ch, error: chErr }, { data: secret }] = await Promise.all([
        supabase.from('challenges').select('*').eq('id', id).single(),
        supabase.from('challenge_secrets').select('*').eq('challenge_id', id).maybeSingle(),
      ]);
      if (chErr) {
        setError('Испытание не найдено.');
        return;
      }
      setForm(ch);
      setOptions(ch.options ?? []);
      if (secret) {
        setCaseSensitive(secret.case_sensitive);
        setHints([secret.hints[0] ?? '', secret.hints[1] ?? '', secret.hints[2] ?? '']);
        if (ch.type === 'single') setSingleCorrect(secret.answers[0] ?? '');
        else if (ch.type === 'multi') setMultiCorrect(secret.answers ?? []);
        else setAnswersText((secret.answers ?? []).join('\n'));
      }
    })();
  }, [id, isNew]);

  function addOption() {
    setOptions((prev) => [...prev, { id: crypto.randomUUID(), text: '' }]);
  }

  function updateOptionText(optId, text) {
    setOptions((prev) => prev.map((o) => (o.id === optId ? { ...o, text } : o)));
  }

  function removeOption(optId) {
    setOptions((prev) => prev.filter((o) => o.id !== optId));
    setMultiCorrect((prev) => prev.filter((id2) => id2 !== optId));
    if (singleCorrect === optId) setSingleCorrect('');
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        ...form,
        category_id: isNew ? params.get('category') : form.category_id,
        options: ['single', 'multi'].includes(form.type) ? options : null,
      };

      let challengeId = id;
      if (isNew) {
        const { data, error: err } = await supabase.from('challenges').insert(payload).select('id').single();
        if (err) throw err;
        challengeId = data.id;
      } else {
        const { error: err } = await supabase.from('challenges').update(payload).eq('id', id);
        if (err) throw err;
      }

      let answers;
      if (form.type === 'single') answers = [singleCorrect];
      else if (form.type === 'multi') answers = multiCorrect;
      else answers = answersText.split('\n').map((s) => s.trim()).filter(Boolean);

      const { error: secretErr } = await supabase
        .from('challenge_secrets')
        .upsert({ challenge_id: challengeId, answers, hints: hints.filter(Boolean), case_sensitive: caseSensitive });
      if (secretErr) throw secretErr;

      navigate('/admin/challenges');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const needsOptions = form.type === 'single' || form.type === 'multi';

  return (
    <div className="admin-challenge-editor">
      <Link to="/admin/challenges">← К испытаниям</Link>
      <h1>{isNew ? 'Новое испытание' : 'Редактирование испытания'}</h1>
      {error && <p className="admin-challenge-editor__error">{error}</p>}

      <form onSubmit={handleSave} className="admin-challenge-editor__form">
        <label>
          Название
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
        </label>
        <label>
          Текст задания
          <textarea rows={3} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} required />
        </label>
        <label>
          Тип ответа
          <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>

        {needsOptions && (
          <div className="admin-challenge-editor__options">
            <p>Варианты ответа:</p>
            {options.map((o) => (
              <div key={o.id} className="admin-challenge-editor__option-row">
                {form.type === 'single' ? (
                  <input type="radio" name="correct" checked={singleCorrect === o.id} onChange={() => setSingleCorrect(o.id)} />
                ) : (
                  <input
                    type="checkbox"
                    checked={multiCorrect.includes(o.id)}
                    onChange={(e) =>
                      setMultiCorrect((prev) => (e.target.checked ? [...prev, o.id] : prev.filter((x) => x !== o.id)))
                    }
                  />
                )}
                <input value={o.text} onChange={(e) => updateOptionText(o.id, e.target.value)} placeholder="Текст варианта" />
                <button type="button" onClick={() => removeOption(o.id)}>✕</button>
              </div>
            ))}
            <GoldButton type="button" size="sm" variant="secondary" onClick={addOption}>+ Вариант</GoldButton>
            <p className="admin-challenge-editor__hint">Отметь галочкой/точкой правильный(е) вариант(ы).</p>
          </div>
        )}

        {!needsOptions && (
          <label>
            Принимаемые ответы (по одному на строку, любой засчитается)
            <textarea rows={3} value={answersText} onChange={(e) => setAnswersText(e.target.value)} required />
          </label>
        )}

        {form.type !== 'number' && !needsOptions && (
          <label className="admin-challenge-editor__checkbox">
            <input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
            Учитывать регистр букв
          </label>
        )}

        <fieldset>
          <legend>Подсказки (необязательно)</legend>
          {[0, 1, 2].map((i) => (
            <input
              key={i}
              value={hints[i]}
              onChange={(e) => setHints((prev) => prev.map((h, idx) => (idx === i ? e.target.value : h)))}
              placeholder={`Подсказка ${i + 1}`}
            />
          ))}
        </fieldset>

        <div className="admin-challenge-editor__numbers">
          <label>
            Награда
            <input type="number" value={form.base_reward} onChange={(e) => setForm({ ...form, base_reward: Number(e.target.value) })} />
          </label>
          <label>
            Цена подсказки
            <input type="number" value={form.hint_cost} onChange={(e) => setForm({ ...form, hint_cost: Number(e.target.value) })} />
          </label>
          <label>
            Штраф за подсказку
            <input type="number" value={form.hint_penalty} onChange={(e) => setForm({ ...form, hint_penalty: Number(e.target.value) })} />
          </label>
          <label>
            Макс. подсказок
            <input type="number" min={0} max={3} value={form.max_hints} onChange={(e) => setForm({ ...form, max_hints: Number(e.target.value) })} />
          </label>
        </div>

        <label className="admin-challenge-editor__checkbox">
          <input type="checkbox" checked={form.is_open} onChange={(e) => setForm({ ...form, is_open: e.target.checked })} />
          Открыто для игроков
        </label>

        <GoldButton type="submit" disabled={saving}>{saving ? 'Сохраняем…' : 'Сохранить'}</GoldButton>
      </form>
    </div>
  );
}
