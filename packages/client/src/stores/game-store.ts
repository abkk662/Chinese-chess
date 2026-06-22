import { create } from 'zustand';
import type { Board, PieceColor, Position, GameStatus, MoveRecord, AiMode, LlmConfig, GameConfig } from '@chess/shared';
import type { SoundEvent } from '../hooks/use-chess-sound';
import { INITIAL_BOARD, PIECE_NAMES } from '@chess/shared';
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

  // === 音效状态 ===
  soundEvent: { type: SoundEvent; id: number } | null;
  _soundEventId: number; // 内部计数器，不暴露给外部

  // === 操作 ===
  handleSquareClick: (pos: Position) => Promise<void>;
  newGame: () => void;
  undoMove: () => Promise<void>;
  startNewGame: (userSide: PieceColor) => Promise<void>;
  setLlmConfig: (config: LlmConfig) => void;
  setAiMode: (mode: AiMode) => void;

  /** 认输：调用 API 结束对局，AI 获胜。 */
  resignGame: () => Promise<void>;

  /** 求和：向 AI 提出和棋请求，展示接受/拒绝结果。 */
  offerDraw: () => Promise<void>;

  /** 导出棋谱：生成文本格式棋谱并触发浏览器下载。 */
  exportGameRecord: () => void;
}

/**
 * 深拷贝棋盘矩阵，避免直接引用导致状态不一致。
 */
function cloneBoard(board: Board): Board {
  return board.map((row) =>
    row.map((cell) => (cell ? { ...cell } : null)),
  );
}

/**
 * 触发音效事件 — 每次调用 id 自增，确保相同事件类型连续触发时 React 能检测到变化。
 * 作为纯辅助函数放在模块作用域，供 store 内各处复用。
 */
function triggerSound(
  set: (partial: Record<string, unknown>) => void,
  get: () => { _soundEventId: number },
  type: SoundEvent,
): void {
  const nextId = get()._soundEventId + 1;
  set({ soundEvent: { type, id: nextId }, _soundEventId: nextId });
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

  // === 音效初始状态 ===
  soundEvent: null,
  _soundEventId: 0,

  // === 操作 ===

  /**
   * 处理棋盘格子点击。
   * 状态机：未选中 → 尝试选中 / 已选中 → 执行走法或重新选择。
   */
  handleSquareClick: async (pos: Position) => {
    // 只取一次快照，避免多次 get() 导致的状态不一致
    const state = get();
    const {
      board,
      gameStatus,
      isAnimating,
      selectedPiece,
      legalMoves,
      currentPlayer,
      moveHistory,
      isThinking,
    } = state;

    // 游戏已结束，忽略点击
    if (gameStatus === 'red_win' || gameStatus === 'black_win' || gameStatus === 'draw') {
      return;
    }

    // 动画进行中，忽略点击
    if (isAnimating) {
      return;
    }

    // AI 思考中，忽略点击
    if (isThinking) {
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

      // ===== 触发音效事件 =====
      // 绝杀/和棋/吃子/走子 通过 soundEvent 触发。
      // 将军（check）由 useChessSound Hook 通过监听 gameStatus 变化独立触发。
      if (newStatus === 'red_win' || newStatus === 'black_win') {
        triggerSound(set, get, 'checkmate');
      } else if (newStatus === 'draw') {
        triggerSound(set, get, 'draw');
      } else if (captured) {
        triggerSound(set, get, 'capture');
      } else if (!isCheck) {
        // 将军时不触发 move 音效，避免与 check 音效重叠
        triggerSound(set, get, 'move');
      }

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

              // ===== AI 走子音效 =====
              // 绝杀/和棋/吃子/走子 通过 soundEvent 触发。
              // 将军（check）由 useChessSound Hook 通过监听 gameStatus 变化独立触发。
              if (response.gameStatus === 'red_win' || response.gameStatus === 'black_win') {
                triggerSound(set, get, 'checkmate');
              } else if (response.gameStatus === 'draw') {
                triggerSound(set, get, 'draw');
              } else if (aiResult.captured) {
                triggerSound(set, get, 'capture');
              } else if (!response.gameStatus.includes('check')) {
                triggerSound(set, get, 'move');
              }

              setTimeout(() => set({ isAnimating: false }), 200);
            } else {
              // AI 无走法（游戏结束）
              set({
                gameStatus: response.gameStatus,
                thinking: response.thinking ?? null,
                fallbackUsed: response.fallbackUsed ?? false,
                isThinking: false,
              });
              // 音效：AI 无走法意味着游戏结束
              if (response.gameStatus === 'draw') {
                triggerSound(set, get, 'draw');
              } else {
                triggerSound(set, get, 'checkmate');
              }
            }
          } catch (error) {
            console.error('AI move failed:', error);
            // 回滚棋盘到走子前状态，避免前端与服务器状态不一致
            set({
              board: cloneBoard(board),
              currentPlayer,
              gameStatus: 'playing',
              moveHistory: [...moveHistory],
              selectedPiece: null,
              legalMoves: [],
              lastMove: null,
              isThinking: false,
              isAnimating: false,
              thinking: null,
              fallbackUsed: false,
            });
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
      soundEvent: null,
      _soundEventId: 0,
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
        soundEvent: null,
        _soundEventId: 0,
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
        soundEvent: null,
        _soundEventId: 0,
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

  // ===== 求和 / 认输 / 导出 =====

  /**
   * 认输：调用 API 结束对局，AI 获胜。
   * 使用 window.confirm 做二次确认。
   */
  resignGame: async () => {
    const state = get();
    if (!state.gameId) return;

    if (!window.confirm('确定要认输吗？')) return;

    try {
      const { resign } = await import('../services/api-client');
      const response = await resign(state.gameId);
      set({
        gameStatus: response.gameStatus,
        isThinking: false,
        thinking: null,
        fallbackUsed: false,
      });
      triggerSound(set, get, 'checkmate');
    } catch (error) {
      console.error('认输失败:', error);
    }
  },

  /**
   * 求和：向 AI 提出和棋请求，展示接受/拒绝结果。
   * 使用 window.confirm 做二次确认。
   */
  offerDraw: async () => {
    const state = get();
    if (!state.gameId) return;

    if (!window.confirm('确定要向 AI 求和吗？')) return;

    try {
      const { offerDraw: apiOfferDraw } = await import('../services/api-client');
      const response = await apiOfferDraw(state.gameId);

      if (response.accepted) {
        window.alert('AI 接受求和，双方和棋！');
        set({
          gameStatus: response.gameStatus ?? 'draw',
          evalScore: response.evalScore,
          isThinking: false,
          thinking: null,
          fallbackUsed: false,
        });

      } else {
        window.alert(response.reason ?? 'AI 拒绝求和');
      }
    } catch (error) {
      console.error('求和请求失败:', error);
    }
  },

  /**
   * 导出棋谱：生成文本格式棋谱并触发浏览器下载。
   */
  exportGameRecord: () => {
    const { moveHistory, gameStatus, userSide, aiMode } = get();

    if (moveHistory.length === 0) return;

    const now = new Date();
    const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const sideLabel = userSide === 'red' ? '红方' : '黑方';
    const modeLabel = aiMode === 'llm' ? 'LLM 对战' : '引擎对战';

    let resultLabel: string;
    if (gameStatus === 'red_win') {
      resultLabel = userSide === 'red' ? '玩家胜' : 'AI 胜';
    } else if (gameStatus === 'black_win') {
      resultLabel = userSide === 'black' ? '玩家胜' : 'AI 胜';
    } else if (gameStatus === 'draw') {
      resultLabel = '和棋';
    } else {
      resultLabel = '进行中';
    }

    const lines: string[] = [
      '中国象棋对局记录',
      '================',
      `日期: ${dateStr}`,
      `执方: ${sideLabel}`,
      `模式: ${modeLabel}`,
      `结果: ${resultLabel}`,
      '',
    ];

    // 按回合分组：每 2 步为一回合（红方先手，偶数索引=红，奇数索引=黑）
    for (let i = 0; i < moveHistory.length; i += 2) {
      const roundNumber = Math.floor(i / 2) + 1;
      const moveStr = String(roundNumber).padStart(3, ' ');

      const moveA = moveHistory[i];
      const colorA: PieceColor = i % 2 === 0 ? 'red' : 'black';
      const pieceNameA = PIECE_NAMES[colorA][moveA.move.piece];
      const fromA = `(${moveA.move.from.row},${moveA.move.from.col})`;
      const toA = `(${moveA.move.to.row},${moveA.move.to.col})`;
      const redPart = `${pieceNameA}${fromA}→${toA}`;

      let blackPart = '';
      if (i + 1 < moveHistory.length) {
        const moveB = moveHistory[i + 1];
        const colorB: PieceColor = (i + 1) % 2 === 0 ? 'red' : 'black';
        const pieceNameB = PIECE_NAMES[colorB][moveB.move.piece];
        const fromB = `(${moveB.move.from.row},${moveB.move.from.col})`;
        const toB = `(${moveB.move.to.row},${moveB.move.to.col})`;
        blackPart = pieceNameB + fromB + '→' + toB;
      }

      lines.push(`${moveStr}. ${redPart.padEnd(20)}${blackPart}`);
    }

    const text = lines.join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `chess-record-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },
}));
