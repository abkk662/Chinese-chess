import React from 'react';
import BoardCanvas from './board/BoardCanvas';
import InfoBar from './InfoBar';
import SidePanel from './panel/SidePanel';
import GameOverDialog from './GameOverDialog';
import SideSelector from './SideSelector';
import { useGameStore } from '../stores/game-store';

/**
 * 整体布局 — 棋盘居中，左侧信息栏，右侧面板，全局弹窗。
 * 从 useGameStore 读取全部状态并分发给子组件。
 */
export default function GameLayout() {
  const {
    board,
    currentPlayer,
    gameStatus,
    selectedPiece,
    legalMoves,
    lastMove,
    handleSquareClick,
    newGame,
  } = useGameStore();

  const isGameOver =
    gameStatus === 'red_win' ||
    gameStatus === 'black_win' ||
    gameStatus === 'draw';

  return (
    <div className="min-h-screen bg-amber-50 flex flex-col items-center p-4 relative">
      {/* 选边覆盖层 */}
      <SideSelector />

      {/* 顶部状态栏 */}
      <InfoBar currentPlayer={currentPlayer} gameStatus={gameStatus} />

      {/* 主体：棋盘 + 侧边面板 */}
      <div className="flex flex-col lg:flex-row items-start gap-6 mt-4">
        <BoardCanvas
          board={board}
          selectedPiece={selectedPiece}
          legalMoves={legalMoves}
          lastMove={lastMove}
          flipped={false}
          onSquareClick={handleSquareClick}
        />
        <SidePanel />
      </div>

      {/* 对局结束弹窗 */}
      {isGameOver && (
        <GameOverDialog
          gameStatus={gameStatus}
          onNewGame={newGame}
          isOpen={isGameOver}
        />
      )}
    </div>
  );
}
