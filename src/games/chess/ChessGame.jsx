import { useReducer } from 'react';
import GoldButton from '../../components/GoldButton.jsx';
import { parseFenBoard, pieceSymbol, squareName } from './fen.js';
import './ChessGame.css';

function reducer(state, action) {
  if (action.type === 'reset') {
    return { ...state, board: parseFenBoard(state.fen), selected: null, moves: [] };
  }
  if (action.type !== 'click') return state;
  const { rankIndex, fileIndex } = action;
  const square = squareName(rankIndex, fileIndex);

  if (!state.selected) {
    if (!state.board[rankIndex][fileIndex]) return state; // пустая клетка не может быть источником
    return { ...state, selected: { rankIndex, fileIndex, square } };
  }

  if (state.selected.square === square) {
    return { ...state, selected: null }; // повторный клик — снять выделение
  }

  // ход: переносим фигуру локально (без проверки правил — финальное слово за сервером)
  const board = state.board.map((row) => [...row]);
  board[rankIndex][fileIndex] = board[state.selected.rankIndex][state.selected.fileIndex];
  board[state.selected.rankIndex][state.selected.fileIndex] = null;

  return {
    ...state,
    board,
    selected: null,
    moves: [...state.moves, state.selected.square + square],
  };
}

/**
 * puzzle: { fen: string, mate_in: number } — решение (список ходов вида "e2e4") секрет на сервере.
 * Игрок кликает клетку-источник, затем клетку-назначение; доска обновляется визуально без
 * проверки правил шахмат — легальность ходов не валидируется на клиенте, финальное слово
 * (точное совпадение с каноничным решением админа) — за сервером в finish_minigame.
 */
export default function ChessGame({ puzzle, submit, submitting }) {
  const [state, dispatch] = useReducer(reducer, {
    fen: puzzle.fen,
    board: parseFenBoard(puzzle.fen),
    selected: null,
    moves: [],
  });

  return (
    <div className="chess-game">
      <p className="chess-game__hint">Мат в {puzzle.mate_in}. Нажми на фигуру, затем на клетку назначения.</p>
      <div className="chess-game__board">
        {state.board.map((row, rankIndex) =>
          row.map((piece, fileIndex) => {
            const isDark = (rankIndex + fileIndex) % 2 === 1;
            const isSelected = state.selected?.rankIndex === rankIndex && state.selected?.fileIndex === fileIndex;
            return (
              <button
                key={`${rankIndex}-${fileIndex}`}
                className={`chess-game__square${isDark ? ' chess-game__square--dark' : ''}${isSelected ? ' chess-game__square--selected' : ''}`}
                onClick={() => dispatch({ type: 'click', rankIndex, fileIndex })}
                disabled={submitting}
                aria-label={squareName(rankIndex, fileIndex)}
              >
                {pieceSymbol(piece)}
              </button>
            );
          }),
        )}
      </div>
      <p className="chess-game__moves">Ходы: {state.moves.join(', ') || '—'}</p>
      <div className="chess-game__actions">
        <GoldButton variant="secondary" onClick={() => dispatch({ type: 'reset' })} disabled={submitting}>
          Сбросить доску
        </GoldButton>
        <GoldButton onClick={() => submit({ moves: state.moves })} disabled={submitting || state.moves.length === 0}>
          {submitting ? 'Проверяем…' : 'Это мат!'}
        </GoldButton>
      </div>
    </div>
  );
}
