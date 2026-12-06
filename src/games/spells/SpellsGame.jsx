import { useState } from 'react';
import GoldButton from '../../components/GoldButton.jsx';
import './SpellsGame.css';

/**
 * puzzle: { prompts: [{name, description}] } — правильная инкантация каждого раунда — секрет.
 * submit(solution) ожидает {answers: string[]} — по одной инкантации на раунд, в порядке prompts.
 */
export default function SpellsGame({ puzzle, submit, submitting }) {
  const { prompts } = puzzle;
  const [round, setRound] = useState(0);
  const [current, setCurrent] = useState('');
  const [answers, setAnswers] = useState([]);

  function handleNext(e) {
    e.preventDefault();
    if (!current.trim()) return;
    const next = [...answers, current.trim()];
    setCurrent('');
    if (round + 1 < prompts.length) {
      setAnswers(next);
      setRound(round + 1);
    } else {
      submit({ answers: next });
    }
  }

  const prompt = prompts[round];
  const isLast = round + 1 === prompts.length;

  return (
    <div className="spells-game">
      <p className="spells-game__round">Заклинание {round + 1} из {prompts.length}</p>
      <h2 className="spells-game__name">{prompt.name}</h2>
      <p className="spells-game__description">{prompt.description}</p>
      <form onSubmit={handleNext} className="spells-game__form">
        <input
          type="text"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          placeholder="Произнеси инкантацию…"
          disabled={submitting}
          autoFocus
        />
        <GoldButton type="submit" disabled={submitting || !current.trim()}>
          {submitting ? 'Проверяем…' : isLast ? 'Завершить' : 'Далее'}
        </GoldButton>
      </form>
    </div>
  );
}
