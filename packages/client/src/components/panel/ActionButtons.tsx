import React from 'react';

interface ActionButtonsProps {
  onNewGame: () => void;
  onUndo: () => void;
  canUndo: boolean;
}

/**
 * 操作按钮 — 新对局 / 悔棋。
 */
export default function ActionButtons({
  onNewGame,
  onUndo,
  canUndo,
}: ActionButtonsProps) {
  const btnBase =
    'px-4 py-2 rounded font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-amber-400';

  return (
    <div className="flex gap-3">
      <button
        onClick={onNewGame}
        className={`${btnBase} bg-amber-600 hover:bg-amber-700 text-white`}
      >
        新对局
      </button>
      <button
        onClick={onUndo}
        disabled={!canUndo}
        className={`${btnBase} ${
          canUndo
            ? 'bg-amber-600 hover:bg-amber-700 text-white'
            : 'bg-gray-300 text-gray-500 cursor-not-allowed'
        }`}
      >
        悔棋
      </button>
    </div>
  );
}
