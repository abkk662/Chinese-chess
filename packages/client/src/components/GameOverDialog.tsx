import React from 'react';
import type { GameStatus } from '@chess/shared';

interface GameOverDialogProps {
  gameStatus: GameStatus;
  onNewGame: () => void;
  isOpen: boolean;
}

/** 赢/和局原因映射 */
const WIN_REASON: Record<string, string> = {
  red_win: '红方将杀黑方，获得胜利！',
  black_win: '黑方将杀红方，获得胜利！',
  draw: '双方握手言和！',
};

const WIN_TITLE: Record<string, string> = {
  red_win: '红方胜！',
  black_win: '黑方胜！',
  draw: '和棋',
};

/**
 * 对局结束弹窗 — 显示胜负结果，提供"再来一局"按钮。
 */
export default function GameOverDialog({
  gameStatus,
  onNewGame,
  isOpen,
}: GameOverDialogProps) {
  if (!isOpen) return null;

  const title = WIN_TITLE[gameStatus] ?? '对局结束';
  const reason = WIN_REASON[gameStatus] ?? '';

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      style={{
        opacity: isOpen ? 1 : 0,
        pointerEvents: isOpen ? 'auto' : 'none',
        transition: 'opacity 0.3s ease',
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl p-8 max-w-sm w-full mx-4 text-center">
        {/* 标题 */}
        <h2 className="text-3xl font-bold text-amber-900 mb-3">{title}</h2>

        {/* 原因描述 */}
        <p className="text-gray-600 mb-6">{reason}</p>

        {/* 再来一局 */}
        <button
          onClick={onNewGame}
          className="w-full px-6 py-3 bg-amber-700 hover:bg-amber-800 text-white text-lg font-bold rounded-xl transition-colors focus:outline-none focus:ring-4 focus:ring-amber-300"
        >
          再来一局
        </button>
      </div>
    </div>
  );
}
