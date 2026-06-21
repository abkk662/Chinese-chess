import React from 'react';
import { Circle, Text, Group, Rect } from 'react-konva';
import type { Board, PieceColor, Position, Piece } from '@chess/shared';
import { PIECE_NAMES } from '@chess/shared';

// ======================================================================
// PieceLayer — 棋子渲染层
// ======================================================================

interface PieceLayerProps {
  board: Board;
  offsetX: number;
  offsetY: number;
  cellSize: number;
  pieceRadius: number;
  selectedPiece: Position | null;
  lastMove: { from: Position; to: Position } | null;
}

/** 红黑两色主体的径向渐变色停止点 */
const RED_GRADIENT_STOPS = [0, '#FFF8E1', 0.7, '#D7B56E'];
const BLACK_GRADIENT_STOPS = [0, '#FFF8E1', 0.7, '#A1887F'];
const STROKE_COLOR = '#5D4037';
const RIVER_GAP = 20;

/** 棋子文字颜色 */
function textFill(color: PieceColor): string {
  return color === 'red' ? '#C62828' : '#1A1A1A';
}

export default function PieceLayer({
  board,
  offsetX,
  offsetY,
  cellSize,
  pieceRadius,
  selectedPiece,
  lastMove,
}: PieceLayerProps) {
  const pieces: React.ReactElement[] = [];

  for (let row = 0; row < board.length; row++) {
    for (let col = 0; col < board[row].length; col++) {
      const piece: Piece | null = board[row][col];
      if (!piece) continue;

      const cx = offsetX + col * cellSize;
      const cy = offsetY + row * cellSize + (row >= 5 ? RIVER_GAP : 0);
      const key = `piece-${row}-${col}`;

      pieces.push(
        <Group key={key}>
          {/* ---- 阴影圆 ---- */}
          <Circle
            x={cx + 2}
            y={cy + 2}
            radius={pieceRadius}
            fill="rgba(0,0,0,0.25)"
          />

          {/* ---- 主体圆（径向渐变） ---- */}
          <Circle
            x={cx}
            y={cy}
            radius={pieceRadius}
            fillRadialGradientStartPoint={{ x: -pieceRadius * 0.3, y: -pieceRadius * 0.3 }}
            fillRadialGradientEndPoint={{ x: pieceRadius * 0.7, y: pieceRadius * 0.7 }}
            fillRadialGradientColorStops={
              piece.color === 'red' ? RED_GRADIENT_STOPS : BLACK_GRADIENT_STOPS
            }
            stroke={STROKE_COLOR}
            strokeWidth={1.5}
            shadowColor="rgba(0,0,0,0.2)"
            shadowBlur={3}
            shadowOffsetX={1}
            shadowOffsetY={1}
          />

          {/* ---- 棋子文字 ---- */}
          <Text
            x={cx - pieceRadius}
            y={cy - pieceRadius}
            width={pieceRadius * 2}
            height={pieceRadius * 2}
            text={PIECE_NAMES[piece.color][piece.type]}
            fontSize={cellSize * 0.55}
            fill={textFill(piece.color)}
            fontFamily="'KaiTi', '楷体', 'Noto Serif SC', serif"
            fontStyle="bold"
            align="center"
            verticalAlign="middle"
          />

          {/* ---- 选中高亮环 ---- */}
          {selectedPiece &&
            selectedPiece.row === row &&
            selectedPiece.col === col && (
              <Circle
                x={cx}
                y={cy}
                radius={pieceRadius + 4}
                stroke="#FFD700"
                strokeWidth={3}
                listening={false}
              />
            )}
        </Group>,
      );
    }
  }

  // ─── 上一步走法标记 ─────────────────────────────────────────────
  const markers: React.ReactElement[] = [];

  if (lastMove) {
    const markerSize = cellSize * 0.25;
    const halfMarker = markerSize / 2;

    // from 位置
    {
      const mx = offsetX + lastMove.from.col * cellSize - halfMarker;
      const my =
        offsetY +
        lastMove.from.row * cellSize +
        (lastMove.from.row >= 5 ? RIVER_GAP : 0) -
        halfMarker;
      markers.push(
        <Rect
          key="lastmove-from"
          x={mx}
          y={my}
          width={markerSize}
          height={markerSize}
          fill="rgba(255, 215, 0, 0.6)"
          cornerRadius={2}
          listening={false}
        />,
      );
    }

    // to 位置
    {
      const mx = offsetX + lastMove.to.col * cellSize - halfMarker;
      const my =
        offsetY +
        lastMove.to.row * cellSize +
        (lastMove.to.row >= 5 ? RIVER_GAP : 0) -
        halfMarker;
      markers.push(
        <Rect
          key="lastmove-to"
          x={mx}
          y={my}
          width={markerSize}
          height={markerSize}
          fill="rgba(255, 215, 0, 0.6)"
          cornerRadius={2}
          listening={false}
        />,
      );
    }
  }

  return (
    <Group>
      {pieces}
      {markers}
    </Group>
  );
}
