<div align="center">

<img src="docs/assets/banner.svg" alt="一幕成戏 · SceneCraft v2.0" width="100%" />

<br />

<p>
  <a href="https://scenecraft-studio-20261019-h7q.xiehui370.chatgpt.site">
    <img src="https://img.shields.io/badge/Live_Demo-在线体验-2b624a?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo" />
  </a>
  <img src="https://img.shields.io/badge/Version-v2.0-1f332c?style=for-the-badge" alt="Version 2.0" />
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-20232a?style=for-the-badge&logo=react&logoColor=61dafb" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178c6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 5.9" />
  <img src="https://img.shields.io/badge/Tests-46%2F46_Passing-2b624a?style=for-the-badge" alt="Tests Passing" />
</p>

<p>
  <strong>面向短剧创作者的 AI 单场戏共创与工业精修工作台</strong><br />
  从一句话灵感出发 → 发散三种戏剧冲突 → 生成单场戏初稿 → 张力雷达诊断与原子级局部锁段改写 → 导出 Fountain 工业剧本。
</p>

<p>
  <a href="https://scenecraft-studio-20261019-h7q.xiehui370.chatgpt.site">在线体验</a>
  ·
  <a href="#-界面预览">界面预览</a>
  ·
  <a href="#-核心特性">核心特性</a>
  ·
  <a href="#-快速开始">快速开始</a>
  ·
  <a href="#-系统架构">系统架构</a>
  ·
  <a href="RULEBOOK.md">工程红线手册</a>
</p>

</div>

---

## ✨ 为什么做 SceneCraft？

通用聊天式 AI 写剧本常有三个痛点：**一改就重写全文破坏前文节奏、台词爱说教缺乏动作外化（Tell, Not Show）、输出格式无法直接进入专业制片软件**。

**一幕成戏（SceneCraft）** 用确定性工程约束解决这三个问题：
- **原子级局部锁段（Deterministic Block Splicing）**：选中 1–3 个连续段落进行「外科手术式」改写，其余段落由程序在内存引用与 ID 层级严格锁定，**绝不漂移、绝不覆盖**。
- **视听语言外化（Show, Don't Tell）**：内置「潜台词化 / 动作替代 / 删去解释 / 推高张力」四种导演级精修指令与一键戏剧体检。
- **v2.0 工业化工作流**：新增 **戏剧张力雷达（Tension Radar）**、**卡片 / 工业剧本双视图切换** 与 **标准 Fountain (`.fountain`) 导出**，无缝衔接 Final Draft / Highland。

---

## 📸 界面预览

### 1. 灵感工作台与创作底稿
> 左侧设定故事种子、目标时长（15–600s）、情绪基调、唯一场地与登场人物；内置两套零密钥缓存示例，开箱即用。

<p align="center">
  <img src="docs/screenshots/studio-v2-idea.png" alt="SceneCraft v2.0 灵感工作台" width="96%" />
</p>

### 2. v2.0 戏剧张力雷达 × 工业剧本双视图
> 实时计算每段戏剧张力并定位平淡过场，点击起伏柱状轨直达对应段落；一键在「卡片排版」与「Fountain 工业剧本规范视图」间切换。

<p align="center">
  <img src="docs/screenshots/studio-v2-industry.png" alt="SceneCraft v2.0 张力雷达与工业剧本视图" width="96%" />
</p>

### 3. 外科手术局部锁段精修 × 前后对比 Diff
> 仅改写选中区间（支持 M→N 段落拆分），逐项审阅修改理由与前后 Diff，由创作者决定接受或保留原文，完整支持 30 步撤销 / 重做。

<p align="center">
  <img src="docs/screenshots/studio-v2-revision.png" alt="SceneCraft v2.0 局部锁段精修与 Diff 对比" width="96%" />
</p>

---

## 🎯 核心特性

| 能力维度 | 说明 |
| :--- | :--- |
| **三段式共创流** | `写下灵感` → `选择冲突（3 种方向可微调）` → `打磨这一幕`，每一步都由创作者掌舵 |
| **原子级锁段置换** | 选中 1–3 个连续块局部精修，接受前严格核对原文快照，未选中块保持对象引用与 ID 全等 |
| **戏剧张力雷达 `v2.0`** | 实时分析段落张力均值、识别平淡过场，提供可点击定位的交互式张力起伏轨 |
| **双视图排版 `v2.0`** | 在适合精细编辑的「卡片排版」与好莱坞标准等宽「工业剧本视图」之间一键切换 |
| **多格式导出 `v2.0`** | 顶部一键下拉导出 **Fountain (`.fountain`)**、**Markdown (`.md`)** 与 **纯文本 (`.txt`)** |
| **多模型 & 零密钥体验** | 默认 **Demo Cache** 无需密钥即可跑通完整流程；**Live AI** 适配 OpenAI / DeepSeek / Kimi / Claude / GLM 及自定义网关 |
| **凭据物理隔离** | 页面级自定义 API Key 仅存 React 内存，刷新即销毁，绝不写入 `localStorage` 或服务端磁盘 |

---

## 🚀 快速开始

### 环境要求
- **Node.js 22.13+** 与 npm（本项目在 Node.js 24.20.0 验证通过）

### 本地运行

```bash
git clone https://github.com/xuilen/scenecraft.git
cd scenecraft
npm ci
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000) 即可体验（**不配置模型密钥也能通过 Demo Cache 完整体验两套示例**）。

### 生产构建

```bash
npm run build
npm start
```

### 60 秒推荐体验路径

1. 保持 **Demo Cache**，使用默认示例《未发送的语音》，点击 **寻找戏剧冲突**。
2. 选择方向一 **「把今天留给她」**，点击 **写出这一场戏**。
3. 查看顶部 **张力雷达**，点击 **工业剧本** 切换好莱坞规范排版，再切回 **卡片排版**。
4. 点击右侧 **一键戏剧体检**，定位高亮段落，使用 **潜台词化** 生成局部修改建议。
5. 对比前后 Diff，点击 **接受替换**（可随时撤销 / 重做或双击任意段落手动编辑），最后在顶部 **导出剧本 → Fountain 工业剧本**。

---

## 🔌 配置真实 AI（Live AI）

复制 `.env.example` 为 `.env.local` 并填入密钥后重启服务，或直接在页面右上角 **模型与创作模式** 面板中填写本页临时凭据：

```dotenv
AI_PROVIDER=deepseek
DEEPSEEK_API_KEY=your-api-key
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-chat
DEEPSEEK_EXTRA_BODY={"thinking":{"type":"disabled"}}
```

> **安全与联调说明**
> - 请勿将真实密钥或体验口令提交到仓库。本页凭据仅驻留页面内存，刷新即清除；生产环境默认关闭网页凭据入口。
> - 已适配 OpenAI、DeepSeek、Kimi、Claude、GLM 与自定义网关。**DeepSeek 已完成真实业务联调；其余供应商主要通过 Mock 协议测试验证。**
> - 完整配置详见 [模型配置指南 (docs/MODELS.md)](docs/MODELS.md)。

---

## 🏗 系统架构

```mermaid
flowchart LR
    A["创作底稿 & 意图<br/>(Premise / Cast / Duration)"] --> B["Next.js App Router<br/>/api/ai 网关"]
    B --> C{"Dual-Engine Router"}
    C -- "预置示例精确匹配" --> D["Demo Cache<br/>零密钥固定缓存"]
    C -- "自定义创作" --> E["Live AI Adapter<br/>OpenAI / DeepSeek / Claude / GLM"]
    E --> F["Zod Schema 校验<br/>+ 一次结构自愈修复"]
    D --> G["SceneBlock[] 原子数组"]
    F --> G
    G --> H["张力雷达分析<br/>lib/diagnostics.ts"]
    G --> I["外科手术锁段置换<br/>lib/scene.ts"]
    G --> J["Fountain / MD / TXT<br/>lib/fountain.ts"]
```

### 目录结构

```text
scenecraft/
├── app/                     # 工作台主界面 (page.tsx / globals.css) 与 AI Route Handlers
├── components/              # 模型设置弹窗 (ModelSettings) 与确认弹窗 (ConfirmDialog)
├── lib/
│   ├── ai.ts                # 提示词矩阵、缓存匹配、Zod 校验与一次自动结构修复
│   ├── diagnostics.ts       # v2.0 戏剧张力雷达分析与平淡过场识别
│   ├── fountain.ts          # v2.0 工业标准 Fountain 剧本序列化器
│   ├── model-provider.ts    # 多供应商协议适配、凭据隔离与错误处理
│   └── scene.ts             # 确定性块级切片置换、时长估算与多格式导出
├── store/                   # Zustand 稿件状态机、localStorage 持久化与 30 步撤销重做
├── types/                   # TypeScript 领域类型与 Zod v4 契约
├── tests/                   # 46 项自动化测试（领域逻辑、张力、Fountain、路由与协议 Mock）
├── scripts/                 # 真实模型联调与公开站验证脚本
├── RULEBOOK.md              # AI 工程师开发与架构红线手册 (v2.0)
└── docs/                    # 架构设计、PRD、决策记录、测试说明与联调证据
```

---

## ✅ 自动化验证

```bash
npm run typecheck   # TypeScript 严格类型检查
npm test            # 46 项自动化单元测试与协议测试（全绿）
npm run build       # Next.js 生产构建校验
```

真实模型联调脚本（会实际调用供应商并产生费用）：

```bash
npm run verify:live -- --provider deepseek --case shoes
npm run evaluate:live -- --provider deepseek
```

---

## 📋 能力边界与透明声明

- **灵活设定**：人物可自由增删（至少 1 位）；目标时长支持 15–600 秒，按时长动态调整初稿结构与输出预算。
- **本地单稿工作流**：当前浏览器自动保存一份工作稿，支持 Fountain / Markdown / TXT 导出；暂不包含账号同步、多作品库、多人协作或音视频生成。
- **人机分工**：结构边界、署名归属与锁段置换由程序强校验；文学感染力、道具连续性与情感分寸仍需创作者最终把关。
- **缓存隔离**：内置 2 套示例、6 份方向稿与 16 套精修均为固定 Demo Cache，改变人物或时长会自动切换 Live AI，绝不用无关缓存冒充真实生成。
- **线上部署说明**：本仓库提供原始 Next.js 实现；线上体验站使用保留相同核心页面与业务代码的 Cloudflare Workers 托管适配副本，本地与线上浏览器稿件相互独立。

---

## 📚 延伸文档

- [工程红线手册 (RULEBOOK.md)](RULEBOOK.md) — 5 道不可违背的架构红线与防错字典
- [系统架构说明 (docs/ARCHITECTURE.md)](docs/ARCHITECTURE.md) · [系统设计 (docs/SYSTEM_DESIGN.md)](docs/SYSTEM_DESIGN.md)
- [模型配置指南 (docs/MODELS.md)](docs/MODELS.md) · [测试与验证说明 (docs/TESTING.md)](docs/TESTING.md)
- [产品需求文档 (docs/PRD.md)](docs/PRD.md) · [版本路线图 (docs/ROADMAP.md)](docs/ROADMAP.md)
