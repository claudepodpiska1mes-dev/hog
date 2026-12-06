import { useState } from 'react';
import GoldButton from '../../components/GoldButton.jsx';
import './ArtifactsGame.css';

/**
 * puzzle: { zones: string[], items_to_find: number } — какие зоны прячут артефакты — секрет.
 * submit(solution) ожидает {found_zones: string[]} — ровно items_to_find зон, порядок не важен.
 */
export default function ArtifactsGame({ puzzle, submit, submitting }) {
  const [selected, setSelected] = useState([]);
  const { zones, items_to_find: itemsToFind } = puzzle;

  function toggle(zone) {
    if (submitting) return;
    setSelected((prev) => {
      if (prev.includes(zone)) return prev.filter((z) => z !== zone);
      if (prev.length >= itemsToFind) return prev;
      return [...prev, zone];
    });
  }

  return (
    <div className="artifacts-game">
      <p className="artifacts-game__hint">
        Где-то в замке спрятано {itemsToFind} артефакта. Выбери {itemsToFind} зоны, где будешь искать.
      </p>
      <div className="artifacts-game__zones">
        {zones.map((zone) => (
          <button
            key={zone}
            className={`artifacts-game__zone${selected.includes(zone) ? ' artifacts-game__zone--selected' : ''}`}
            onClick={() => toggle(zone)}
            disabled={submitting}
          >
            {zone}
          </button>
        ))}
      </div>
      <p className="artifacts-game__count">Выбрано: {selected.length} из {itemsToFind}</p>
      <GoldButton
        onClick={() => submit({ found_zones: selected })}
        disabled={selected.length !== itemsToFind || submitting}
      >
        {submitting ? 'Ищем…' : 'Проверить'}
      </GoldButton>
    </div>
  );
}
