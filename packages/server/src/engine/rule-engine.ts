/**
 * xiangqi.ts 规则引擎封装层
 *
 * 在 @chess/shared 的 Board[][] 表示和 xiangqi.ts 库之间做转换，
 * 提供规则校验、合法走法查询、将军/将死/困毙检测等功能。
 *
 * 服务端版本额外提供 generateAllMoves() 供引擎搜索调用。
 */

import {
  Chess,
  Position as LibPosition,
  Piece as LibPiece,
  Board as LibBoard,
  General,
  Advisor,
  Elephant,
  Horse,
  Chariot,
  Cannon,
  Soldier,
  Row,
  Col,
} from 'xiangqi.ts';
import type {
  Board,
  Piece,
  PieceColor,
  PieceType,
  Position,
  GameStatus,
  Move,
} from '@chess/shared';
import { PIECE_FEN_CHARS } from '@chess/shared';

// ============================================================================
// 坐标转换
// ============================================================================

/** 我们的 row (0-9) → xiangqi.ts Row ('A'-'J') */
function rowToLib(row: number): Row {
  // row 0=黑方底线(J), row 9=红方底线(A)
  return String.fromCharCode('J'.charCodeAt(0) - row) as Row;
}

/** xiangqi.ts Row ('A'-'J') → 我们的 row (0-9) */
function libRowToOur(letter: string): number {
  return 'J'.charCodeAt(0) - letter.toUpperCase().charCodeAt(0);
}

/** 我们的 col (0-8) → xiangqi.ts Col (1-9) */
function colToLib(col: number): Col {
  return (col + 1) as Col;
}

/** xiangqi.ts Col (1-9) → 我们的 col (0-8) */
function libColToOur(col: number): number {
  return col - 1;
}

/** 我们的 Position → xiangqi.ts 的 "A1" 格式坐标字符串 */
function posToAlgebraic(pos: Position): string {
  return rowToLib(pos.row) + colToLib(pos.col);
}

/** xiangqi.ts 的 "A1" 格式坐标字符串 → 我们的 Position */
function algebraicToPos(alg: string): Position {
  const letter = alg.charAt(0);
  const num = parseInt(alg.slice(1), 10);
  return { row: libRowToOur(letter), col: libColToOur(num) };
}

// ============================================================================
// Piece 类型和 FEN 映射
// ============================================================================

/** xiangqi.ts Piece → 我们的 Piece 类型 */
function libPieceToOur(libPiece: LibPiece): Piece {
  const color: PieceColor = libPiece.color === 'Red' ? 'red' : 'black';

  // 用 constructor.name 来判断棋种
  const role = libPiece.constructor.name.toLowerCase();
  const typeMap: Record<string, PieceType> = {
    general: 'king',
    advisor: 'advisor',
    elephant: 'elephant',
    horse: 'horse',
    chariot: 'rook',
    cannon: 'cannon',
    soldier: 'pawn',
  };

  return { color, type: typeMap[role] ?? 'pawn' };
}

/** 根据 piece 信息创建 xiangqi.ts 的 Piece 实例 */
function createLibPiece(piece: Piece, row: number, col: number): LibPiece {
  const color = piece.color === 'red' ? 'Red' : 'Black';
  const libRow = rowToLib(row);
  const libCol = colToLib(col);

  switch (piece.type) {
    case 'king':
      return new General(color, libRow, libCol);
    case 'advisor':
      return new Advisor(color, libRow, libCol);
    case 'elephant':
      return new Elephant(color, libRow, libCol);
    case 'horse':
      return new Horse(color, libRow, libCol);
    case 'rook':
      return new Chariot(color, libRow, libCol);
    case 'cannon':
      return new Cannon(color, libRow, libCol);
    case 'pawn':
      return new Soldier(color, libRow, libCol);
  }
}

// ============================================================================
// Board ↔ FEN 转换
// ============================================================================

/**
 * 将我们的 Board 矩阵转换为 FEN 串。
 * row 0 = 黑方底线（FEN 第一行），row 9 = 红方底线（FEN 最后一行）
 */
export function boardToFen(board: Board): string {
  const rows: string[] = [];

  for (let row = 0; row < 10; row++) {
    let fenRow = '';
    let emptyCount = 0;

    for (let col = 0; col < 9; col++) {
      const piece = board[row][col];
      if (piece) {
        if (emptyCount > 0) {
          fenRow += String(emptyCount);
          emptyCount = 0;
        }
        fenRow += PIECE_FEN_CHARS[piece.color][piece.type];
      } else {
        emptyCount++;
      }
    }

    if (emptyCount > 0) {
      fenRow += String(emptyCount);
    }

    rows.push(fenRow);
  }

  return rows.join('/');
}

/**
 * 将 FEN 串转换为我们的 Board 矩阵。
 */
function fenToBoard(fen: string): Board {
  const board: Board = [];

  const fenRows = fen.split('/');
  // 再加一层防御
  if (fenRows.length !== 10) {
    throw new Error(`Invalid FEN: expected 10 rows, got ${fenRows.length}`);
  }

  // 反向 FEN 字符查找：字符 → { color, type }
  const fenToPiece: Record<string, Piece> = {};
  for (const color of ['red', 'black'] as PieceColor[]) {
    for (const type of Object.keys(PIECE_FEN_CHARS.red) as PieceType[]) {
      const ch = PIECE_FEN_CHARS[color][type];
      fenToPiece[ch] = { type, color };
    }
  }

  for (let row = 0; row < 10; row++) {
    const boardRow: (Piece | null)[] = [];
    const fenRow = fenRows[row];

    for (let i = 0; i < fenRow.length; i++) {
      const ch = fenRow[i];
      if (ch >= '1' && ch <= '9') {
        const emptySpaces = parseInt(ch, 10);
        for (let j = 0; j < emptySpaces; j++) {
          boardRow.push(null);
        }
      } else {
        const piece = fenToPiece[ch];
        if (!piece) {
          throw new Error(`Unknown FEN character: ${ch}`);
        }
        boardRow.push({ ...piece });
      }
    }

    // 防御：每行必须是 9 列
    if (boardRow.length !== 9) {
      throw new Error(`Invalid FEN row ${row}: expected 9 columns, got ${boardRow.length}`);
    }

    board.push(boardRow);
  }

  return board;
}

// ============================================================================
// xiangqi.ts Board 设置 / 查询辅助
// ============================================================================

/**
 * 将我们的 Board 矩阵加载到 xiangqi.ts 的单例 Board 中。
 * @param chess 用于获取 Board 实例（如果提供）或直接操作单例
 */
function loadBoardToLib(board: Board, chess: Chess): void {
  chess.game.clear();

  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 9; col++) {
      const piece = board[row][col];
      if (piece) {
        const libPiece = createLibPiece(piece, row, col);
        chess.game.set(libPiece);
      }
    }
  }
}

/**
 * 从 xiangqi.ts Board 读取我们的 Board 矩阵。
 */
function readBoardFromLib(libBoard: LibBoard): Board {
  const board: Board = Array.from({ length: 10 }, () =>
    Array.from({ length: 9 }, () => null),
  );

  for (const libPiece of libBoard) {
    const row = libRowToOur(libPiece.row());
    const col = libColToOur(libPiece.col());
    board[row][col] = libPieceToOur(libPiece);
  }

  return board;
}

// ============================================================================
// 安全加载辅助
// ============================================================================

/**
 * 安全地创建 Chess 实例并加载棋盘。
 * 如果 xiangqi.ts 库抛出异常（Board 单例状态异常等），
 * 返回 null，调用方据此降级处理。
 */
function safeLoadBoard(board: Board): Chess | null {
  try {
    const chess = new Chess();
    loadBoardToLib(board, chess);
    return chess;
  } catch (error) {
    console.error('[rule-engine] 加载棋盘到 xiangqi.ts 失败:', error);
    return null;
  }
}

// ============================================================================
// 导出函数
// ============================================================================

/**
 * 获取某位置棋子的所有合法走法（已自动过滤自将走法）。
 *
 * 注意：不直接使用 chess.moves()，因为其内部 generator 遍历 pieces 数组时，
 * 前置棋子的吃子操作（Board.remove/set）会改变数组索引，导致部分棋子被跳过。
 * 改为直接定位棋子并逐个尝试 availablePositions。
 *
 * @returns 合法目标位置列表；如果该位置无棋子或是对方棋子，返回 []
 */
export function getLegalMoves(board: Board, pos: Position): Position[] {
  const piece = board[pos.row]?.[pos.col];
  if (!piece) return [];

  try {
    const chess = safeLoadBoard(board);
    if (!chess) return []; // 降级：返回空数组

    // 设置 next 为该棋子的颜色
    chess.next = piece.color === 'red' ? 'Red' : 'Black';

    // 直接在 xiangqi.ts Board 中定位对应棋子
    const fromAlgebraic = posToAlgebraic(pos);
    const libPiece = chess.game.get(LibPosition.from(fromAlgebraic));
    if (!libPiece) return []; // 防御：棋盘与输入不一致

    const moves: Position[] = [];
    for (const libPos of libPiece.availablePositions()) {
      const move = chess.move(libPiece, libPos);
      if (move) {
        moves.push(algebraicToPos(libPos.toString()));
        chess.recover(move);
      }
    }

    return moves;
  } catch (error) {
    console.error('[getLegalMoves] 走法生成异常:', error);
    return []; // 降级：返回空数组
  }
}

/**
 * 检查走法是否合法。
 */
export function isMoveLegal(
  board: Board,
  from: Position,
  to: Position,
): boolean {
  const legalMoves = getLegalMoves(board, from);
  return legalMoves.some((m) => m.row === to.row && m.col === to.col);
}

/**
 * 执行走法（深拷贝，不修改原 board）。
 * 调用方保证走法合法，本函数不校验规则。
 *
 * @returns { newBoard, captured } — 新棋盘和被吃的棋子（无吃子时为 null）
 */
export function makeMove(
  board: Board,
  from: Position,
  to: Position,
): { newBoard: Board; captured: Piece | null } {
  // 深拷贝 board
  const newBoard: Board = board.map((row) =>
    row.map((cell) => (cell ? { ...cell } : null)),
  );

  const captured = newBoard[to.row][to.col];
  newBoard[to.row][to.col] = newBoard[from.row][from.col];
  newBoard[from.row][from.col] = null;

  return { newBoard, captured };
}

/**
 * 检查指定颜色是否被将军。
 */
export function isCheck(board: Board, color: PieceColor): boolean {
  try {
    const chess = safeLoadBoard(board);
    if (!chess) return false; // 降级：无法加载棋盘时保守返回 false

    // Board.checkMate(color) 实际含义是 "color 是否被将军"
    const libColor = color === 'red' ? 'Red' : 'Black';
    return chess.game.checkMate(libColor);
  } catch (error) {
    console.error('[isCheck] 将军检测异常:', error);
    return false;
  }
}

/**
 * 检查指定颜色是否被将死（无合法走法且被将军）。
 */
export function isCheckmate(board: Board, color: PieceColor): boolean {
  // 遍历该颜色所有棋子，如果全部无合法走法且被将军，则是将死
  return noLegalMoves(board, color) && isCheck(board, color);
}

/**
 * 检查指定颜色是否困毙（无合法走法且未被将军）。
 * 注：中国象棋规则中，困毙算对方胜。
 */
export function isStalemate(board: Board, color: PieceColor): boolean {
  return noLegalMoves(board, color) && !isCheck(board, color);
}

/**
 * 检查某颜色是否有合法走法。
 */
function noLegalMoves(board: Board, color: PieceColor): boolean {
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 9; col++) {
      const piece = board[row][col];
      if (piece && piece.color === color) {
        const moves = getLegalMoves(board, { row, col });
        if (moves.length > 0) return false;
      }
    }
  }
  return true;
}

/**
 * 获取当前游戏状态。
 */
export function getGameStatus(
  board: Board,
  currentPlayer: PieceColor,
): GameStatus {
  const opponent: PieceColor = currentPlayer === 'red' ? 'black' : 'red';

  if (isCheckmate(board, currentPlayer)) {
    return `${opponent}_win`;
  }

  if (isStalemate(board, currentPlayer)) {
    // 中国象棋：困毙算对方胜
    return `${opponent}_win`;
  }

  if (isCheck(board, currentPlayer)) {
    return `${currentPlayer}_check`;
  }

  return 'playing';
}

// ============================================================================
// 引擎搜索辅助函数
// ============================================================================

/**
 * 生成当前走棋方的所有合法走法（引擎搜索用）。
 *
 * 高性能版本：只创建一次 Chess 对象，然后迭代 chess.moves() 获取所有走法，
 * 避免每个棋子都重新构造 Chess 对象（原先需要 ~16 次 FEN 序列化/反序列化）。
 *
 * @returns Move[] 列表，每个元素包含 from / to / piece / captured
 */
export function generateAllMoves(board: Board, color: PieceColor): Move[] {
  try {
    // 一次构建 Chess 对象
    const chess = safeLoadBoard(board);
    if (!chess) return []; // 降级：返回空走法列表

    // 必须在 loadBoardToLib 之前设置 chess.next，因为 xiangqi.ts 的 Board.set()
    // 在添加棋子时会校验走棋方顺序。先设置 next 能确保 Board 内部状态正确。
    chess.next = color === 'red' ? 'Red' : 'Black';

    // 收集所有合法走法。
    // 注意：不直接使用 chess.moves() generator，因为其内部遍历 pieces 数组时，
    // 前置棋子的吃子操作（Board.remove/set）会改变数组索引，导致后续棋子被跳过。
    // 改为在迭代前对 pieces 做快照拷贝。
    const moves: Move[] = [];
    const piecesSnapshot = [...chess.game];

    for (const libPiece of piecesSnapshot) {
      if (libPiece.color !== chess.next) continue; // 跳过对方棋子

      const fromRow = libRowToOur(libPiece.row());
      const fromCol = libColToOur(libPiece.col());
      const fromPiece = board[fromRow]?.[fromCol];
      if (!fromPiece) continue; // 防御

      for (const libPos of libPiece.availablePositions()) {
        const libMove = chess.move(libPiece, libPos);
        if (!libMove) continue;

        const toRow = libRowToOur(libPos.row());
        const toCol = libColToOur(libPos.col());
        const capturedPiece = board[toRow]?.[toCol];

        moves.push({
          from: { row: fromRow, col: fromCol },
          to: { row: toRow, col: toCol },
          piece: fromPiece.type,
          captured: capturedPiece?.type,
        });

        chess.recover(libMove);
      }
    }

    return moves;
  } catch (error) {
    console.error('[generateAllMoves] 走法生成异常:', error);
    return []; // 降级：返回空数组，由上层（搜索）处理
  }
}
