import express from 'express';
import cors from 'cors';
import { healthRouter } from './routes/health.js';
import { gameRouter } from './routes/game.js';
import { llmRouter } from './routes/llm.js';
import { drawRouter } from './routes/draw.js';
import { BOARD_ROWS, BOARD_COLS } from '@chess/shared';

const app = express();

// Body parser 中间件
app.use(express.json());

// CORS 中间件（阶段 1 会收紧到前端地址）
app.use(cors({ origin: '*' }));

// 挂载健康检查路由
app.use('/api/health', healthRouter);

// 挂载游戏 API 路由
app.use('/api/game', gameRouter);

// 挂载 LLM API 路由
app.use('/api/llm', llmRouter);

// 挂载求和 API 路由
app.use('/api/game', drawRouter);

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log(`[server] 后端服务已启动，端口: ${PORT}`);
  console.log(`[server] 棋盘大小: ${BOARD_ROWS}×${BOARD_COLS} (shared 类型互通验证通过)`);
});
