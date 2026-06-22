# 阶段 3 — LLM 集成实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 用户可配置大模型（OpenAI/DeepSeek 兼容），AI 走法可由 LLM 增强决策，引擎负责合法性校验和不合法重试，支持纯引擎↔LLM 增强模式切换。

**Architecture:** 后端新增 LLM 模块（适配器 + Prompt 构建 + 走法解析 + 重试编排），前端新增 LLM 配置面板。LLM 模式走子流程：引擎允许 LLM 直接决策走法 → 走法解析 → 规则引擎校验 → 不合法则带纠错提示重试（最多 3 次） → 3 次失败后自动降级到纯引擎。纯引擎模式走子流程不变。新增 SSE 端点流式推送 LLM 思考过程。

**Tech Stack:** TypeScript 5 + Express + OpenAI SDK (^4.x) + React 18 + Zustand + Zod（无新增前端依赖，后端新增 `openai` npm 包）

**Data Flow:**

```
用户走子 → POST /api/game/move {gameId, move, aiMode}
  ┌─ aiMode='engine' → 现有 Alpha-Beta 搜索 → 返回 AI 走法
  └─ aiMode='llm'    → LLM 编排器:
       ① boardToFen() + 构建 Prompt（局面描述 + 走法要求）
       ② 调用 LLM API (POST /v1/chat/completions, stream: true)
       ③ 实时 SSE 推送给前端: /api/llm/stream/:gameId
       ④ 解析 LLM 返回文本 → UCCI 坐标串 → Move 对象
       ⑤ 规则引擎 isMoveLegal() 校验
       ⑥ 不合法 → 追加纠错消息到对话历史 → 重试（最多 3 次）
       ⑦ 3 次均失败 → 降级到纯引擎 searchBestMove()
       ⑧ 合法 → 返回 AI 走法 + thinking 文本
```

---

## 文件结构变更总览

| 操作 | 文件 | 职责 |
|------|------|------|
| **新增** | `packages/server/src/llm/prompt-builder.ts` | 局面→Prompt 生成（FEN + 中文描述 + few-shot 示例） |
| **新增** | `packages/server/src/llm/move-parser.ts` | LLM 输出解析（UCCI + 自然语言降级） |
| **新增** | `packages/server/src/llm/llm-adapter.ts` | OpenAI API 适配器（封装 chat completions + stream） |
| **新增** | `packages/server/src/llm/llm-orchestrator.ts` | LLM 编排器（重试 + 降级 + 流式回调） |
| **新增** | `packages/server/src/llm/index.ts` | LLM 模块桶导出 |
| **新增** | `packages/server/src/routes/llm.ts` | LLM 配置路由（configure/test/stream） |
| **新增** | `packages/client/src/components/SettingsModal.tsx` | LLM 配置弹窗（API Key / Model / Endpoint / Temperature / 模式切换） |
| **新增** | `packages/client/src/components/panel/LlmThinkingStream.tsx` | SSE 流式 LLM 思考过程展示 |
| **修改** | `packages/shared/src/types.ts` | 新增 `LlmConfig`、`LlmTestResponse`、`AiMode` 类型；扩展 `GameConfig`、`GameSession`、`MoveResponse` |
| **修改** | `packages/shared/src/validation.ts` | 已有 `LlmConfigSchema`，视需要微调 |
| **修改** | `packages/server/package.json` | 添加 `openai` 依赖 |
| **修改** | `packages/server/src/store/game-store.ts` | `GameSession.aiMode` 类型扩展；新增 LLM 配置存储 |
| **修改** | `packages/server/src/routes/game.ts` | `/move` 路由支持 LLM 模式分发 |
| **修改** | `packages/server/src/index.ts` | 注册 `/api/llm` 路由 |
| **修改** | `packages/client/src/services/api-client.ts` | 新增 `configureLlm`、`testLlm`、`connectLlmStream` |
| **修改** | `packages/client/src/stores/game-store.ts` | 新增 LLM 配置状态 + `setLlmConfig`；`startNewGame` 传递 `aiMode`；`handleSquareClick` 适配 LLM 模式 |
| **修改** | `packages/client/src/components/GameLayout.tsx` | 嵌入 `SettingsModal` + 设置按钮 |
| **修改** | `packages/client/src/components/panel/SidePanel.tsx` | 加入设置齿轮按钮 + 条件渲染 `LlmThinkingStream` |
| **修改** | `.env.example` | 补充 `LLM_MAX_RETRIES` 环境变量 |

---

## 任务依赖关系图

```
Task 1:  共享类型扩充                       ← 无依赖
Task 2:  Prompt 构建器                      ← 无依赖（可与 Task 1 并行）
Task 3:  走法解析器                          ← 无依赖（可与 Task 1,2 并行）
Task 4:  LLM API 适配器                      ← 依赖 Task 1
Task 5:  LLM 编排器                          ← 依赖 Task 2,3,4
Task 6:  服务端 LLM 路由                     ← 依赖 Task 4,5
Task 7:  改造 game 路由支持 LLM 模式         ← 依赖 Task 5,6
Task 8:  服务端存储扩展                       ← 依赖 Task 1
Task 9:  前端 API 客户端扩充                  ← 依赖 Task 1
Task 10: 前端 Store LLM 改造                  ← 依赖 Task 9
Task 11: LLM 配置面板 UI                     ← 依赖 Task 9
Task 12: SSE 流式思考展示                    ← 依赖 Task 6,9
Task 13: 集成连线 + 端到端验证               ← 依赖 Task 7,10,11,12
```

```
Task 1 ──┬──→ Task 4 ──→ Task 5 ──┬──→ Task 6 ──┬──→ Task 7 ──────────────┐
         │                        │              │                         │
         │   Task 2 ──────────────┘              │   Task 12 ──────────────┤
         │   Task 3 ──────────────┘              │                         │
         │                                       │                         │
         ├──→ Task 8 ────────────────────────────┤                         │
         │                                       │                         │
         └──→ Task 9 ──┬──→ Task 10 ────────────┼──→ Task 13 (集成验证) ──┘
                       ├──→ Task 11 ────────────┘
                       └──→ Task 12 ────────────┘
```

Tasks 1, 2, 3 可完全并行。Tasks 8, 9 也可与 2,3,4 并行。

---

### Task 1: 共享类型扩充

**Files:**
- Modify: `packages/shared/src/types.ts`
- Modify: `packages/shared/src/validation.ts`（已有 `LlmConfigSchema`，检查是否需要微调）

**Interfaces:** (Tier-Contract — 完整类型，实现者可直接复制)

```typescript
// === 新增类型：LLM 配置 ===

/** LLM 配置（前端→后端传递，含 API Key） */
export interface LlmConfig {
  apiBaseUrl: string;     // 如 "https://api.deepseek.com/v1"
  apiKey: string;         // API Key（后端不落盘）
  model: string;          // 如 "deepseek-chat"
  temperature?: number;   // 0-2，默认 0.6
}

/** AI 模式 */
export type AiMode = 'engine' | 'llm';

// === 修改已有类型 ===

// GameConfig 扩展（原 aiMode 已支持 'engine'|'llm'，保持不变）
// 但需新增 llmConfig 可选字段：
export interface GameConfig {
  userSide: PieceColor;
  aiMode: AiMode;
  llmConfig?: LlmConfig;  // ← 新增：LLM 模式时必填
}

// GameStateResponse 扩展
export interface GameStateResponse {
  success: boolean;
  gameId: string;
  board: Board;
  currentPlayer: PieceColor;
  gameStatus: GameStatus;
  moveHistory: MoveRecord[];
  userSide: PieceColor;
  aiMode: AiMode;  // ← 从 'engine' 改为 AiMode
}

// MoveResponse 扩展
export interface MoveResponse {
  success: boolean;
  aiMove: Move | null;
  gameStatus: GameStatus;
  evalScore?: number;
  thinking?: string;       // LLM 思考过程文本（已存在）
  aiMode: AiMode;          // ← 新增：告知前端本次走子用的哪种模式
  fallbackUsed?: boolean;  // ← 新增：LLM 失败后是否降级到引擎
}

// === 新增 API 契约类型 ===

/** POST /api/llm/configure 请求 */
export interface LlmConfigureRequest {
  apiBaseUrl: string;
  apiKey: string;
  model: string;
  temperature?: number;
}

/** POST /api/llm/configure 响应 */
export interface LlmConfigureResponse {
  success: boolean;
}

/** GET /api/llm/test 响应 */
export interface LlmTestResponse {
  success: boolean;
  latencyMs: number;
  model: string;
}

/** SSE 事件：LLM 思考流 */
export interface LlmStreamEvent {
  type: 'thinking' | 'move' | 'error' | 'done';
  content?: string;        // thinking 时有内容
  move?: Move;             // move 时有走法
  error?: string;          // error 时有错误描述
}
```

**Implementation Notes:**

- `LlmConfig` 中的 `apiKey` 由前端传入但后端不落盘，仅保存在当前对局的 `GameSession` 内存中
- `LlmConfigSchema` 已在 `validation.ts` 中定义完毕。检查其字段与上述 `LlmConfig` 一致：`apiBaseUrl` (url)、`apiKey` (min 1)、`model` (min 1)、`temperature` (optional, 0-2)。若缺少 `apiBaseUrl` 的 `.url()` 校验可能过于严格（用户可能输 `http://localhost:11434/v1`），检查无误即可。
- `GameConfigSchema` 需要新增 `llmConfig` 可选字段：`llmConfig: LlmConfigSchema.optional()`

**Test Scenarios:**

- `GameConfig` 无 `llmConfig` 时 Zod 校验通过（纯引擎模式不需要 LLM 配置）
- `GameConfig` 有 `llmConfig` 但 `apiKey` 为空字符串时 Zod 校验失败
- `LlmConfig.temperature` 为 -0.1 或 2.1 时 Zod 校验失败
- `GameStateResponse.aiMode` 可以是 `'engine'` 或 `'llm'`（TypeScript 编译期检查）

- [ ] **Step 1: 更新 `types.ts`** — 新增上述所有类型，修改 `GameConfig`、`GameStateResponse`、`MoveResponse`
- [ ] **Step 2: 更新 `validation.ts`** — 检查 `LlmConfigSchema` 并确保 `GameConfigSchema` 包含可选 `llmConfig`
- [ ] **Step 3: TypeScript 编译检查** (`cd packages/shared && pnpm typecheck`)
- [ ] **Step 4: 验证前后端引用无误** (`cd packages/server && pnpm typecheck`、`cd packages/client && pnpm typecheck`)
- [ ] **Step 5: Commit** (`git add packages/shared && git commit -m "feat: 扩充共享类型支持 LLM 集成（LlmConfig, AiMode, SSE 类型）"`)

---

### Task 2: Prompt 构建器（局面 → Prompt）

**Files:**
- Create: `packages/server/src/llm/prompt-builder.ts`

**Interfaces:** (Tier-Contract)

```typescript
import type { Board, PieceColor, MoveRecord } from '@chess/shared';

/**
 * 构建发送给 LLM 的系统提示词。
 * 包含中国象棋规则要点、输出格式要求、few-shot 示例。
 */
export function buildSystemPrompt(): string;

/**
 * 构建用户消息（局面描述）。
 * 接受当前棋盘 FEN、走棋方、走法历史，返回人类可读的中文局面描述。
 *
 * @param fen         当前局面 FEN 串
 * @param currentPlayer 当前走棋方
 * @param moveHistory 最近 N 步走法历史（用于上下文，最多 10 步）
 * @returns 中文局面描述字符串
 */
export function buildUserPrompt(
  fen: string,
  currentPlayer: PieceColor,
  moveHistory: MoveRecord[],
): string;

/**
 * 构建纠错提示（LLM 返回非法走法后使用）。
 *
 * @param invalidMoveText LLM 原始输出
 * @param errorMessage    规则引擎拒绝原因（中文描述）
 * @returns 纠错提示字符串
 */
export function buildCorrectionPrompt(
  invalidMoveText: string,
  errorMessage: string,
): string;
```

**Implementation Notes:** (Tier-Algorithm)

- **系统提示词要点**（`buildSystemPrompt`）：
  1. LLM 角色：中国象棋大师
  2. 规则摘要：7 种棋子的走法规则（车直行、马走日别腿、象飞田塞眼、士斜走、将帅九宫内、炮翻山、兵卒未过河只前进）
  3. 输出格式要求：**必须**只输出 UCCI 坐标串，格式 `起始列起始行目标列目标行`，如 `b0e2`（b=列, 0=行, e=列, 2=行）。列用字母 a-i，行用数字 0-9（0=黑方底线）
  4. Few-shot 示例：
     - "车从(1,0)平到(1,4)" → 输出 `b0e0`（说明：列索引 a-i 对应列 0-8，行不变所以同为 row 0）
     - "炮二平五"（红炮从 col=1 row=9 到 col=4 row=9）→ 输出 `b9e9`
     - "马八进七"（红马从 col=1 row=9 到 col=2 row=7）→ 输出 `b9c7`
  5. 给 4-5 个实际示例，覆盖车直行、马跳、炮平、兵进、士斜走

- **UCCI 坐标约定**（全文统一）：
  - 列字母：`a`=col0, `b`=col1, ..., `i`=col8
  - 行数字：`0`...`9`，`0`=黑方底线(row0)，`9`=红方底线(row9)
  - 格式：`{fromCol}{fromRow}{toCol}{toRow}`，如 `b7c7`（b=col1, 7=row7, c=col2, 7=row7）

- **用户提示词**（`buildUserPrompt`）：
  - 使用 FEN 串 + 自然语言双描述
  - 示例输出模板：
    ```
    当前局面 (FEN): rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR
    
    你执{红/黑}方，请给出你的最佳走法。
    
    最近走法记录：
    1. 红: 炮二平五 (b7e7)
    2. 黑: 马8进7 (b0c2)
    ...
    
    请输出 UCCI 格式走法：
    ```

- **纠错提示词**（`buildCorrectionPrompt`）：
  - 明确告知上次输出无效及原因
  - 示例：`你刚才的输出 "b2b9" 不合法：炮的走法不合法，炮架缺失。请重新给出合法走法，只输出 UCCI 坐标串。`

- 所有函数应处理标准开局和残局局面，不需要特判——FEN 串本身已包含全部信息

**Test Scenarios:**

- 开局 FEN 输入 `buildUserPrompt`，输出包含 FEN 串 + 红方 + 初始走法历史为空
- `buildCorrectionPrompt("b2b9", "炮架缺失")` 输出包含原文和错误原因
- `buildSystemPrompt()` 输出包含 7 种棋子规则描述 + 至少 3 个 UCCI 格式示例
- 系统提示词总长度 < 3000 字符（避免 token 消耗过大）

- [ ] **Step 1: 创建 `prompt-builder.ts`** — 实现上述三个函数
- [ ] **Step 2: 手动验证** — 用 Node 跑脚本打印开局 Prompt，肉眼检查格式
- [ ] **Step 3: Commit** (`git add packages/server/src/llm/prompt-builder.ts && git commit -m "feat: 实现局面→Prompt 构建器（系统提示+局面描述+纠错）"`)

---

### Task 3: 走法解析器（UCCI → Move）

**Files:**
- Create: `packages/server/src/llm/move-parser.ts`

**Interfaces:** (Tier-Contract)

```typescript
import type { Move, Board, Piece, PieceColor } from '@chess/shared';

/**
 * 解析结果
 */
export interface ParseResult {
  success: true;
  move: Move;
} | {
  success: false;
  error: string;  // 人类可读错误描述
};

/**
 * 从 LLM 原始文本中解析出走法。
 *
 * 支持两种输入格式：
 * 1. UCCI 坐标串：如 "b2e2"（4 个字符，列+行+列+行）
 * 2. 纯坐标 JSON：如 {"from":{"row":9,"col":1},"to":{"row":7,"col":4}}
 *
 * 容错处理：
 * - 去除首尾空白和 Markdown 代码块标记
 * - 从文本中提取第一个可能的走法模式（不依赖精确格式）
 *
 * @param rawText   LLM 返回的原始文本
 * @param board     当前棋盘（用于补充 piece 和 captured 信息）
 * @returns 解析结果
 */
export function parseMove(rawText: string, board: Board): ParseResult;

/**
 * 坐标约定：
 *   UCCI 列字母 → col 数字:  a=0, b=1, c=2, d=3, e=4, f=5, g=6, h=7, i=8
 *   UCCI 行数字 → row 数字:  0-9 直接映射（0=黑方底线）
 *
 *   例: "b2e2" → from {row:2, col:1}, to {row:2, col:4}
 *   例: "b7c7" → from {row:7, col:1}, to {row:7, col:2}
 */
```

**Implementation Notes:** (Tier-Algorithm)

- **解析策略（按优先级尝试）：**

  1. **精确 UCCI 格式**：正则 `/^([a-i])(\d)([a-i])(\d)$/` 匹配 4 字符坐标串
     - 提取 fromCol, fromRow, toCol, toRow
     - 例：`"b2e2"` → `from {row:2, col:1}, to {row:2, col:4}`
     - 例：`"b7c7"` → `from {row:7, col:1}, to {row:7, col:2}`

  2. **嵌入文本中的 UCCI**：正则 `/([a-i])(\d)([a-i])(\d)/` 从任意文本中提取第一个匹配
     - 例：`"我认为最佳走法是 b2e2，这步可以..."` → 提取 `b2e2`

  3. **JSON 格式兜底**：尝试 `JSON.parse` 提取 `{from, to}` 对象
     - 例：`{"from":{"row":2,"col":1},"to":{"row":2,"col":4}}`

  4. **全部失败**：返回 `{success: false, error: "无法从 LLM 输出中解析走法：<原始文本前100字符>"}`

- **容错步骤**（在解析前预处理）：
  - `rawText.trim()`
  - 去除 Markdown 代码块标记：移除首尾的 ` ``` `、` ``` ` + 语言标记
  - 压缩多余空白为单个空格

- **补充 piece 信息**：解析出 `from` 坐标后，从 `board[from.row][from.col]` 读取棋子类型填入 `move.piece`；从 `board[to.row][to.col]` 读取被吃棋子填入 `move.captured`

- **边界检查**：解析出的 row 范围 0-9，col 范围 0-8。超出范围视为解析失败

**Test Scenarios:**

- `parseMove("b2e2", board)` 标准 UCCI → 返回 `{from:{row:2,col:1}, to:{row:2,col:4}}`
- `parseMove("```b7c7```", board)` Markdown 包裹 → 正确解析忽略标记
- `parseMove("我认为最佳走法是b2e2，可以吃车", board)` 嵌入文本 → 提取 `b2e2`
- `parseMove("{\"from\":{\"row\":9,\"col\":1},\"to\":{\"row\":7,\"col\":2}}", board)` JSON → 正确解析
- `parseMove("invalid text", board)` 垃圾输入 → `success: false` + 有意义的错误信息
- `parseMove("z9z9", board)` 超出范围 → `success: false`（z 不是 a-i，row 9 是合法行但 z 列非法）
- `parseMove("b9c7", board)` 开局红马 b9→c7（红马从 row=9,col=1 到 row=7,col=2）→ 正确解析，且 piece 补齐为 'horse'

- [ ] **Step 1: 创建 `move-parser.ts`** — 实现 `parseMove` 函数 + 内部预处理和容错逻辑
- [ ] **Step 2: 编写并运行单元测试** — 覆盖上述全部 7 个场景
- [ ] **Step 3: Commit** (`git add packages/server/src/llm/move-parser.ts && git commit -m "feat: 实现走法解析器（UCCI+容错+JSON兜底）"`)

---

### Task 4: LLM API 适配器

**Files:**
- Create: `packages/server/src/llm/llm-adapter.ts`
- Modify: `packages/server/package.json`

**Interfaces:** (Tier-Contract)

```typescript
import type { LlmConfig } from '@chess/shared';

/**
 * LLM 调用结果
 */
export interface LlmCallResult {
  success: true;
  content: string;
  model: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
  };
} | {
  success: false;
  error: {
    code: 'LLM_CONFIG_ERROR' | 'LLM_API_ERROR' | 'TIMEOUT';
    message: string;
  };
};

/**
 * 流式回调函数类型。
 * 每当收到一个新的 token 时调用，传入累积文本。
 */
export type StreamCallback = (delta: string, accumulated: string) => void;

/**
 * 调用 LLM API（非流式）。
 *
 * @param config       LLM 配置（baseUrl + apiKey + model + temperature）
 * @param messages     消息数组（system + user + assistant 历史）
 * @param timeoutMs    超时时间（毫秒，默认 30000）
 */
export async function callLlm(
  config: LlmConfig,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  timeoutMs?: number,
): Promise<LlmCallResult>;

/**
 * 调用 LLM API（流式）。
 *
 * @param config       LLM 配置
 * @param messages     消息数组
 * @param onChunk      每次收到 token 时回调
 * @param timeoutMs    超时时间（毫秒，默认 60000）
 */
export async function callLlmStream(
  config: LlmConfig,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  onChunk: StreamCallback,
  timeoutMs?: number,
): Promise<LlmCallResult>;
```

**Implementation Notes:** (Tier-Algorithm)

- **安装 openai 依赖**：`cd packages/server && pnpm add openai`
- 使用 OpenAI SDK 的 `new OpenAI({ baseURL, apiKey })` 初始化客户端
- 每次调用创建新的 client 实例（因为不同用户的 API Key / baseURL 不同）
- `callLlm`：调用 `client.chat.completions.create({ model, messages, temperature, stream: false })`，读取 `response.choices[0].message.content`
- `callLlmStream`：调用 `client.chat.completions.create({ model, messages, temperature, stream: true })`，迭代 `for await (const chunk of stream)`，每个 chunk 有 `choices[0]?.delta?.content` 时调 `onChunk(delta, accumulated)`
- **超时实现**：用 `AbortController` + `setTimeout` 包装，超时后 abort 请求并返回 `TIMEOUT` 错误
- **错误映射**：
  - OpenAI SDK 401/403 → `LLM_CONFIG_ERROR`（API Key 无效）
  - 网络错误 → `LLM_API_ERROR`（无法连接）
  - 超时 → `TIMEOUT`
- **敏感信息保护**：错误日志中 **不得** 输出 `apiKey` 的任何部分

**Test Scenarios:**

- 有效 config 调用 → 返回 `success: true` + LLM 回复内容
- 无效 API Key → 返回 `success: false, error.code: 'LLM_CONFIG_ERROR'`
- 错误 baseURL → 返回 `success: false, error.code: 'LLM_API_ERROR'`
- 超时 → 返回 `success: false, error.code: 'TIMEOUT'`
- 流式调用 → `onChunk` 被多次回调，累积文本与最终结果一致
- 环境变量缺失时构造的 config 不会导致崩溃，会返回明确的配置错误

- [ ] **Step 1: 安装 openai 依赖** (`cd packages/server && pnpm add openai`)
- [ ] **Step 2: 创建 `llm-adapter.ts`** — 实现 `callLlm` 和 `callLlmStream`
- [ ] **Step 3: TypeScript 编译检查** (`cd packages/server && pnpm typecheck`)
- [ ] **Step 4: Commit** (`git add packages/server && git commit -m "feat: 实现 LLM API 适配器（OpenAI SDK + 流式支持）"`)

---

### Task 5: LLM 编排器（重试 + 降级）

**Files:**
- Create: `packages/server/src/llm/llm-orchestrator.ts`

**Interfaces:** (Tier-Contract)

```typescript
import type { Board, PieceColor, Move, LlmConfig, MoveRecord } from '@chess/shared';
import type { StreamCallback } from './llm-adapter';

/**
 * LLM 编排器调用结果
 */
export interface LlmOrchestratorResult {
  move: Move | null;           // null 表示降级引擎也未找到走法（游戏结束）
  thinking: string;            // LLM 思考过程完整文本
  fallbackUsed: boolean;       // true 表示 LLM 失败，降级到纯引擎
  evalScore?: number;          // 来自搜索引擎的评估分（仅降级时有值）
}

/**
 * 使用 LLM 决策走法，带重试和降级机制。
 *
 * 流程：
 * 1. 构建 Prompt（局面 + 走法历史）
 * 2. 调用 LLM（流式，实时回调 onThinking）
 * 3. 解析走法 → 规则引擎校验
 * 4. 不合法 → 追加纠错消息 → 重试（最多 MAX_RETRIES 次）
 * 5. 全部失败 → 降级到 searchBestMove()
 *
 * @param board          当前棋盘
 * @param currentPlayer  当前走棋方（AI 的颜色）
 * @param moveHistory    走法历史
 * @param llmConfig      LLM 配置
 * @param onThinking     流式思考回调（每次收到 token 时调用）
 * @returns 编排结果
 */
export async function orchestrateLlmMove(
  board: Board,
  currentPlayer: PieceColor,
  moveHistory: MoveRecord[],
  llmConfig: LlmConfig,
  onThinking: StreamCallback,
): Promise<LlmOrchestratorResult>;
```

**Implementation Notes:** (Tier-Algorithm)

- **常量**：`MAX_RETRIES = 3`（可通过环境变量 `LLM_MAX_RETRIES` 覆盖）

- **编排流程伪代码**：
  ```
  function orchestrateLlmMove(board, currentPlayer, moveHistory, llmConfig, onThinking):
    messages = [
      { role: "system", content: buildSystemPrompt() },
      { role: "user", content: buildUserPrompt(fen, currentPlayer, moveHistory) },
    ]
    
    for attempt in 1..MAX_RETRIES:
      accumulated = ""
      result = await callLlmStream(llmConfig, messages, (delta, acc) => {
        accumulated = acc
        onThinking(delta, acc)
      })
      
      if not result.success:
        // API 调用本身失败 → 直接降级
        break
      
      parseResult = parseMove(result.content, board)
      
      if parseResult.success:
        if isMoveLegal(board, parseResult.move.from, parseResult.move.to):
          return {
            move: parseResult.move,
            thinking: accumulated,
            fallbackUsed: false,
          }
        else:
          // 走法不合法 → 追加纠错
          messages.push({ role: "assistant", content: result.content })
          messages.push({ role: "user", content: buildCorrectionPrompt(result.content, "走法不合法") })
      else:
        // 无法解析 → 追加纠错
        messages.push({ role: "assistant", content: result.content })
        messages.push({ role: "user", content: buildCorrectionPrompt(result.content, parseResult.error) })
    
    // 降级：全部重试失败或 API 调用失败
    searchResult = searchBestMove(board, currentPlayer)
    return {
      move: searchResult.move,
      thinking: accumulated + "\n\n[LLM 调用失败，已降级到纯引擎模式]",
      fallbackUsed: true,
      evalScore: searchResult.score,
    }
  ```

- **关键注意点**：
  - 重试时 `messages` 数组累积历史，LLM 可以看到之前失败的尝试和纠错提示
  - `callLlmStream` 内部超时 60 秒；超时也算一次失败，进入重试或降级
  - 降级时返回的 `thinking` 文本需追加降级说明
  - `onThinking` 回调在流式调用时实时触发，即使后续重试也不会清除之前累积的思考文本

**Test Scenarios:**

- 正常流程：LLM 返回合法 UCCI → `fallbackUsed: false` + 正确的 `Move`
- LLM 第一次返回非法走法，第二次合法 → 重试一次后成功，`fallbackUsed: false`
- LLM 3 次全部返回非法走法 → `fallbackUsed: true`，走法来自引擎
- LLM API 超时 → `fallbackUsed: true`
- 无合法走法局面（将死） → `move: null`
- LLM 返回的走法格式无法解析 → 触发重试/降级

- [ ] **Step 1: 创建 `llm-orchestrator.ts`** — 实现编排逻辑
- [ ] **Step 2: TypeScript 编译检查** (`cd packages/server && pnpm typecheck`)
- [ ] **Step 3: Commit** (`git add packages/server/src/llm/llm-orchestrator.ts && git commit -m "feat: 实现 LLM 编排器（3次重试+引擎降级）"`)

---

### Task 6: 服务端 LLM 路由

**Files:**
- Create: `packages/server/src/routes/llm.ts`
- Modify: `packages/server/src/index.ts`

**Interfaces:** (Tier-Contract)

```
POST   /api/llm/configure    — 保存 LLM 配置到内存
GET    /api/llm/test         — 测试 LLM 连接
GET    /api/llm/stream/:id   — SSE 流式 LLM 思考过程
```

**路由处理函数签名：**

```typescript
// POST /api/llm/configure
// 请求体: LlmConfigureRequest (Zod 校验)
// 响应: LlmConfigureResponse
// 将配置暂存到服务端内存 Map<sessionId, LlmConfig>

// GET /api/llm/test?apiBaseUrl=...&apiKey=...&model=...
// 响应: LlmTestResponse
// 向 LLM 发送简单 ping 消息，测量延迟

// GET /api/llm/stream/:gameId
// 响应: SSE 流 (text/event-stream)
// 事件格式:
//   data: {"type":"thinking","content":"delta_text"}
//   data: {"type":"move","move":{...}}
//   data: {"type":"error","error":"..."}
//   data: {"type":"done"}
```

**Implementation Notes:** (Tier-Algorithm)

- **POST `/configure`**：
  - 用 `LlmConfigSchema` 校验请求体
  - 存储到内存 `Map<string, LlmConfig>`（key 为 session ID，但此时可能还没有 game，可用临时 ID）
  - 实际上配置应该跟 gameId 关联——改为客户端在 `startNewGame` 时传入 `llmConfig`，不需要独立 configure 端点
  - **重新设计**：移除独立 `/configure` 端点，LLM 配置随 `POST /api/game/new` 传入（`GameConfig.llmConfig`），存储到 `GameSession` 中

- **GET `/test`**：
  - Query 参数：`apiBaseUrl`, `apiKey`, `model`
  - 调用 `callLlm(config, [{role: "user", content: "ping"}], 10000)`
  - 成功返回 `{success: true, latencyMs, model}`
  - 失败返回统一错误格式 `{success: false, error: {code, message}}`

- **GET `/stream/:gameId`**：
  - 设置响应头：`Content-Type: text/event-stream`, `Cache-Control: no-cache`, `Connection: keep-alive`
  - 每个 SSE 事件格式：`data: <JSON>\n\n`
  - 在 move 路由中触发 LLM 流式思考时，将 delta 通过 SSE 推送给客户端
  - **关键实现**：需要一个 `Map<gameId, EventEmitter>` 作为 SSE 消息总线
  - 当 `orchestrateLlmMove` 中的 `onThinking` 回调触发时，向对应的 EventEmitter 发送事件
  - 客户端连接 `/stream/:gameId` 时，监听该 EventEmitter

- **SSE 消息总线设计**：
  ```typescript
  // 在 llm.ts 路由模块内维护
  import { EventEmitter } from 'events';
  const sseEmitters = new Map<string, EventEmitter>();
  
  export function getSseEmitter(gameId: string): EventEmitter { ... }
  export function removeSseEmitter(gameId: string): void { ... }
  ```

- **在 `index.ts` 中注册**：`app.use('/api/llm', llmRouter)`

**Test Scenarios:**

- `GET /api/llm/test` 有效配置 → `success: true`, `latencyMs > 0`
- `GET /api/llm/test` 无效 API Key → `success: false`, `code: 'LLM_CONFIG_ERROR'`
- `GET /api/llm/stream/:gameId` → 返回 `text/event-stream`，连接不立即关闭
- SSE 流断开时 EventEmitter 正确清理

- [ ] **Step 1: 创建 `routes/llm.ts`** — 实现 test 端点 + SSE stream 端点 + SSE 消息总线
- [ ] **Step 2: 修改 `index.ts`** — 注册 `app.use('/api/llm', llmRouter)`
- [ ] **Step 3: TypeScript 编译检查 + 启动验证** (`pnpm dev`)
- [ ] **Step 4: Commit** (`git add packages/server/src/routes/llm.ts packages/server/src/index.ts && git commit -m "feat: 实现 LLM 路由（连接测试 + SSE 流式）"`)

---

### Task 7: 改造 game 路由支持 LLM 模式

**Files:**
- Modify: `packages/server/src/routes/game.ts`
- Modify: `packages/server/src/store/game-store.ts`

**Implementation Notes:** (Tier-Glue)

- **`/new` 路由改动**：
  - 从 `GameConfig` 中提取 `llmConfig`（若 `aiMode === 'llm'`）
  - 将 `llmConfig` 存储到 `GameSession`（新增字段）
  - `GameSession` 新增字段：`llmConfig?: LlmConfig`

- **`/move` 路由改动**（核心改造）：
  - 在 AI 走子环节（第 7 步），根据 `session.aiMode` 分发：
    ```
    if (session.aiMode === 'llm' && session.llmConfig) {
      // LLM 模式：调用编排器
      const emitter = getSseEmitter(gameId);
      const result = await orchestrateLlmMove(
        newBoard, aiColor, session.moveHistory, session.llmConfig,
        (delta, acc) => emitter?.emit('thinking', { delta, accumulated: acc })
      );
      aiMove = result.move;
      thinking = result.thinking;
      fallbackUsed = result.fallbackUsed;
    } else {
      // 纯引擎模式（保持现有逻辑不变）
      const searchResult = searchBestMove(newBoard, aiColor, ...);
      aiMove = searchResult.move;
    }
    ```
  - `MoveResponse` 新增字段 `aiMode` 和 `fallbackUsed`

- **`/state` 路由改动**：返回 `aiMode` 字段（已通过 Task 1 类型更新）

- **GameSession 类型更新**：`aiMode` 从 `'engine'` 改为 `AiMode`

- 在 `routes/game.ts` 中 `import` LLM 编排器：`import { orchestrateLlmMove } from '../llm/llm-orchestrator.js';`

**Test Scenarios:**

- LLM 模式走子 → 调用编排器，走法合法时 `fallbackUsed: false`
- LLM 模式走子（API 配置无效）→ 降级到引擎，`fallbackUsed: true`
- 纯引擎模式走子 → 行为与改造前完全一致
- `/new` 接口创建 LLM 模式对局 → `session.aiMode === 'llm'` + `session.llmConfig` 已存储

- [ ] **Step 1: 改造 `game-store.ts`** — `GameSession` 新增 `llmConfig` 可选字段 + `aiMode` 类型改为 `AiMode`
- [ ] **Step 2: 改造 `routes/game.ts`** — `/new` 存储 `llmConfig`；`/move` AI 走子环节按模式分发；`/state` 返回 `aiMode`
- [ ] **Step 3: TypeScript 编译检查**
- [ ] **Step 4: Commit** (`git add packages/server/src && git commit -m "feat: game 路由支持 LLM 模式走子分发"`)

---

### Task 8: 服务端存储扩展

> 注：此任务与 Task 7 密切相关。Task 7 中已修改 `game-store.ts`，这里确认存储层改动完整。

**Files:**
- Modify: `packages/server/src/store/game-store.ts`

**Interfaces:**

```typescript
// GameSession 类型扩展
export interface GameSession {
  gameId: string;
  board: Board;
  currentPlayer: PieceColor;
  gameStatus: GameStatus;
  moveHistory: MoveRecord[];
  userSide: PieceColor;
  aiMode: AiMode;              // ← 从 'engine' 扩展为 AiMode
  llmConfig?: LlmConfig;       // ← 新增：LLM 模式时的配置
  createdAt: number;
}
```

**Implementation Notes:** (Tier-Glue)

- `GameSession.aiMode` 类型从 `'engine'` 扩展为 `AiMode`（`'engine' | 'llm'`）
- 新增 `llmConfig?: LlmConfig` 可选字段
- `createGame()` 函数从 `GameConfig` 中提取 `llmConfig` 存入 session
- 其他 CRUD 函数（`getGame`, `updateGame`, `deleteGame`）无需改动
- TTL 过期清理逻辑不变

**Test Scenarios:**

- `createGame({userSide:'red', aiMode:'llm', llmConfig:{...}})` → session 包含完整 LLM 配置
- `createGame({userSide:'black', aiMode:'engine'})` → session.llmConfig 为 undefined
- 30 分钟过期后 `getGame` 返回 undefined（LLM 模式下同样适用）

- [ ] **Step 1: 确认 `game-store.ts` 改动** — 如果 Task 7 中已完成则跳过
- [ ] **Step 2: TypeScript 编译检查**
- [ ] **Step 3: Commit** (`git add packages/server/src/store && git commit -m "feat: GameSession 扩展支持 LLM 配置存储"`)

---

### Task 9: 前端 API 客户端扩充

**Files:**
- Modify: `packages/client/src/services/api-client.ts`

**Interfaces:** (Tier-Contract)

```typescript
import type { LlmConfig, LlmTestResponse } from '@chess/shared';

/**
 * 测试 LLM 连接。
 * 通过 GET 参数传递配置（避免 POST body 中发送 API Key 的安全性略好一些）。
 */
export async function testLlmConnection(config: LlmConfig): Promise<LlmTestResponse>;

/**
 * 建立 SSE 连接到 LLM 思考流。
 *
 * @param gameId   对局 ID
 * @param onEvent  事件回调
 * @returns 返回 abort 函数用于断开连接
 */
export function connectLlmStream(
  gameId: string,
  onEvent: (event: { type: 'thinking' | 'move' | 'error' | 'done'; content?: string; move?: Move; error?: string }) => void,
): () => void;
```

**Implementation Notes:** (Tier-Algorithm)

- **`testLlmConnection`**：
  - 构造 URL：`/api/llm/test?apiBaseUrl=${encodeURIComponent(config.apiBaseUrl)}&apiKey=${encodeURIComponent(config.apiKey)}&model=${encodeURIComponent(config.model)}`
  - 用 `apiCall` 通用函数（GET 模式需改造 `apiCall` 支持 GET 带 query params 的调用，或新增 `apiGet` 辅助函数）
  - 或者将 test 改为 POST 端点，避免 API Key 出现在 URL 中（更安全）
  - **决定**：改为 POST `/api/llm/test`，body 传递 `{apiBaseUrl, apiKey, model}`，用 Zod 校验

- **`connectLlmStream`**：
  - 使用原生 `EventSource` API 或 `fetch` + `ReadableStream`
  - `EventSource` 不支持自定义 headers，且只支持 GET。这里 SSE 端点只传 gameId，不需要 headers
  - 实现：
    ```
    const eventSource = new EventSource(`/api/llm/stream/${gameId}`);
    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      onEvent(data);
    };
    eventSource.onerror = () => { eventSource.close(); };
    return () => eventSource.close();  // abort 函数
    ```
  - SSE 自动重连可能导致问题——收到 `done` 事件后手动 close

- 同时更新 `apiCall` 以支持 GET 请求（因为 `/api/llm/test` 用 GET 传参的话）——或者统一改为 POST

**Test Scenarios:**

- `testLlmConnection(validConfig)` → 返回 `{success: true, latencyMs > 0}`
- `testLlmConnection(invalidConfig)` → 返回 `{success: false}`
- `connectLlmStream(gameId, callback)` → 返回 abort 函数，调用后 EventSource 关闭

- [ ] **Step 1: 扩充 `api-client.ts`** — 新增 `testLlmConnection` 和 `connectLlmStream`
- [ ] **Step 2: TypeScript 编译检查** (`cd packages/client && pnpm typecheck`)
- [ ] **Step 3: Commit** (`git add packages/client/src/services/api-client.ts && git commit -m "feat: 前端 API 客户端扩充（LLM 测试 + SSE 流式）"`)

---

### Task 10: 前端 Store LLM 改造

**Files:**
- Modify: `packages/client/src/stores/game-store.ts`

**Interfaces:** (Tier-Contract — 新增/修改的 Zustand store 字段)

```typescript
interface GameState {
  // ... 已有字段 ...

  // === 新增 LLM 配置状态 ===
  llmConfig: LlmConfig | null;           // 用户配置的 LLM 参数（内存中）
  
  // === 修改已有字段 ===
  aiMode: AiMode | null;                 // 从 'engine' | null 扩展为 AiMode | null
  
  // === 新增操作 ===
  setLlmConfig: (config: LlmConfig) => void;
  setAiMode: (mode: AiMode) => void;
  
  // === 已有操作签名修改 ===
  startNewGame: (userSide: PieceColor) => Promise<void>;  // 内部读取 aiMode 和 llmConfig 传给 API
}
```

**Implementation Notes:** (Tier-Glue)

- **新增状态**：
  - `llmConfig: null` — 初始值为 null
  - `setLlmConfig(config)` — 存储 LLM 配置到 store（仅前端内存，不持久化）
  - `setAiMode(mode)` — 切换 AI 模式

- **`startNewGame` 改造**：
  - 根据当前 `aiMode` 构建 `GameConfig`：
    ```
    const config: GameConfig = {
      userSide,
      aiMode: get().aiMode ?? 'engine',
      llmConfig: get().aiMode === 'llm' ? get().llmConfig ?? undefined : undefined,
    };
    ```
  - 如果 `aiMode === 'llm'` 且 `llmConfig` 为 null，应提示用户先配置 LLM（可以通过 UI 层处理）

- **`handleSquareClick` 改造**：
  - 现有代码中 AI 走子逻辑对 `aiMode === 'engine'` 做了判断。需要扩展为同时支持 `'llm'`：
    ```
    if ((s.aiMode === 'engine' || s.aiMode === 'llm') && s.gameId && !s.isThinking) {
      // ... 调用 submitMove ...
      // LLM 模式下 response.thinking 包含 LLM 思考过程
      // LLM 模式下 response.fallbackUsed 指示是否降级
    }
    ```
  - LLM 模式走子返回的 `response.thinking` 需展示给用户（通过 `LlmThinkingStream` 组件）

- **思考文本的流式显示**：不走 SSE 实时更新（那是 Task 12 的增强），初版可在走子完成后一次性展示 `response.thinking`

**Test Scenarios:**

- 设置 LLM 配置后 `startNewGame('red')` → API 调用携带 `aiMode: 'llm'` + `llmConfig`
- 未设置 LLM 配置时 `startNewGame('red')`（`aiMode: 'engine'`）→ 与改造前行为一致
- LLM 模式走子返回 `fallbackUsed: true` → store 状态正确更新

- [ ] **Step 1: 改造 `game-store.ts`** — 新增 LLM 状态 + 修改 `startNewGame` 和 `handleSquareClick`
- [ ] **Step 2: TypeScript 编译检查** (`cd packages/client && pnpm typecheck`)
- [ ] **Step 3: Commit** (`git add packages/client/src/stores/game-store.ts && git commit -m "feat: Store 支持 LLM 模式（配置+走子流程）"`)

---

### Task 11: LLM 配置面板 UI

**Files:**
- Create: `packages/client/src/components/SettingsModal.tsx`
- Modify: `packages/client/src/components/panel/SidePanel.tsx`
- Modify: `packages/client/src/components/GameLayout.tsx`

**Interfaces:** (Tier-Contract)

```typescript
// SettingsModal 组件 Props
interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  llmConfig: LlmConfig | null;
  aiMode: AiMode;
  onSaveConfig: (config: LlmConfig) => void;
  onChangeMode: (mode: AiMode) => void;
}
```

**Implementation Notes:** (Tier-Algorithm)

- **弹窗布局**（从上到下）：
  1. **标题**："AI 设置"
  2. **模式切换**：两个 Tab 按钮 — "纯引擎" / "LLM 增强"
  3. **LLM 配置区**（仅 LLM 模式显示）：
     - API Base URL 输入框（placeholder: `https://api.deepseek.com/v1`）
     - API Key 输入框（type: password，placeholder: `sk-...`）
     - Model 输入框（placeholder: `deepseek-chat`）
     - Temperature 滑块（0-2，步长 0.1，默认 0.6）
     - **测试连接** 按钮 → 调用 `testLlmConnection`，显示结果（成功/失败 + 延迟）
  4. **底部按钮**："取消" + "保存"

- **状态管理**：
  - 弹窗本地状态：`localApiBaseUrl`, `localApiKey`, `localModel`, `localTemperature`
  - 打开弹窗时从 store 的 `llmConfig` 初始化本地状态
  - 点击"保存"时调用 `onSaveConfig` 并关闭
  - API Key 输入框使用 `type="password"` 遮蔽显示

- **测试连接**：
  - 点击"测试连接" → 按钮变为 loading 状态
  - 调用 `testLlmConnection`（使用本地输入的值，不依赖 store）
  - 成功显示：绿色 ✓ "连接成功，延迟 325ms"
  - 失败显示：红色 ✗ "连接失败：API Key 无效"
  - 5 秒后自动隐藏结果提示

- **Modal 实现**：使用固定定位 + 半透明背景 + 白色卡片 + 动画
  - 点击背景或"取消"关闭弹窗（ESC 按键也关闭）
  - 使用 Tailwind CSS（无需 Framer Motion，保持简单）

- **集成到布局**：
  - `GameLayout.tsx`：渲染 `<SettingsModal />` 并传入 props
  - `SidePanel.tsx`：在标题右侧添加齿轮图标按钮（⚙️），点击打开设置弹窗
  - 添加本地状态 `isSettingsOpen` 控制弹窗显隐
  - `SidePanel` 或 `GameLayout` 需从 store 读取 LLM 相关状态并传递给 `SettingsModal`

**Test Scenarios:**

- 打开弹窗 → 显示当前模式（默认"纯引擎"）
- 切换到"LLM 增强" → 显示 LLM 配置区
- 填写有效配置 → 点击"测试连接" → 显示成功
- 填写无效 API Key → 点击"测试连接" → 显示失败
- 保存后关闭 → store 中 `llmConfig` 已更新
- 重新打开弹窗 → 之前的配置已回显
- API Key 输入框内容被遮蔽（type=password）
- ESC 按下关闭弹窗

- [ ] **Step 1: 创建 `SettingsModal.tsx`** — 实现完整弹窗 UI（模式切换 + 配置表单 + 测试连接）
- [ ] **Step 2: 修改 `SidePanel.tsx`** — 添加设置齿轮按钮 + 读取 LLM 状态
- [ ] **Step 3: 修改 `GameLayout.tsx`** — 嵌入 SettingsModal + 传递 props
- [ ] **Step 4: TypeScript 编译检查 + 前端启动验证** (`cd packages/client && pnpm dev`)
- [ ] **Step 5: Commit** (`git add packages/client/src/components && git commit -m "feat: 实现 LLM 配置面板 UI（模式切换+API配置+连接测试）"`)

---

### Task 12: SSE 流式思考展示

**Files:**
- Create: `packages/client/src/components/panel/LlmThinkingStream.tsx`
- Modify: `packages/client/src/components/panel/SidePanel.tsx`

**Interfaces:** (Tier-Contract)

```typescript
interface LlmThinkingStreamProps {
  gameId: string | null;     // 当前对局 ID
  isThinking: boolean;       // AI 是否正在思考中
  thinking: string | null;   // 已累积的思考文本（一次性或流式）
  fallbackUsed: boolean;     // 是否已降级到引擎
}
```

**Implementation Notes:** (Tier-Algorithm)

- **组件逻辑**：
  - 当 `isThinking && gameId` 时，调用 `connectLlmStream(gameId, callback)` 建立 SSE 连接
  - 收到 `thinking` 事件 → 追加到本地累积文本
  - 收到 `move` 事件 → 断开 SSE，保留最终思考文本
  - 收到 `error` 事件 → 显示错误标识
  - 收到 `done` 事件 → 断开 SSE
  - `useEffect` cleanup → 断开 SSE 连接

- **视觉呈现**：
  - 思考中：半透明背景卡片，标题"🤔 AI 思考中..." + 脉冲动画
  - 思考文本：打字机效果逐字显示（或用 `white-space: pre-wrap` 直接展示流式累积文本）
  - 降级提示：黄色警告条 "⚠️ LLM 调用失败，已降级到纯引擎"
  - 完成后保持显示 5 秒，然后渐隐（可选）

- **状态管理**：
  - 流式文本用本地 `useState` 管理（`const [streamText, setStreamText] = useState('')`）
  - 当 `isThinking` 从 false → true 时，清空 `streamText` 并建立连接
  - 当走子完成（`isThinking` 从 true → false）时，关闭 SSE 连接

- **降级实现简化**：初版可以不用 SSE 实时流式，改为在走子完成后一次性展示 `response.thinking`。SSE 实时流式作为可选增强。
  - **第一阶段（本任务）**：走子完成后展示 `thinking` 文本（来自 `MoveResponse.thinking`）
  - **第二阶段（后续优化）**：SSE 实时流式（如时间允许）

**Test Scenarios:**

- AI 思考中 → 显示"AI 思考中..."动画
- AI 思考完成 → 显示 LLM 思考过程文本
- LLM 降级 → 显示降级警告
- 新走子开始 → 清空上次的思考文本
- 纯引擎模式 → 不显示 LLM 思考面板

- [ ] **Step 1: 创建 `LlmThinkingStream.tsx`** — 实现思考展示组件（初版：一次性展示 thinking 文本）
- [ ] **Step 2: 修改 `SidePanel.tsx`** — 嵌入 LlmThinkingStream，传入必要 props
- [ ] **Step 3: TypeScript 编译检查 + 前端验证**
- [ ] **Step 4: Commit** (`git add packages/client/src/components/panel && git commit -m "feat: 实现 LLM 思考过程展示组件"`)

---

### Task 13: 集成连线 + 端到端验证

**Files:**
- Modify: `.env.example`（补充环境变量）
- 无新增文件 — 此任务为集成验证

**Implementation Notes:** (Tier-Glue)

- **环境变量补充**：在 `.env.example` 中新增：
  ```bash
  # LLM 重试次数
  LLM_MAX_RETRIES=3
  ```

- **端到端验证步骤**：

  1. 启动后端：`cd packages/server && pnpm dev`
  2. 启动前端：`cd packages/client && pnpm dev`
  3. 测试纯引擎模式：
     - 打开浏览器 → 选择执红 → 走一步棋 → AI 引擎应手 < 2 秒
  4. 测试 LLM 模式：
     - 点击设置齿轮 → 切换到"LLM 增强"
     - 填入 DeepSeek API Base URL + API Key + Model
     - 点击"测试连接" → 确认成功
     - 保存 → 开始新对局
     - 走一步棋 → 观察 AI 思考指示器
     - AI 走棋后 → 检查走法是否合法
  5. 测试 LLM 降级：
     - 填入无效 API Key
     - 走一步棋 → 应显示降级警告 → AI 走法来自引擎
  6. 测试模式切换：
     - 在设置中切回"纯引擎"
     - 走一步棋 → AI 走法与 LLM 不同（风格差异）
  7. 测试错误处理：
     - 关闭后端 → 前端走棋 → 显示网络错误提示

**Test Scenarios:**

- 完整 LLM 模式对局：开局→走棋→AI 应手→重复若干回合→终局
- LLM 返回不合法走法时自动重试+降级
- 纯引擎模式不受 LLM 配置影响
- 前后端类型一致性验证通过

- [ ] **Step 1: 更新 `.env.example`** — 补充 LLM 相关环境变量
- [ ] **Step 2: 全量 TypeScript 编译检查** (`pnpm -r typecheck`)
- [ ] **Step 3: 启动前后端** — 按上述步骤执行端到端验证
- [ ] **Step 4: 修复发现的问题**
- [ ] **Step 5: Commit** (`git add . && git commit -m "feat: 完成 LLM 集成端到端验证"`)

---

## 上线检查清单

- [ ] `.env.example` 包含所有 LLM 相关环境变量
- [ ] LLM API Key 不出现在任何日志或错误信息中
- [ ] LLM 模式走子不合法时自动重试（最多 3 次）
- [ ] LLM 3 次重试失败后自动降级到纯引擎
- [ ] 纯引擎模式行为与改造前完全一致（回归）
- [ ] 前端 API 配置面板交互正常（回显/编辑/测试/保存）
- [ ] SSE 流式思考过程正常展示（或一次性展示作为初版）
- [ ] 无 LLM 配置时切换到 LLM 模式有 UI 提示
- [ ] 前端 `pnpm typecheck` 通过
- [ ] 后端 `pnpm typecheck` 通过
- [ ] 共享类型 `pnpm typecheck` 通过
