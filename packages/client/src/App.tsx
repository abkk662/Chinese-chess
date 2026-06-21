import React from 'react';
import BoardCanvas from './components/board/BoardCanvas';
import { useGameStore } from './stores/game-store';

export default function App() {
  const board = useGameStore((s) => s.board);
  const currentPlayer = useGameStore((s) => s.currentPlayer);
  const gameStatus = useGameStore((s) => s.gameStatus);
  const selectedPiece = useGameStore((s) => s.selectedPiece);
  const legalMoves = useGameStore((s) => s.legalMoves);
  const lastMove = useGameStore((s) => s.lastMove);
  const newGame = useGameStore((s) => s.newGame);
  const undoMove = useGameStore((s) => s.undoMove);
  const handleSquareClick = useGameStore((s) => s.handleSquareClick);

  const statusText =
    gameStatus === 'playing'
      ? `${currentPlayer === 'red' ? '红方' : '黑方'}走棋`
      : gameStatus === 'red_check'
        ? '红方被将军！'
        : gameStatus === 'black_check'
          ? '黑方被将军！'
          : gameStatus === 'red_win'
            ? '红方胜！'
            : gameStatus === 'black_win'
              ? '黑方胜！'
              : '和棋';

  return (
    <div className="min-h-screen bg-amber-50 flex flex-col items-center justify-center p-8">
      <h1 className="text-4xl font-bold text-amber-900 mb-2">中国象棋</h1>
      <p className="text-lg text-amber-700 mb-4">
        阶段 1 — 棋盘交互测试 — {statusText}
      </p>

      <BoardCanvas
        board={board}
        selectedPiece={selectedPiece}
        legalMoves={legalMoves}
        lastMove={lastMove}
        flipped={false}
        onSquareClick={handleSquareClick}
      />

      <div className="mt-4 flex gap-4">
        <button
          onClick={newGame}
          className="px-6 py-2 bg-amber-700 text-white rounded-lg hover:bg-amber-800 transition-colors"
        >
          新游戏
        </button>
        <button
          onClick={undoMove}
          className="px-6 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors"
        >
          悔棋
        </button>
      </div>
    </div>
  );
}
