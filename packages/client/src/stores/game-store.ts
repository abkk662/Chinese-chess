import { create } from 'zustand';
import type { Board, PieceColor, Position, GameStatus, MoveRecord, AiMode, LlmConfig, GameConfig } from '@chess/shared';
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

  // === AI 模式状态 ===
  gameId: string | null;
  userSide: PieceColor | null;
  aiMode: AiMode | null;
  isThinking: boolean;
  evalScore: number | null;
  gameStarted: boolean;

  // === LLM 配置状态 ===
  llmConfig: LlmConfig | null;
  thinking: string | null;
  fallbackUsed: boolean;

  // === 操作 ===
  handleSquareClick: (pos: Position) => Promise<void>;
  newGame: () => void;
  undoMove: () => Promise<void>;
  startNewGame: (userSide: PieceColor) => Promise<void>;
  setLlmConfig: (config: LlmConfig) => void;
  setAiMode: (mode: AiMode) => void;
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

  // === AI 模式初始状态 ===
  gameId: null,
  userSide: null,
  aiMode: null,
  isThinking: false,
  evalScore: null,
  gameStarted: false,

  // === LLM 配置初始状态 ===
  llmConfig: null,
  thinking: null,
  fallbackUsed: false,

  // === 操作 ===

  /**
   * 处理棋盘格子点击。
   * 状态机：未选中 → 尝试选中 / 已选中 → 执行走法或重新选择。
   */
  handleSquareClick: async (pos: Position) => {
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

    // AI 思考中，忽略点击
    const state = get();
    if (state.isThinking) {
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

      // ===== AI 模式：用户走子后触发 AI 回应 =====
      const s = get();
      if ((s.aiMode === 'engine' || s.aiMode === 'llm') && s.gameId && !s.isThinking) {
        const isGameOver = s.gameStatus === 'red_win' || s.gameStatus === 'black_win' || s.gameStatus === 'draw';
        if (!isGameOver) {
          set({ isThinking: true });

          const { submitMove } = await import('../services/api-client');
          const userMove = {
            from: selectedPiece,
            to: pos,
            piece: fromPiece.type,
            captured: captured?.type,
          };

          try {
            const response = await submitMove({ gameId: s.gameId!, move: userMove });

            // 小延迟让用户能看到自己的走子结果
            await new Promise(r => setTimeout(r, 400));

            if (response.aiMove) {
              const currentBoard = get().board;
              const aiResult = makeMove(currentBoard, response.aiMove.from, response.aiMove.to);
              const aiFen = boardToFen(aiResult.newBoard);
              const aiMoveNumber = Math.floor(s.moveHistory.length / 2) + 1;
              const aiIsCheck = response.gameStatus.includes('check');

              set({
                board: aiResult.newBoard,
                currentPlayer: s.userSide!,
                gameStatus: response.gameStatus,
                moveHistory: [
                  ...s.moveHistory,
                  { moveNumber: aiMoveNumber, move: response.aiMove, fen: aiFen, isCheck: aiIsCheck },
                ],
                lastMove: { from: response.aiMove.from, to: response.aiMove.to },
                evalScore: response.evalScore ?? null,
                thinking: response.thinking ?? null,
                fallbackUsed: response.fallbackUsed ?? false,
                isThinking: false,
                isAnimating: true,
              });

              setTimeout(() => set({ isAnimating: false }), 200);
            } else {
              // AI 无走法（游戏结束）
              set({
                gameStatus: response.gameStatus,
                thinking: response.thinking ?? null,
                fallbackUsed: response.fallbackUsed ?? false,
                isThinking: false,
              });
            }
          } catch (error) {
            console.error('AI move failed:', error);
            set({ isThinking: false, thinking: null, fallbackUsed: false });
          }
        }
      }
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
      gameId: null,
      userSide: null,
      aiMode: null,
      isThinking: false,
      evalScore: null,
      gameStarted: false,
      llmConfig: null,
      thinking: null,
      fallbackUsed: false,
    });
  },

  /**
   * 悔棋：撤销最后一回合（红+黑各一步），通过重放历史重建棋盘。
   * 如果历史不足 2 步，直接回到初始状态。
   */
  undoMove: async () => {
    const state = get();

    // AI 模式：调用服务器悔棋 API
    if ((state.aiMode === 'engine' || state.aiMode === 'llm') && state.gameId) {
      try {
        const { undoMove: apiUndo } = await import('../services/api-client');
        const response = await apiUndo(state.gameId);
        if (response.success) {
          set({
            board: cloneBoard(response.board),
            currentPlayer: response.currentPlayer,
            gameStatus: response.gameStatus,
            // 移除最后 2 步（用户 + AI）
            moveHistory: state.moveHistory.slice(0, state.moveHistory.length - 2),
            selectedPiece: null,
            legalMoves: [],
            lastMove: response.lastMove
              ? { from: response.lastMove.from, to: response.lastMove.to }
              : null,
            evalScore: null,
            thinking: null,
            fallbackUsed: false,
            isThinking: false,
          });
        }
      } catch (error) {
        console.error('Undo failed:', error);
      }
      return;
    }

    // 非 AI 模式：本地悔棋逻辑
    const { moveHistory } = state;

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

  startNewGame: async (userSide: PieceColor) => {
    const { newGame } = await import('../services/api-client');
    const state = get();
    const aiMode = state.aiMode ?? 'engine';
    const config: GameConfig = {
      userSide,
      aiMode,
      llmConfig: aiMode === 'llm' ? state.llmConfig ?? undefined : undefined,
    };
    try {
      const response = await newGame(config);
      set({
        gameId: response.gameId,
        board: cloneBoard(response.board),
        currentPlayer: response.currentPlayer,
        gameStatus: response.gameStatus,
        moveHistory: [],
        selectedPiece: null,
        legalMoves: [],
        lastMove: null,
        isAnimating: false,
        userSide,
        aiMode,
        isThinking: false,
        evalScore: null,
        gameStarted: true,
        thinking: null,
        fallbackUsed: false,
      });

      // 如果 AI 先走（用户执黑，AI 红方已走第一步）
      if (response.aiMove) {
        await new Promise(r => setTimeout(r, 300));
        const { newBoard } = makeMove(response.board, response.aiMove.from, response.aiMove.to);
        const fen = boardToFen(newBoard);
        set({
          board: newBoard,
          currentPlayer: userSide,
          gameStatus: response.gameStatus,
          lastMove: { from: response.aiMove.from, to: response.aiMove.to },
          moveHistory: [{
            moveNumber: 1,
            move: response.aiMove,
            fen,
            isCheck: response.gameStatus.includes('check'),
          }],
        });
      }
    } catch (error) {
      console.error('Failed to start new game:', error);
      // 降级：启动本地双人模式
      set({
        board: cloneBoard(INITIAL_BOARD),
        currentPlayer: 'red',
        gameStatus: 'playing',
        moveHistory: [],
        selectedPiece: null,
        legalMoves: [],
        lastMove: null,
        isAnimating: false,
        gameStarted: false,
        thinking: null,
        fallbackUsed: false,
      });
    }
  },

  /** 设置 LLM 配置 */
  setLlmConfig: (config: LlmConfig) => {
    set({ llmConfig: config });
  },

  /** 设置 AI 模式 */
  setAiMode: (mode: AiMode) => {
    set({ aiMode: mode });
  },
}));
