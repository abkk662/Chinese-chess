import { type ReactElement, memo } from 'react';
import { Rect, Line, Text, Group, Layer } from 'react-konva';
import { BOARD_ROWS, BOARD_COLS } from '@chess/shared';
import BoardBorder from './BoardBorder';
import WoodTexture from './WoodTexture';

// ======================================================================
// BoardBackground — 棋盘底板、网格线、楚河汉界、九宫格斜线
// 集成 WoodTexture（木纹质感）+ BoardBorder（装饰边框）
// ======================================================================

interface BoardBackgroundProps {
  /** 棋盘起始 X（含 padding） */
  x: number;
  /** 棋盘起始 Y */
  y: number;
  /** 单格大小（像素），默认 60 */
  cellSize: number;
  /** 河界额外间距（像素），默认 20 */
  riverGap: number;
}

const GRID_COLOR = '#5D4037';
const BOARD_FILL = '#DEB887';

const BoardBackground = memo(function BoardBackground({ x, y, cellSize, riverGap }: BoardBackgroundProps) {
  const boardWidth = 8 * cellSize;
  const boardHeight = 9 * cellSize + riverGap;

  // ─── 1. 底板 ───────────────────────────────────────────────────────
  // 底色调整为偏暖的基调，配合木纹层叠加
  const Fill = (
    <Rect
      x={x}
      y={y}
      width={boardWidth}
      height={boardHeight}
      fill={BOARD_FILL}
      cornerRadius={4}
      shadowColor="rgba(0,0,0,0.25)"
      shadowBlur={10}
      shadowOffsetX={0}
      shadowOffsetY={4}
    />
  );

  // ─── 2. 横线 ───────────────────────────────────────────────────────
  const Hlines: ReactElement[] = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    const lineY = y + r * cellSize + (r >= 5 ? riverGap : 0);
    Hlines.push(
      <Line
        key={`hline-${r}`}
        points={[x, lineY, x + boardWidth, lineY]}
        stroke={GRID_COLOR}
        strokeWidth={1.5}
      />,
    );
  }

  // ─── 3. 竖线 ───────────────────────────────────────────────────────
  const Vlines: ReactElement[] = [];
  for (let c = 0; c < BOARD_COLS; c++) {
    const lineX = x + c * cellSize;

    if (c === 0 || c === BOARD_COLS - 1) {
      // 边线连续（贯串整块底板）
      Vlines.push(
        <Line
          key={`vline-edge-${c}`}
          points={[
            lineX, y,
            lineX, y + boardHeight,
          ]}
          stroke={GRID_COLOR}
          strokeWidth={1.5}
        />,
      );
    } else {
      // 中间竖线在河界处断开
      Vlines.push(
        <Line
          key={`vline-top-${c}`}
          points={[
            lineX, y,
            lineX, y + 4 * cellSize,
          ]}
          stroke={GRID_COLOR}
          strokeWidth={1.5}
        />,
      );
      Vlines.push(
        <Line
          key={`vline-bottom-${c}`}
          points={[
            lineX, y + 5 * cellSize + riverGap,
            lineX, y + boardHeight,
          ]}
          stroke={GRID_COLOR}
          strokeWidth={1.5}
        />,
      );
    }
  }

  // ─── 4. 楚河汉界 ──────────────────────────────────────────────────
  const riverCenterY = y + 4.5 * cellSize + riverGap / 2 - cellSize * 0.22;
  const fontSize = cellSize * 0.42;

  const RiverText = (
    <>
      {/* 左侧 "楚  河" */}
      <Text
        x={x + 0.8 * cellSize}
        y={riverCenterY}
        text="楚  河"
        fontSize={fontSize}
        fill={GRID_COLOR}
        fontFamily="'KaiTi', '楷体', 'Noto Serif SC', serif"
        fontStyle="bold"
      />
      {/* 右侧 "汉  界" */}
      <Text
        x={x + 4.8 * cellSize}
        y={riverCenterY}
        text="汉  界"
        fontSize={fontSize}
        fill={GRID_COLOR}
        fontFamily="'KaiTi', '楷体', 'Noto Serif SC', serif"
        fontStyle="bold"
      />
    </>
  );

  // ─── 5. 九宫格斜线（palace X lines） ────────────────────────────
  const PalaceLines: ReactElement[] = [];

  // 黑方 palace: row 0-2，col 3-5
  {
    const pTop = y;
    const pBottom = y + 2 * cellSize;
    const pLeft = x + 3 * cellSize;
    const pRight = x + 5 * cellSize;

    PalaceLines.push(
      <Line
        key="palace-black-1"
        points={[pLeft, pTop, pRight, pBottom]}
        stroke={GRID_COLOR}
        strokeWidth={1}
      />,
      <Line
        key="palace-black-2"
        points={[pRight, pTop, pLeft, pBottom]}
        stroke={GRID_COLOR}
        strokeWidth={1}
      />,
    );
  }

  // 红方 palace: row 7-9，col 3-5（y 含 riverGap）
  {
    const pTop = y + 7 * cellSize + riverGap;
    const pBottom = y + 9 * cellSize + riverGap;
    const pLeft = x + 3 * cellSize;
    const pRight = x + 5 * cellSize;

    PalaceLines.push(
      <Line
        key="palace-red-1"
        points={[pLeft, pTop, pRight, pBottom]}
        stroke={GRID_COLOR}
        strokeWidth={1}
      />,
      <Line
        key="palace-red-2"
        points={[pRight, pTop, pLeft, pBottom]}
        stroke={GRID_COLOR}
        strokeWidth={1}
      />,
    );
  }

  return (
    <Group listening={false}>
      {/* 最底层：装饰边框 */}
      <BoardBorder x={x} y={y} boardWidth={boardWidth} boardHeight={boardHeight} />
      {/* 底板底色 */}
      {Fill}
      {/* 木纹质感层（叠加在底色之上） */}
      <WoodTexture x={x} y={y} width={boardWidth} height={boardHeight} />
      {/* 网格线 + 文字 + 九宫斜线（最上层） */}
      {Hlines}
      {Vlines}
      {RiverText}
      {PalaceLines}
    </Group>
  );
});

export default BoardBackground;
