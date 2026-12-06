import './AnswerInput.css';

const LABELS = {
  text: 'Твой ответ',
  codeword: 'Кодовое слово',
  decode: 'Расшифровка',
  number: 'Число',
};

/**
 * Рендерит ввод ответа под тип испытания и сообщает наверх значение в форме,
 * которую ожидает серверная функция submit_answer (см. supabase/migrations/002_functions.sql).
 */
export default function AnswerInput({ type, options, value, onChange }) {
  if (type === 'single') {
    return (
      <div className="answer-input answer-input--choices">
        {(options ?? []).map((opt) => (
          <label key={opt.id} className="answer-input__choice">
            <input
              type="radio"
              name="answer"
              checked={value?.option_id === opt.id}
              onChange={() => onChange({ option_id: opt.id })}
            />
            {opt.text}
          </label>
        ))}
      </div>
    );
  }

  if (type === 'multi') {
    const selected = value?.option_ids ?? [];
    return (
      <div className="answer-input answer-input--choices">
        {(options ?? []).map((opt) => (
          <label key={opt.id} className="answer-input__choice">
            <input
              type="checkbox"
              checked={selected.includes(opt.id)}
              onChange={(e) => {
                const next = e.target.checked ? [...selected, opt.id] : selected.filter((id) => id !== opt.id);
                onChange({ option_ids: next });
              }}
            />
            {opt.text}
          </label>
        ))}
      </div>
    );
  }

  // text / codeword / decode / number
  return (
    <label className="answer-input answer-input--text">
      {LABELS[type] ?? 'Твой ответ'}
      <input
        type={type === 'number' ? 'text' : 'text'}
        inputMode={type === 'number' ? 'decimal' : 'text'}
        value={value?.value ?? ''}
        onChange={(e) => onChange({ value: e.target.value })}
        required
      />
    </label>
  );
}
