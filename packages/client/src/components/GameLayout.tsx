import React, { useState } from 'react';
import BoardCanvas from './board/BoardCanvas';
import InfoBar from './InfoBar';
import SidePanel from './panel/SidePanel';
import GameOverDialog from './GameOverDialog';
import SideSelector from './SideSelector';
import SettingsModal from './SettingsModal';
import { useGameStore } from '../stores/game-store';
import { useChessSound } from '../hooks/use-chess-sound';

/**
 * 整体布局 — 棋盘居中，左侧信息栏，右侧面板，全局弹窗。
 * 从 useGameStore 读取全部状态并分发给子组件。
 */
export default function GameLayout() {
  // 挂载音效 Hook（内部监听 store.soundEvent）
  useChessSound();

  const {
    board,
    currentPlayer,
    userSide,
    gameStatus,
    selectedPiece,
    legalMoves,
    lastMove,
    handleSquareClick,
    newGame,
    llmConfig,
    aiMode,
    setLlmConfig,
    setAiMode,
  } = useGameStore();

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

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
          playerColor={userSide ?? currentPlayer}
          onSquareClick={handleSquareClick}
        />
        <SidePanel onOpenSettings={() => setIsSettingsOpen(true)} />
      </div>

      {/* 对局结束弹窗 */}
      {isGameOver && (
        <GameOverDialog
          gameStatus={gameStatus}
          onNewGame={newGame}
          isOpen={isGameOver}
        />
      )}

      {/* AI 设置弹窗 */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        llmConfig={llmConfig}
        aiMode={aiMode ?? 'engine'}
        onSaveConfig={setLlmConfig}
        onChangeMode={setAiMode}
      />
    </div>
  );
}
