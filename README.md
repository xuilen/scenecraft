# 一幕成戏 · SceneCraft

面向个人短剧创作者的单场戏共创工作台：从一句话点子出发，选择冲突方向、生成初稿，再对选中片段提出修改、比较并决定是否接受。

在线体验：[https://scenecraft-studio](https://scenecraft-studio-20261019-h7q.xiehui370.chatgpt.site)。默认示例可直接使用；共享真实 AI 需要管理员单独提供的体验口令。

## 本地运行

需要 Node.js 22.13+ 与 npm。本项目验证时使用 Node.js 24.20.0。

```bash
npm ci
npm run dev
```

打开 http://localhost:3000 。不配置模型也能体验两套缓存示例。

生产构建与启动：

```bash
npm run build
npm start
```

## 推荐体验路径

1. 保持 Demo Cache，使用《未发送的语音》，点击“寻找戏剧冲突”。
2. 选择第一条“把今天留给她”，点击“写出这一场戏”。
3. 点击“一键戏剧体检”，定位原始第 8 段，使用“潜台词化”生成建议。
4. 比较修改前后，接受替换；可撤销、重做，或双击段落手动编辑。
5. 整理修改记录，导出当前稿件为 Markdown 或纯文本。

示例响应明确标记为 Demo Cache，只匹配预置输入；自定义创作使用 Live AI。改变人物或时长会切换真实模式，不会用无关缓存冒充结果。

## 真实 AI

复制 `.env.example` 为 `.env.local`，填写所选供应商密钥并重启应用；或者在页面“模型与创作模式”中填写本页独立凭据。

```dotenv
AI_PROVIDER=deepseek
DEEPSEEK_API_KEY=your-api-key
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-flash
DEEPSEEK_EXTRA_BODY={"thinking":{"type":"disabled"}}
```

不要将真实密钥或体验口令提交到仓库。本页凭据保留在页面内存，刷新后清除。生产环境默认关闭网页凭据入口；显式开启后，仅允许官方或管理员配置的地址。完整设置见 [模型配置](docs/MODELS.md)。

已适配 OpenAI、DeepSeek、Kimi、Claude、GLM 与自定义服务。**DeepSeek 完成过真实业务联调；其他供应商主要通过 mock 协议测试，不能据此宣称官方真实联调通过。** 模型名称和调用权限需要与所用账户匹配。

## 产品能力与边界

- 人物可增删，至少一位；目标时长支持 15–600 秒，按时长调整初稿结构和输出预算。
- 选中 1–3 个连续段落改写，支持一段替换为多段；接受前核对原文快照，程序保留未选中块的内容、ID 和引用。
- 支持手动编辑、插入/删除、最近 30 次稿件撤销/重做、修改记录删除及当前页面内的最近一次删除恢复。
- 当前浏览器自动保存一个工作稿，支持 Markdown/TXT 导出。没有账号同步、多作品管理、多人协作或音视频生成。
- 结构和修改边界由程序检查；文学质量、道具逻辑、前后语义仍需创作者审核。
- 两套示例、六份方向稿和 16 套精修属于固定缓存，不能当作模型生成效果证据。

## 验证

```bash
npm test
npm run typecheck
```

已有 40 项自动测试通过，涵盖替换边界、历史恢复、输入输出校验、模型协议、缓存与鉴权。另有真实联调脚本；真实调用会产生供应商费用：

```bash
npm run verify:live -- --provider deepseek --case shoes
npm run evaluate:live -- --provider deepseek
```

测试范围、已知限制和远端验证方式见 [验证说明](docs/TESTING.md)。通过结构验证不等于剧本可直接采用。

## 工程结构

```text
app/                  工作台与 AI Route Handlers
components/           模型设置与确认弹窗
lib/ai.ts             创作提示词、缓存匹配、输出校验与一次修复
lib/model-provider.ts 供应商协议、凭据隔离与错误处理
lib/scene.ts          局部替换、时长估算与导出
store/                稿件状态、持久化与撤销重做
types/                Zod 契约与领域类型
tests/                领域逻辑、路由与 mock 协议测试
scripts/              真实模型及公开访问验证
```

使用 Next.js App Router、TypeScript、React、Zustand、Zod 与 OpenAI SDK。架构、取舍与 AI 辅助开发说明见 [实现说明](docs/ARCHITECTURE.md)。

本仓库提供原始 Next.js 实现。线上使用保留相同核心页面与业务代码的 Vinext / Cloudflare Workers 托管适配副本；平台生成模板和运行时不在本仓库中。线上与本地不同浏览器源的稿件不会自动同步。
