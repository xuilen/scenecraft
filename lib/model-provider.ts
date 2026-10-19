import OpenAI from "openai";
import { z } from "zod";
import {
  providerSchema,
  type ModelMeta,
  type ModelProfile,
  type ProviderId,
  type PageConnection,
} from "@/types/model";

const definitions: Record<
  ProviderId,
  {
    label: string;
    prefix: string;
    url: string;
    model: string;
    protocol: "openai" | "anthropic";
  }
> = {
  openai: {
    label: "GPT / OpenAI",
    prefix: "OPENAI",
    url: "https://api.openai.com/v1",
    model: "gpt-4.1-mini",
    protocol: "openai",
  },
  deepseek: {
    label: "DeepSeek",
    prefix: "DEEPSEEK",
    url: "https://api.deepseek.com",
    model: "deepseek-flash",
    protocol: "openai",
  },
  kimi: {
    label: "Kimi / Moonshot",
    prefix: "MOONSHOT",
    url: "https://api.moonshot.cn/v1",
    model: "kimi-k2.6",
    protocol: "openai",
  },
  claude: {
    label: "Claude / Anthropic",
    prefix: "ANTHROPIC",
    url: "https://api.anthropic.com/v1",
    model: "",
    protocol: "anthropic",
  },
  glm: {
    label: "GLM / 智谱",
    prefix: "GLM",
    url: "https://open.bigmodel.cn/api/paas/v4",
    model: "",
    protocol: "openai",
  },
  custom: {
    label: "自定义服务",
    prefix: "CUSTOM_AI",
    url: "",
    model: "",
    protocol: "openai",
  },
};
const clean = (value: string | undefined) => value?.trim() || "";
const env = (id: ProviderId, suffix: string) =>
  clean(process.env[`${definitions[id].prefix}_${suffix}`]);
function apiKey(id: ProviderId) {
  return (
    env(id, "API_KEY") ||
    (id === "kimi"
      ? clean(process.env.KIMI_API_KEY)
      : id === "glm"
        ? clean(process.env.ZHIPU_API_KEY)
        : "")
  );
}
export function defaultProvider(): ProviderId {
  const explicit = providerSchema.safeParse(process.env.AI_PROVIDER);
  if (explicit.success) return explicit.data;
  return (
    (Object.keys(definitions) as ProviderId[]).find((id) => !!apiKey(id)) ||
    "openai"
  );
}
export class ModelError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 502,
    public meta?: ModelMeta,
  ) {
    super(message);
    this.name = "ModelError";
  }
}
export function profile(id: ProviderId): ModelProfile {
  const d = definitions[id];
  const protocol =
    id === "custom" && env(id, "PROTOCOL") === "anthropic"
      ? "anthropic"
      : d.protocol;
  const baseURL = (env(id, "BASE_URL") || d.url).replace(/\/+$/, "");
  const configured = !!apiKey(id) && !!baseURL;
  const timeout = Number(process.env.AI_TIMEOUT_MS || 60000);
  return {
    id,
    label: d.label,
    protocol,
    model: env(id, "MODEL") || d.model,
    baseURL,
    configured,
    jsonMode: protocol === "openai" && env(id, "JSON_MODE") !== "false",
    timeoutMs: Math.min(
      120000,
      Math.max(10000, Number.isFinite(timeout) ? timeout : 60000),
    ),
  };
}
export function modelProfiles() {
  return (Object.keys(definitions) as ProviderId[]).map(profile);
}
export function pageConfigurationAllowed() {
  return (
    process.env.AI_ALLOW_PAGE_KEYS === "true" ||
    (process.env.NODE_ENV !== "production" &&
      process.env.AI_ALLOW_PAGE_KEYS !== "false")
  );
}
function resolve(
  selection: { provider?: ProviderId; model?: string },
  connection?: PageConnection,
) {
  const server = profile(selection.provider ?? defaultProvider());
  if (connection && !pageConfigurationAllowed())
    throw new ModelError(
      "PAGE_CONFIG_DISABLED",
      "当前站点未开放网页密钥配置，请使用服务端配置。",
      403,
    );
  // A browser-supplied endpoint ALWAYS needs its own key. Never send an env key there.
  const p = connection
    ? {
        ...server,
        baseURL: connection.baseURL.replace(/\/+$/, ""),
        protocol: connection.protocol,
        jsonMode: connection.protocol === "openai" && connection.jsonMode,
        configured: !!connection.apiKey.trim(),
      }
    : server;
  if (!p.configured)
    throw new ModelError(
      "NOT_CONFIGURED",
      `${p.label} 尚未配置服务端密钥或接口地址。`,
      503,
    );
  const model = selection.model?.trim() || p.model;
  if (!model)
    throw new ModelError(
      "MODEL_REQUIRED",
      `请填写 ${p.label} 账户可用的模型名称。`,
      400,
    );
  try {
    const url = new URL(p.baseURL);
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      throw new Error();
  } catch {
    throw new ModelError(
      "INVALID_ENDPOINT",
      "服务端接口地址无效，请填写不含凭据、查询参数的 HTTP(S) Base URL。",
      503,
    );
  }
  if (
    connection &&
    process.env.NODE_ENV === "production" &&
    ![server.baseURL, definitions[p.id].url].filter(Boolean).includes(p.baseURL)
  )
    throw new ModelError(
      "ENDPOINT_NOT_ALLOWED",
      "公开部署仅允许管理员配置或供应商默认的接口地址。自定义地址请由管理员配置。",
      400,
    );
  return {
    ...p,
    model,
    credential: connection ? connection.apiKey.trim() : apiKey(p.id),
  };
}
function extraBody(id: ProviderId): Record<string, unknown> {
  const raw = env(id, "EXTRA_BODY");
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ModelError(
      "INVALID_CONFIG",
      "服务端 EXTRA_BODY 不是有效 JSON。",
      503,
    );
  }
  if (!parsed || Array.isArray(parsed) || typeof parsed !== "object")
    throw new ModelError(
      "INVALID_CONFIG",
      "EXTRA_BODY 必须是一个 JSON 对象。",
      503,
    );
  const allowed = ["thinking", "reasoning_effort", "temperature", "top_p"];
  if (Object.keys(parsed).some((key) => !allowed.includes(key)))
    throw new ModelError(
      "INVALID_CONFIG",
      "EXTRA_BODY 仅允许 thinking、reasoning_effort、temperature、top_p。",
      503,
    );
  return parsed as Record<string, unknown>;
}
export function safeModelError(error: unknown): ModelError {
  if (error instanceof ModelError) return error;
  const status = error instanceof OpenAI.APIError ? error.status : undefined;
  if (status === 401 || status === 403)
    return new ModelError(
      "AUTH_ERROR",
      "模型服务鉴权失败，请检查该供应商的密钥和调用权限。",
      502,
    );
  if (status === 402)
    return new ModelError(
      "QUOTA_ERROR",
      "模型服务余额不足或配额不可用，请检查供应商账户。",
      502,
    );
  if (status === 404)
    return new ModelError(
      "MODEL_NOT_FOUND",
      "模型或接口不存在，请检查模型名称和 Base URL。",
      502,
    );
  if (status === 429)
    return new ModelError(
      "RATE_LIMIT",
      "模型服务限流或配额不足，请稍后重试。",
      429,
    );
  if (status === 400 || status === 422)
    return new ModelError(
      "PARAMETER_ERROR",
      "模型不接受当前参数，请检查模型名、JSON 模式、token 参数或 EXTRA_BODY。",
      502,
    );
  if (
    error instanceof Error &&
    /timeout|timed out/i.test(error.name + " " + error.message)
  )
    return new ModelError(
      "TIMEOUT",
      "模型请求超时，原稿已保留。可稍后重试或换用更快的模型。",
      504,
    );
  return new ModelError(
    "UPSTREAM_ERROR",
    "模型服务没有返回可用响应，请检查网络和服务状态后重试。",
    502,
  );
}
const anthropicWire = z.object({
  id: z.string().optional(),
  model: z.string(),
  stop_reason: z.string().nullable(),
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
  usage: z
    .object({
      input_tokens: z.number().optional(),
      output_tokens: z.number().optional(),
    })
    .optional(),
});
export async function callModel(
  selection: { provider?: ProviderId; model?: string },
  messages: { system: string; user: string },
  options: {
    signal?: AbortSignal;
    maxTokens?: number;
    connection?: PageConnection;
  } = {},
) {
  const p = resolve(selection, options.connection);
  const extra = options.connection
    ? ["deepseek", "custom"].includes(p.id) &&
      options.connection.disableThinking
      ? { thinking: { type: "disabled" } }
      : {}
    : extraBody(p.id);
  const maxTokens = options.maxTokens ?? 8192;
  const signal = options.signal
    ? AbortSignal.any([options.signal, AbortSignal.timeout(p.timeoutMs)])
    : AbortSignal.timeout(p.timeoutMs);
  try {
    if (p.protocol === "anthropic") {
      const response = await fetch(`${p.baseURL}/messages`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": p.credential,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: p.model,
          max_tokens: maxTokens,
          system: messages.system,
          messages: [{ role: "user", content: messages.user }],
          ...extra,
        }),
        signal,
        redirect: "manual",
      });
      if (!response.ok)
        throw new OpenAI.APIError(
          response.status,
          undefined,
          undefined,
          response.headers,
        );
      const parsed = anthropicWire.safeParse(await response.json());
      if (!parsed.success)
        throw new ModelError(
          "INVALID_RESPONSE",
          "Claude 接口返回的响应结构无效。",
        );
      const data = parsed.data;
      if (data.stop_reason !== "end_turn")
        throw new ModelError(
          data.stop_reason === "max_tokens" ? "TRUNCATED" : "REFUSED",
          "模型未完成输出或拒绝本次请求，请调整模型、预算或内容后重试。",
        );
      const content = data.content
        .filter((c) => c.type === "text")
        .map((c) => c.text ?? "")
        .join("");
      if (!content.trim())
        throw new ModelError("EMPTY_RESPONSE", "模型只返回了空内容，请重试。");
      return {
        content,
        meta: {
          provider: p.id,
          providerLabel: p.label,
          model: data.model,
          requestedModel: p.model,
          protocol: p.protocol,
          requestId: data.id,
          inputTokens: data.usage?.input_tokens,
          outputTokens: data.usage?.output_tokens,
        } satisfies ModelMeta,
      };
    }
    const client = new OpenAI({
      apiKey: p.credential,
      baseURL: p.baseURL,
      timeout: p.timeoutMs,
      maxRetries: 0,
      // Workers supports manual/follow. Reject 3xx through the SDK's non-2xx
      // handling instead of following a redirect with provider credentials.
      fetchOptions: { redirect: "manual" },
    });
    const modern =
      env(p.id, "TOKEN_PARAMETER") === "max_completion_tokens" ||
      (p.id === "openai" && env(p.id, "TOKEN_PARAMETER") !== "max_tokens");
    const completion = await client.chat.completions.create(
      {
        model: p.model,
        messages: [
          { role: "system", content: messages.system },
          { role: "user", content: messages.user },
        ],
        ...(p.jsonMode
          ? { response_format: { type: "json_object" as const } }
          : {}),
        ...(modern
          ? { max_completion_tokens: maxTokens }
          : { max_tokens: maxTokens }),
        ...extra,
      },
      { signal },
    );
    const choice = completion.choices[0];
    if (!choice || choice.finish_reason !== "stop" || choice.message.refusal)
      throw new ModelError(
        choice?.finish_reason === "length" ? "TRUNCATED" : "REFUSED",
        "模型输出被截断或拒绝，请调整模型、预算或内容后重试。",
      );
    if (!choice.message.content?.trim())
      throw new ModelError(
        "EMPTY_RESPONSE",
        "模型只返回了空内容，请关闭思考模式、增加预算或重试。",
      );
    return {
      content: choice.message.content,
      meta: {
        provider: p.id,
        providerLabel: p.label,
        model: completion.model || p.model,
        requestedModel: p.model,
        protocol: p.protocol,
        requestId: completion.id,
        inputTokens: completion.usage?.prompt_tokens,
        outputTokens: completion.usage?.completion_tokens,
      } satisfies ModelMeta,
    };
  } catch (error) {
    if (options.signal?.aborted) throw error;
    const failure = error as {
      name?: string;
      status?: number;
      cause?: { name?: string; code?: string };
    };
    console.error("Model request failed", {
      provider: p.id,
      name: failure.name,
      status: failure.status,
      causeName: failure.cause?.name,
      causeCode: failure.cause?.code,
    });
    if (signal.aborted)
      throw new ModelError(
        "TIMEOUT",
        "模型请求超时，原稿已保留。可稍后重试或换用更快的模型。",
        504,
      );
    throw safeModelError(error);
  }
}
export function parseModelJSON(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  try {
    return JSON.parse(fenced ? fenced[1] : trimmed);
  } catch {
    throw new ModelError(
      "INVALID_JSON",
      "模型返回的内容不是完整 JSON，请重试。",
    );
  }
}
