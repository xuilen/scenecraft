# AI 工程师开发与自演进规则手册 (Engineering Rulebook & Lessons Learned)

> **适用范围**：SceneCraft 项目全域代码、提示词工程、状态机设计及后续参与的 AI Agents  
> **文档定位**：不可违背的架构红线、核心经验沉淀、防错字典与自学习迭代指南  
> **版本**：v2.0 (工业化规范版)  
> **生效时间**：2026-11-29  

---

## 1. 核心架构红线 (Non-Negotiable Invariants)

任何 AI 助手或人类工程师在向本代码库提交修改前，必须强制通过以下 5 道架构红线审查：

### 红线 1：原子化块级绝对不可变原则 (Atomic Block Invariance)
- **规则**：剧本必须由强类型的离散 `SceneBlock` 数组构成，每个 Block 拥有全局唯一且生命周期不可变的 `id`。
- **禁忌**：**绝对禁止**将整个剧本合并为单一字符串后让大模型进行全文重写！
- **防御**：局部修改（Surgical Revision）必须采用纯函数式数组切片置换：
  `nextBlocks = [...current.slice(0, start), ...replacements, ...current.slice(start + count)]`。未被选中的 Block 对象的内存引用、ID 和内容必须保持严格全等。

### 红线 2：影视视听语言外化 (Show, Don't Tell)
- **规则**：动作块（`type: "action"`）必须是摄影机能够拍到的物理动作、道具交互、眼神交锋或机位调度。
- **禁忌**：**绝对禁止**输出小说式内心独白（例如：“老林内心感到无比苦涩”、“他回想起了十年前那个雨夜”）。
- **标准**：心理活动必须通过具体道具与动作外化（例如：“老林用衣袖反复擦拭着那个早已干涸的保温杯，右手微微颤抖 [特写]”）。

### 红线 3：类型第一与 Zod 运行期双重闭环 (Type-First Contract)
- **规则**：前端业务类型（TypeScript）与后端网关（Zod Schemas）必须 100% 保持一一映射。
- **禁忌**：严禁在 Route Handler 或 Store 中使用 `any` 或松散无校验的 `Record<string, unknown>` 传递剧本数据。

### 红线 4：凭据物理级隔离与零泄露 (Credential Isolation)
- **规则**：用户在页面配置的自定义模型 API Key 仅保存在前端 React 状态内存中，页面刷新即销毁。
- **禁忌**：严禁在服务端持久化存储、日志打印或写入 Git 仓库任何用户的真实密钥或口令。

### 红线 5：测试全绿与 TDD 航标机制 (Zero Tolerance on Test Failure)
- **规则**：每一次增量修改前必须先跑全量测试；新增功能必须先建立测试用例导航。
- **指令**：修改后必须执行 `npm run typecheck` 与 `npm test`，通过率必须为 100%（0 失败、0 错误警告）。

---

## 2. 核心经验沉淀与防错字典 (Catalog of Pitfalls & Solutions)

本节记录了在真实工程迭代与模型联调中沉淀的典型踩坑案例，后续 AI 在生成代码或优化 Prompt 时必须直接吸收：

| 陷阱场景 (Pitfall) | 根因分析 (Root Cause) | 标准解决方案 (Defensive Pattern) |
| :--- | :--- | :--- |
| **Pitfall 1: 模型返回非法 Markdown 导致 JSON 解析失败** | 部分大模型喜欢用 ` ```json ... ``` ` 包裹返回内容，导致原生 `JSON.parse` 报错抛出 500。 | 在解析前必须经由自愈清洗管道（正则剥离前后缀代码块，去除 BOM 与不可见空白字符）。 |
| **Pitfall 2: 副语言括号多重嵌套与中英文混乱** | 模型输出经常包含双重括号 `（（冷笑））` 或英文括号混杂。 | 在 `formatParenthetical` 与 Fountain 序列化器中，统一采用正则 `replace(/[（）()]/g, '')` 剥离后再添加规范单括号。 |
| **Pitfall 3: 角色名与台词解耦导致对白丢失归属** | 将角色名做成独立段落块时，容易在局部置换时被单独删减，导致后续对白失去说话人。 | 将 `character` 属性直接绑定在 `dialogue` 和 `parenthetical` 块中，并在序列化时根据上下文自动合成符合规范的对白排版。 |
| **Pitfall 4: 局部替换时上下文段落漂移** | 用户只选了第 3 段，但大模型擅自把第 2 段的前因和第 4 段的后果合并到了修改建议里。 | 服务端在构造 Prompt 时，严格锁死 `targetBlockIds`，并在接收到响应后由前端断言校验替换长度与范围。 |
| **Pitfall 5: 真实 API 密钥缺失时页面直接白屏崩溃** | 未配置密钥的用户误操作点击生成，引发未捕获的 502/401 报错。 | 实现双通道网关（Dual-Engine Router），在无有效凭据时智能提供高保真 Demo Cache，并提供明确友好的配置指引弹窗。 |

---

## 3. AI 提示词矩阵设计标准 (Prompt Matrix Specification)

参与本项目的 AI Agents 在设计或调整 Prompt 时，必须遵循以下模板规范：

### 1. 结构化场景生成 Prompt 模板
```text
Role: Professional Short-Drama Screenplay Doctor.
Task: Write a high-tension, 1-3 minute single dramatic scene based on the chosen direction.

Core Constraints:
1. Output STRICT JSON adhering to the provided Schema.
2. SHOW, DON'T TELL: Zero internal monologue. Every emotion MUST be translated into physical blocking, gaze, or prop interaction.
3. INCLUDE SHOT HINTS: Add cinematic hints like [近景], [特写], [全景] to key actions.
4. SUBTEXT IN DIALOGUE: Characters must not explicitly state their true feelings; tension arises from unspoken motives.
```

### 2. 外科手术局部修改 Prompt 模板
```text
Role: Script Doctor (Surgical Revision Unit).
Target: Modifying EXCLUSIVELY the blocks matching targetBlockIds: {TARGET_IDS}.

Strict Boundaries:
- You are strictly forbidden from altering the events outside these target blocks.
- Applied Technique: {show_dont_tell | inject_subtext | tighten_pacing | custom}.
- Return strictly: { "diagnosticReason": "...", "proposedBlocks": [...] }.
```

---

## 4. 自动化回归与质量基线检查清单 (Agent Self-Check Protocol)

任何 Agent 在声称“任务完成”前，必须在终端自检并记录以下三项结果：
1. **类型零错误**：`npm run typecheck` 退出码必须为 0；
2. **测试全通过**：`npm test` 46+ 项自动化测试全绿；
3. **构建可执行**：`npm run build` 成功完成且无未处理的客户端 Hydration 错误。
