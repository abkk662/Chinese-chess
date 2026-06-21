# 阶段 1：棋盘 + 规则引擎 — 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 棋盘 Canvas 渲染完整 + 本地双人对弈可玩 + xiangqi.js 规则校验全部生效，两人可在同一浏览器中完整对弈一局。

**Architecture:** 前端用 Konva.js (react-konva) 渲染棋盘和棋子，Zustand 管理游戏状态，xiangqi.js 做客户端规则校验（阶段 2 时引擎迁移至后端）。组件树分为棋盘渲染层（BoardCanvas → BoardBackground + PieceLayer）和 UI 面板层（InfoBar + SidePanel → MoveHistory + ActionButtons），通过 GameLayout 组合。

**Tech Stack:** React 18 + Konva.js (react-konva) + Zustand + xiangqi.js + TypeScript 5 + Tailwind CSS + Framer Motion

**Data Flow:** 用户点击棋盘 → BoardCanvas 回调 `onSquareClick(pos)` → GameStore.selectPiece / makeMove → 调用 rule-engine 校验合法性 + 获取合法落子点 + 检测将军/绝杀/困毙 → 更新 board / currentPlayer / gameStatus → React 重渲染 → BoardCanvas 反映新棋盘状态 → MoveHistory 追加走法记录。

---

## 文件结构总览

```
chess/
├── packages/
│   ├── shared/src/
│   │   ├── types.ts              # [修改] 新增 MoveRecord, Board 类型
│   │   ├── constants.ts          # [不改] 阶段 0 已就绪
│   │   └── validation.ts         # [修改] 新增 MoveRecordSchema
│   │
│   ├── client/
│   │   ├── package.json          # [修改] 新增 konva, react-konva, zustand, xiangqi.js
│   │   └── src/
│   │       ├── engine/           # [新建目录]
│   │       │   └── rule-engine.ts       # xiangqi.js 封装层
│   │       ├── stores/
│   │       │   └── game-store.ts         # Zustand 游戏状态管理
│   │       ├── components/
│   │       │   ├── board/
│   │       │   │   ├── BoardCanvas.tsx    # Konva Stage 编排 + 交互
│   │       │   │   ├── BoardBackground.tsx # 木纹底板 + 网格线 + 楚河汉界 + 九宫格
│   │       │   │   └── PieceLayer.tsx     # 棋子渲染层
│   │       │   ├── panel/
│   │       │   │   ├── SidePanel.tsx      # 右侧面板容器
│   │       │   │   ├── MoveHistory.tsx    # 走法记录列表
│   │       │   │   └── ActionButtons.tsx  # 新局 / 悔棋按钮
│   │       │   ├── GameLayout.tsx         # 整体布局容器
│   │       │   ├── InfoBar.tsx            # 顶部状态栏
│   │       │   └── GameOverDialog.tsx     # 对局结束弹窗
│   │       ├── App.tsx           # [修改] 替换占位组件
│   │       └── index.css         # [修改] 补充 Konva 相关样式
│   │
│   └── server/                   # 阶段 1 不改动（阶段 2 才扩展）
│       └── ...
```

---

## 任务依赖图

```
Task 1: 安装阶段 1 依赖                ← 无依赖
Task 2: 补充 shared 类型               ← 无依赖
Task 3: 规则引擎封装                    ← 依赖 Task 1, Task 2
Task 4: Zustand 游戏状态管理            ← 依赖 Task 2, Task 3
Task 5: 棋盘渲染（背景 + 棋子）         ← 依赖 Task 1, Task 2
Task 6: 棋盘交互（选棋 + 走子）         ← 依赖 Task 4, Task 5
Task 7: 走子动画 + 游戏状态检测          ← 依赖 Task 6
Task 8: UI 面板组件                     ← 依赖 Task 4
Task 9: 整体布局 + App 集成             ← 依赖 Task 6, Task 7, Task 8
```

- Task 4 和 Task 5 可并行执行（Task 5 只依赖类型，不依赖 store）
- Task 8 可与 Task 5/Task 6 并行执行（只依赖 Task 4 的 store 接口）

---

### Task 1: 安装阶段 1 客户端依赖

**Files:**
- Modify: `packages/client/package.json`

**Interfaces:** 无（包管理层面，无公开 API）

**Implementation Notes:**

在 `packages/client/package.json` 的 `dependencies` 中新增四个依赖：
- `konva`: Canvas 渲染库（react-konva 的底层依赖）
- `react-konva`: Konva 的 React 绑定，提供 `<Stage>`, `<Layer>`, `<Circle>`, `<Text>` 等声明式组件
- `zustand`: 轻量状态管理，用于 GameStore
- `xiangqi.js`: 中国象棋规则引擎，提供走法校验、合法走法生成、将军检测等功能

`devDependencies` 中新增 `@types/konva`（如果需要类型提示，但 react-konva 已自带类型）。实际上 react-konva 和 zustand 都自带 TypeScript 类型定义，konva 也自带，不需要额外 `@types/*`。

执行 `pnpm install` 安装全部依赖，确认 `pnpm --filter @chess/client typecheck` 仍通过。

**Test Scenarios:**

- `pnpm install` 完成后 `node_modules/konva`, `node_modules/react-konva`, `node_modules/zustand`, `node_modules/xiangqi.js` 存在
- `pnpm --filter @chess/client typecheck` 编译无误
- 在 client 源码中 `import { Stage, Layer } from 'react-konva'` 类型推断正确
- 在 client 源码中 `import { create } from 'zustand'` 类型推断正确

- [ ] **Step 1: 编辑 `packages/client/package.json`** — 在 dependencies 中添加 `"konva": "^9.3.0"`, `"react-konva": "^18.2.0"`, `"zustand": "^4.5.0"`, `"xiangqi.js": "^1.2.0"`
- [ ] **Step 2: 运行 `pnpm install`** — 确认四个新包安装成功
- [ ] **Step 3: 运行 `pnpm --filter @chess/client typecheck`** — 确认编译通过
- [ ] **Step 4: Commit** (`git add -A && git commit -m "chore: 安装阶段 1 依赖（konva, react-konva, zustand, xiangqi.js）"`)

---

### Task 2: 补充 shared 类型定义

**Files:**
- Modify: `packages/shared/src/types.ts`
- Modify: `packages/shared/src/validation.ts`

**Interfaces (Tier-Contract — 直接 copy-paste):**

```typescript
// packages/shared/src/types.ts — 新增类型（追加到文件末尾）

/** 棋盘矩阵类型别名 */
export type Board = (Piece | null)[][];

/** 走法记录 — 用于棋谱展示和悔棋 */
export interface MoveRecord {
  moveNumber: number;       // 回合数，从 1 开始
  move: Move;               // 走法内容
  fen: string;              // 走子后 FEN 串
  isCheck: boolean;         // 这步是否将军
}

/** 棋盘点击回调的位置信息 */
export interface BoardPosition {
  row: number;
  col: number;
}
```

```typescript
// packages/shared/src/validation.ts — 新增 schema（追加到文件末尾）

export const BoardPositionSchema = z.object({
  row: z.number().int().min(0).max(9),
  col: z.number().int().min(0).max(8),
});

export const MoveRecordSchema = z.object({
  moveNumber: z.number().int().positive(),
  move: MoveSchema,
  fen: z.string().min(1),
  isCheck: z.boolean(),
});
```

注意 `BoardPosition` 与现有的 `Position` 语义相同 — 可以不复用 `Position`，因为 `Position` 在 `Move` 中表示走法起止点，而 `BoardPosition` 用于棋盘点击回调，语义独立。实际上统一用 `Position` 即可，不需要新增 `BoardPosition`。如果 store 和回调已经使用 `Position`，则不新增该类型。

**Implementation Notes:**

- `Board` 类型别名只是 `(Piece | null)[][]` 的语义化写法，广泛用于 store、引擎、组件之间的传递，提升可读性
- `MoveRecord` 增加 `fen` 字段（阶段 0 的 `Move` 没有 FEN），因为悔棋需要还原完整局面
- `isCheck` 字段用于走法记录面板中标记将军步（显示 "+" 号）
- 新增类型通过 `packages/shared/src/index.ts` 的 `export * from './types'` 自动导出，client 可直接 `import { MoveRecord, Board } from '@chess/shared'`
- `MoveRecordSchema` 的 `fen` 不校验格式（FEN 格式复杂），仅校验非空字符串

**Test Scenarios:**

- `pnpm --filter @chess/shared typecheck` 编译通过
- 在 client 中 `import { Board, MoveRecord } from '@chess/shared'` 类型推断正确
- `MoveRecordSchema.parse({ moveNumber: 1, move: { from: {row:0,col:0}, to: {row:1,col:0}, piece: 'pawn' }, fen: '...', isCheck: false })` 成功
- `MoveRecordSchema.parse({ moveNumber: 0, ... })` 抛出 ZodError（moveNumber 必须 > 0）

- [ ] **Step 1: 编辑 `packages/shared/src/types.ts`** — 在文件末尾追加 `Board`, `MoveRecord` 类型定义
- [ ] **Step 2: 编辑 `packages/shared/src/validation.ts`** — 在文件末尾追加 `MoveRecordSchema`
- [ ] **Step 3: 运行 `pnpm --filter @chess/shared typecheck`** — 确认编译通过
- [ ] **Step 4: Commit** (`git add -A && git commit -m "feat: 补充 shared 类型（Board, MoveRecord）"`)

---

### Task 3: 规则引擎封装

**Files:**
- Create: `packages/client/src/engine/rule-engine.ts`

**Interfaces (Tier-Contract — 函数签名和返回类型精确无误):**

```typescript
import type { Board, Piece, PieceColor, Position, GameStatus } from '@chess/shared';

/**
 * 获取指定位置棋子的所有合法走法
 * @returns 合法目标位置数组，无合法走法则返回 []
 */
export function getLegalMoves(board: Board, pos: Position): Position[];

/**
 * 判断某走法是否合法
 */
export function isMoveLegal(board: Board, from: Position, to: Position): boolean;

/**
 * 执行走法，返回新棋盘和被吃棋子
 * 调用方保证走法合法
 */
export function makeMove(
  board: Board,
  from: Position,
  to: Position
): { newBoard: Board; captured: Piece | null };

/**
 * 判断某方是否被将军
 */
export function isCheck(board: Board, color: PieceColor): boolean;

/**
 * 判断某方是否被绝杀（无合法走法且被将军）
 */
export function isCheckmate(board: Board, color: PieceColor): boolean;

/**
 * 判断某方是否困毙（无合法走法但未被将军）
 */
export function isStalemate(board: Board, color: PieceColor): boolean;

/**
 * 获取当前局面的游戏状态
 * @param currentPlayer 即将走子的一方（非上一手方）
 */
export function getGameStatus(board: Board, currentPlayer: PieceColor): GameStatus;

/**
 * 将内部 Board 矩阵转换为 FEN 字符串
 * 内部函数，用于和 xiangqi.js 交互
 */
function boardToFen(board: Board): string;

/**
 * 将 FEN 字符串转换为 Board 矩阵
 * 内部函数，用于从 xiangqi.js 读回棋盘
 */
function fenToBoard(fen: string): Board;

/**
 * 将内部 Position 坐标转换为 xiangqi.js 的 UCCI 坐标字符串
 * 内部工具：{row: 0, col: 0} → "a0"（或库要求的格式）
 */
function posToUcci(pos: Position): string;
```

**Implementation Notes:**

核心思路：xiangqi.js 内部用 FEN 串表示局面，本模块在 Board[][] 和 FEN 之间转换，调用 xiangqi.js API 后转回我们的类型。

- `boardToFen`：遍历 `board[row][col]`（row 0=黑底→row 9=红底），用 `PIECE_FEN_CHARS` 映射。空位计连续数量，行间用 `/` 分隔。参考 `INITIAL_FEN` 格式。
  - 示例：`INITIAL_BOARD` → `"rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR"`
- `fenToBoard`：逆过程，解析 FEN 行 → 生成 `Piece[][]`。
- `getLegalMoves`：调用 `boardToFen` → 设置 xiangqi.js 局面 → 查询该位置合法走法 → 转换 UCCI 坐标回 Position[]。
  - 边界：空位返回 `[]`，对方棋子返回 `[]`
- `isMoveLegal`：检查 `to` 是否在 `getLegalMoves(board, from)` 的结果中
- `makeMove`：深拷贝 `board`（`board.map(row => [...row])`），移动棋子，清空原位，返回 `{ newBoard, captured }`
  - 注意：调用方保证走法合法，本函数不做规则校验
- `isCheck`：调用 xiangqi.js 的 inCheck 检测。先 `boardToFen`，设置局面，调用库的 `isCheck()` 或等价方法
- `isCheckmate` / `isStalemate`：对当前方调用 `getLegalMoves` 遍历所有棋子 — 如果全部棋子都无合法走法，则判断是否被将军以区分 checkmate 和 stalemate
- `getGameStatus`：综合调用上述函数，返回对应的 `GameStatus`
- xiangqi.js 的 API 形式（需在实际编码时确认）：通常提供 `new Xiangqi(fen)` 构造，含 `.moves()` / `.move()` 等方法。本封装层隔离所有直接调用，后续阶段迁移引擎到后端时只需改这一个文件

**Test Scenarios:**

- 初始局面红方先行：红车在 (9,0) 的合法走法为空（被马挡住），红炮在 (7,1) 的合法走法包含 (7,0) 等
- 马在 (9,1) 的合法走法应包含 (7,0) 和 (7,2)，不包含 (8,3)（被象挡住马腿）
- 象在 (9,2) 不能过河，合法走法不含任何 row < 5 的位置
- 士在 (9,3) 只能在九宫格内斜走一步
- 将在 (9,4) 只能在九宫格内直走一步
- `makeMove` 修改后原 board 不变（深拷贝验证）
- 走后炮: (7,7) 移到 (7,4) 后 → 立即产生将军 → `isCheck(board, 'black')` 返回 true
- 双炮将绝杀局面：构造局面使黑方无子可动且被将军 → `isCheckmate(board, 'black')` 返回 true → `getGameStatus(board, 'black')` 返回 `'red_win'`

- [ ] **Step 1: 创建 `packages/client/src/engine/` 目录**
- [ ] **Step 2: 写入 `rule-engine.ts`** — 实现全部导出函数，用 xiangqi.js 作为底层
- [ ] **Step 3: 在 client 中编写临时验证脚本** — 启动 dev server，在浏览器 console 中手动调用 `getLegalMoves(INITIAL_BOARD, {row:9,col:1})` 等，验证返回结果合理
- [ ] **Step 4: 运行 `pnpm --filter @chess/client typecheck`** — 确认编译通过
- [ ] **Step 5: Commit** (`git add -A && git commit -m "feat: 实现 xiangqi.js 规则引擎封装层"`)

---

### Task 4: Zustand 游戏状态管理

**Files:**
- Create: `packages/client/src/stores/game-store.ts`

**Interfaces (Tier-Contract — Store 类型是前端核心契约):**

```typescript
import { create } from 'zustand';
import type { Board, PieceColor, Position, GameStatus, MoveRecord } from '@chess/shared';

interface GameState {
  // === 状态 ===
  board: Board;
  currentPlayer: PieceColor;
  gameStatus: GameStatus;
  moveHistory: MoveRecord[];
  selectedPiece: Position | null;
  legalMoves: Position[];
  lastMove: { from: Position; to: Position } | null;

  // === 操作 ===
  /** 点击棋盘格子：选中棋子 / 执行走法 / 取消选中 */
  handleSquareClick: (pos: Position) => void;
  /** 开始新对局 */
  newGame: () => void;
  /** 悔棋（撤销双方各一步，即撤回一个回合） */
  undoMove: () => void;
}

export const useGameStore = create<GameState>()((set, get) => ({
  // ... 实现
}));
```

**Implementation Notes (Tier-Algorithm — 核心交互逻辑用文字 + 伪代码描述):**

`handleSquareClick(pos)` 的状态机逻辑：
```
1. clickedPiece = board[pos.row][pos.col]
2. IF selectedPiece == null:
     IF clickedPiece != null AND clickedPiece.color == currentPlayer:
       selectedPiece = pos
       legalMoves = getLegalMoves(board, pos)
     ELSE:
       忽略点击（空格或对方棋子）
3. ELSE (已选中棋子):
     IF pos 在 legalMoves 中:
       执行走法:
         { newBoard, captured } = makeMove(board, selectedPiece, pos)
         nextPlayer = currentPlayer == 'red' ? 'black' : 'red'
         newStatus = getGameStatus(newBoard, nextPlayer)
         moveRecord = { moveNumber, move: {from, to, piece, captured}, fen, isCheck }
         更新 board, currentPlayer, gameStatus, moveHistory, lastMove
         清除 selectedPiece, legalMoves
     ELSE IF clickedPiece != null AND clickedPiece.color == currentPlayer:
       重新选择：selectedPiece = pos, legalMoves = getLegalMoves(board, pos)
     ELSE:
       取消选中：selectedPiece = null, legalMoves = []
```

- `moveNumber` 计算：`Math.floor(moveHistory.length / 2) + 1`（红黑各走一步为同一回合）
- `newGame`：重置 board 为 `INITIAL_BOARD`，currentPlayer 为 `'red'`，清空 history/selected/legalMoves/lastMove，gameStatus 为 `'playing'`
- `undoMove`：从 moveHistory 弹出最后 2 条（红方 + 黑方各一步），用倒数第 3 条记录的棋盘重建状态。如果 history < 2 条，则回退到 `INITIAL_BOARD`。弹出后重新计算 gameStatus
  - 注意：悔棋后不清除 selectedPiece（用户可能已选中棋子），直接清除更安全
- Store 不负责棋盘翻转（`flipped` 状态）— 翻转是纯视觉概念，由 BoardCanvas 组件的 props 控制

**Test Scenarios:**

- 新对局 `currentPlayer === 'red'`，`board` 深等于 `INITIAL_BOARD`
- 点击红兵 (9,0) → selectedPiece 为 (9,0)，legalMoves 非空
- 再点击空格 → 取消选中
- 点击红兵 + 点击合法落点 → board 更新，currentPlayer 变为 'black'，moveHistory 长度 +1
- 连续走两步后 undoMove → moveHistory 清空，board 恢复 INITIAL_BOARD（history < 2 时回退到初始）
- 黑方被将军时 currentPlayer 为 'black'，gameStatus 为 'black_check'

- [ ] **Step 1: 创建 `packages/client/src/stores/` 目录**
- [ ] **Step 2: 写入 `game-store.ts`** — 实现 GameState 接口和全部操作
- [ ] **Step 3: 运行 `pnpm --filter @chess/client typecheck`** — 确认编译通过
- [ ] **Step 4: Commit** (`git add -A && git commit -m "feat: 实现 Zustand 游戏状态管理"`)

---

### Task 5: 棋盘渲染（背景 + 棋子）

**Files:**
- Create: `packages/client/src/components/board/BoardBackground.tsx`
- Create: `packages/client/src/components/board/PieceLayer.tsx`

**Interfaces (Tier-Contract — 组件 Props):**

```typescript
// BoardBackground.tsx
interface BoardBackgroundProps {
  /** 棋盘起始 X（含 padding） */
  x: number;
  /** 棋盘起始 Y */
  y: number;
  /** 单格大小（像素） */
  cellSize: number;
}

// PieceLayer.tsx
interface PieceLayerProps {
  /** 棋盘矩阵 */
  board: Board;
  /** 棋盘起始偏移 */
  offsetX: number;
  offsetY: number;
  /** 单格大小 */
  cellSize: number;
  /** 棋子半径 */
  pieceRadius: number;
  /** 当前选中的棋子位置（高亮渲染） */
  selectedPiece: Position | null;
  /** 上一步走法（标记起止点） */
  lastMove: { from: Position; to: Position } | null;
}
```

**Implementation Notes (Tier-Algorithm — 渲染细节):**

`BoardBackground` 渲染：
1. **底板**：填充矩形，颜色 `#DEB887`（暖木色），可加微弱的水平渐变模拟木纹
2. **网格线**：9 条竖线（col 0-8）× 10 条横线（row 0-9）。竖线在河界处不连续（row 4-5 之间断开）。用 `<Line>` 绘制，颜色 `#5D4037`，宽度 1.5px
3. **楚河汉界**：row 4 和 row 5 之间留白（约 1 个 cellSize 的间距），左侧 cols 1.5-3 区域用 `<Text>` 写 "楚  河"，右侧 cols 5-6.5 区域写 "汉  界"，字体楷体/Serif，颜色 `#5D4037`
4. **九宫格斜线**：两个 palace 区域绘制 X 形对角线。黑方：(row 0-2, col 3-5)，红方：(row 7-9, col 3-5)。每个九宫格画两条对角线
5. **坐标标注**（可选）：棋盘四边标注列号 1-9 和行标识，阶段 1 可跳过，阶段 4 补充

`PieceLayer` 渲染：
1. 遍历 `board`，对每个非 null 格子渲染一个棋子 Group：
   - 计算圆心：`cx = offsetX + col * cellSize`, `cy = offsetY + row * cellSize`
   - 底阴影圆：`<Circle>` 同半径，偏移 2-3px，fill `rgba(0,0,0,0.3)`
   - 主体圆：`<Circle>` radius=`pieceRadius`（约 cellSize*0.43），带径向渐变
     - 红方：`fillRadialGradient` 中心 `#FFF8E1` → 边缘 `#D7B56E`
     - 黑方：`fillRadialGradient` 中心 `#FFF8E1` → 边缘 `#8D6E63`
   - 边框：`<Circle>` stroke `#5D4037`, strokeWidth 1.5
   - 文字：`<Text>` 居中显示 `PIECE_NAMES[color][type]`，字号约 `cellSize*0.55`，红色棋子用 `#C62828`，黑色棋子用 `#1A1A1A`，字体用楷体/Serif
2. **选中高亮**：如果 `selectedPiece` 不为 null，该棋子外层加一个金色发光圆环（stroke `#FFD700`, strokeWidth 3, 略大于棋子半径）
3. **上一步标记**：`lastMove.from` 和 `lastMove.to` 位置绘制半透明小方块或圆角矩形，颜色 `rgba(255, 215, 0, 0.4)`
4. 棋盘 grid 坐标系：(row, col)。row 0=黑底线（视觉顶部），row 9=红底线（视觉底部）。渲染时 row 大的在下方，无需额外翻转

**Test Scenarios:**

- 页面显示完整棋盘：9×10 网格，颜色正确
- 楚河汉界文字居中显示在河界区域
- 两个九宫格各有 X 形斜线
- 32 颗棋子全部渲染，位置正确，红黑颜色可区分
- 初始局面：row 0 为黑方底线棋子（将士象马车炮），row 9 为红方底线棋子（帅仕相馬車炮）
- selectedPiece 高亮生效：传入一个位置后该棋子周围出现金色光环
- lastMove 标记生效：传入起止位置后两个格子有淡金色方块

- [ ] **Step 1: 创建 `packages/client/src/components/board/` 目录**
- [ ] **Step 2: 写入 `BoardBackground.tsx`** — 实现底板、网格线、楚河汉界、九宫格斜线
- [ ] **Step 3: 写入 `PieceLayer.tsx`** — 实现棋子渲染、选中高亮、上一步标记
- [ ] **Step 4: 在 App.tsx 中临时渲染静态棋盘** — 用 `useState(INITIAL_BOARD)` 传入 PieceLayer，验证渲染效果
- [ ] **Step 5: 运行 `pnpm --filter @chess/client typecheck`** — 确认编译通过
- [ ] **Step 6: Commit** (`git add -A && git commit -m "feat: 实现棋盘背景和棋子渲染组件"`)

---

### Task 6: 棋盘交互（选棋 + 合法走法 + 走子）

**Files:**
- Create: `packages/client/src/components/board/BoardCanvas.tsx`
- Modify: `packages/client/src/components/board/BoardBackground.tsx` — 可能需要微调（见 Implementation Notes）

**Interfaces (Tier-Contract):**

```typescript
// BoardCanvas.tsx
interface BoardCanvasProps {
  /** 棋盘矩阵 */
  board: Board;
  /** 当前选中棋子 */
  selectedPiece: Position | null;
  /** 当前选中棋子的合法走法 */
  legalMoves: Position[];
  /** 上一步走法 */
  lastMove: { from: Position; to: Position } | null;
  /** 是否翻转棋盘（执黑时从黑方视角看） */
  flipped: boolean;
  /** 格子点击回调 */
  onSquareClick: (pos: Position) => void;
}
```

**Implementation Notes (Tier-Algorithm):**

`BoardCanvas` 是顶层编排组件，组合 Stage + BoardBackground + PieceLayer + 交互层：

1. **Stage 尺寸**：`width = padding*2 + 8*cellSize`, `height = padding*2 + 9*cellSize + riverGap`
   - padding = 40px, cellSize = 60px, riverGap = 20px（河界额外间距）
   - 即 width = 560px, height = 620px

2. **图层结构**（从下到上）：
   - Layer 1: `BoardBackground`（底板 + 网格线 + 文字 + 九宫格）
   - Layer 2: 合法走法指示点 — 遍历 `legalMoves`，每个位置画一个半透明圆点（radius ~8px, fill `rgba(76,175,80,0.5)`）或空心圆环
   - Layer 3: `PieceLayer`（棋子 + 选中高亮 + 上一步标记）

3. **点击处理** — 在 Stage 上注册 `onMouseDown` / `onClick` 事件：
   ```
   获取点击的 stageX, stageY
   转换为棋盘坐标:
     col = Math.round((stageX - padding) / cellSize)   // 0-8
     row = Math.round((stageY - padding) / cellSize)   // 0-9
   如果 flipped: col = 8 - col, row = 9 - row
   如果 row, col 在有效范围 [0,9]×[0,8]:
     调用 onSquareClick({row, col})
   ```
   - 使用 `Math.round` 而非 `Math.floor`，因为用户可能点偏，应吸附到最近的交叉点
   - 如果点击偏离交叉点超过 `cellSize*0.4`，忽略（防止误触）

4. **合法走法渲染**：
   - 如果目标位置有对方棋子（吃子）：画较大的红色虚线圆环（radius ~pieceRadius, stroke `#F44336`）
   - 如果目标位置为空（移动）：画实心小圆点（radius ~8px, fill `rgba(76,175,80,0.6)`）

5. **Konva 事件注意**：click/tap 事件在 Konva 中可直接监听 Stage。如需区分 click 和 drag，用 `mousedown` + `mouseup` 判断距离

**Test Scenarios:**

- 点击红兵 (9,0) → `onSquareClick` 被调用，参数为 `{row: 9, col: 0}`
- 点击棋盘外区域 → 不触发 `onSquareClick`（坐标超出范围）
- 翻转模式 (`flipped=true`) 点击视觉左上角 → 应映射为棋盘坐标 (0, 8)
- 合法走法点正确渲染：绿色圆点出现在目标位置，吃子位置显示红圈
- 选中的棋子有金色高亮环
- stage 尺寸足够显示完整棋盘，无裁剪

- [ ] **Step 1: 写入 `BoardCanvas.tsx`** — 实现 Stage 编排、图层结构、点击坐标转换、合法走法渲染
- [ ] **Step 2: 在 App.tsx 中临时挂载** — 用本地 state 模拟 store 数据，传入 BoardCanvas，验证点击坐标映射和合法走法显示
- [ ] **Step 3: 接入 Zustand store** — 替换本地 state 为 `useGameStore`，验证选棋→走子完整流程
- [ ] **Step 4: 运行 `pnpm --filter @chess/client typecheck`** — 确认编译通过
- [ ] **Step 5: Commit** (`git add -A && git commit -m "feat: 实现棋盘点击交互和合法走法显示"`)

---

### Task 7: 走子动画 + 游戏状态检测

**Files:**
- Modify: `packages/client/src/components/board/BoardCanvas.tsx`
- Modify: `packages/client/src/components/board/PieceLayer.tsx`
- Modify: `packages/client/src/stores/game-store.ts`

**Interfaces:** 无新增公开接口 — 动画是 BoardCanvas/PieceLayer 内部实现细节，游戏状态检测在 store 的 `handleSquareClick` 中调用

**Implementation Notes (Tier-Algorithm):**

**走子动画（PieceLayer + BoardCanvas 协作）：**

动画策略：在 `handleSquareClick` 执行走法后，PieceLayer 检测到棋子位置变化，使用 Konva.Tween 驱动动画。

具体方案 — 使用 Konva `to()` 方法：
1. PieceLayer 中用 `useRef` 保存上一帧的 `board` 引用
2. 当新的 `board` 到来时，diff 新旧棋盘找出：
   - 哪个棋子移动了（from 变 null, to 变 piece）
   - 哪个棋子被吃了（to 位置原本有对方棋子，现在没了）
3. 对移动的棋子：
   - 将其 Konva Group 的初始位置设到 from 坐标
   - 调用 `group.to({ x: toX, y: toY, duration: 0.2, easing: Konva.Easings.EaseInOut })`
4. 对被吃的棋子：
   - 将其 Konva Group 做 fade out：`group.to({ opacity: 0, duration: 0.15, onFinish: () => group.destroy() })`
5. 动画期间锁定 `handleSquareClick`（store 中加 `isAnimating` 标志），防止连续点击

简化方案（阶段 1 推荐）：
- 使用 react-spring 或 CSS transition 的替代：Konva 直接设置新位置，用 `transition` 属性
- 或者：放弃逐帧动画，改为即时切换棋子位置（瞬时更新）。阶段 4 再补完动画
- **推荐折中**：使用 `Konva.Tween` 只在移动棋子上做 200ms 的线性移动。捕获动画简单 skip。

**游戏状态检测（game-store.ts 增强）：**

在 `handleSquareClick` 的走法执行后：
1. 走子完成 → 调用 `getGameStatus(newBoard, nextPlayer)`
2. 返回值映射：
   - `'red_check'` / `'black_check'`：非终止状态，游戏继续。InfoBar 显示"将军！"
   - `'red_win'` → 红方胜利（黑方被将杀/困毙）。gameStatus 设为 `'red_win'`，触发 GameOverDialog
   - `'black_win'` → 黑方胜利
   - `'draw'` → 和棋（困毙按中国规则算对方胜，不算和棋；和棋场景阶段 1 不出现）
3. `isCheck` 信息写入 MoveRecord，供 MoveHistory 显示 "+" 标记
4. `gameStatus` 变为 `'*_win'` 时，后续点击不再响应（store 中 `handleSquareClick` 第一行检查 `gameStatus` 非 `'playing'` 或 `'*_check'` 时 early return）

**Test Scenarios:**

- 走子后棋子位置即时更新（无动画卡顿）
- 如果实现了动画：棋子平滑滑动 200ms，吃子时被吃棋子淡出
- 将军局面：gameStatus 变为 `'red_check'` 或 `'black_check'`
- 绝杀局面：gameStatus 变为 `'*_win'`，之后点击棋盘无响应
- 困毙场景：一方无子可动且被将军 → checkmate；一方无子可动且未被将军 → 按中国规则对方胜（不是 stalemate 和棋）

- [ ] **Step 1: 在 `game-store.ts` 中集成游戏状态检测** — `handleSquareClick` 调用 `getGameStatus`，更新 `gameStatus`，终止状态阻止继续走棋
- [ ] **Step 2: 在 `game-store.ts` 中添加 `isAnimating` 标志** — 防止动画期间点击；如果跳过动画则此标志始终为 false
- [ ] **Step 3: （可选）在 PieceLayer 中实现走子动画** — 使用 Konva.Tween 做棋子平滑移动
- [ ] **Step 4: 手动测试完整对弈流程** — 从新局到将军到绝杀，验证状态转换正确
- [ ] **Step 5: Commit** (`git add -A && git commit -m "feat: 实现走子动画和游戏状态检测"`)

---

### Task 8: UI 面板组件

**Files:**
- Create: `packages/client/src/components/panel/SidePanel.tsx`
- Create: `packages/client/src/components/panel/MoveHistory.tsx`
- Create: `packages/client/src/components/panel/ActionButtons.tsx`
- Create: `packages/client/src/components/InfoBar.tsx`
- Create: `packages/client/src/components/GameOverDialog.tsx`

**Interfaces (Tier-Contract):**

```typescript
// InfoBar.tsx
interface InfoBarProps {
  currentPlayer: PieceColor;
  gameStatus: GameStatus;
}

// MoveHistory.tsx
interface MoveHistoryProps {
  moves: MoveRecord[];
}

// ActionButtons.tsx
interface ActionButtonsProps {
  onNewGame: () => void;
  onUndo: () => void;
  canUndo: boolean;
}

// GameOverDialog.tsx
interface GameOverDialogProps {
  gameStatus: GameStatus;   // 仅 'red_win' | 'black_win' | 'draw' 时显示
  onNewGame: () => void;
  isOpen: boolean;
}
```

**Implementation Notes (Tier-Glue — 各组件职责和布局):**

**InfoBar：**
- 固定在棋盘上方，显示当前轮到哪方走棋 + 局面状态
- 样式：水平 flex 容器，背景半透明琥珀色（`bg-amber-100/80`），圆角，内边距
- 红方回合：圆形指示器 `●` 颜色 `#C62828` + "红方走棋"
- 黑方回合：圆形指示器 `●` 颜色 `#1A1A1A` + "黑方走棋"
- 将军状态时文字替换为 "将军！红方被将" 或 "将军！黑方被将"，颜色 `#D32F2F`
- 游戏结束时不显示回合信息，显示 "对局结束"

**MoveHistory：**
- 可滚动的走法列表，每行一个回合，格式：`1. 車九進一  馬８進７`
- 使用传统中文棋谱记法（阶段 1 可用简化格式：`車(0,0)→(0,1)`，阶段 4 再补全传统记法）
- **阶段 1 推荐格式**：`回合. 红子 黑子`，走法用 `棋子类型 起col起row → 终col终row`（如 `兵(0,6)→(0,5)`）
  - 如果只有红方走了一步（黑方还没走），只显示红方
  - 将军步末尾加 `+`，吃子步加 `×`（如 `車(0,0)×(0,4)`）
- 样式：`max-h-96 overflow-y-auto`，每行字体等宽，新走法自动滚动到底部
- 从 store 的 `moveHistory` 读取数据，每两条为一组展示

**ActionButtons：**
- 两个按钮：新对局（重新开始）、悔棋（撤销一步）
- 悔棋按钮在 `moveHistory.length === 0` 或 `gameStatus` 为 `'*_win'` 时 disabled
- 样式：Tailwind 按钮，`bg-amber-600 hover:bg-amber-700 text-white`
- 点击悔棋时调用 `store.undoMove()`

**SidePanel：**
- 组合 MoveHistory + ActionButtons 的容器
- 固定在棋盘右侧，垂直排列
- 用 `flex flex-col gap-4` 布局

**GameOverDialog：**
- 模态弹窗，在 `gameStatus` 为终止状态时显示
- 居中覆盖，背景半透明遮罩
- 标题显示胜方或和棋：`"红方胜！"` / `"黑方胜！"` / `"和棋"`
- 显示一句描述：胜利原因（绝杀 / 困毙）
- "再来一局" 按钮调用 `onNewGame`
- 判断 `isOpen`：`gameStatus === 'red_win' || gameStatus === 'black_win' || gameStatus === 'draw'`
- 阶段 1 用纯 CSS transition 实现弹窗动画（Framer Motion 的 `AnimatePresence` 或基础 CSS opacity transition）

**Test Scenarios:**

- InfoBar 红方回合显示红色圆点和"红方走棋"
- 走一步后 InfoBar 切换为黑方
- 将军时 InfoBar 显示红色警告文字
- MoveHistory 显示所有历史走法，新走法自动追加
- 点击"悔棋"后最后一行从 MoveHistory 中消失，棋盘恢复到上一步状态
- 游戏结束（checkmate）时 GameOverDialog 弹出，显示正确胜方
- 点击"再来一局"后棋盘重置为初始状态，弹窗消失

- [ ] **Step 1: 写入 `InfoBar.tsx`** — 按 Implementation Notes 实现
- [ ] **Step 2: 写入 `MoveHistory.tsx`** — 按 Implementation Notes 实现
- [ ] **Step 3: 写入 `ActionButtons.tsx`** — 按 Implementation Notes 实现
- [ ] **Step 4: 写入 `SidePanel.tsx`** — 组合 MoveHistory 和 ActionButtons
- [ ] **Step 5: 写入 `GameOverDialog.tsx`** — 按 Implementation Notes 实现
- [ ] **Step 6: 运行 `pnpm --filter @chess/client typecheck`** — 确认编译通过
- [ ] **Step 7: Commit** (`git add -A && git commit -m "feat: 实现 UI 面板组件（状态栏/棋谱/按钮/结束弹窗）"`)

---

### Task 9: 整体布局 + App 集成

**Files:**
- Create: `packages/client/src/components/GameLayout.tsx`
- Modify: `packages/client/src/App.tsx`
- Modify: `packages/client/src/index.css`

**Interfaces (Tier-Glue):**

`GameLayout.tsx` 无 props — 内部直接从 `useGameStore` 读取全部状态，作为 App 的唯一子组件。

**Implementation Notes (Tier-Glue):**

`GameLayout` 布局结构：
```
┌────────────────────────────────────────────┐
│  InfoBar（当前走棋方 + 局面状态）           │
├──────────────────────┬─────────────────────┤
│                      │  SidePanel          │
│   BoardCanvas        │  ├─ MoveHistory     │
│   (560×620)          │  └─ ActionButtons   │
│                      │                     │
├──────────────────────┴─────────────────────┤
│  GameOverDialog（覆盖层，条件渲染）          │
└────────────────────────────────────────────┘
```

实现要点：
- 使用 Tailwind flex/grid 布局：`flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6 p-4 min-h-screen`
- BoardCanvas 从 store 读取 `board`, `selectedPiece`, `legalMoves`, `lastMove`，传入 `onSquareClick={store.handleSquareClick}`
- `flipped` 在阶段 1 固定为 `false`（红方视角），阶段 2 加入选边后再动态计算
- SidePanel 组合 MoveHistory 和 ActionButtons
- GameOverDialog 根据 `gameStatus` 条件渲染

`App.tsx` 修改：
- 删除阶段 0 的占位内容（健康检查展示）
- `<App>` 直接返回 `<GameLayout />`
- 保留 `@chess/shared` 的 import 用于类型，但组件本身极简

`index.css` 修改：
- body 背景改为更柔和的棋盘配色（如 `#F5E6CC` 或保持 `#fef3c7`）
- 添加字体回退：`font-family: 'Noto Serif SC', '楷体', KaiTi, serif`
- 棋盘容器不要有滚动条：`overflow: hidden` 在棋盘区域

**Test Scenarios:**

- 页面加载后显示完整棋盘 + 右侧面板，无控制台错误
- 点击红兵 → 显示合法走法绿点 → 点击走子 → 对方回合 → 可继续走
- 完整对弈流程：开局 → 中局 → 将军 → 绝杀 → 弹窗显示胜方 → 点击再来一局 → 棋盘重置
- 悔棋功能：走两步后点击悔棋，棋盘回到两步前状态
- 走法记录面板正确显示所有走法
- 棋盘渲染无闪烁、无残留
- `pnpm --filter @chess/client typecheck` 和 `pnpm --filter @chess/client dev` 均正常

- [ ] **Step 1: 写入 `GameLayout.tsx`** — 按布局结构实现，从 useGameStore 读取状态
- [ ] **Step 2: 重写 `App.tsx`** — 删除占位内容，改为渲染 `<GameLayout />`
- [ ] **Step 3: 调整 `index.css`** — 优化背景色和字体
- [ ] **Step 4: 运行 `pnpm --filter @chess/client typecheck`** — 确认编译通过**
- [ ] **Step 5: 启动 `pnpm --filter @chess/client dev`** — 完整手动测试对弈流程
- [ ] **Step 6: 更新 CLAUDE.md** — 将阶段 1 所有子任务标记为 `[x]`，阶段 1 表格状态改为 ✅ 已完成，日期填 `2026-06-21`
- [ ] **Step 7: Commit** (`git add -A && git commit -m "feat: 完成阶段 1 棋盘+规则引擎全部功能"`)

---

## 自审

### 1. Spec 覆盖

| 设计文档阶段 1 要求 | 对应任务 |
|---------------------|---------|
| 棋盘渲染（木纹底板、网格线、楚河汉界、九宫格） | Task 5 (BoardBackground) |
| 棋子渲染（32 颗棋子，圆润带阴影，红黑区分） | Task 5 (PieceLayer) |
| 点击选棋 + 合法走法高亮 | Task 6 (BoardCanvas 交互) |
| 走子动画（缓动移动 + 吃子消失） | Task 7 |
| xiangqi.js 规则校验集成 | Task 3 (rule-engine) |
| 双人模式（两人同屏轮流走子） | Task 4 (store) + Task 6 + Task 9 |
| 将军/绝杀/困毙检测 + 提示 | Task 7 (game status) + Task 8 (InfoBar, GameOverDialog) |
| 走法记录面板（实时棋谱） | Task 8 (MoveHistory) |

全部 8 个子任务均有覆盖，无遗漏。

### 2. Placeholder 检查

扫描全文，无 "TBD"、"TODO"、"implement later"、"add appropriate error handling"、"add validation"、"handle edge cases" 等模糊占位符。所有算法边界（空位点击、坐标越界、将军/绝杀判定、悔棋边界）均有具体处理描述。

### 3. 接口一致性

- `Board`, `MoveRecord` 在 Task 2 定义 → Task 3 (rule-engine)、Task 4 (store)、Task 5 (PieceLayer)、Task 8 (MoveHistory) 全部引用一致
- `PieceColor`, `Position`, `GameStatus`, `Piece` 在阶段 0 已定义，阶段 1 全部任务复用一致
- `PIECE_NAMES` 在 PieceLayer 渲染文字时使用，与阶段 0 定义一致
- `INITIAL_BOARD` 在 store 的 `newGame` 中使用，与阶段 0 定义一致
- `GameState` store 接口在 Task 4 定义 → Task 6, 8, 9 全部引用一致
- `useGameStore` hook 在各组件中的使用一致

### 4. Code creep 检查 — 按精度层级

- **Tier-Contract 代码块**：Task 2 的 `Board`/`MoveRecord` 类型、Task 3 的 rule-engine 函数签名、Task 4 的 `GameState` 接口、Task 5 的组件 Props、Task 8 的组件 Props — 这些都是真正的跨任务/跨模块契约，保留完整签名是正确的
- **Tier-Algorithm 段落**：Task 4 的 `handleSquareClick` 状态机、Task 6 的点击坐标转换、Task 7 的动画策略 — 用伪代码 + 条件分支描述，有具体输入输出示例，没有完整函数体
- **Tier-Glue 段落**：Task 1 (包管理)、Task 8 (UI 组件布局)、Task 9 (App 集成) — 用自然语言描述布局和连接方式，没有不必要的代码块
