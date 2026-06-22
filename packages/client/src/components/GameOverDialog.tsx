import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { GameStatus } from '@chess/shared';

interface GameOverDialogProps {
  gameStatus: GameStatus;
  onNewGame: () => void;
  show: boolean;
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

/** 按结果取卡片边框色和标题色 */
const WINNER_STYLE: Record<
  string,
  { border: string; titleColor: string }
> = {
  red_win: { border: '#FFD700', titleColor: '#C62828' },
  black_win: { border: '#333333', titleColor: '#000000' },
  draw: { border: '#4CAF50', titleColor: '#666666' },
};

/**
 * 对局结束弹窗 — 显示胜负结果，提供"再来一局"按钮。
 * 配合 AnimatePresence 实现进出场动画。
 */
export default function GameOverDialog({
  gameStatus,
  onNewGame,
  show,
}: GameOverDialogProps) {
  const title = WIN_TITLE[gameStatus] ?? '对局结束';
  const reason = WIN_REASON[gameStatus] ?? '';
  const style = WINNER_STYLE[gameStatus] ?? {
    border: '#FFD700',
    titleColor: '#C62828',
  };

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="bg-white rounded-2xl shadow-2xl p-8 max-w-sm w-full mx-4 text-center"
            style={{ border: `3px solid ${style.border}` }}
            initial={{ scale: 0.5, opacity: 0, y: 40 }}
            animate={{
              scale: 1,
              opacity: 1,
              y: 0,
              transition: {
                type: 'spring',
                stiffness: 300,
                damping: 25,
              },
            }}
            exit={{
              scale: 0.8,
              opacity: 0,
              y: 20,
              transition: { duration: 0.2 },
            }}
          >
            {/* 标题 */}
            <h2
              className="text-3xl font-bold mb-3"
              style={{ color: style.titleColor }}
            >
              {title}
            </h2>

            {/* 原因描述 */}
            <p className="text-gray-600 mb-6">{reason}</p>

            {/* 再来一局 */}
            <button
              onClick={onNewGame}
              className="w-full px-6 py-3 bg-amber-700 hover:bg-amber-800 text-white text-lg font-bold rounded-xl transition-colors focus:outline-none focus:ring-4 focus:ring-amber-300"
            >
              再来一局
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
