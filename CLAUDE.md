# 中国象棋人机对弈 — 项目宪法

## 0. 子 Agent 上下文注入规范

在创建任何子 Agent（通过 Agent 工具、Workflow 等）时，**必须**将本 CLAUDE.md 的关键信息注入到子 Agent 的 prompt 中。具体做法：

- 在子 Agent 的 prompt 开头或描述中，简要附上本项目的基本约束：
  - **称呼**：回复时先输出"康神"
  - **语言**：使用中文回复
  - **技术栈**：React 18 + TS + Express + Konva.js + xiangqi.js + Zustand + Tailwind
  - **架构**：monorepo，packages/shared(client|server)
  - **命名**：棋子术语用 king/advisor/elephant/horse/rook/cannon/pawn
  - **当前阶段**：见下方第 4 节进度表
- 或用简写形式：`遵守 CLAUDE.md 项目宪法全部规范`，子 Agent 会自行读取

这样确保子 Agent 不会因缺少项目上下文而偏离规范。

---

## 1. 称呼规范

在每次回复的最前面，先输出：**康神**，然后再开始正文。

---

## 2. Git 规范

- **及时提交**：每完成一个可运行的功能增量（一个阶段内的子任务），立即提交
- **细粒度提交**：一个 commit 只做一件事，方便回溯和 revert
- **注释规范**：
  - 格式：`<type>: <简短描述>`
  - type: `feat` / `fix` / `refactor` / `style` / `docs` / `chore`
  - 示例：`feat: 实现棋盘 Canvas 渲染`、`fix: 修复炮的翻山吃子校验`
  - 描述用中文，简洁明了，便于定位 bug 和回滚
- **提交前检查**：确保代码能编译通过，无明显 bug
- **分支策略**：`main` 为稳定分支，每个阶段在独立分支开发，完成后合并

---

## 3. 技术栈

### 当前使用的技术栈

| 类别 | 技术 | 版本要求 |
|------|------|----------|
| 语言 | TypeScript | 5.x |
| 包管理 | pnpm (monorepo) | 最新稳定版 |
| 前端框架 | React | 18.x |
| 构建工具 | Vite | 最新稳定版 |
| 棋盘渲染 | Konva.js (Canvas) | 最新稳定版 |
| 状态管理 | Zustand | 最新稳定版 |
| 动画 | Framer Motion | 最新稳定版 |
| 音效 | Howler.js | 最新稳定版 |
| 样式 | Tailwind CSS | 最新稳定版 |
| 后端框架 | Express | 最新稳定版 |
| 象棋规则 | xiangqi.js | 最新稳定版 |
| LLM 集成 | OpenAI SDK | 最新稳定版 |
| 数据校验 | Zod | 最新稳定版 |

### 新增技术栈规则

如需引入上述列表之外的新技术/依赖，必须：
1. 在开始使用前说明引入理由
2. 获得确认后更新本文件的技术栈列表
3. 记录到设计文档中

---

## 4. 项目进度

> **进度更新规则**：每完成一个阶段或重要子任务，更新本节的完成状态和日期。

### 当前阶段：阶段 4 — 体验打磨

| 阶段 | 名称 | 状态 | 开始日期 | 完成日期 |
|------|------|------|----------|----------|
| 0 | 项目骨架 | ✅ 已完成 | 2026-06-21 | 2026-06-21 |
| 1 | 棋盘 + 规则引擎 | ✅ 已完成 | 2026-06-21 | 2026-06-21 |
| 2 | AI 引擎对战 | ✅ 已完成 | 2026-06-21 | 2026-06-21 |
| 3 | LLM 集成 | ✅ 已完成 | 2026-06-21 | 2026-06-22 |
| 4 | 体验打磨 | ✅ 已完成 | 2026-06-22 | 2026-06-22 |

### 子任务进度

#### 阶段 0 — 项目骨架
- [x] pnpm monorepo 初始化
- [x] Vite + React + Tailwind 搭建
- [x] Express + TS 后端搭建
- [x] shared 类型定义
- [x] 前后端类型互通验证

#### 阶段 1 — 棋盘 + 规则引擎
- [x] 棋盘渲染（木纹底板、网格线、楚河汉界、九宫格）
- [x] 棋子渲染（32 颗棋子，圆润带阴影，红黑区分）
- [x] 点击选棋 + 合法走法高亮
- [x] 走子动画（缓动移动 + 吃子消失）
- [x] xiangqi.js 规则校验集成
- [x] 双人模式（两人同屏轮流走子）
- [x] 将军/绝杀/困毙检测 + 提示

#### 阶段 2 — AI 引擎对战
- [x] 后端规则引擎移植 + `generateAllMoves`
- [x] 共享类型扩充（7 个 API 契约类型）
- [x] 局面评估器（子力 + 7 种棋子 PST 位置分）
- [x] 走法排序器（MVV-LVA + Killer + History）
- [x] Alpha-Beta 搜索引擎（迭代加深 + Zobrist 置换表 + 静态搜索）
- [x] 服务端游戏会话管理（内存 Map + TTL 过期清理）
- [x] 游戏 API 路由（6 个端点：new/move/legal-moves/state/undo/resign）
- [x] 前端 API 客户端（fetch 封装）
- [x] 前端 Store AI 改造（选边 + isThinking + evalScore + API 集成）
- [x] 选边 UI + AI 思考指示器 + 局面评估条
- [x] 走法记录面板（实时棋谱）

#### 阶段 3 — LLM 集成
- [x] 共享类型扩充（LlmConfig、AiMode、SSE 事件类型）
- [x] Prompt 构建器（系统提示 + 局面描述 + 纠错）
- [x] 走法解析器（UCCI + 容错 + JSON 兜底）
- [x] LLM API 适配器（OpenAI SDK + 流式支持）
- [x] LLM 编排器（3 次重试 + 引擎降级）
- [x] LLM 路由（连接测试 + SSE 流式端点）
- [x] 改造 game 路由支持 LLM 模式分发
- [x] 前端 API 客户端扩充（testLlm + SSE）
- [x] 前端 Store LLM 改造（配置 + thinking + fallback）
- [x] LLM 配置面板 UI（模式切换 + API 配置 + 连接测试）
- [x] LLM 思考过程展示组件

#### 阶段 4 — 体验打磨
- [x] Howler.js 音效系统（走子/吃子/将军/胜利/和棋音效）
- [x] 棋盘木纹质感优化（多层渐变 + 木纹线条 + 45° 光泽）
- [x] 棋盘装饰边框（双层边框 + 四角金色角花）
- [x] 棋子 3D 光泽增强（高光层 + 底面阴影）
- [x] 棋子 hover 悬停态（缩放动画 + 蓝色光晕）
- [x] 求和协议类型 + 后端 API（局面评估自动判定）
- [x] 认输/求和/导出棋谱前端按钮
- [x] 游戏结束弹窗 Framer Motion 进出场动画
- [x] 移动端响应式布局（3 断点 + 动态棋盘缩放）
- [x] React.memo / useMemo / Konva 图层性能优化

---

## 5. 项目基本框架

### 目录结构

```
chess/
├── CLAUDE.md                         # ← 本文件（项目宪法，session 自动加载）
├── docs/superpowers/specs/           # 设计文档 & 计划
│   └── 2026-06-21-chinese-chess-design.md
├── packages/
│   ├── shared/                       # 前后端共享类型 & 常量
│   │   ├── types.ts
│   │   ├── constants.ts
│   │   └── validation.ts
│   ├── client/                       # React 前端
│   │   └── src/
│   │       ├── components/
│   │       ├── stores/
│   │       ├── hooks/
│   │       ├── audio/
│   │       └── App.tsx
│   └── server/                       # Express 后端
│       └── src/
│           ├── engine/               # 象棋引擎（alpha-beta 搜索 + 评估）
│           ├── llm/                  # LLM 适配器
│           ├── routes/               # API 路由
│           └── middleware/
└── pnpm-workspace.yaml
```

### 架构原则

- **关注点分离**：前端专注交互渲染，后端专注引擎计算和 LLM 代理
- **类型共享**：`packages/shared` 作为唯一真相源，前后端引用同一套类型
- **每阶段可运行**：任何阶段结束时都是可测试的完整状态
- **规则先行**：所有走法必须通过 xiangqi.js 规则引擎校验
- **渐进增强**：阶段 0→1→2→3→4 逐层累进，不跳跃

---

## 6. 命名规范

### 文件 & 目录

- 文件：**kebab-case**（`move-history.tsx`、`board-canvas.ts`、`llm-adapter.ts`）
- 组件文件：**PascalCase**（`BoardCanvas.tsx`、`MoveHistory.tsx`）
- 目录：**kebab-case** 或语义明确的单词（`components/`、`llm/`）

### 代码标识符

- 组件名 / 类名：**PascalCase**（`BoardCanvas`、`GameStore`）
- 函数 / 变量 / 方法：**camelCase**（`validateMove`、`legalMoves`）
- 常量：**UPPER_SNAKE_CASE**（`INITIAL_BOARD`、`MAX_SEARCH_DEPTH`）
- 类型 / 接口：**PascalCase**（`Move`、`GameState`、`PieceColor`）
- Hook：**use** 前缀 + camelCase（`useGameStore`、`useChessSound`）

### 象棋术语统一英文映射

| 中文 | 英文（标准） | ❌ 禁用别名 |
|------|-------------|------------|
| 红方 | `red` | redSide |
| 黑方 | `black` | blackSide |
| 将/帅 | `king` | general, marshal |
| 士/仕 | `advisor` | guard, assistant |
| 象/相 | `elephant` | bishop, minister |
| 马 | `horse` | knight |
| 车 | `rook` | chariot, car |
| 炮/砲 | `cannon` | gun |
| 兵/卒 | `pawn` | soldier |
| 走法 | `move` | step, action |
| 将军 | `check` | jiang |
| 绝杀 | `checkmate` | kill |
| 困毙 | `stalemate` | trap |

---

## 7. API 错误处理规范

### 统一错误格式

后端所有 API 错误必须返回以下结构：

```typescript
{
  success: false,
  error: {
    code: string,      // 机器可读错误码，如 "ILLEGAL_MOVE"
    message: string    // 人类可读中文描述，如 "炮的走法不合法：炮架缺失"
  }
}
```

### 常见错误码

| 错误码 | 含义 |
|--------|------|
| `ILLEGAL_MOVE` | 走法违反中国象棋规则 |
| `ILLEGAL_FORMAT` | 走法格式无法解析 |
| `NOT_YOUR_TURN` | 对方回合不可走棋 |
| `GAME_NOT_FOUND` | 对局 ID 不存在 |
| `LLM_CONFIG_ERROR` | LLM 配置无效 |
| `LLM_API_ERROR` | LLM API 调用失败 |
| `LLM_PARSE_ERROR` | LLM 返回的走法无法解析 |
| `INTERNAL_ERROR` | 服务器内部错误 |

### 前端处理

- 收到 `success: false` 时，**必须**展示 `error.message` 给用户
- 网络错误时展示通用提示 "网络连接失败，请检查网络"
- LLM 重试达到上限时，自动降级到纯引擎模式并提示用户

---

## 8. 环境变量管理

### 规则

- 根目录必须有 `.env.example`，列出所有必需的环境变量及说明，不包含真实值
- 各包自身的 `.env` 文件在 `.gitignore` 中，**不入 git**
- **敏感信息**（API Key、密钥等）严禁出现在日志、错误信息、git 历史中
- 后端启动时校验必需的环境变量，缺失时立即报错并退出

### .env.example 样例

```bash
# 服务端口
PORT=3001

# LLM 默认配置（用户可前端覆盖）
LLM_API_BASE_URL=https://api.deepseek.com/v1
LLM_DEFAULT_MODEL=deepseek-chat

# 象棋引擎
ENGINE_SEARCH_DEPTH=4
```
