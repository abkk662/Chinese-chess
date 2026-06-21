import type { Piece, PieceColor, PieceType } from './types';

/** 棋盘行数 */
export const BOARD_ROWS = 10;

/** 棋盘列数 */
export const BOARD_COLS = 9;

/** 棋子中文显示名映射 */
export const PIECE_NAMES: Record<PieceColor, Record<PieceType, string>> = {
  red: {
    king: '帅',
    advisor: '仕',
    elephant: '相',
    horse: '馬',
    rook: '車',
    cannon: '炮',
    pawn: '兵',
  },
  black: {
    king: '将',
    advisor: '士',
    elephant: '象',
    horse: '馬',
    rook: '車',
    cannon: '砲',
    pawn: '卒',
  },
};

/** 棋子 FEN 字符映射（大写=红，小写=黑） */
export const PIECE_FEN_CHARS: Record<PieceColor, Record<PieceType, string>> = {
  red: {
    king: 'K',
    advisor: 'A',
    elephant: 'B',
    horse: 'N',
    rook: 'R',
    cannon: 'C',
    pawn: 'P',
  },
  black: {
    king: 'k',
    advisor: 'a',
    elephant: 'b',
    horse: 'n',
    rook: 'r',
    cannon: 'c',
    pawn: 'p',
  },
};

/** 初始棋盘 FEN 串（标准开局） */
export const INITIAL_FEN = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR';

/** 初始棋盘矩阵：10×9，null 表示空位 */
export const INITIAL_BOARD: (Piece | null)[][] = [
  // Row 0: 黑方底线
  [
    { type: 'rook', color: 'black' },
    { type: 'horse', color: 'black' },
    { type: 'elephant', color: 'black' },
    { type: 'advisor', color: 'black' },
    { type: 'king', color: 'black' },
    { type: 'advisor', color: 'black' },
    { type: 'elephant', color: 'black' },
    { type: 'horse', color: 'black' },
    { type: 'rook', color: 'black' },
  ],
  // Row 1: 空行
  [null, null, null, null, null, null, null, null, null],
  // Row 2: 黑炮
  [
    null,
    { type: 'cannon', color: 'black' },
    null,
    null,
    null,
    null,
    null,
    { type: 'cannon', color: 'black' },
    null,
  ],
  // Row 3: 黑卒
  [
    { type: 'pawn', color: 'black' },
    null,
    { type: 'pawn', color: 'black' },
    null,
    { type: 'pawn', color: 'black' },
    null,
    { type: 'pawn', color: 'black' },
    null,
    { type: 'pawn', color: 'black' },
  ],
  // Row 4: 空行
  [null, null, null, null, null, null, null, null, null],
  // Row 5: 空行（楚河汉界）
  [null, null, null, null, null, null, null, null, null],
  // Row 6: 红兵
  [
    { type: 'pawn', color: 'red' },
    null,
    { type: 'pawn', color: 'red' },
    null,
    { type: 'pawn', color: 'red' },
    null,
    { type: 'pawn', color: 'red' },
    null,
    { type: 'pawn', color: 'red' },
  ],
  // Row 7: 红炮
  [
    null,
    { type: 'cannon', color: 'red' },
    null,
    null,
    null,
    null,
    null,
    { type: 'cannon', color: 'red' },
    null,
  ],
  // Row 8: 空行
  [null, null, null, null, null, null, null, null, null],
  // Row 9: 红方底线
  [
    { type: 'rook', color: 'red' },
    { type: 'horse', color: 'red' },
    { type: 'elephant', color: 'red' },
    { type: 'advisor', color: 'red' },
    { type: 'king', color: 'red' },
    { type: 'advisor', color: 'red' },
    { type: 'elephant', color: 'red' },
    { type: 'horse', color: 'red' },
    { type: 'rook', color: 'red' },
  ],
];
