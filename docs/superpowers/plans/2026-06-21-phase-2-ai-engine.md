# 阶段 2 — AI 引擎对战实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现纯引擎 AI 对战 — 用户选择执红/执黑，后端 Alpha-Beta 搜索引擎返回走法，完成一局完整人机对弈。

**Architecture:** 前端保持现有棋盘交互不变，走子后通过 REST API 提交走法到后端；后端维护对局会话，运行 Alpha-Beta 搜索（含局面评估 + 走法排序 + 置换表）计算 AI 应手并返回。规则引擎从客户端移植到服务端（xiangqi.ts 同时工作于两端），共享类型包补充少量 API 契约类型。

**Tech Stack:** TypeScript 5 + Express + xiangqi.ts + Zustand + React 18 + Konva.js（无新增依赖）

**Data Flow:**

```
用户落子 → 前端本地规则引擎放行 → POST /api/game/move {gameId, move}
  → 服务端规则引擎校验 → 更新会话棋盘 → Alpha-Beta 搜索(4-6层)
  → 返回 {aiMove, gameStatus, evalScore, fen}
  → 前端播放 AI 走子动画 → 更新棋盘状态 → 等待下一轮用户落子
```

---

## 文件结构变更总览

| 操作 | 文件 | 职责 |
|------|------|------|
| **新增** | `packages/server/src/engine/rule-engine.ts` | 后端规则引擎封装（从 client 移植，接口不变） |
| **新增** | `packages/server/src/engine/evaluator.ts` | 局面评估函数（子力 + 位置 + 简单灵活度） |
| **新增** | `packages/server/src/engine/move-orderer.ts` | 走法排序（MVV-LVA + Killer + History） |
| **新增** | `packages/server/src/engine/search.ts` | Alpha-Beta 搜索（迭代加深 + 置换表） |
| **新增** | `packages/server/src/engine/index.ts` | 引擎桶导出 |
| **新增** | `packages/server/src/store/game-store.ts` | 服务端游戏会话管理（Map<gameId, GameSession>） |
| **新增** | `packages/server/src/routes/game.ts` | 游戏 API 路由（new/move/legal-moves/state/undo/resign） |
| **新增** | `packages/client/src/services/api-client.ts` | 前端 HTTP 客户端（封装对后端 API 的 fetch 调用） |
| **新增** | `packages/client/src/components/SideSelector.tsx` | 选边对话框（执红/执黑） |
| **新增** | `packages/client/src/components/panel/EvalBar.tsx` | 局面评估条（引擎评分可视化） |
| **修改** | `packages/shared/src/types.ts` | 新增 `NewGameResponse`、`GameStateResponse`、`LegalMovesResponse`、`UndoResponse`、`ResignResponse` 类型 |
| **修改** | `packages/server/src/index.ts` | 注册 `/api/game` 路由 |
| **修改** | `packages/server/package.json` | 添加 `xiangqi.ts` 依赖 |
| **修改** | `packages/client/src/stores/game-store.ts` | 新增 AI 模式状态（userSide、aiMode、gameId、isThinking、evalScore）+ 改造走子流程接入 API |
| **修改** | `packages/client/src/components/GameLayout.tsx` | 嵌入 SideSelector（选边前显示）+ 传入 AI 相关 props |
| **修改** | `packages/client/src/components/panel/SidePanel.tsx` | 加入 EvalBar + AI 思考指示器 |
| **修改** | `.env.example` | 新增 `ENGINE_SEARCH_DEPTH`（已存在）、`ENGINE_TIME_LIMIT_MS` |

---

## 任务依赖关系图

```
Task 1: 后端规则引擎移植          ← 无依赖
Task 2: 共享类型扩充              ← 无依赖（可与 Task 1 并行）
Task 3: 局面评估器                ← 依赖 Task 1
Task 4: 走法排序器                ← 依赖 Task 1
Task 5: Alpha-Beta 搜索引擎       ← 依赖 Task 3, Task 4
Task 6: 服务端游戏会话管理         ← 依赖 Task 1, Task 2
Task 7: 游戏 API 路由              ← 依赖 Task 5, Task 6
Task 8: 前端 API 客户端            ← 依赖 Task 2
Task 9: 前端 Store AI 改造         ← 依赖 Task 8
Task 10: 选边 UI + AI 思考/EvalBar ← 依赖 Task 9
```

---

### Task 1: 后端规则引擎移植

**Files:**
- Create: `packages/server/src/engine/rule-engine.ts`
- Modify: `packages/server/package.json` — 添加 `"xiangqi.ts": "latest"` 依赖

**Interfaces:** (完全复用现有客户端引擎签名)

```typescript
// 以下签名与 client/src/engine/rule-engine.ts 一致
export function getLegalMoves(board: Board, pos: Position): Position[]
export function isMoveLegal(board: Board, from: Position, to: Position): boolean
export function makeMove(board: Board, from: Position, to: Position): { newBoard: Board; captured: Piece | null }
export function boardToFen(board: Board): string
export function isCheck(board: Board, color: PieceColor): boolean
export function isCheckmate(board: Board, color: PieceColor): boolean
export function isStalemate(board: Board, color: PieceColor): boolean
export function getGameStatus(board: Board, currentPlayer: PieceColor): GameStatus
```

**Implementation Notes:**

- 将 `packages/client/src/engine/rule-engine.ts` 的内容复制到 `packages/server/src/engine/rule-engine.ts`，保持路径 `import { Chess, ... } from 'xiangqi.ts'` 不变
- 不需要修改任何逻辑 — xiangqi.ts 是纯 JS 库，在 Node.js 环境下同样可用
- 两端的 rule-engine.ts 各自独立维护（不通过 shared 共享，因为 shared 不应依赖 xiangqi.ts）
- 服务端版本额外导出一个内部辅助函数：

```typescript
/** 生成当前走棋方的所有合法走法（引擎搜索用） */
export function generateAllMoves(board: Board, color: PieceColor): Move[]
```

该函数遍历棋盘上所有 `color` 的棋子，调用 `getLegalMoves` 收集全部走法，返回 `Move[]` 列表（`from + to + piece + captured`）。

**Test Scenarios:**
- 同一棋盘状态，后端 `getLegalMoves` 结果与前端一致
- `generateAllMoves` 在初始局面下红方返回 44 个走法
- 炮隔山吃子：`isMoveLegal` 返回 true
- 帅将对面：走子后 `isCheck` 返回 true

- [ ] **Step 1: 创建 `packages/server/src/engine/` 目录**
- [ ] **Step 2: 安装 xiangqi.ts 依赖** — `cd packages/server && pnpm add xiangqi.ts`
- [ ] **Step 3: 复制并适配 rule-engine.ts** — 从 client/src/engine/rule-engine.ts 完整复制到 server/src/engine/rule-engine.ts，添加 `generateAllMoves` 函数
- [ ] **Step 4: 验证编译通过** — `cd packages/server && pnpm typecheck`
- [ ] **Step 5: 验证单元功能** — 编写 5 个临时测试用例（可写为简单脚本或直接在服务器启动时自测），确认走法生成和规则校验正确
- [ ] **Step 6: Commit** — `git add ... && git commit -m "feat: 移植规则引擎到服务端并新增 generateAllMoves"`

---

### Task 2: 共享类型扩充

**Files:**
- Modify: `packages/shared/src/types.ts` — 新增 API 响应类型
- Modify: `packages/shared/src/index.ts` — 确保新类型导出

**Interfaces:** (Contract — 直接复制使用)

```typescript
// ===== 新增类型 =====

/** POST /api/game/new 响应 */
export interface NewGameResponse {
  success: boolean;
  gameId: string;
  board: Board;
  currentPlayer: PieceColor;
  gameStatus: GameStatus;
  aiMove: Move | null;   // 用户执黑时 AI（红方）先行第一步
  fen: string;
}

/** GET /api/game/state 响应 */
export interface GameStateResponse {
  success: boolean;
  gameId: string;
  board: Board;
  currentPlayer: PieceColor;
  gameStatus: GameStatus;
  moveHistory: MoveRecord[];
  userSide: PieceColor;
  aiMode: 'engine';
}

/** POST /api/game/legal-moves 请求 */
export interface LegalMovesRequest {
  gameId: string;
  position: Position;
}

/** POST /api/game/legal-moves 响应 */
export interface LegalMovesResponse {
  success: boolean;
  moves: Position[];
}

/** POST /api/game/undo 请求 */
export interface UndoRequest {
  gameId: string;
}

/** POST /api/game/undo 响应 */
export interface UndoResponse {
  success: boolean;
  board: Board;
  currentPlayer: PieceColor;
  gameStatus: GameStatus;
  lastMove: Move | null;
}

/** POST /api/game/resign 请求 */
export interface ResignRequest {
  gameId: string;
}

/** POST /api/game/resign 响应 */
export interface ResignResponse {
  success: boolean;
  gameStatus: GameStatus;
  winner: PieceColor;
}
```

**Implementation Notes:**

- 所有新增类型追加到 `types.ts` 末尾
- 不需要修改现有类型
- 不需要新增 Zod schema（Phase 2 不使用 LLM 配置校验，现有 schema 已覆盖基础走法校验）
- 更新 `index.ts` 确保新类型被 re-export

**Test Scenarios:**
- `cd packages/shared && pnpm typecheck` 通过
- 前端 `import { NewGameResponse } from '@chess/shared'` 可用

- [ ] **Step 1: 在 `types.ts` 末尾追加 7 个新接口**
- [ ] **Step 2: 确认 `index.ts` 已 re-export 所有类型（使用 `export * from './types'`）**
- [ ] **Step 3: 运行 `pnpm typecheck`（从根目录，确保三个包都通过）**
- [ ] **Step 4: Commit** — `git add ... && git commit -m "feat: 扩充 shared 类型以支持游戏 API 契约"`

---

### Task 3: 局面评估器

**Files:**
- Create: `packages/server/src/engine/evaluator.ts`

**Interfaces:**

```typescript
/**
 * 评估当前局面对 "当前走棋方" 的优劣。
 * 返回正数表示当前走棋方优势，负数表示劣势。
 * 单位：厘分（centipawn），100 = 一兵的价值。
 */
export function evaluate(board: Board, currentPlayer: PieceColor): number;

/** 棋子基础价值表（单位：厘分） */
export const PIECE_VALUES: Record<PieceType, number>;
```

**Implementation Notes:**

评估函数 = 子力分 + 位置分（黑方分数取反后相加）：

1. **子力价值**（固定权重）：
   - king: 10000（将被吃＝输棋，但评估器不做终局检测，仅用于引导搜索）
   - rook: 900
   - cannon: 450
   - horse: 400
   - elephant: 200
   - advisor: 200
   - pawn: 100（过河后 200）

2. **位置分**（piece-square table，10×9 矩阵）：
   - 每种棋子各一张表（红方视角），黑方将表上下翻转后使用
   - 参考标准中国象棋 PST，关键位置：
     - pawn：过河兵在中路和对方九宫附近加分（row 0-4 → 100，row 5-9 → 200，中心列 +20）
     - horse：中心活跃位置加分（(2,4) (7,4) 等中心点），边线减分
     - rook：占据河沿（row 4-5）和对方阵地加分
     - cannon：有炮架时加分（简化处理：附近有己方棋子时 +30）
     - king/advisor/elephant：守位加分（在初始位置附近）

3. **简单灵活度**（可选，Phase 2 可先跳过以控制复杂度）：
   - 走棋方可走步数 × 5（引导引擎避免被逼入死角）

核心计算逻辑（伪代码）：

```
for 棋盘上每个棋子 p：
  value = PIECE_VALUES[p.type]
  pst = PIECE_SQUARE_TABLES[p.type][p.row][p.col]  // 取红方视角表
  if p.color == black:
    pst = PIECE_SQUARE_TABLES[p.type][9-row][col]   // 翻转
  score_for_p = value + pst
  if p.color == currentPlayer:
    total += score_for_p
  else:
    total -= score_for_p
return total
```

**Test Scenarios:**
- 初始局面：红方子力 = 黑方子力，`evaluate(board, 'red')` 接近 0（±20 以内，位置分微小差异）
- 红方少一车：`evaluate(board, 'red')` 约 -900
- 红方兵过河占据中路：`evaluate(board, 'red')` > `evaluate(board, 'black')`
- 空棋盘 → 返回 0

- [ ] **Step 1: 创建 `evaluator.ts`，定义 `PIECE_VALUES` 常量**
- [ ] **Step 2: 定义 7 种棋子的 PST 表（10×9 静态数组）**
- [ ] **Step 3: 实现 `evaluate` 函数** — 遍历棋盘，累加子力分 + 位置分
- [ ] **Step 4: 编译验证 + 自测** — `pnpm typecheck` + 对初始棋盘调用 evaluate，确认返回值合理
- [ ] **Step 5: Commit** — `git add ... && git commit -m "feat: 实现局面评估器（子力 + 位置分）"`

---

### Task 4: 走法排序器

**Files:**
- Create: `packages/server/src/engine/move-orderer.ts`

**Interfaces:**

```typescript
/**
 * 对走法列表进行排序，优先搜索更可能产生剪枝的走法。
 * @param moves 待排序走法列表
 * @param board 当前棋盘
 * @param killerMoves 当前深度的杀手走法（可选）
 * @param historyTable 历史启发表（[fromRow][fromCol][toRow][toCol] → 次数）
 */
export function orderMoves(
  moves: Move[],
  board: Board,
  killerMoves?: Move[],
  historyTable?: number[][][][],
): Move[];
```

**Implementation Notes:**

排序优先级（从高到低）：

1. **Hash Move**（置换表最佳走法，由 search.ts 传入，不在 orderer 内部处理）
2. **MVV-LVA 吃子走法**：被吃子价值 - 攻击子价值，差值越大越优先
   - 例：车（900）吃兵（100）→ 100-900 = -800（低优先）；兵（100）吃车（900）→ 900-100 = 800（高优先）
3. **Killer Move**：同一搜索深度曾触发剪枝的走法，存入 killerMoves[ply]
4. **History Heuristic**：历史上触发剪枝频率高的走法，用 4 维数组统计
5. **其他安静走法**：按原位 PST 位置分降序

伪代码：

```
function orderMoves(moves, board, killerMoves, historyTable):
  scored = moves.map(m => {
    score = 0
    captured = board[m.to.row][m.to.col]
    if captured:
      score = MVV_LVA_WEIGHT * (PIECE_VALUES[captured.type] - PIECE_VALUES[m.piece])
    if killerMoves contains m:
      score += KILLER_BONUS (例如 10000)
    if historyTable:
      score += historyTable[m.from.row][m.from.col][m.to.row][m.to.col]
    return { move: m, score }
  })
  return scored.sortDescendingBy(s => s.score).map(s => s.move)
```

**Test Scenarios:**
- 吃车走法排在吃兵走法之前
- 吃子走法排在安静走法之前
- killer move 排在非吃子走法最前面
- 空走法列表 → 返回空列表

- [ ] **Step 1: 创建 `move-orderer.ts`，实现 `orderMoves` 函数**
- [ ] **Step 2: 实现 MVV-LVA 排序逻辑**
- [ ] **Step 3: 实现 Killer + History 排序逻辑**
- [ ] **Step 4: 编译验证 + 自测** — `pnpm typecheck` + 构造含有吃子和安静走法的走法列表测试排序结果
- [ ] **Step 5: Commit** — `git add ... && git commit -m "feat: 实现走法排序器（MVV-LVA + Killer + History）"`

---

### Task 5: Alpha-Beta 搜索引擎

**Files:**
- Create: `packages/server/src/engine/search.ts`
- Create: `packages/server/src/engine/index.ts` — 桶导出

**Interfaces:**

```typescript
/** 搜索结果 */
export interface SearchResult {
  move: Move;
  score: number;       // 评估分（厘分），正数=AI 优势
  depth: number;       // 实际搜索深度
  nodesSearched: number;
  timeMs: number;
}

/**
 * 搜索最佳走法。
 * @param board 当前棋盘
 * @param aiColor AI 执子颜色
 * @param maxDepth 最大搜索深度（默认 4）
 * @param timeLimitMs 时间限制（默认 3000ms）
 */
export function searchBestMove(
  board: Board,
  aiColor: PieceColor,
  maxDepth?: number,
  timeLimitMs?: number,
): SearchResult;
```

**Implementation Notes:**

核心搜索流程：

```
function searchBestMove(board, aiColor, maxDepth=4, timeLimitMs=3000):
  startTime = now()
  bestMove = null
  nodesSearched = 0
  
  // 置换表：Zobrist 哈希 → { depth, score, flag, bestMove }
  transpositionTable = new Map()
  
  // 杀手走法表：killerMoves[depth][0..1] 存两个杀手走法
  killerMoves = Array(maxDepth+1).fill([])
  
  // 历史表：historyTable[10][9][10][9]
  historyTable = new Array(10).fill(0).map(...)
  
  // 走法生成
  moves = generateAllMoves(board, aiColor)
  moves = orderMoves(moves, board)
  
  // 迭代加深：depth 1 → maxDepth
  for depth in 1..maxDepth:
    alpha = -INF, beta = +INF
    for each move in orderedMoves:
      newBoard = makeMove(board, move.from, move.to).newBoard
      score = -alphaBeta(newBoard, depth-1, -beta, -alpha, opponent, ...)
      nodesSearched++
      if score > alpha:
        alpha = score
        bestMove = move
      if now() - startTime > timeLimitMs:
        break
    if now() - startTime > timeLimitMs:
      break
  
  return { move: bestMove!, score: alpha, depth: actualDepth, nodesSearched, timeMs }
```

Alpha-Beta 递归核心（伪代码）：

```
function alphaBeta(board, depth, alpha, beta, currentPlayer, aiColor, tt, killers, history):
  // 叶子节点 → 评估
  if depth == 0:
    return quiescenceSearch(board, alpha, beta, currentPlayer, aiColor)
  
  // 置换表查找
  zobristHash = computeZobrist(board)
  ttEntry = tt.get(zobristHash)
  if ttEntry and ttEntry.depth >= depth:
    if ttEntry.flag == EXACT: return ttEntry.score
    if ttEntry.flag == LOWER_BOUND: alpha = max(alpha, ttEntry.score)
    if ttEntry.flag == UPPER_BOUND: beta = min(beta, ttEntry.score)
    if alpha >= beta: return ttEntry.score
  
  // 走法生成 + 排序（优先搜索 ttEntry.bestMove）
  moves = generateAllMoves(board, currentPlayer)
  moves = orderMoves(moves, board, killers[depth], history)
  
  bestScore = -INF
  bestMove = null
  for each move in moves:
    newBoard = makeMove(board, move.from, move.to).newBoard
    score = -alphaBeta(newBoard, depth-1, -beta, -alpha, opponent, aiColor, tt, killers, history)
    
    if score > bestScore:
      bestScore = score
      bestMove = move
    alpha = max(alpha, score)
    if alpha >= beta:
      // 记录杀手走法 + 更新历史表
      if !captured:  // 安静走法才记录
        updateKiller(killers, depth, move)
        historyTable[move.from.row][move.from.col][move.to.row][move.to.col] += depth * depth
      break
  
  // 存入置换表
  flag = (bestScore <= originalAlpha ? UPPER_BOUND : (bestScore >= beta ? LOWER_BOUND : EXACT))
  tt.set(zobristHash, { depth, score: bestScore, flag, bestMove })
  
  return bestScore
```

静态搜索（Quiescence Search）：

```
function quiescenceSearch(board, alpha, beta, currentPlayer, aiColor):
  standPat = evaluate(board, currentPlayer)  // 注意：从当前走棋方角度评估
  if standPat >= beta: return beta
  if standPat > alpha: alpha = standPat
  
  // 只搜索吃子走法
  captureMoves = generateAllMoves(board, currentPlayer).filter(m => board[m.to.row][m.to.col] != null)
  captureMoves = orderMoves(captureMoves, board)  // MVV-LVA 排序
  
  for each move in captureMoves:
    newBoard = makeMove(board, move.from, move.to).newBoard
    score = -quiescenceSearch(newBoard, -beta, -alpha, opponent, aiColor)
    if score >= beta: return beta
    if score > alpha: alpha = score
  
  return alpha
```

Zobrist 哈希：

```
// 使用 32 位整数 XOR 实现
// zobristTable[pieceType][color][row][col] → 预生成随机数
function computeZobrist(board): number
  hash = 0
  for each occupied square (row, col):
    piece = board[row][col]
    hash ^= zobristTable[piece.type][piece.color][row][col]
  return hash
```

**关键边界情况：**
- 搜索深度为 0 或时间用尽时，返回当前最佳走法（不是 null）— 必须有保底走法
- 置换表命中时检查 depth 是否 ≥ 当前 depth（浅层搜索结果不可用于深层）
- 将军局面不进入静态搜索（将军时 opponent 必须应将，不能只吃子）

**Test Scenarios:**
- 初始局面搜索 depth=2：返回合法走法，分数接近 0（±50）
- 明显吃子局面（红车可直接吃黑炮）：depth=2 应选择吃子走法
- 将死局面（黑方一步杀）：depth=3 应发现并选择应将或反杀
- 时间限制 500ms：实际耗时 ≤ 600ms（含余量），返回合法走法
- 多次调用同一局面：第二次因置换表明显快于第一次

- [ ] **Step 1: 创建 `search.ts`，实现 Zobrist 哈希表和 `computeZobrist`**
- [ ] **Step 2: 实现 `quiescenceSearch`（静态搜索，仅吃子）**
- [ ] **Step 3: 实现 `alphaBeta` 递归（含置换表查找/存储 + 杀手走法 + 历史表）**
- [ ] **Step 4: 实现 `searchBestMove`（迭代加深外层 + 时间控制）**
- [ ] **Step 5: 创建 `index.ts` 桶导出文件**
- [ ] **Step 6: 编译验证** — `pnpm typecheck`
- [ ] **Step 7: 编写临时集成测试** — 在服务器启动脚本中对初始棋盘调用 `searchBestMove(board, 'red', 2, 5000)`，验证返回合法走法且耗时合理
- [ ] **Step 8: Commit** — `git add ... && git commit -m "feat: 实现 Alpha-Beta 搜索引擎（迭代加深 + 置换表 + 静态搜索）"`

---

### Task 6: 服务端游戏会话管理

**Files:**
- Create: `packages/server/src/store/game-store.ts`

**Interfaces:**

```typescript
/** 服务端游戏会话 */
interface GameSession {
  gameId: string;
  board: Board;
  currentPlayer: PieceColor;
  gameStatus: GameStatus;
  moveHistory: MoveRecord[];
  userSide: PieceColor;
  aiMode: 'engine';
  createdAt: number;  // Date.now()
}

/** 创建新游戏，返回 session */
export function createGame(config: GameConfig): GameSession;

/** 根据 gameId 查找游戏 */
export function getGame(gameId: string): GameSession | undefined;

/** 删除游戏（对局结束后清理） */
export function deleteGame(gameId: string): boolean;

/** 更新游戏状态 */
export function updateGame(gameId: string, updates: Partial<GameSession>): GameSession | undefined;

/** 获取所有活跃游戏数量（健康检查用） */
export function getActiveGameCount(): number;
```

**Implementation Notes:**

- 使用内存 `Map<string, GameSession>` 存储（非持久化 — 阶段 3 或生产环境再升级为 Redis）
- gameId 生成：`crypto.randomUUID()` 或简单的 `Date.now().toString(36) + Math.random().toString(36).slice(2, 8)`
- `createGame` 流程：
  1. 初始棋盘 = `INITIAL_BOARD`
  2. 如果 `userSide === 'black'`，AI（红方）先行：调用 `searchBestMove` 执行第一步
  3. 返回完整 session
- **注意**：`createGame` 是同步函数还是异步？如果用户执黑需要 AI 先行，需要异步 — 但引入异步会改变调用方代码。决策：`createGame` 保持同步，AI 先行逻辑放在路由层处理（见 Task 7）
- 需要引入 `@chess/shared` 的类型和 `makeMove`、`getGameStatus`、`boardToFen` 等引擎函数

**Test Scenarios:**
- 创建新游戏 → gameId 非空，board 为初始棋盘
- 创建多局游戏 → 每局 gameId 唯一
- getGame 不存在的 gameId → undefined
- deleteGame 后 getGame → undefined
- updateGame 修改 currentPlayer → 后续 getGame 反映新值

- [ ] **Step 1: 创建 `game-store.ts`，实现 `Map<string, GameSession>` 存储**
- [ ] **Step 2: 实现 `createGame`、`getGame`、`deleteGame`、`updateGame`、`getActiveGameCount`**
- [ ] **Step 3: 添加未使用游戏过期清理（可选：设置 30 分钟 TTL，定时清理）**
- [ ] **Step 4: 编译验证** — `pnpm typecheck`
- [ ] **Step 5: Commit** — `git add ... && git commit -m "feat: 实现服务端游戏会话管理"`

---

### Task 7: 游戏 API 路由

**Files:**
- Create: `packages/server/src/routes/game.ts`
- Modify: `packages/server/src/index.ts` — 注册 `/api/game` 路由

**Interfaces:** (API 契约 — 精确匹配)

```
POST   /api/game/new          Body: GameConfig          → NewGameResponse
POST   /api/game/move          Body: MoveRequest         → MoveResponse
POST   /api/game/legal-moves   Body: LegalMovesRequest   → LegalMovesResponse
GET    /api/game/state?gameId= → GameStateResponse | ApiError
POST   /api/game/undo           Body: UndoRequest         → UndoResponse
POST   /api/game/resign         Body: ResignRequest       → ResignResponse
```

**Implementation Notes:**

每个端点的处理逻辑：

**`POST /api/game/new`：**
1. Zod 校验 `GameConfigSchema`（已存在于 shared/validation.ts）
2. 调用 `createGame(config)` 创建会话
3. 如果 `config.userSide === 'black'`：调用 `searchBestMove(board, 'red', depth, timeLimit)` 执行 AI 第一步
4. 更新会话（应用 AI 走法 + 切换 currentPlayer）
5. 返回 `NewGameResponse`

**`POST /api/game/move`：**
1. Zod 校验 `MoveRequestSchema`
2. `getGame(gameId)` — 不存在返回 `GAME_NOT_FOUND`
3. 校验 `currentPlayer === userSide` — 否则返回 `NOT_YOUR_TURN`
4. 调用 `isMoveLegal(board, from, to)` — 不合法返回 `ILLEGAL_MOVE`
5. 应用用户走法 + 更新会话状态
6. 检查游戏是否结束（将死/困毙）→ 如果结束，返回结果不调用 AI
7. 如果游戏继续：调用 `searchBestMove(board, aiColor)` 获取 AI 应手
8. 应用 AI 走法 + 更新会话状态 + 再次检查是否结束
9. 返回 `MoveResponse`

**`POST /api/game/legal-moves`：**
1. 校验 gameId 存在 → `GAME_NOT_FOUND`
2. 调用 `getLegalMoves(board, pos)` → 返回 `LegalMovesResponse`

**`GET /api/game/state`：**
1. 校验 gameId 存在 → `GAME_NOT_FOUND`
2. 返回当前会话的完整状态 → `GameStateResponse`

**`POST /api/game/undo`：**
1. 校验 gameId 存在 → `GAME_NOT_FOUND`
2. 从 `moveHistory` 移除最后 2 步（用户步+AI步），重放重建棋盘
3. 如果历史不足 2 步 → 至少撤销 1 步
4. 返回 `UndoResponse`

**`POST /api/game/resign`：**
1. 校验 gameId 存在 → `GAME_NOT_FOUND`
2. 设置 `gameStatus = userSide === 'red' ? 'black_win' : 'red_win'`（AI 获胜）
3. 返回 `ResignResponse`

**路由注册（`index.ts` 修改）：**
```typescript
import gameRouter from './routes/game.js';
app.use('/api/game', gameRouter);
```

**错误处理：** 所有端点用统一的 try-catch 包装，返回 `ApiError` 格式。

**环境变量读取：**
```typescript
const ENGINE_SEARCH_DEPTH = parseInt(process.env.ENGINE_SEARCH_DEPTH || '4', 10);
const ENGINE_TIME_LIMIT_MS = parseInt(process.env.ENGINE_TIME_LIMIT_MS || '2000', 10);
```

**Test Scenarios:**
- `POST /api/game/new { userSide: 'red' }` → 返回 200，gameId 非空，board 为初始棋盘，aiMove 为 null
- `POST /api/game/new { userSide: 'black' }` → 返回 200，aiMove 非空（红方先行）
- `POST /api/game/move` 不存在的 gameId → 返回 `GAME_NOT_FOUND`
- `POST /api/game/move` 合法走法 → 返回 AI 应手
- `POST /api/game/move` 非法走法 → 返回 `ILLEGAL_MOVE`
- `POST /api/game/undo` → 返回撤销后的棋盘（用户+AI 各退一步）
- 不存在的 gameId 的所有端点 → 返回 `GAME_NOT_FOUND`

- [ ] **Step 1: 创建 `routes/game.ts`，定义 Express Router**
- [ ] **Step 2: 实现 `POST /api/game/new`** — 校验 + 创建会话 + AI 先行处理
- [ ] **Step 3: 实现 `POST /api/game/move`** — 校验 + 执行 + AI 回应 + 终局检测
- [ ] **Step 4: 实现 `POST /api/game/legal-moves`**
- [ ] **Step 5: 实现 `GET /api/game/state`**
- [ ] **Step 6: 实现 `POST /api/game/undo`** — 悔棋历史回溯
- [ ] **Step 7: 实现 `POST /api/game/resign`** — 认输处理
- [ ] **Step 8: 在 `index.ts` 注册路由** — `app.use('/api/game', gameRouter)`
- [ ] **Step 9: 编译验证 + curl 手动测试** — `pnpm typecheck` + `curl -X POST http://localhost:3001/api/game/new ...`
- [ ] **Step 10: Commit** — `git add ... && git commit -m "feat: 实现游戏 API 路由（new/move/legal-moves/state/undo/resign）"`

---

### Task 8: 前端 API 客户端

**Files:**
- Create: `packages/client/src/services/api-client.ts`

**Interfaces:**

```typescript
/** API 基础 URL（开发环境通过 Vite proxy 转发到 localhost:3001） */
const API_BASE = '/api';

export async function newGame(config: GameConfig): Promise<NewGameResponse>;
export async function submitMove(moveRequest: MoveRequest): Promise<MoveResponse>;
export async function fetchLegalMoves(req: LegalMovesRequest): Promise<LegalMovesResponse>;
export async function fetchGameState(gameId: string): Promise<GameStateResponse>;
export async function undoMove(gameId: string): Promise<UndoResponse>;
export async function resign(gameId: string): Promise<ResignResponse>;
```

**Implementation Notes:**

- 每个函数用 `fetch()` 发送请求，`Content-Type: application/json`
- 网络错误时抛出统一异常 `{ code: 'NETWORK_ERROR', message: '网络连接失败，请检查网络' }`
- 非 2xx 响应解析为 `ApiError` 并抛出
- **不需要额外的 HTTP 库** — 原生 fetch 足够
- 使用 Vite 的 proxy 配置（已存在：`/api` → `http://localhost:3001`），客户端无需配置后端地址

**Test Scenarios:**
- `newGame({ userSide: 'red' })` 返回有效 gameId
- `submitMove` 对不存在的 gameId 抛出 `GAME_NOT_FOUND`
- 服务器未启动时调用 → 抛出网络错误

- [ ] **Step 1: 创建 `packages/client/src/services/` 目录**
- [ ] **Step 2: 实现 `api-client.ts`** — 6 个 async 函数，统一错误处理
- [ ] **Step 3: 编译验证** — `pnpm typecheck`
- [ ] **Step 4: Commit** — `git add ... && git commit -m "feat: 实现前端 API 客户端"`

---

### Task 9: 前端 Store AI 改造

**Files:**
- Modify: `packages/client/src/stores/game-store.ts`

**Implementation Notes:**

这是将双人模式升级为 AI 模式的核心改造。关键改动：

1. **新增状态字段**（在 `GameState` 接口中）：
   ```
   gameId: string | null        // 当前对局 ID
   userSide: PieceColor | null  // 用户执子颜色
   aiMode: 'engine' | null      // AI 模式（Phase 2 固定为 'engine'）
   isThinking: boolean          // AI 思考中标志
   evalScore: number | null     // 最新局面评估分
   gameStarted: boolean         // 是否已创建对局（用于控制选边 UI）
   ```

2. **新增操作**：
   ```
   startNewGame(userSide: PieceColor): Promise<void>  // 调用 API 创建对局
   ```

3. **改造 `handleSquareClick`**：
   - 用户走子后（原有逻辑执行完毕），如果 `aiMode === 'engine'` 且游戏未结束，调用 `submitMove` 获取 AI 应手
   - AI 应手到达后，执行 AI 走子（应用棋盘变更 + 动画 + 添加走法记录）
   - `isThinking` 在调 API 前设为 true，收到结果后设为 false

4. **改造 `newGame`**：
   - 本地 `newGame()` 变为 "回到选边界面"（重置 gameId 和 gameStarted）
   - 新函数 `startNewGame(userSide)` 调用 API 创建对局

5. **改造 `undoMove`**：
   - AI 模式下调用 `apiClient.undoMove(gameId)` 而非本地悔棋
   - 服务端撤销用户 + AI 各一步，返回撤销后的完整状态

具体逻辑伪代码：

```
handleSquareClick(pos):
  // 原有双人模式逻辑保持不变（作为基础校验和 UI 交互）
  // ... 选棋、高亮、走子、更新状态的逻辑 ...

  // ===== AI 模式扩展 =====
  if aiMode === 'engine' and gameId and 走子成功 and 游戏未结束:
    set({ isThinking: true })
    try:
      response = await submitMove({ gameId, move: userMove })
      // 延迟一小段时间后执行 AI 走子动画
      await delay(300)  // 让用户看到自己的走子结果
      // 执行 AI 走子（复用现有的 makeMove 逻辑）
      applyAiMove(response.aiMove)
      set({
        gameStatus: response.gameStatus,
        evalScore: response.evalScore,
        isThinking: false,
      })
    catch error:
      set({ isThinking: false })
      显示错误提示
```

**重要约束：** `handleSquareClick` 原先为同步函数，现在变为 async。需确保 Zustand 的 `set` 在异步操作前后正确调用。

**关于 evalScore 方向约定：** 正数 = 红优，负数 = 黑优。评估条组件据此渲染。

**Test Scenarios:**
- 调用 `startNewGame('red')` → gameId 被设置，board 为初始棋盘
- 用户点击己方棋子走子 → AI 自动回应，`isThinking` 为 false 后可继续走子
- 用户走子导致将死 → AI 不再回应，`gameStatus` 为 `'red_win'`
- `newGame()` 重置 → `gameId` 变为 null，`gameStarted` 变为 false
- AI 思考中超时 → `isThinking` 变为 false，显示错误提示

- [ ] **Step 1: 扩展 `GameState` 接口** — 新增 6 个状态字段
- [ ] **Step 2: 实现 `startNewGame` 操作** — 调用 `apiClient.newGame`，初始化状态
- [ ] **Step 3: 改造 `handleSquareClick` 为 async** — 走子成功后调用 `apiClient.submitMove`，处理 AI 应手
- [ ] **Step 4: 改造 `newGame` 操作** — 重置到选边状态
- [ ] **Step 5: 改造 `undoMove` 操作** — AI 模式下调用服务端悔棋
- [ ] **Step 6: 编译验证** — `pnpm typecheck`
- [ ] **Step 7: Commit** — `git add ... && git commit -m "feat: 改造游戏状态管理以支持 AI 对战模式"`

---

### Task 10: 选边 UI + AI 思考指示器 + 评估条

**Files:**
- Create: `packages/client/src/components/SideSelector.tsx`
- Create: `packages/client/src/components/panel/EvalBar.tsx`
- Create: `packages/client/src/components/panel/AiThinkingIndicator.tsx`
- Modify: `packages/client/src/components/GameLayout.tsx` — 嵌入 SideSelector
- Modify: `packages/client/src/components/panel/SidePanel.tsx` — 加入 EvalBar + AiThinkingIndicator

**Interfaces:**

```typescript
// SideSelector
// Props: 无（直接从 useGameStore 读取/写入）
// 渲染：两个大按钮 — "执红"（红色背景）和 "执黑"（黑色背景），居中显示

// EvalBar
// Props: { score: number | null }
// 渲染：水平条，中间为 0 点，红色在左（红优），黑色在右（黑优），
//       当前分数位置高亮，文字显示分值

// AiThinkingIndicator
// Props: { isThinking: boolean }
// 渲染：旋转动画 + "AI 思考中..." 文字
```

**Implementation Notes:**

**SideSelector：**
- 只在 `gameStarted === false` 时渲染（覆盖在棋盘上方或替换 GameLayout 内容）
- 点击"执红" → `startNewGame('red')`
- 点击"执黑" → `startNewGame('black')`
- 使用 Tailwind 样式：大圆角按钮，红黑渐变背景

**EvalBar：**
- `score` 为 null 时显示灰色占位
- 分值范围裁剪到 [-1000, 1000]（超过范围钳位到端点）
- 红色填充从左到右比例 = `(score + 1000) / 2000` × 100%
- 分值文本显示在条上方：`+325`（红优）或 `-200`（黑优，单位厘分/100 = 分）
- 放置在 SidePanel 顶部，MoveHistory 上方

**AiThinkingIndicator：**
- `isThinking === true` 时显示旋转加载图标 + "AI 思考中..." 文本
- 使用纯 CSS 旋转动画（Tailwind `animate-spin`）
- 放置在 EvalBar 下方，ActionButtons 上方

**GameLayout 改动：**
- 在最外层添加条件渲染：`!gameStarted ? <SideSelector /> : <原有布局>`
- 从 store 读取 `gameStarted` 状态

**SidePanel 改动：**
- 在 MoveHistory 上方插入 `<EvalBar score={evalScore} />`
- 在 ActionButtons 上方（或 EvalBar 下方）插入 `<AiThinkingIndicator isThinking={isThinking} />`
- 从 store 读取 `evalScore` 和 `isThinking`

**Test Scenarios:**
- 页面加载 → 显示 SideSelector（两个大按钮）
- 点击"执红" → SideSelector 消失，棋盘正常显示，红方棋子可点击
- 用户走子后 → AiThinkingIndicator 显示旋转动画
- AI 返回后 → 棋子动画播放，AiThinkingIndicator 消失，EvalBar 更新分数
- 将死局面 → EvalBar 显示极端分数（接近 ±1000），无 AI 思考

- [ ] **Step 1: 创建 `SideSelector.tsx`** — 两个选边按钮，居中布局
- [ ] **Step 2: 创建 `EvalBar.tsx`** — 水平评估条，分数映射到位置
- [ ] **Step 3: 创建 `AiThinkingIndicator.tsx`** — 旋转动画 + 文本
- [ ] **Step 4: 修改 `SidePanel.tsx`** — 在合适位置插入 EvalBar 和 AiThinkingIndicator
- [ ] **Step 5: 修改 `GameLayout.tsx`** — 条件渲染 SideSelector
- [ ] **Step 6: 端到端手动测试** — 启动前后端，选边 → 走子 → AI 回应 → 完成一局
- [ ] **Step 7: Commit** — `git add ... && git commit -m "feat: 实现选边 UI、AI 思考指示器和局面评估条"`

---

## 自审清单

### 1. Spec 覆盖率

| 设计文档要求 | 对应任务 |
|-------------|---------|
| Alpha-Beta 搜索 4-6 层 | Task 5（迭代加深，maxDepth 默认 4，可配置） |
| 局面评估（子力+位置+灵活度） | Task 3（子力 + PST，灵活度可选） |
| 走法排序 | Task 4（MVV-LVA + Killer + History） |
| Zobrist 哈希置换表 | Task 5（`computeZobrist` + `transpositionTable`） |
| 后端 API 对接引擎 | Task 7（game 路由 + AI 调用） |
| 选边功能 | Task 9 + Task 10（store + SideSelector） |
| AI 思考状态 UI | Task 9 + Task 10（store isThinking + AiThinkingIndicator） |
| 局面评估条 | Task 10（EvalBar） |

### 2. 占位符扫描

无 TBD/TODO/待处理/placeholder。所有算法有伪代码，所有类型有完整定义，所有测试场景有具体描述。

### 3. 接口一致性检查

- `NewGameResponse` 在 Task 2 定义 → Task 7 路由使用 → Task 9 store 消费 ✓
- `MoveResponse` 在 shared 已存在 → Task 7 路由返回 → Task 9 store 消费 ✓
- `evaluate` 签名 Task 3 定义 → Task 5 search.ts 调用 ✓
- `orderMoves` 签名 Task 4 定义 → Task 5 search.ts 调用 ✓
- `GameSession` 类型 Task 6 定义 → Task 7 路由使用 ✓

### 4. 代码蠕变检查

- **Tier-Contract** (Task 2, Task 7 接口, Task 8 签名): 完整写出，符合 Tier-Contract 要求（多处依赖的共享契约）
- **Tier-Algorithm** (Task 3 PST, Task 4 MVV-LVA, Task 5 Alpha-Beta): 使用伪代码 + 具体输入输出示例，未写完整函数体 — 符合 Tier-Algorithm
- **Tier-Glue** (Task 6 游戏存储, Task 9 store 改造, Task 10 UI): 自然语言描述 + 关键逻辑伪代码 — 符合 Tier-Glue

---

**计划完成。** 文件保存至 `docs/superpowers/plans/2026-06-21-phase-2-ai-engine.md`。
