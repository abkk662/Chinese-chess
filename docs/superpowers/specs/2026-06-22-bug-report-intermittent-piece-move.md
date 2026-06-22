# Bug 报告：棋子间歇性无法移动

> **日期**: 2026-06-22
> **严重程度**: 中（影响可用性，但不阻塞核心流程）
> **现象**: 某个棋子忽然不能移动（点击无反应），几轮之后又可以正常走棋

---

## 1. 问题描述

用户在双人或 AI 对弈模式下，点击棋子时偶尔出现"无响应"的现象：
- 棋子被点击后既不选中，也不显示合法走法标记
- 问题出现后，几轮之内该棋子（或其他棋子）可能恢复正常
- 非必现，**间歇性触发**，暗示是运行时异常而非纯逻辑错误

---

## 2. 排查范围

对以下文件进行了完整的静态代码审查：

| 层 | 文件 | 结论 |
|----|------|------|
| 坐标转换 | `client/engine/rule-engine.ts` — `rowToLib`/`colToLib` | ✅ 正确 |
| 棋盘渲染 | `client/components/board/PieceLayer.tsx` — `calcPos` | ✅ 与坐标转换一致 |
| 点击映射 | `client/components/board/BoardCanvas.tsx` — `pixelToBoard` | ✅ 河界偏移、距离校验均正确 |
| 初始棋盘 | `shared/constants.ts` — `INITIAL_BOARD` | ✅ 与 xiangqi.ts `makePieces()` 完全一致 |
| 走法生成 | `client/engine/rule-engine.ts` — `getLegalMoves` | ⚠️ 无 try/catch 保护 |
| xiangqi.ts | `piece.js` — 各棋子 `canMoveTo` | 🔴 发现多处潜在异常抛出点 |
| 状态管理 | `client/stores/game-store.ts` — `handleSquareClick` | ⚠️ 无异常处理 |
| AI 搜索 | `server/engine/search.ts` + `evaluator.ts` | ✅ evaluator 有 try/catch（仅服务端） |

---

## 3. 根因分析

### 🔴 Bug #1（主因）: `getLegalMoves` 无异常保护，`chess.moves()` 抛异常时静默失败

**调用链**:

```
用户点击棋子
  → BoardCanvas.handleStageClick (Konva onClick)
    → pixelToBoard() → 坐标转换
      → onSquareClick(pos) → game-store.handleSquareClick(pos)
        → getLegalMoves(board, pos)           ← 无 try/catch
          → new Chess()                       ← 重置 Board 单例
          → loadBoardToLib(board, chess)      ← 加载当前棋盘
          → chess.moves()                     ← 可能抛出异常！
```

`handleSquareClick` 是一个 `async` 函数（[game-store.ts:115](packages/client/src/stores/game-store.ts#L115)）。当 `getLegalMoves` 内部的 `chess.moves()` 抛出同步异常时：
- `getLegalMoves` 没有 `try/catch` → 异常向上传播
- `handleSquareClick` 也没有 `try/catch` 包裹 `getLegalMoves` → 异常继续传播
- 因为是 `async` 函数，同步抛出的异常变成 **unhandled Promise rejection**
- `set({ selectedPiece, legalMoves })` 永远不会执行
- **用户体验：点击棋子毫无反应**

**为什么"几轮后恢复"**：下一次点击时，`getLegalMoves` 重新执行 `new Chess()` → `Board.getInstance().reset()` → `loadBoardToLib()`，单例被完全重置，之前的异常条件不再满足。

---

### 3.1 会触发 `canMoveTo` 异常的场景

#### 场景 A：将/帅 — 飞将时对面将军

**文件**: `node_modules/xiangqi.ts/dist/lib/piece.js:232-251`

```javascript
General.prototype.canMoveTo = function (position) {
    var opponent = __spread(game).find(function (p) {
        return p instanceof General && p.color !== _this.color;
    });
    if (!opponent)
        throw new Error('Cannot found opponent general');  // ← 在这里抛出！
    // ...
    if (opponent.col() === this.col()) {
        var between = getBetween(this.position, opponent.position);
        if (between.length === 0)
            return true;   // ← 设计缺陷：不检查 position 参数
    }
    // ...
};
```

**问题**: 当双方将帅在同一列且中间无子（即将对面）时，`canMoveTo` 在第 241 行直接 `return true`，完全不检查传入的 `position` 参数。这导致 `availablePositions()` 返回全部 90 个棋盘位置。

随后 `chess.moves()` 对这 90 个位置逐一调用 `this.move(general, pos)`。`move()` → `moveTo()` 会修改棋盘状态（移动将军、移除被吃棋子），然后调用 `checkMate()` 检查是否自将。在 `move()` → `recover()` 之间，**对手将/帅可能被暂时从 Board 单例中移除**。如果在此时有其他棋子的 `canMoveTo` 被调用（比如 `checkMate` 内部遍历对方棋子逐一调用 `canMoveTo`），对手 General 的 `canMoveTo` 会因为 `opponent === undefined`（己方将已被移除）而抛出 `'Cannot found opponent general'`。

但更关键的是：`General.canMoveTo` 会直接在飞将时 `return true`，**正常走棋规则（九宫格限制、一步限制）完全被跳过**。虽然 `checkMate` 过滤会兜底拦截自将走法，但这是靠副作用实现的，在边缘情况下可能失效。

#### 场景 B：士/仕 — 处于非标准九宫位置

**文件**: `node_modules/xiangqi.ts/dist/lib/piece.js:262-280`

```javascript
Advisor.prototype.canMoveTo = function (position) {
    switch (this.position.toString()) {
        case 'A4': case 'A6': case 'C4': case 'C6':
            return position.toString() === 'B5';
        case 'J4': case 'J6': case 'H4': case 'H6':
            return position.toString() === 'I5';
        case 'B5':
            return ['A4','A6','C4','C6'].includes(position.toString());
        case 'I5':
            return ['J4','J6','H4','H6'].includes(position.toString());
        default:
            throw new Error('Advisor in not in its position');  // ← 直接抛出！
    }
};
```

**问题**: xiangqi.ts 对士的走法采用**硬编码枚举**而非规则推导。如果士因为任何原因处于 `A4/A6/C4/C6/B5`（红）或 `J4/J6/H4/H6/I5`（黑）之外的坐标，`canMoveTo` 直接 `throw Error`。

正常情况下士不会处于非法位置（`getLegalMoves` 只返回合法走法）。但在以下边缘情况下可能出现：
- **Board 单例状态污染**：上一个 `chess.moves()` 异常退出时，单例的 `pieces` 数组可能处于不一致状态（部分棋子的 `position` 已被 `moveTo` 修改但未 `recover`）
- **AI 返回的走法与本地球盘不一致**：前端本地应用 AI 走法时，若 `response.aiMove.from` 指向的服务端位置在本地球盘上对应的是另一个棋子，`makeMove` 会把那个棋子移到目标位置，导致棋子错位

#### 场景 C: `chess.moves()` Generator 异常传播

**文件**: `node_modules/xiangqi.ts/dist/lib/xiangqi.js:116-176`

`chess.moves()` 是一个 generator 函数。在 transpiled 代码中，内部的 `try/catch/finally` 结构如下（简化）：

```javascript
// 外层 try: 遍历所有棋子
try {
    // 内层 try: 遍历每个棋子的 availablePositions
    try {
        for (const pos of piece.availablePositions()) {
            move = this.move(piece, pos);
            if (!move) continue;
            this.recover(move);
            yield move;
        }
    } catch (e) {
        // 内层 catch: 捕获异常 → 设置 error 变量
        e_1 = { error: e };
    } finally {
        // ← 这里 re-throw！异常不会在此层被吞掉
        if (e_1) throw e_1.error;
    }
} catch (e) {
    // 外层 catch: 同样设置 error → finally re-throw
    e_2 = { error: e };
} finally {
    if (e_2) throw e_2.error;  // ← 继续向上传播
}
```

**关键发现**：`chess.moves()` 的异常处理只是做迭代器清理，**不会吞掉异常**。如果 `piece.canMoveTo()` 抛出 `Error`，异常会穿透整个 generator 到达 `getLegalMoves` 的 `for...of` 循环。

---

### 🟡 Bug #2: 前端 AI 走子失败后无状态回滚

**文件**: [game-store.ts:291-293](packages/client/src/stores/game-store.ts#L291-L293)

```typescript
} catch (error) {
    console.error('AI move failed:', error);
    set({ isThinking: false, thinking: null, fallbackUsed: false });
    // ← BUG: 没有回滚 board！
}
```

**问题**: `handleSquareClick` 先本地执行 `makeMove` 更新棋盘 → 再异步调用 `submitMove` 让服务器验证。如果服务器返回 `ILLEGAL_MOVE`，前端只打印 `console.error`，**棋盘已经变更但没有回滚**。后续操作在错误的棋盘状态下进行，可能导致更多异常。

**为什么间歇出现**：只有在服务器因某些原因拒绝了合法走法时才会触发。正常流程中服务器通常会接受走法。

---

### 🟡 Bug #3: `handleSquareClick` 中两次 `get()` 导致潜在快照不一致

**文件**: [game-store.ts:116-142](packages/client/src/stores/game-store.ts#L116-L142)

```typescript
const {
    board, gameStatus, isAnimating, selectedPiece,
    legalMoves, currentPlayer, moveHistory,
} = get();                    // ← 快照 1

// ...一些早期返回判断...

const state = get();          // ← 快照 2
if (state.isThinking) return;

const clickedPiece = board[pos.row]?.[pos.col] ?? null;  // ← 用的是快照 1 的 board！
```

**问题**: `clickedPiece` 使用的是第一次 `get()` 中的 `board`。如果在两次 `get()` 之间状态发生了变化（例如 AI 回应到达并更新了棋盘），`board` 就是过期的。在双人模式（无 AI）下这不是问题，但在 AI 模式下存在理论上的竞争窗口。Zustand 的 `get()` 是同步的，所以在单次事件循环中两处 `get()` 读到的是同一份状态——但如果 `handleSquareClick` 中存在 `await`（在走子执行路径中确实存在），那么异步操作前后的状态可能不一致。

---

### 🟢 Bug #4（性能/设计缺陷）: `availablePositions` 暴力穷举 90 个位置

**文件**: `node_modules/xiangqi.ts/dist/lib/piece.js:95-131`

```javascript
Piece.prototype.availablePositions = function () {
    for (var row of 'ABCDEFGHIJ') {        // 10 行
        for (var col of [1,2,3,4,5,6,7,8,9]) {  // 9 列
            if (this.canMoveTo(new Position(row, col))) {
                res.push(position);
            }
        }
    }
    return res;
};
```

**问题**: 对每个棋子都遍历全部 90 个棋盘位置，调用 `canMoveTo`。配合 Bug #1 的飞将问题，将帅在对面时单个棋子就要做 90 × checkMate（遍历所有棋子）次计算。对于 16 个棋子的完整走法生成，最坏情况达到 ~90×16×16 = 23,040 次 `canMoveTo` 调用。

**影响**: 性能问题，在低端设备上可能导致 UI 卡顿，但不直接影响走法正确性。

---

## 4. 修复建议

### 修复 1（高优先级）：给 `getLegalMoves` 加 `try/catch` 保护

**文件**: `packages/client/src/engine/rule-engine.ts` 和 `packages/server/src/engine/rule-engine.ts`

在两端的 `getLegalMoves` 函数中添加 try/catch，捕获 `chess.moves()` 可能抛出的异常，返回空数组而不是让异常传播：

```typescript
export function getLegalMoves(board: Board, pos: Position): Position[] {
  const piece = board[pos.row]?.[pos.col];
  if (!piece) return [];

  try {
    const chess = new Chess();
    loadBoardToLib(board, chess);
    chess.next = piece.color === 'red' ? 'Red' : 'Black';

    const fromLib = LibPosition.from(posToAlgebraic(pos));
    const moves: Position[] = [];

    for (const move of chess.moves()) {
      const movePrev = (move as { prev: LibPosition }).prev;
      if (movePrev.row() === fromLib.row() && movePrev.col() === fromLib.col()) {
        const to = (move as { pos: LibPosition }).pos;
        moves.push(algebraicToPos(to.toString()));
      }
    }

    return moves;
  } catch (error) {
    console.error('[getLegalMoves] 走法生成异常:', error);
    return [];  // 降级：返回空数组，让棋子"选中但无走法"
  }
}
```

**同样需要保护**:
- `generateAllMoves`（服务端，被 evaluator 和搜索调用）
- `isCheck` / `isCheckmate` / `isStalemate`（两端，被 getGameStatus 调用）
- `noLegalMoves`（两端，遍历所有棋子调 getLegalMoves，异常会逐级传播）

**建议做法**：在 `rule-engine.ts` 文件顶部添加一个工具函数：

```typescript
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
```

然后在所有创建 Chess 的函数中使用 `safeLoadBoard`，返回空结果而不是抛出异常。

---

### 修复 2（中优先级）：`handleSquareClick` 中统一使用同一份 `get()` 快照

**文件**: `packages/client/src/stores/game-store.ts`

将两次 `get()` 合并为一次，避免潜在的状态不一致：

```typescript
handleSquareClick: async (pos: Position) => {
  const state = get();  // ← 只取一次快照
  const {
    board, gameStatus, isAnimating, selectedPiece,
    legalMoves, currentPlayer, moveHistory, isThinking,
  } = state;

  // 游戏已结束
  if (gameStatus === 'red_win' || gameStatus === 'black_win' || gameStatus === 'draw') {
    return;
  }

  // 动画进行中
  if (isAnimating) return;

  // AI 思考中
  if (isThinking) return;

  const clickedPiece = board[pos.row]?.[pos.col] ?? null;

  // ... 后续逻辑不变 ...
```

---

### 修复 3（中优先级）：AI 走子失败后回滚棋盘状态

**文件**: `packages/client/src/stores/game-store.ts`

在 `catch` 块中回滚棋盘到走子前的状态。最简单的方式是保存走子前的快照：

```typescript
// 在执行走子之前保存快照
const boardBeforeMove = cloneBoard(board);
const historyBeforeMove = [...moveHistory];

// ... 执行本地走子 + set() ...

try {
    const response = await submitMove(...);
    // ... 正常处理 AI 回应 ...
} catch (error) {
    console.error('AI move failed:', error);
    // 回滚到走子前状态
    set({
        board: boardBeforeMove,
        currentPlayer: currentPlayer,  // 走子前的玩家
        gameStatus: 'playing',
        moveHistory: historyBeforeMove,
        selectedPiece: null,
        legalMoves: [],
        lastMove: null,
        isThinking: false,
        isAnimating: false,
        thinking: null,
        fallbackUsed: false,
    });
}
```

---

### 修复 4（低优先级/上游建议）：xiangqi.ts 库 `General.canMoveTo` 飞将逻辑修正

**文件**: `node_modules/xiangqi.ts/dist/lib/piece.js:238-242`

当前设计能"work"是因为 `checkMate` 过滤兜底，但不正确。应该修正为：

```javascript
General.prototype.canMoveTo = function (position) {
    var opponent = /* ... */;
    if (!opponent) throw new Error('Cannot found opponent general');

    // 修正：飞将检测应该在正常走法检查之后作为附加条件
    // 先检查目标位置是否是一步之内的九宫格
    var distance = this.position.distanceFrom(position);
    if (Math.abs(distance.col) + Math.abs(distance.row) !== 1)
        return false;
    if ('DEFG'.includes(position.row()))
        return false;
    if ([1, 2, 3, 7, 8, 9].includes(position.col()))
        return false;

    // 额外检查：走子后是否造成"对面"（飞将）
    // 注意：这个逻辑实际上由 Chess.move() 中的 checkMate 过滤处理，
    // canMoveTo 不需要处理这个。当前代码把飞将检测放在 canMoveTo 里
    // 是语义混淆的。

    return true;
};
```

**注意**：修改 `node_modules` 中的文件不是好的工程实践。更好的做法是：
1. 向 xiangqi.ts 上游提交 PR/Issue
2. 或 fork 库自行维护
3. 或在 `rule-engine.ts` 封装层中绕过此问题（在调用 `chess.moves()` 之前做预处理）

---

### 修复 5（低优先级）：`Advisor.canMoveTo` 异常处理

**当前代码**: 士处于非法位置时直接 `throw Error`。
**建议**: 改为 `return false`（不合法走法），而不是抛出异常。这需要修改 xiangqi.ts 库或在其上游处理。

---

## 5. 最小修复方案（推荐先做）

如果希望以最少改动解决当前问题，按以下优先级执行：

| 优先级 | 修复 | 改动范围 | 预期效果 |
|--------|------|---------|---------|
| **P0** | 修复 1 — `getLegalMoves` + `generateAllMoves` 加 try/catch | `rule-engine.ts`（客户端和服务端） | 异常不传播，棋子降级显示"无合法走法" |
| **P0** | 修复 2 — 合并两次 `get()` | `game-store.ts` | 消除快照不一致风险 |
| **P1** | 修复 3 — AI 失败回滚 | `game-store.ts` | 棋盘状态不一致可自动恢复 |

**P0 修复后预期行为**: 即使 xiangqi.ts 库内部抛出异常，用户点击棋子时也不会"无响应"，而是棋子被选中但不显示走法（等同于该棋子暂时无合法走法）。几轮后棋盘状态变化，走法恢复正常。

---

## 6. 验证方案

修复后按以下步骤验证：

1. **基础验证**：双人模式完整下一局棋，确认所有棋子走法正常
2. **异常注入验证**：在 `getLegalMoves` 中临时 `throw new Error('test')`，确认不会导致 UI 死寂
3. **AI 模式验证**：执红/执黑各进行 10 轮以上对弈，确认无异常
4. **压力验证**：快速连续点击不同棋子，确认动画锁和思考锁正常工作
5. **控制台检查**：确保没有 unhandled Promise rejection 日志

---

## 附录：排查时间线

| 时间 | 活动 |
|------|------|
| 2026-06-22 | 用户报告"部分棋子不能正常走棋" |
| 2026-06-22 | 完整审查 rule-engine.ts（客户端+服务端）、game-store.ts、BoardCanvas.tsx、PieceLayer.tsx、xiangqi.ts 库源码（piece.js、board.js、xiangqi.js）、search.ts、evaluator.ts、game.ts 路由 |
| 2026-06-22 | 定位根因：`getLegalMoves` 无异常保护 + xiangqi.ts `canMoveTo` 可能抛出异常 |
| 2026-06-22 | 产生本文档 |
