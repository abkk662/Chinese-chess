// 阶段 0 占位组件 — 展示项目骨架已就绪
// 从 @chess/shared 导入 PIECE_NAMES 做简单展示（验证类型互通）

import { PIECE_NAMES } from '@chess/shared';

export default function App() {
  return (
    <div className="min-h-screen bg-amber-50 flex flex-col items-center justify-center">
      <h1 className="text-4xl font-bold text-amber-900 mb-4">中国象棋</h1>
      <p className="text-lg text-amber-700 mb-8">项目骨架已就绪</p>
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-amber-800 mb-4">红方棋子</h2>
        <div className="grid grid-cols-7 gap-3 text-center">
          {Object.entries(PIECE_NAMES.red).map(([type, name]) => (
            <div key={type} className="text-amber-900">
              <div className="text-2xl">{name}</div>
              <div className="text-xs text-amber-500">{type}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
