// 阶段 1 占位 — 棋盘渲染测试
// 使用 react-konva Stage + Layer 临时挂载 BoardBackground 和 PieceLayer
// 后续由 BoardCanvas（Task 6）统一管理

import React from 'react';
import { Stage, Layer } from 'react-konva';
import { INITIAL_BOARD } from '@chess/shared';
import BoardBackground from './components/board/BoardBackground';
import PieceLayer from './components/board/PieceLayer';

const PADDING = 40;
const CELL_SIZE = 60;
const PIECE_RADIUS = 25;
const RIVER_GAP = 20;

// Stage 尺寸: 留出边距容纳底板 + 阴影
const stageWidth = 8 * CELL_SIZE + PADDING * 2 + 10;
const stageHeight = 9 * CELL_SIZE + RIVER_GAP + PADDING * 2 + 10;

const offsetX = PADDING;
const offsetY = PADDING;

export default function App() {
  return (
    <div className="min-h-screen bg-amber-50 flex flex-col items-center justify-center p-8">
      <h1 className="text-4xl font-bold text-amber-900 mb-2">中国象棋</h1>
      <p className="text-lg text-amber-700 mb-4">阶段 1 — 棋盘渲染测试</p>

      <Stage width={stageWidth} height={stageHeight}>
        <Layer>
          <BoardBackground
            x={offsetX}
            y={offsetY}
            cellSize={CELL_SIZE}
          />
          <PieceLayer
            board={INITIAL_BOARD}
            offsetX={offsetX}
            offsetY={offsetY}
            cellSize={CELL_SIZE}
            pieceRadius={PIECE_RADIUS}
            selectedPiece={null}
            lastMove={null}
          />
        </Layer>
      </Stage>
    </div>
  );
}
