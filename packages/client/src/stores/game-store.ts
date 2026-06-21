import { create } from 'zustand';
import type { Board, PieceColor, Position, GameStatus, MoveRecord } from '@chess/shared';
import { INITIAL_BOARD } from '@chess/shared';
import {
  getLegalMoves,
  isMoveLegal,
  makeMove,
  getGameStatus,
  boardToFen,
} from '../engine/rule-engine';

interface GameState {
  // === 状态 ===
  board: Board;
  currentPlayer: PieceColor;
  gameStatus: GameStatus;
  moveHistory: MoveRecord[];
  selectedPiece: Position | null;
  legalMoves: Position[];
  lastMove: { from: Position; to: Position } | null;
  isAnimating: boolean;

  // === 操作 ===
  handleSquareClick: (pos: Position) => void;
  newGame: () => void;
  undoMove: () => void;
}

/**
 * 深拷贝棋盘矩阵，避免直接引用导致状态不一致。
 */
function cloneBoard(board: Board): Board {
  return board.map((row) =>
    row.map((cell) => (cell ? { ...cell } : null)),
  );
}

export const useGameStore = create<GameState>()((set, get) => ({
  // === 初始状态 ===
  board: cloneBoard(INITIAL_BOARD),
  currentPlayer: 'red',
  gameStatus: 'playing',
  moveHistory: [],
  selectedPiece: null,
  legalMoves: [],
  lastMove: null,
  isAnimating: false,

  // === 操作 ===

  /**
   * 处理棋盘格子点击。
   * 状态机：未选中 → 尝试选中 / 已选中 → 执行走法或重新选择。
   */
  handleSquareClick: (pos: Position) => {
    const {
      board,
      gameStatus,
      isAnimating,
      selectedPiece,
      legalMoves,
      currentPlayer,
      moveHistory,
    } = get();

    // 游戏已结束，忽略点击
    if (gameStatus === 'red_win' || gameStatus === 'black_win' || gameStatus === 'draw') {
      return;
    }

    // 动画进行中，忽略点击
    if (isAnimating) {
      return;
    }

    const clickedPiece = board[pos.row]?.[pos.col] ?? null;

    // 状态 4：未选中棋子
    if (selectedPiece === null) {
      if (clickedPiece !== null && clickedPiece.color === currentPlayer) {
        // 选中己方棋子
        const moves = getLegalMoves(board, pos);
        set({
          selectedPiece: pos,
          legalMoves: moves,
        });
      }
      // 点击空格或对方棋子，忽略
      return;
    }

    // 状态 5：已选中棋子
    // 检查是否点击了合法目标位置
    const isLegalTarget = legalMoves.some(
      (m) => m.row === pos.row && m.col === pos.col,
    );

    if (isLegalTarget) {
      // 执行走法
      const fromPiece = board[selectedPiece.row][selectedPiece.col]!;
      const { newBoard, captured } = makeMove(board, selectedPiece, pos);

      const move = {
        from: selectedPiece,
        to: pos,
        piece: fromPiece.type,
        captured: captured?.type,
      };

      const nextPlayer: PieceColor = currentPlayer === 'red' ? 'black' : 'red';
      const fen = boardToFen(newBoard);
      const newStatus = getGameStatus(newBoard, nextPlayer);
      const isCheck =
        newStatus === 'red_check' || newStatus === 'black_check';
      const moveNumber = Math.floor(moveHistory.length / 2) + 1;

      // 启动动画锁，防止动画期间的连续点击
      set({ isAnimating: true });

      set({
        board: newBoard,
        currentPlayer: nextPlayer,
        gameStatus: newStatus,
        moveHistory: [
          ...moveHistory,
          { moveNumber, move, fen, isCheck },
        ],
        lastMove: { from: selectedPiece, to: pos },
        selectedPiece: null,
        legalMoves: [],
      });

      // 动画持续 200ms 后解锁
      setTimeout(() => {
        set({ isAnimating: false });
      }, 200);
    } else if (clickedPiece !== null && clickedPiece.color === currentPlayer) {
      // 重新选择己方棋子
      const moves = getLegalMoves(board, pos);
      set({
        selectedPiece: pos,
        legalMoves: moves,
      });
    } else {
      // 取消选中
      set({
        selectedPiece: null,
        legalMoves: [],
      });
    }
  },

  /**
   * 新游戏：重置所有状态到初始值。
   */
  newGame: () => {
    set({
      board: cloneBoard(INITIAL_BOARD),
      currentPlayer: 'red',
      gameStatus: 'playing',
      moveHistory: [],
      selectedPiece: null,
      legalMoves: [],
      lastMove: null,
      isAnimating: false,
    });
  },

  /**
   * 悔棋：撤销最后一回合（红+黑各一步），通过重放历史重建棋盘。
   * 如果历史不足 2 步，直接回到初始状态。
   */
  undoMove: () => {
    const { moveHistory } = get();

    // 没有走法记录，无法悔棋
    if (moveHistory.length === 0) {
      return;
    }

    // 计算要保留的历史步数：每次悔棋撤销 1 回合（2 步）
    // 如果不足 2 步，全部清空
    const removeCount = moveHistory.length >= 2 ? 2 : 1;
    const remainingHistory = moveHistory.slice(0, moveHistory.length - removeCount);

    // 从初始棋盘开始重放
    let board = cloneBoard(INITIAL_BOARD);

    for (const record of remainingHistory) {
      const result = makeMove(board, record.move.from, record.move.to);
      board = result.newBoard;
    }

    const nextPlayer: PieceColor =
      remainingHistory.length % 2 === 0 ? 'red' : 'black';
    const newStatus = getGameStatus(board, nextPlayer);

    set({
      board,
      currentPlayer: nextPlayer,
      gameStatus: newStatus,
      moveHistory: remainingHistory,
      selectedPiece: null,
      legalMoves: [],
      lastMove: null,
      isAnimating: false,
    });
  },
}));
