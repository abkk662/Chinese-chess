# 阶段 4 — 体验打磨实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 画面精致（木纹质感 + 棋子 3D 光泽）、音效完整、功能齐全（求和/认输/导出）、移动端适配、性能优化。

**Architecture:** 前端层面增强 — Canvas 渲染层叠加木纹纹理和棋子光泽效果、新增 `useChessSound` 音效 Hook、ActionButtons 补全求和/认输/导出按钮、GameOverDialog 添加进出场动画。后端新增求和 API 端点。响应式布局覆盖 320px–1920px 视口。性能层面引入 React.memo 减少不必要重渲染、Konva 图层缓存优化。

**Tech Stack:** React 18 + Konva.js + Zustand + Tailwind CSS + Howler.js（新增依赖）+ Framer Motion（已有）

**Data Flow:**

```
音效触发流程:
  game-store makeMove / AI 回应 → useEffect 检测 lastMove/moveHistory 变化
    → 判断事件类型（移动/吃子/将军/胜利）
    → useChessSound.play(eventType) → Howler.js 播放对应音效

求和流程:
  用户点击"求和" → POST /api/game/draw {gameId}
    → 服务端: 局面评估 → |score| < 50cp → 接受求和（和棋）
    → 服务端: |score| >= 50cp → 拒绝求和
    → 返回 {accepted, reason?, evalScore}
    → 前端展示结果

导出流程:
  用户点击"导出棋谱" → 从 store.moveHistory 生成文本
    → 创建 Blob → 触发浏览器下载 .txt 文件
```

---

## 文件结构变更总览

| 操作 | 文件 | 职责 |
|------|------|------|
| **新增** | `packages/client/src/hooks/use-chess-sound.ts` | 音效管理 Hook（走子/吃子/将军/胜利音效） |
| **新增** | `packages/client/src/components/board/WoodTexture.tsx` | 棋盘木纹纹理层（多层渐变 + 木纹线条） |
| **新增** | `packages/client/src/components/board/BoardBorder.tsx` | 棋盘装饰边框（双层边框 + 角花） |
| **新增** | `packages/server/src/routes/draw.ts` | 求和路由（局面评估 + AI 决策） |
| **新增** | `packages/client/src/components/panel/ExportButton.tsx` | 导出棋谱按钮 + 文本生成逻辑 |
| **修改** | `packages/client/src/components/board/BoardBackground.tsx` | 集成 WoodTexture + BoardBorder 层 |
| **修改** | `packages/client/src/components/board/PieceLayer.tsx` | 棋子 3D 光泽增强 + hover 态（cursor pointer + 微缩放） |
| **修改** | `packages/client/src/components/board/BoardCanvas.tsx` | 响应式尺寸计算、Stage 尺寸适配 |
| **修改** | `packages/client/src/components/panel/ActionButtons.tsx` | 新增"求和"/"认输"/"导出"按钮 |
| **修改** | `packages/client/src/components/GameOverDialog.tsx` | Framer Motion 进出场动画 |
| **修改** | `packages/client/src/components/GameLayout.tsx` | 响应式布局断点 + 音效 Hook 挂载 + 认输/求和回调 |
| **修改** | `packages/client/src/stores/game-store.ts` | 新增 `resign`/`offerDraw` 操作 + 音效事件标记 |
| **修改** | `packages/client/src/services/api-client.ts` | 新增 `offerDraw` API 函数 |
| **修改** | `packages/shared/src/types.ts` | 新增 `DrawOfferResponse` 类型 |
| **修改** | `packages/server/src/index.ts` | 注册 `/api/game/draw` 路由 |
| **修改** | `packages/client/package.json` | 添加 `howler` 依赖 |
| **修改** | `packages/client/src/index.css` | 移动端媒体查询、Canvas 缩放样式 |
| **修改** | `packages/client/src/App.tsx` | 无改动（由 GameLayout 内部消化） |

---

## 任务依赖关系图

```
Task 1:  音效系统 (Howler.js + useChessSound)     ← 无依赖
Task 2:  棋盘木纹 + 边框装饰                       ← 无依赖（可与 Task 1 并行）
Task 3:  棋子质感增强                              ← 无依赖（可与 Task 1,2 并行）
Task 4:  共享类型扩充 (DrawOfferResponse)           ← 无依赖
Task 5:  求和后端 API                               ← 依赖 Task 4
Task 6:  求和 + 认输 + 导出前端按钮                 ← 依赖 Task 5
Task 7:  游戏结束弹窗动画                           ← 无依赖（可与 1-6 并行）
Task 8:  移动端适配                                 ← 依赖 Task 2,3（棋盘/棋子尺寸需稳定）
Task 9:  性能优化                                   ← 依赖所有前序任务（全功能就绪后优化）
```

```
Task 1 ─────────────────────────────────────────────────────────────────────┐
Task 2 ──────────────────────────────────────────────────────┐              │
Task 3 ──────────────────────────────────────────────────────┤              │
Task 4 ──→ Task 5 ──→ Task 6 ────────────────────────────────┤              │
Task 7 ──────────────────────────────────────────────────────┤              │
                                                             ↓              │
                                              Task 8: 移动端适配             │
                                                             ↓              │
                                              Task 9: 性能优化 ←────────────┘
```

---

### Task 1: 音效系统 — Howler.js + useChessSound Hook

**Files:**
- Create: `packages/client/src/hooks/use-chess-sound.ts`
- Modify: `packages/client/package.json` (添加 `howler` 依赖)
- Modify: `packages/client/src/components/GameLayout.tsx` (挂载音效 Hook)
- Modify: `packages/client/src/stores/game-store.ts` (新增 `soundEvent` 状态字段)

**Interfaces:**

```typescript
// use-chess-sound.ts

/** 音效事件类型 */
type SoundEvent = 'move' | 'capture' | 'check' | 'checkmate' | 'draw';

/**
 * 棋盘音效 Hook。
 * 监听 store 中的 soundEvent 变化，播放对应音效。
 * 使用 Web Audio API 合成音效（无需外部音频文件），
 * 通过 Howler.js 管理播放生命周期。
 */
function useChessSound(): void;

// —— store 新增字段 ——
// game-store.ts 的 GameState 接口新增:
soundEvent: { type: SoundEvent; id: number } | null;
// id 自增计数器，确保相同事件类型连续触发时 useEffect 能检测到变化
```

**Implementation Notes:**

- 音效合成策略：使用 Web Audio API 的 OscillatorNode + GainNode 合成 4 种音效，不依赖外部音频文件：
  - `move`：低沉短促的"嗒"声 — 300Hz 正弦波，持续 80ms，快速衰减
  - `capture`：吃子声 — 600Hz→200Hz 降频扫频，持续 150ms，配合白噪声短脉冲模拟木质撞击
  - `check`：将军警告 — 800Hz + 1200Hz 双音叠加，持续 200ms，节奏感短促两声
  - `checkmate`：胜利号角 — C-E-G 大三和弦琶音（523/659/784Hz），每音 120ms，总 360ms
  - `draw`：和棋 — 440Hz 纯音，持续 300ms，渐弱

- 如何与 Howler.js 结合：将 Web Audio 合成的 AudioBuffer 转换为 Blob URL → 传给 `new Howl({ src: [blobUrl] })` → 利用 Howler 的音量控制、多实例管理能力。每次合成后缓存 Howl 实例，避免重复创建。

- 触发时机（在 GameLayout 中用 useEffect 监听 `soundEvent`）：
  1. `makeMove` 后：`captured ? 'capture' : 'move'`
  2. AI 走子后：同上
  3. 将军检测：`gameStatus === 'red_check' || gameStatus === 'black_check'` → `'check'`
  4. 胜负判定：`gameStatus === 'red_win' || gameStatus === 'black_win'` → `'checkmate'`
  5. 和棋：`gameStatus === 'draw'` → `'draw'`

- Store 改动：在 `handleSquareClick` 内，走子后设置 `soundEvent`；在 AI 回应后也设置。每次设置时 `id` 自增。

**Test Scenarios:**

- 红方走子（非吃子）→ 听到"嗒"声
- 红方吃黑方棋子 → 听到吃子撞击声
- 移动后形成将军局面 → 听到将军警告声（短促两声）
- 将杀对方 → 听到胜利号角
- 连续快速走子 → 每次都能正常播放，无卡顿/重叠
- 浏览器不支持 Web Audio API → 静默降级，不报错

- [ ] **Step 1: 安装 Howler.js** — `pnpm add howler && pnpm add -D @types/howler` 在 `packages/client`
- [ ] **Step 2: 创建 `use-chess-sound.ts`** — 实现音效合成 + Howler 播放逻辑
- [ ] **Step 3: Store 新增 `soundEvent` 字段** — 在 `game-store.ts` 添加状态和更新逻辑
- [ ] **Step 4: 在 `handleSquareClick` 和 AI 回应中设置 `soundEvent`** — 走子/吃子/将军/胜利事件触发
- [ ] **Step 5: GameLayout 挂载 `useChessSound()`** — 在组件顶部调用 Hook
- [ ] **Step 6: 手动测试** — 完整对弈一局，确认 4 种音效正常播放
- [ ] **Step 7: Commit** — `git add ... && git commit -m "feat: 集成 Howler.js 音效系统（走子/吃子/将军/胜利）"`

---

### Task 2: 棋盘木纹质感 + 装饰边框

**Files:**
- Create: `packages/client/src/components/board/WoodTexture.tsx`
- Create: `packages/client/src/components/board/BoardBorder.tsx`
- Modify: `packages/client/src/components/board/BoardBackground.tsx` (集成新图层)

**Interfaces:**

```typescript
// WoodTexture.tsx
interface WoodTextureProps {
  x: number;        // 棋盘左上角 X（含 padding）
  y: number;        // 棋盘左上角 Y
  width: number;    // 棋盘宽度
  height: number;   // 棋盘高度
}

// BoardBorder.tsx
interface BoardBorderProps {
  x: number;        // 底板左上角 X（不含边框偏移）
  y: number;        // 底板左上角 Y
  boardWidth: number;
  boardHeight: number;
}

// BoardBackground 保持不变，不改变外部接口
```

**Implementation Notes:**

- **WoodTexture（木纹层）**：
  - 在 BoardBackground 的 Fill Rect 之上叠加一层半透明纹理
  - 使用 Konva `Rect` 的 `fillPatternImage`（需要一个程序化生成的木纹图片）或采用多个半透明 `Line` 模拟木纹条纹
  - 实际方案：用多个 `Rect` 叠加不同方向/颜色的半透明渐变，模拟木纹层次感：
    1. 底层：暖棕色 `#C8A86E`
    2. 中一层：`fillLinearGradient` 从 `#D4B896` 到 `#B8996E`（纵向）
    3. 中二层：若干不规则细线（`Line`），`stroke: rgba(139, 90, 43, 0.12)`，交错排列模拟木纹
    4. 顶层：`fillLinearGradient` 从 `rgba(255,255,255,0.05)` 到 `rgba(0,0,0,0.08)`（斜向 45° 光泽）
  - 木纹线条生成：在 0..boardHeight 范围内，以 8-18px 随机间距画水平细线，部分线条略微波动（调整 Y 坐标 1-2px）

- **BoardBorder（装饰边框）**：
  - 在底板外围绘制两层边框：
    1. 外层：深木色 `#5D3A1A`，`cornerRadius: 8`，宽度=boardWidth+16，高度=boardHeight+16，位于 (x-8, y-8)
    2. 内层：金色 `#C4A35A`，`cornerRadius: 5`，宽度=boardWidth+6，高度=boardHeight+6，位于 (x-3, y-3)
    3. 在四角绘制小方块装饰（`Rect`，8×8px，金色 `#C4A35A`，`cornerRadius: 2`，位于边框四角外侧 4px）
  - 全部放在底板 Rect **后面**（作为背景 Group），不可交互（`listening={false}`）

- BoardBackground 改动：将 WoodTexture 和 BoardBorder 作为子组件嵌入，置于现有 Fill 的外层 Group 中。BoardBorder 在最底层，WoodTexture 在 Fill 上方。

**Test Scenarios:**

- 棋盘渲染后，木纹纹理可见（非纯色，有暖棕色渐变和细纹）
- 棋盘四角有金色角花装饰
- 外层深色边框 + 内层金色边框可见
- 缩放窗口后纹理不变形
- 无性能退化（FPS 保持 60）

- [ ] **Step 1: 创建 `WoodTexture.tsx`** — 实现多层渐变 + 木纹线条生成逻辑
- [ ] **Step 2: 创建 `BoardBorder.tsx`** — 实现双层边框 + 四角装饰
- [ ] **Step 3: 修改 `BoardBackground.tsx`** — 嵌入 WoodTexture + BoardBorder；调整 Fill 底色配合纹理
- [ ] **Step 4: 启动 dev server 目视验证** — 确认木纹和边框渲染效果
- [ ] **Step 5: Commit** — `git add ... && git commit -m "feat: 棋盘木纹质感 + 装饰边框"`

---

### Task 3: 棋子 3D 光泽 + Hover 悬停态

**Files:**
- Modify: `packages/client/src/components/board/PieceLayer.tsx` (光泽增强 + hover)
- Modify: `packages/client/src/components/board/BoardCanvas.tsx` (传递 hover 状态)

**Interfaces:**

无新增对外接口。`PieceLayerProps` 保持不变。

内部改动：
```typescript
// PieceLayer 内部状态
const [hoveredPos, setHoveredPos] = useState<Position | null>(null);

// 每个棋子 Group 新增事件处理：
onMouseEnter: () => setHoveredPos({ row, col })
onMouseLeave: () => setHoveredPos(null)
```

**Implementation Notes:**

- **3D 光泽增强**：
  - 当前棋子已有径向渐变（`fillRadialGradientColorStops`），但亮度对比不够
  - 优化：在现有主体圆上叠加一层高光半透明圆：
    ```
    <Circle
      radius={pieceRadius * 0.65}
      fill="white"
      opacity={0.08}
      offsetX={-pieceRadius * 0.2}
      offsetY={-pieceRadius * 0.25}
      listening={false}
    />
    ```
  - 效果：棋子左上方有微弱的白色高光，模拟 3D 光泽
  - 在底下再加一个稍大半透明暗色圆，模拟底面阴影：
    ```
    <Circle
      radius={pieceRadius + 1}
      fill="rgba(0,0,0,0.15)"
      offsetX={1}
      offsetY={1.5}
      listening={false}
    />
    ```

- **悬停态（hover）**：
  - 鼠标悬停在己方棋子上时（`hoveredPos` 匹配且棋子颜色 === currentPlayer）：
    - 棋子整体 `scaleX/scaleY` 放大到 1.08（用 Konva `to()` 动画过渡，duration: 0.1s）
    - 添加淡蓝色外发光圆环：`stroke: 'rgba(100, 180, 255, 0.5)', strokeWidth: 2`
  - 鼠标离开时恢复 `scale: 1`
  - 需要从 BoardCanvas 传递 `currentPlayer: PieceColor` 到 PieceLayer（当前未传，需新增 prop）

- **BoardCanvas 改动**：
  - `PieceLayerProps` 新增 `currentPlayer: PieceColor`
  - BoardCanvas 从 GameLayout 接收 `currentPlayer` 并下传

- **GameLayout 改动**：
  - 从 `useGameStore` 解构 `currentPlayer`，传给 BoardCanvas

**Test Scenarios:**

- 棋子在光源下呈现 3D 立体感（左上微亮、右下微暗）
- 鼠标悬停在己方棋子上 → 棋子微微放大 + 出现蓝色光晕
- 鼠标悬停在对方棋子上 → 无反应
- 鼠标离开 → 棋子恢复原状，动画平滑
- 棋子选中状态（金色高亮环）与 hover 蓝色光晕可同时显示，不冲突

- [ ] **Step 1: 修改 `PieceLayer.tsx`** — 添加高光层 + 底面阴影层 + hover 状态管理 + 缩放/光晕动画
- [ ] **Step 2: 修改 `BoardCanvas.tsx` + `GameLayout.tsx`** — 传递 `currentPlayer` prop 链路
- [ ] **Step 3: 目视验证** — 确认 3D 效果 + hover 交互
- [ ] **Step 4: Commit** — `git add ... && git commit -m "feat: 棋子 3D 光泽增强 + hover 悬停态"`

---

### Task 4: 共享类型扩充 — DrawOfferResponse

**Files:**
- Modify: `packages/shared/src/types.ts` (新增 `DrawOfferRequest`, `DrawOfferResponse`)

**Interfaces:** (Tier-Contract — 直接复制使用)

```typescript
// ===== Phase 4: 求和协议类型 =====

/** POST /api/game/draw 请求 */
export interface DrawOfferRequest {
  gameId: string;
}

/** POST /api/game/draw 响应 */
export interface DrawOfferResponse {
  success: boolean;
  /** 求和是否被接受 */
  accepted: boolean;
  /** AI 拒绝时的原因描述 */
  reason?: string;
  /** 当前局面评估分数（厘兵） */
  evalScore: number;
  /** 被接受时：新的 gameStatus */
  gameStatus?: GameStatus;
}
```

**Implementation Notes:**

- 在 `types.ts` 末尾追加上述类型定义
- `DrawOfferRequest` 只包含 `gameId`，无其他参数（求和总是由当前玩家发起）

**Test Scenarios:**

- TypeScript 编译通过 — `pnpm typecheck` 在 shared 包中无错误

- [ ] **Step 1: 追加类型定义** — 在 `types.ts` 末尾添加 `DrawOfferRequest` + `DrawOfferResponse`
- [ ] **Step 2: 运行 typecheck** — `cd packages/shared && pnpm typecheck`
- [ ] **Step 3: Commit** — `git add ... && git commit -m "feat: 新增 DrawOffer 求和协议类型"`

---

### Task 5: 求和后端 API

**Files:**
- Create: `packages/server/src/routes/draw.ts`
- Modify: `packages/server/src/index.ts` (注册路由)

**Interfaces:** (Tier-Contract)

```typescript
// routes/draw.ts — 路由处理器签名
const router: IRouter = Router();
router.post('/draw', (req: Request, res: Response) => { ... });
export const drawRouter = router;

// server/src/index.ts 注册:
import { drawRouter } from './routes/draw.js';
app.use('/api/game', drawRouter);
// 挂载在 /api/game/draw（因为 gameRouter 已挂载 /api/game，drawRouter 可独立挂载或合并）
// 实际选择：独立挂载到 app.use('/api/game', drawRouter)，与 gameRouter 同级
```

**Implementation Notes:** (Tier-Algorithm)

- 求和判定逻辑（纯引擎模式）：
  1. 从 `gameId` 获取 session
  2. 调用 `searchBestMove()` 浅搜索（depth=2，timeLimit=500ms）获取局面评估
  3. 如果 `|evalScore| < 50`（即分数在 [-50, 50] 厘兵之间）→ **接受求和**
     - 理由：局面接近均势，AI 认为没有明显优势
  4. 如果 `|evalScore| >= 50` → **拒绝求和**
     - `evalScore > 0`（AI 优势）：`reason = "AI 认为当前局面己方占优，拒绝求和"`
     - `evalScore < 0`（用户优势）：`reason = "AI 认为当前局面对方占优，拒绝求和"`
  5. 如果接受：设置 `session.gameStatus = 'draw'`，返回 `accepted: true, gameStatus: 'draw'`
  6. 如果拒绝：返回 `accepted: false, reason`

- LLM 模式下的求和：同样使用引擎评估判断（简单可靠），不走 LLM 决策

- 边界情况：
  - 游戏已结束 → 返回 HTTP 400，`code: 'GAME_OVER', message: '对局已结束，无法求和'`
  - 对局不存在 → 返回 HTTP 404，`code: 'GAME_NOT_FOUND'`
  - 不是用户的回合 → 无需检查（求和可以在任何己方回合发起）

- 使用 `errorResponse()` 辅助函数（与 game.ts 相同的方式），保持错误格式一致

**Test Scenarios:**

- 开局局面（均势，|score| ≈ 0）→ AI 接受求和 → 返回 `accepted: true`，`gameStatus: 'draw'`
- 中局 AI 大优局面（score > 200）→ AI 拒绝 → 返回 `accepted: false`，含拒绝原因
- 游戏已结束 → 返回 HTTP 400 GAME_OVER 错误
- 不存在的 gameId → 返回 HTTP 404 GAME_NOT_FOUND
- 求和被接受后，游戏状态变为 `draw`
- 求和被拒绝后，游戏可继续正常进行

- [ ] **Step 1: 创建 `routes/draw.ts`** — 实现求和判定逻辑，挂载 POST `/draw` 路由
- [ ] **Step 2: 修改 `server/src/index.ts`** — 注册 `drawRouter` 到 `/api/game`
- [ ] **Step 3: 手动测试** — 用 curl 测试各场景
- [ ] **Step 4: Commit** — `git add ... && git commit -m "feat: 求和后端 API — 局面评估自动判定接受/拒绝"`

---

### Task 6: 求和 / 认输 / 导出 — 前端按钮 + 逻辑

**Files:**
- Modify: `packages/client/src/components/panel/ActionButtons.tsx` (新增 3 个按钮)
- Create: `packages/client/src/components/panel/ExportButton.tsx` (导出逻辑)
- Modify: `packages/client/src/services/api-client.ts` (新增 `offerDraw` 函数)
- Modify: `packages/client/src/stores/game-store.ts` (新增 `resignGame` / `offerDraw` 操作)
- Modify: `packages/client/src/components/GameLayout.tsx` (传递回调)

**Interfaces:** (Tier-Contract)

```typescript
// api-client.ts 新增
async function offerDraw(gameId: string): Promise<DrawOfferResponse>;

// store 新增操作签名
interface GameState {
  // ... existing ...
  /**
   * 认输：调用 API 结束对局，AI 获胜。
   */
  resignGame: () => Promise<void>;

  /**
   * 求和：向 AI 提出和棋请求，展示接受/拒绝结果。
   */
  offerDraw: () => Promise<void>;

  /**
   * 导出棋谱：生成文本格式棋谱并触发浏览器下载。
   */
  exportGameRecord: () => void;
}

// ActionButtonsProps 新增
interface ActionButtonsProps {
  onNewGame: () => void;
  onUndo: () => void;
  onResign: () => Promise<void>;
  onOfferDraw: () => Promise<void>;
  onExport: () => void;
  canUndo: boolean;
  canAct: boolean;  // 游戏中且能操作（排除已结束/动画中/AI 思考中）
}
```

**Implementation Notes:**

- **求和按钮**（`onOfferDraw`）：
  - 点击 → 调用 `offerDraw(gameId)` → 展示结果 toast/alert：
    - 接受：弹窗 "AI 接受求和，双方和棋！" → 更新 gameStatus 为 `draw`
    - 拒绝：弹窗 `reason`（如 "AI 认为当前局面己方占优，拒绝求和"）→ 游戏继续
  - 按钮禁用条件：`!canAct || gameStatus 已结束`
  - 使用 `window.confirm('确定要向 AI 求和吗？')` 做二次确认

- **认输按钮**（`onResign`）：
  - API 已存在（`POST /api/game/resign`），前端 `api-client.ts` 已有 `resign()` 函数
  - store 中新增 `resignGame` 操作：调用 API → 设置 `gameStatus` + 清理 `isThinking`
  - 按钮禁用条件：`!canAct || gameStatus 已结束`
  - 使用 `window.confirm('确定要认输吗？')` 做二次确认

- **导出按钮**（`onExport`）：
  - 逻辑：从 `moveHistory` 生成文本（见下方 ExportButton 说明）
  - 按钮禁用条件：`moveHistory.length === 0`

- **ExportButton 内部实现**（作为独立组件或内联函数）：
  - 生成文本格式：
    ```
    中国象棋对局记录
    ================
    日期: 2026-06-22 15:30
    执方: 红方
    模式: 引擎对战
    结果: 红方胜
    
     1. 車(0,0)→(0,4)   炮(7,1)→(7,4)
     2. 馬(9,1)→(7,2)   車(0,8)→(0,4)
     ...
    ```
  - 回合编号 + 红方走法 + 黑方走法（对齐排列）
  - 走法格式：`棋子中文名(起始行列)→(目标行列)`，如 `炮(7,1)→(7,4)`
  - 使用 `PIECE_NAMES` 映射棋子中文名
  - 用 `Blob` + `URL.createObjectURL` + 隐藏 `<a>` 下载

- **API client 改动**：
  ```typescript
  // api-client.ts 新增
  export async function offerDraw(gameId: string): Promise<DrawOfferResponse> {
    return apiCall<DrawOfferResponse>('/game/draw', { gameId });
  }
  ```

**Test Scenarios:**

- 对局中点击"求和" → confirm 弹窗 → 确认 → 局面均势时 AI 接受 → 游戏结束显示和棋
- 对局中点击"求和" → AI 优势 → 拒绝 → toast 提示拒绝原因 → 游戏继续
- 对局中点击"认输" → confirm 弹窗 → 确认 → API 返回成功 → 游戏结束显示 AI 胜
- 点击"导出" → 浏览器下载 .txt 文件 → 文件内容格式正确，走法记录完整
- 对局已结束时：求和/认输按钮禁用
- 走法记录为空时：导出按钮禁用

- [ ] **Step 1: `api-client.ts` 新增 `offerDraw`** — 封装 POST /api/game/draw
- [ ] **Step 2: `game-store.ts` 新增 `resignGame` / `offerDraw` / `exportGameRecord`** — 三个操作的完整逻辑
- [ ] **Step 3: 创建 `ExportButton.tsx`** — 棋谱文本生成 + Blob 下载
- [ ] **Step 4: 修改 `ActionButtons.tsx`** — 新增 3 个按钮 + 更新 props
- [ ] **Step 5: 修改 `GameLayout.tsx`** — 传递新回调到 ActionButtons
- [ ] **Step 6: 端到端测试** — 完整流程：求和/认输/导出
- [ ] **Step 7: Commit** — `git add ... && git commit -m "feat: 求和/认输/导出棋谱前端功能"`

---

### Task 7: 游戏结束弹窗动画

**Files:**
- Modify: `packages/client/src/components/GameOverDialog.tsx` (Framer Motion 动画)

**Interfaces:**

`GameOverDialogProps` 保持不变。内部实现改动。

**Implementation Notes:**

- 使用 `framer-motion` 的 `motion.div` + `AnimatePresence`：
  - 遮罩层（backdrop）：`initial={{ opacity: 0 }}` → `animate={{ opacity: 1 }}` → `exit={{ opacity: 0 }}`
  - 对话框卡片：
    - `initial={{ scale: 0.5, opacity: 0, y: 40 }}`
    - `animate={{ scale: 1, opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 25 } }}`
    - `exit={{ scale: 0.8, opacity: 0, y: 20, transition: { duration: 0.2 } }}`

- 胜方视觉区分：
  - 红方胜：卡片边框金色 `#FFD700`，标题用红色 `#C62828`
  - 黑方胜：卡片边框深灰 `#333`，标题用黑色
  - 和棋：卡片边框绿色 `#4CAF50`，标题灰色

- 延迟展示：对局结束 800ms 后再弹出弹窗，让用户先看完最后一步走子动画
  - 在 GameLayout 中加一个 `useEffect` + `setTimeout`：`const [showDialog, setShowDialog] = useState(false)`
  - `isGameOver` 变为 true 后，等 800ms 再 `setShowDialog(true)`

- 将当前 `GameOverDialog` 的 `isOpen` prop 改为受 `AnimatePresence` 控制的条件渲染

**Test Scenarios:**

- 将杀对方 → 走子动画完成后 800ms → 弹窗从下方弹入（弹性动画）
- 点击"再来一局" → 弹窗缩小消失 → 棋盘重置
- 红方胜 → 弹窗金色边框 + 红色标题
- 黑方胜 → 弹窗深色边框 + 黑色标题
- 和棋 → 弹窗绿色边框 + 灰色标题

- [ ] **Step 1: 改造 `GameOverDialog.tsx`** — 用 Framer Motion 替换静态 div，添加 spring 动画
- [ ] **Step 2: 修改 `GameLayout.tsx`** — 添加 800ms 延迟展示逻辑 + `AnimatePresence` 包裹
- [ ] **Step 3: 目视验证** — 触发将杀/和棋观察动画效果
- [ ] **Step 4: Commit** — `git add ... && git commit -m "feat: 游戏结束弹窗 Framer Motion 进出场动画"`

---

### Task 8: 移动端适配 — 响应式布局

**Files:**
- Modify: `packages/client/src/components/GameLayout.tsx` (响应式断点 + 垂直布局)
- Modify: `packages/client/src/components/board/BoardCanvas.tsx` (动态 CELL_SIZE)
- Modify: `packages/client/src/index.css` (移动端全局样式)

**Interfaces:**

无类型层面的变更。BoardCanvas 的 `PADDING` 和 `CELL_SIZE` 从硬编码常量改为通过 prop 传入或从容器宽度计算。

```typescript
// BoardCanvas 新增 prop（可选，有默认值）
interface BoardCanvasProps {
  // ... existing ...
  cellSize?: number;     // 默认 60，移动端自适应缩小
  padding?: number;      // 默认 40
}
```

**Implementation Notes:**

- **断点策略**（Tailwind 风格）：
  - `lg` (≥1024px)：桌面端 — 横向排列（棋盘 + 侧边面板），CELL_SIZE=60
  - `md` (768-1023px)：平板端 — 横向排列，CELL_SIZE=48，面板缩小
  - `<768px`：手机端 — 纵向堆叠（棋盘在上，面板在下），CELL_SIZE 根据屏幕宽度动态计算：`Math.floor((window.innerWidth - 32) / 9)`（9 列网格），确保棋盘不超出屏幕

- **BoardCanvas 自适应**：
  - 用 `useResizeObserver`（或 `window.resize` 事件）监听容器宽度
  - 计算逻辑：
    ```typescript
    function calcCellSize(containerWidth: number): number {
      const maxCell = 60;
      const minCell = 32;
      // 9 列 + 左右 padding
      const fit = Math.floor((containerWidth - 8) / 9);
      return Math.max(minCell, Math.min(maxCell, fit));
    }
    ```
  - 所有其他尺寸按 `cellSize / 60` 比例缩放：`PIECE_RADIUS`, `PADDING`, `RIVER_GAP`, `MOVE_DOT_RADIUS` 等

- **布局切换**：
  - GameLayout 的棋盘+面板容器：`flex flex-col lg:flex-row` 已存在
  - 手机端（`<768px`）：面板宽度 100%，走法记录最大高度 200px（超出滚动）
  - InfoBar 文字在手机端缩小（`text-sm`）

- **CSS 补充**（`index.css`）：
  ```css
  /* 移动端：防止 Canvas 超出视口 */
  @media (max-width: 767px) {
    .board-container {
      max-width: 100vw;
      overflow-x: hidden;
    }
  }
  /* 触摸优化：增大可点击区域 */
  @media (hover: none) and (pointer: coarse) {
    .konvajs-content canvas {
      touch-action: manipulation;
    }
  }
  ```

- **触摸事件处理**：Konva 默认支持 touch 事件，但需要验证走子操作的触屏体验。使用 `onTap` 或现有的 `onClick`（Konva 自动转换 touch → click）。

**Test Scenarios:**

- 桌面端 (>1024px)：棋盘 + 面板横向排列，棋盘大小正常 (CELL=60)
- 平板端 (768-1023px)：棋盘缩小但可见，面板不换行
- 手机端 (<768px)：棋盘 + 面板纵向堆叠，棋盘不超出屏幕
- 手机端走子：触摸棋子 → 选中高亮 → 触摸目标位置 → 走子成功
- 旋转设备 → 布局自动适应
- 小屏上走法记录可滚动

- [ ] **Step 1: 修改 `BoardCanvas.tsx`** — CELL_SIZE/PADDING 改为可配置 prop，内部所有尺寸按比例缩放
- [ ] **Step 2: 修改 `GameLayout.tsx`** — 添加窗口尺寸监听 + 动态计算 cellSize + 传入 BoardCanvas
- [ ] **Step 3: 修改 `index.css`** — 移动端媒体查询 + Canvas 触摸优化
- [ ] **Step 4: 设备模拟测试** — Chrome DevTools 模拟 iPhone/Android/iPad
- [ ] **Step 5: Commit** — `git add ... && git commit -m "feat: 移动端响应式布局适配"`

---

### Task 9: 性能优化

**Files:**
- Modify: `packages/client/src/components/board/BoardCanvas.tsx` (React.memo + useMemo)
- Modify: `packages/client/src/components/board/PieceLayer.tsx` (React.memo + Konva 缓存)
- Modify: `packages/client/src/components/board/BoardBackground.tsx` (React.memo)
- Modify: `packages/client/src/components/panel/MoveHistory.tsx` (React.memo + 虚拟滚动或列表截断)

**Interfaces:**

无类型变更。纯内部优化。

**Implementation Notes:** (Tier-Glue — 标准 React/Konva 优化模式)

- **React.memo 包裹纯展示组件**：
  - `BoardBackground` — 只在 `cellSize` 变化时重渲染（历史遗留 `RIVER_GAP` 也从 BoardCanvas 统一传入以避免硬编码两处）
  - `PieceLayer` — 只用 `board`、`selectedPiece`、`lastMove`、`cellSize` 的变化触发重渲染
  - `MoveHistory` — 只在 `moves` 引用变化时重渲染
  - `EvalBar` — 只在 `score` 变化时重渲染

- **useMemo 优化**：
  - `BoardCanvas`：`legalMoveIndicators` 数组用 `useMemo` 缓存（依赖 `legalMoves`、`board`、`cellSize`、`PADDING`）
  - `PieceLayer`：`pieces` 和 `markers` 数组分别用 `useMemo` 缓存

- **Konva 图层优化**：
  - LegalMoveIndicators Layer：设置 `imageSmoothingEnabled={false}`（小圆点不需要抗锯齿）
  - BoardBackground Layer：设置 `hitGraphEnabled={false}`（底板不需要点击检测，全部由 BoardCanvas 的 onClick 处理）
  - 但注意：目前 `BoardBackground` 内部的 `Group` 默认可交互。在 `BoardBackground` 返回的最外层 `Group` 上加 `listening={false}`

- **MoveHistory 优化**：
  - 走法记录列表较长时（>30 步），非最新条目用简单的 `React.memo` 包裹 `<li>` 避免全量重渲染
  - 使用 `key={record.moveNumber + record.move.piece}` 确保稳定的 React key
  - 不需要虚拟滚动（一局棋最多 ~120 步，DOM 节点量在可接受范围）

- **避免 store selector 过度订阅**：
  - 当前所有组件直接 `useGameStore(s => s.field)` — 这是正确的细粒度订阅模式，无需改动
  - 检查是否有组件一次性解构整个 store（会导致任何字段变化都触发重渲染）— 当前 SidePanel 和 GameLayout 已使用 selector 模式，OK

**Test Scenarios:**

- 快速连续走子 10 步 → 无 UI 卡顿
- 打开 Chrome Performance 面板 → 走子时帧率稳定在 55+ FPS
- React DevTools Profiler → 确认走子时只有 BoardCanvas + PieceLayer 重渲染，其他组件不重渲染
- 走法记录超过 50 步 → 滚动流畅

- [ ] **Step 1: React.memo 包裹** — `BoardBackground`、`PieceLayer`、`MoveHistory`、`EvalBar`
- [ ] **Step 2: useMemo 缓存** — `legalMoveIndicators`、`pieces`、`markers` 数组
- [ ] **Step 3: Konva 图层优化** — 禁用底板 hitGraph、关闭指示器平滑
- [ ] **Step 4: 性能测量** — Chrome DevTools Performance 录制，对比优化前后
- [ ] **Step 5: Commit** — `git add ... && git commit -m "perf: React.memo + useMemo + Konva 图层优化"`

---

## 自检 Review

### 1. 规格覆盖

| 设计文档 Phase 4 任务 | 对应计划任务 | 状态 |
|---|---|---|
| 木纹质感优化 | Task 2 — 棋盘木纹 + 边框 | ✅ |
| 棋子质感 | Task 3 — 3D 光泽 + hover | ✅ |
| 音效集成 | Task 1 — Howler.js + useChessSound | ✅ |
| 游戏结束弹窗 | Task 7 — Framer Motion 动画 | ✅ |
| 悔棋 | 已在 Phase 2 完成 | ✅ 已实现 |
| 求和/认输 | Task 4+5+6 — 求和协议 + API + 按钮 | ✅ |
| 导出棋谱 | Task 6 — ExportButton | ✅ |
| 移动端适配 | Task 8 — 响应式布局 | ✅ |
| 性能优化 | Task 9 — React.memo + Konva 优化 | ✅ |

### 2. 占位符扫描

无 TBD/TODO/fill in details 等占位符。

### 3. 接口一致性

- `DrawOfferRequest` / `DrawOfferResponse` 在 Task 4 定义，Task 5 (API) 和 Task 6 (前端) 使用 — 一致
- `BoardCanvasProps` 在 Task 8 扩展 `cellSize?` / `padding?` — 与 Task 2,3 兼容
- `ActionButtonsProps` 在 Task 6 扩展 `canAct` — 与 GameLayout (Task 6) 传递一致
- `soundEvent` 状态在 Task 1 (store) 定义，Task 1 (GameLayout) 消费 — 一致

### 4. 代码膨胀检查

- Tier-Contract：Task 4 的类型定义是真正的共享契约（前后端都引用），正确
- Tier-Algorithm：Task 1 音效合成、Task 5 求和判定 — 用伪代码+参数描述，无完整函数体
- Tier-Glue：Task 8 移动端 CSS、Task 9 React.memo 包裹 — 用自然语言描述模式

---

## 执行交接

**计划已保存至 `docs/superpowers/plans/2026-06-22-phase-4-experience-polish.md`。两种执行选项：**

**1. Subagent-Driven（推荐）** — 每 task 一个独立子 Agent，task 间审查，快速迭代

**2. Inline Execution** — 在当前 session 内使用 executing-plans 逐 task 执行，批量提交

**选择哪种方式？**
