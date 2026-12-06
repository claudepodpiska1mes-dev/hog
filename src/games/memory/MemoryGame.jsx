import { useEffect, useReducer } from 'react';
import './MemoryGame.css';

const initialState = { flipped: [], matched: [], selected: [], moveCount: 0, busy: false, done: false };

function reducer(state, action) {
  if (action.type === 'flip') {
    if (state.busy || state.done) return state;
    const i = action.index;
    if (state.flipped.includes(i) || state.matched.includes(i)) return state;
    if (state.selected.includes(i)) return state;

    const selected = [...state.selected, i];
    const flipped = [...state.flipped, i];

    if (selected.length < 2) {
      return { ...state, flipped, selected };
    }
    // вторая карта пары — считаем ход сразу, результат (совпало/нет) решает resolve чуть позже
    return { ...state, flipped, selected, busy: true, moveCount: state.moveCount + 1 };
  }

  if (action.type === 'resolve') {
    const [a, b] = state.selected;
    const matched = action.isMatch ? [...state.matched, a, b] : state.matched;
    const flipped = action.isMatch ? state.flipped : state.flipped.filter((i) => i !== a && i !== b);
    return { ...state, matched, flipped, selected: [], busy: false, done: action.isLast };
  }

  return state;
}

/**
 * puzzle: { layout: string[] } — символы уже перемешаны сервером (см. 004_minigame_memory.sql).
 * submit(solution) ожидает {matched: boolean, move_count: number} — проверяется на сервере.
 * Состояние — один reducer, а не несколько useState: при двух кликах подряд без промежуточного
 * рендера (быстрый тап на телефоне) независимые useState гонятся друг с другом и теряют пару.
 */
export default function MemoryGame({ puzzle, submit, submitting }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const layout = puzzle.layout;

  function handleClick(i) {
    if (submitting) return;
    dispatch({ type: 'flip', index: i });
  }

  // Когда вторая карта пары только что открылась (busy=true), решаем исход после паузы на обзор.
  // Эффект, не мутация состояния в рендере: даёт игроку увидеть обе карты перед закрытием/фиксацией.
  useEffect(() => {
    if (!state.busy) return;
    const [a, b] = state.selected;
    const isMatch = layout[a] === layout[b];
    const isLast = isMatch && state.matched.length + 2 === layout.length;
    const timer = setTimeout(() => {
      dispatch({ type: 'resolve', isMatch, isLast });
      if (isLast) submit({ matched: true, move_count: state.moveCount });
    }, 700);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.busy]);

  return (
    <div className="memory-game">
      <p className="memory-game__progress">Найдено пар: {state.matched.length / 2} из {layout.length / 2}</p>
      <div className="memory-game__grid">
        {layout.map((symbol, i) => {
          const isUp = state.flipped.includes(i) || state.matched.includes(i);
          return (
            <button
              key={i}
              className={`memory-game__card${isUp ? ' memory-game__card--up' : ''}${state.matched.includes(i) ? ' memory-game__card--matched' : ''}`}
              onClick={() => handleClick(i)}
              aria-label={isUp ? symbol : 'Закрытая карта'}
            >
              {isUp ? symbol : '✦'}
            </button>
          );
        })}
      </div>
    </div>
  );
}
