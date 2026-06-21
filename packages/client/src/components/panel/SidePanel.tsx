import React from 'react';
import { useGameStore } from '../../stores/game-store';
import MoveHistory from './MoveHistory';
import ActionButtons from './ActionButtons';

/**
 * 侧边栏 — 走法记录 + 操作按钮，直接从 store 读取状态。
 */
export default function SidePanel() {
  const moveHistory = useGameStore((s) => s.moveHistory);
  const gameStatus = useGameStore((s) => s.gameStatus);
  const newGame = useGameStore((s) => s.newGame);
  const undoMove = useGameStore((s) => s.undoMove);

  const canUndo =
    moveHistory.length > 0 &&
    gameStatus !== 'red_win' &&
    gameStatus !== 'black_win' &&
    gameStatus !== 'draw';

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-bold text-amber-900 border-b-2 border-amber-300 pb-1">
        走法记录
      </h2>
      <MoveHistory moves={moveHistory} />
      <ActionButtons
        onNewGame={newGame}
        onUndo={undoMove}
        canUndo={canUndo}
      />
    </div>
  );
}
