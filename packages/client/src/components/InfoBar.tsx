import React from 'react';
import type { PieceColor, GameStatus } from '@chess/shared';

interface InfoBarProps {
  currentPlayer: PieceColor;
  gameStatus: GameStatus;
}

/**
 * 状态栏 — 显示当前走棋方、将军提示、对局状态。
 */
export default function InfoBar({ currentPlayer, gameStatus }: InfoBarProps) {
  const isRedTurn = currentPlayer === 'red';
  const isCheck =
    gameStatus === 'red_check' || gameStatus === 'black_check';
  const isGameOver =
    gameStatus === 'red_win' ||
    gameStatus === 'black_win' ||
    gameStatus === 'draw';

  return (
    <div className="flex items-center gap-3 bg-amber-100/80 rounded-lg px-5 py-3 shadow-sm">
      {/* 走棋指示 */}
      {!isGameOver && (
        <div className="flex items-center gap-2">
          <span
            className="inline-block w-3 h-3 rounded-full"
            style={{ backgroundColor: isRedTurn ? '#C62828' : '#1A1A1A' }}
          />
          <span className="text-amber-900 font-medium">
            {isRedTurn ? '红方走棋' : '黑方走棋'}
          </span>
        </div>
      )}

      {/* 将军提示 */}
      {isCheck && (
        <span className="text-base font-bold" style={{ color: '#D32F2F' }}>
          将军！{gameStatus === 'red_check' ? '红方被将' : '黑方被将'}
        </span>
      )}

      {/* 对局结束 */}
      {isGameOver && (
        <span className="text-base font-bold text-amber-900">对局结束</span>
      )}
    </div>
  );
}
