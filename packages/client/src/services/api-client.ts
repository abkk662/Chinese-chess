import type {
  GameConfig,
  MoveRequest,
  MoveResponse,
  NewGameResponse,
  GameStateResponse,
  LegalMovesRequest,
  LegalMovesResponse,
  UndoRequest,
  UndoResponse,
  ResignRequest,
  ResignResponse,
} from '@chess/shared';

/** API 基础 URL（开发环境通过 Vite proxy 转发到 localhost:3001） */
const API_BASE = '/api';

/**
 * 通用 API 调用辅助函数
 * - 自动处理网络异常 → 抛出 NETWORK_ERROR
 * - 非 2xx 响应 → 解析 ApiError 格式并抛出
 */
async function apiCall<T>(url: string, body?: object): Promise<T> {
  const options: RequestInit = {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
  };
  if (body) {
    options.body = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${url}`, options);
  } catch {
    throw { code: 'NETWORK_ERROR', message: '网络连接失败，请检查网络' };
  }

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw errorBody.error || { code: 'INTERNAL_ERROR', message: '服务器内部错误' };
  }

  return response.json();
}

/** 创建新对局 */
export async function newGame(config: GameConfig): Promise<NewGameResponse> {
  return apiCall<NewGameResponse>('/game/new', config);
}

/** 提交走法 */
export async function submitMove(moveRequest: MoveRequest): Promise<MoveResponse> {
  return apiCall<MoveResponse>('/game/move', moveRequest);
}

/** 查询某个棋子的合法走法 */
export async function fetchLegalMoves(req: LegalMovesRequest): Promise<LegalMovesResponse> {
  return apiCall<LegalMovesResponse>('/game/legal-moves', req);
}

/** 获取对局状态 */
export async function fetchGameState(gameId: string): Promise<GameStateResponse> {
  return apiCall<GameStateResponse>(`/game/state?gameId=${gameId}`);
}

/** 悔棋 */
export async function undoMove(gameId: string): Promise<UndoResponse> {
  const body: UndoRequest = { gameId };
  return apiCall<UndoResponse>('/game/undo', body);
}

/** 认输 */
export async function resign(gameId: string): Promise<ResignResponse> {
  const body: ResignRequest = { gameId };
  return apiCall<ResignResponse>('/game/resign', body);
}
