import { useState } from 'react';
import GoldButton from '../../components/GoldButton.jsx';
import './PotionsGame.css';

/**
 * puzzle: { ingredients: string[], recipe_length: number } — пул виден, порядок и набор секрета нет.
 * submit(solution) ожидает {order: string[]} — ровно recipe_length ингредиентов в выбранном порядке.
 */
export default function PotionsGame({ puzzle, submit, submitting }) {
  const [selection, setSelection] = useState([]);
  const { ingredients, recipe_length: recipeLength } = puzzle;

  function addIngredient(name) {
    if (submitting || selection.length >= recipeLength) return;
    setSelection((prev) => [...prev, name]);
  }

  function removeAt(index) {
    if (submitting) return;
    setSelection((prev) => prev.filter((_, i) => i !== index));
  }

  function handleBrew() {
    submit({ order: selection });
  }

  return (
    <div className="potions-game">
      <p className="potions-game__hint">
        Выбери {recipeLength} ингредиента в правильном порядке — секретный рецепт знает только зелье.
      </p>

      <div className="potions-game__cauldron">
        {Array.from({ length: recipeLength }).map((_, i) => (
          <button
            key={i}
            className="potions-game__slot"
            onClick={() => removeAt(i)}
            disabled={!selection[i] || submitting}
          >
            {selection[i] ?? '—'}
          </button>
        ))}
      </div>

      <div className="potions-game__pool">
        {ingredients.map((name, i) => (
          <button
            key={i}
            className="potions-game__ingredient"
            onClick={() => addIngredient(name)}
            disabled={submitting || selection.length >= recipeLength}
          >
            {name}
          </button>
        ))}
      </div>

      <GoldButton onClick={handleBrew} disabled={selection.length !== recipeLength || submitting}>
        {submitting ? 'Варим…' : 'Сварить зелье'}
      </GoldButton>
    </div>
  );
}
