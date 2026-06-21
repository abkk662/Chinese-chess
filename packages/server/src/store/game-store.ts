import type { Board, PieceColor, GameStatus, MoveRecord, GameConfig, AiMode, LlmConfig } from '@chess/shared';
import { INITIAL_BOARD } from '@chess/shared';

/** 服务端游戏会话 */
export interface GameSession {
  gameId: string;
  board: Board;
  currentPlayer: PieceColor;
  gameStatus: GameStatus;
  moveHistory: MoveRecord[];
  userSide: PieceColor;
  aiMode: AiMode;
  llmConfig?: LlmConfig;
  createdAt: number; // Date.now()
}

// ===== 存储 =====

/** 内存存储：gameId -> GameSession */
const sessions = new Map<string, GameSession>();

// ===== TTL 常量 =====

/** 过期时间：30 分钟（毫秒） */
const SESSION_TTL = 30 * 60 * 1000;

/** 清理间隔：5 分钟（毫秒） */
const CLEANUP_INTERVAL = 5 * 60 * 1000;

// ===== 工具函数 =====

/** 生成唯一 gameId */
function generateGameId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// ===== CRUD 函数 =====

/** 创建新游戏，返回 session */
export function createGame(config: GameConfig): GameSession {
  const gameId = generateGameId();

  // 深拷贝初始棋盘，避免引用共享
  const board: Board = INITIAL_BOARD.map(row =>
    row.map(cell => (cell ? { ...cell } : null))
  );

  const session: GameSession = {
    gameId,
    board,
    currentPlayer: 'red',
    gameStatus: 'playing',
    moveHistory: [],
    userSide: config.userSide,
    aiMode: config.aiMode,
    llmConfig: config.llmConfig,
    createdAt: Date.now(),
  };

  sessions.set(gameId, session);
  return session;
}

/** 根据 gameId 查找游戏 */
export function getGame(gameId: string): GameSession | undefined {
  const session = sessions.get(gameId);
  if (!session) return undefined;

  // 检查是否过期
  if (Date.now() - session.createdAt > SESSION_TTL) {
    sessions.delete(gameId);
    return undefined;
  }

  return session;
}

/** 删除游戏（对局结束后清理） */
export function deleteGame(gameId: string): boolean {
  return sessions.delete(gameId);
}

/** 更新游戏状态 */
export function updateGame(
  gameId: string,
  updates: Partial<GameSession>,
): GameSession | undefined {
  const session = sessions.get(gameId);
  if (!session) return undefined;

  Object.assign(session, updates);
  return session;
}

/** 获取所有活跃游戏数量（健康检查用） */
export function getActiveGameCount(): number {
  const now = Date.now();
  let count = 0;

  for (const [gameId, session] of sessions) {
    if (now - session.createdAt > SESSION_TTL) {
      sessions.delete(gameId);
    } else {
      count++;
    }
  }

  return count;
}

// ===== 过期清理 =====

/** 清理过期 session */
function cleanupExpiredSessions(): void {
  const now = Date.now();
  for (const [gameId, session] of sessions) {
    if (now - session.createdAt > SESSION_TTL) {
      sessions.delete(gameId);
    }
  }
}

/** 启动定时清理（每 5 分钟） */
const cleanupTimer = setInterval(cleanupExpiredSessions, CLEANUP_INTERVAL);

// 防止 Node.js 进程因 timer 而无法退出
if (typeof cleanupTimer.unref === 'function') {
  cleanupTimer.unref();
}
