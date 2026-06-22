import React from 'react';
import { Rect, Group } from 'react-konva';

// ======================================================================
// BoardBorder — 装饰边框：双层边框 + 四角金色角花
// ======================================================================

interface BoardBorderProps {
  /** 底板左上角 X（不含边框偏移） */
  x: number;
  /** 底板左上角 Y */
  y: number;
  /** 棋盘宽度（8 * cellSize） */
  boardWidth: number;
  /** 棋盘高度（9 * cellSize + RIVER_GAP） */
  boardHeight: number;
}

/** 外层边框颜色 — 深木色 */
const OUTER_COLOR = '#5D3A1A';

/** 内层边框颜色 — 金色 */
const INNER_COLOR = '#C4A35A';

/** 角花装饰尺寸 */
const CORNER_SIZE = 8;

/** 角花圆角 */
const CORNER_RADIUS = 2;

export default function BoardBorder({ x, y, boardWidth, boardHeight }: BoardBorderProps) {
  // 外层边框：比底板大 16px (每边 8px)
  const outerX = x - 8;
  const outerY = y - 8;
  const outerWidth = boardWidth + 16;
  const outerHeight = boardHeight + 16;

  // 内层边框：比底板大 6px (每边 3px)
  const innerX = x - 3;
  const innerY = y - 3;
  const innerWidth = boardWidth + 6;
  const innerHeight = boardHeight + 6;

  // 四角金色小方块，位于边框外侧 4px
  const corners = [
    { cx: outerX - 4, cy: outerY - 4 },                                           // 左上
    { cx: outerX + outerWidth - CORNER_SIZE + 4, cy: outerY - 4 },                  // 右上
    { cx: outerX - 4, cy: outerY + outerHeight - CORNER_SIZE + 4 },                 // 左下
    { cx: outerX + outerWidth - CORNER_SIZE + 4, cy: outerY + outerHeight - CORNER_SIZE + 4 }, // 右下
  ];

  return (
    <Group listening={false}>
      {/* 外层深木色边框 */}
      <Rect
        x={outerX}
        y={outerY}
        width={outerWidth}
        height={outerHeight}
        fill={OUTER_COLOR}
        cornerRadius={8}
        listening={false}
      />

      {/* 内层金色边框 */}
      <Rect
        x={innerX}
        y={innerY}
        width={innerWidth}
        height={innerHeight}
        fill={INNER_COLOR}
        cornerRadius={5}
        listening={false}
      />

      {/* 四角金色小方块装饰 */}
      {corners.map((c, idx) => (
        <Rect
          key={`corner-${idx}`}
          x={c.cx}
          y={c.cy}
          width={CORNER_SIZE}
          height={CORNER_SIZE}
          fill={INNER_COLOR}
          cornerRadius={CORNER_RADIUS}
          listening={false}
        />
      ))}
    </Group>
  );
}
