const PIECE_UNICODE = {
  K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
  k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟',
};

/** Возвращает board[rankIndex][fileIndex]: rankIndex 0 = рант 8 (верх доски для белых). */
export function parseFenBoard(fen) {
  const placement = fen.split(' ')[0];
  return placement.split('/').map((row) => {
    const cells = [];
    for (const ch of row) {
      if (/\d/.test(ch)) {
        for (let i = 0; i < Number(ch); i++) cells.push(null);
      } else {
        cells.push(ch);
      }
    }
    return cells;
  });
}

export function pieceSymbol(ch) {
  return ch ? PIECE_UNICODE[ch] ?? ch : '';
}

export function squareName(rankIndex, fileIndex) {
  const file = 'abcdefgh'[fileIndex];
  const rank = 8 - rankIndex;
  return `${file}${rank}`;
}
