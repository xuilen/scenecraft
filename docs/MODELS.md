# 模型配置

## 服务端环境变量

将项目根目录的 `.env.example` 复制为 `.env.local`。该文件被 Git 忽略，只填写在自己的环境中；环境修改后重启服务。

| 服务 | 密钥 | Base URL | 模型 | 协议 |
| --- | --- | --- | --- | --- |
| OpenAI | OPENAI_API_KEY | OPENAI_BASE_URL | OPENAI_MODEL | Chat Completions |
| DeepSeek | DEEPSEEK_API_KEY | DEEPSEEK_BASE_URL | DEEPSEEK_MODEL | Chat Completions |
| Kimi | MOONSHOT_API_KEY | MOONSHOT_BASE_URL | MOONSHOT_MODEL | Chat Completions |
| Claude | ANTHROPIC_API_KEY | ANTHROPIC_BASE_URL | ANTHROPIC_MODEL | 原生 Messages |
| GLM | GLM_API_KEY | GLM_BASE_URL | GLM_MODEL | Chat Completions |
| 自定义 | CUSTOM_AI_API_KEY | CUSTOM_AI_BASE_URL | CUSTOM_AI_MODEL | 可选两种协议 |

`AI_PROVIDER` 可取 openai、deepseek、kimi、claude、glm、custom。Kimi 兼容 KIMI_API_KEY，GLM 兼容 ZHIPU_API_KEY。模型名称、账户权限和支持参数需与实际服务匹配；适配器不保证任意模型都兼容。

自定义协议使用 `CUSTOM_AI_PROTOCOL=openai` 或 `anthropic`。Base URL 填 API 根路径，不包含完整的 chat/completions 或 messages 后缀；Messages 服务一般保留其 /v1 前缀。

## 网页独立配置

顶部“模型与创作模式”可选供应商、模型和“在网页配置密钥与地址”。填写本页独立密钥、Base URL 和协议，应用并检测后可继续创作。

- 凭据经本应用后端转发到目标模型，只保留在当前页面内存；不进入故事提示词或浏览器持久化。
- 关闭设置面板可继续使用，刷新页面后清除。它不修改服务器环境，也不会借用服务端密钥访问另一个地址。
- 开发环境默认开放；`AI_ALLOW_PAGE_KEYS=false` 可关闭。
- 生产环境默认关闭，设置 `AI_ALLOW_PAGE_KEYS=true` 才开放，且地址只能匹配官方默认或管理员配置的地址。
- 如设置 `AI_ACCESS_TOKEN`，真实创作和连接检测都需要体验口令，包括本页独立配置请求。

## 兼容参数

对应供应商前缀可设置：

- `*_JSON_MODE=false`：服务不支持 response_format 时关闭 JSON object 参数；提示词仍要求 JSON，返回后仍校验。
- `*_TOKEN_PARAMETER=max_tokens` 或 `max_completion_tokens`：选择该模型接受的输出预算参数。
- `*_EXTRA_BODY`：JSON 对象，仅允许 thinking、reasoning_effort、temperature、top_p，不可覆盖提示词、模型或鉴权。

例如模型支持时，可通过 `DEEPSEEK_EXTRA_BODY={"thinking":{"type":"disabled"}}` 关闭思考。不要把某模型的参数自动套用到其他模型。

`AI_TIMEOUT_MS` 的实际使用范围为 10–120 秒。应用不自动升级模型，格式或领域校验失败最多修复一次；传输和鉴权失败不进行盲目重试。

## 连接检测与完整业务

连接检测发送小型 JSON 请求，只验证鉴权、网络和基础结构响应。它不是完整创作流程或质量证明。

完整验证使用 `npm run verify:live -- --provider deepseek --case shoes`；依次调用方向、初稿、体检与局部改写，明确禁止缓存。使用方法与证据边界见 [验证说明](TESTING.md)。

真实模式默认关闭缓存降级。即使启用，也只允许精确匹配的示例，并显示 Fallback Cache。供应商密钥不会返回网页；重定向不自动跟随，避免向另一个地址转发凭据。
