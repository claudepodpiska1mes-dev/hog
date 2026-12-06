import { useState } from 'react';
import GoldButton from '../../components/GoldButton.jsx';
import './SymbolsGame.css';

const CIPHER_HINTS = {
  caesar: 'Шифр Цезаря: каждая буква сдвинута на одно и то же число позиций в алфавите.',
  atbash: 'Шифр Атбаш: первая буква алфавита заменена на последнюю, вторая — на предпоследнюю, и так далее.',
};

/**
 * puzzle: { encoded: string, cipher: 'caesar'|'atbash' } — оригинал (plaintext) секрет на сервере.
 * submit(solution) ожидает {answer: string} — сервер сам нормализует регистр/пробелы.
 */
export default function SymbolsGame({ puzzle, submit, submitting }) {
  const [answer, setAnswer] = useState('');

  function handleSubmit(e) {
    e.preventDefault();
    if (!answer.trim()) return;
    submit({ answer });
  }

  return (
    <div className="symbols-game">
      <p className="symbols-game__hint">{CIPHER_HINTS[puzzle.cipher]}</p>
      <p className="symbols-game__encoded">{puzzle.encoded}</p>
      <form onSubmit={handleSubmit} className="symbols-game__form">
        <input
          type="text"
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="Твоя расшифровка"
          disabled={submitting}
          autoFocus
        />
        <GoldButton type="submit" disabled={submitting || !answer.trim()}>
          {submitting ? 'Проверяем…' : 'Расшифровать'}
        </GoldButton>
      </form>
    </div>
  );
}
