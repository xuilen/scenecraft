"use client";
import { useEffect, useState } from "react";
import {
  CheckCircle2,
  LoaderCircle,
  RefreshCw,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import type { Mode } from "@/types/scene";
import type { ModelMeta, ModelProfile, ProviderId } from "@/types/model";
import {
  pageConnectionSchema,
  type PageConnection,
  type ModelProtocol,
} from "@/types/model";

export interface ModelChoice {
  provider: ProviderId;
  model: string;
  allowFallback: boolean;
}
export interface ModelConfiguration {
  configured: boolean;
  requiresToken: boolean;
  defaultProvider: ProviderId;
  providers: ModelProfile[];
  pageConfigurationAllowed: boolean;
}
export function ModelSettings({
  configuration,
  selection,
  onChange,
  mode,
  onMode,
  onClose,
  onRefresh,
  token,
  onToken,
  pageConnection,
  onPageConnection,
}: {
  configuration: ModelConfiguration | null;
  selection: ModelChoice;
  onChange: (choice: ModelChoice) => void;
  mode: Mode;
  onMode: (mode: Mode) => void;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  token: string;
  onToken: (value: string) => void;
  pageConnection: PageConnection | null;
  onPageConnection: (value: PageConnection | null) => void;
}) {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{
    meta: ModelMeta;
    elapsed: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [keyDraft, setKeyDraft] = useState("");
  const [urlDraft, setUrlDraft] = useState("");
  const [protocolDraft, setProtocolDraft] = useState<ModelProtocol>("openai");
  const [jsonDraft, setJsonDraft] = useState(true);
  const [disableThinking, setDisableThinking] = useState(true);
  const selected = configuration?.providers.find(
    (p) => p.id === selection.provider,
  );
  useEffect(() => {
    setResult(null);
    setError("");
  }, [selection.provider, selection.model]);
  useEffect(() => {
    const shouldAutoOpen =
      !!configuration?.pageConfigurationAllowed &&
      !selected?.configured &&
      !pageConnection;
    setKeyDraft("");
    if (shouldAutoOpen) {
      setUrlDraft(selected?.baseURL || "");
      setProtocolDraft(selected?.protocol || "openai");
      setJsonDraft(selected?.jsonMode ?? true);
      setDisableThinking(selection.provider === "deepseek");
      setEditing(true);
    } else {
      setEditing(false);
    }
  }, [
    selection.provider,
    configuration?.pageConfigurationAllowed,
    selected?.configured,
    selected?.baseURL,
    selected?.protocol,
    selected?.jsonMode,
    pageConnection,
  ]);
  function openEditor() {
    setKeyDraft("");
    setUrlDraft(pageConnection?.baseURL || selected?.baseURL || "");
    setProtocolDraft(
      pageConnection?.protocol || selected?.protocol || "openai",
    );
    setJsonDraft(pageConnection?.jsonMode ?? selected?.jsonMode ?? true);
    setDisableThinking(
      pageConnection?.disableThinking ?? selection.provider === "deepseek",
    );
    setError("");
    setEditing(true);
  }
  function apply() {
    const parsed = pageConnectionSchema.safeParse({
      apiKey: keyDraft,
      baseURL: urlDraft,
      protocol: protocolDraft,
      jsonMode: jsonDraft,
      disableThinking,
    });
    if (!parsed.success || !selection.model.trim()) {
      setError(
        "请填写 API 密钥、Base URL 和完整模型名称。每次应用新配置需要重新填写密钥。",
      );
      return;
    }
    try {
      const url = new URL(parsed.data.baseURL);
      if (
        !["https:", "http:"].includes(url.protocol) ||
        url.username ||
        url.password ||
        url.search ||
        url.hash
      )
        throw new Error();
    } catch {
      setError("请填写不含凭据或查询参数的 HTTP(S) Base URL。");
      return;
    }
    onPageConnection(parsed.data);
    onMode("live");
    setKeyDraft("");
    setEditing(false);
    void check(parsed.data);
  }
  async function check(connection = pageConnection) {
    setChecking(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/ai/check", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          provider: selection.provider,
          ...(selection.model.trim() ? { model: selection.model.trim() } : {}),
          ...(connection ? { pageConnection: connection } : {}),
        }),
        signal: AbortSignal.timeout(130000),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "连接检测失败");
      setResult({ meta: body.meta, elapsed: body.elapsed });
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "连接检测失败，请重试。",
      );
    } finally {
      setChecking(false);
    }
  }
  return (
    <div
      className="mode-panel model-settings"
      role="dialog"
      aria-label="模型与创作模式"
    >
      <div className="panel-heading">
        <strong>模型与创作模式</strong>
        <button aria-label="关闭模式设置" onClick={onClose} disabled={checking}>
          <X size={16} />
        </button>
      </div>
      <p>示例无需密钥。真实创作调用你选择的服务和模型。</p>
      <div className="mode-switch">
        <button
          className={`mode-choice ${mode === "demo" ? "chosen" : ""}`}
          disabled={checking}
          onClick={() => onMode("demo")}
        >
          <Zap size={15} />
          示例缓存
        </button>
        <button
          className={`mode-choice ${mode === "live" ? "chosen" : ""}`}
          disabled={checking}
          onClick={() => onMode("live")}
        >
          <Sparkles size={15} />
          真实 AI
        </button>
      </div>
      <fieldset disabled={checking}>
        <label>
          模型服务
          <select
            aria-label="模型服务"
            value={selection.provider}
            onChange={(e) => {
              const provider = e.target.value as ProviderId;
              onChange({
                ...selection,
                provider,
                model:
                  configuration?.providers.find((p) => p.id === provider)
                    ?.model || "",
              });
            }}
          >
            {configuration?.providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
                {pageConnection && p.id === selection.provider
                  ? " · 本页已配置"
                  : p.configured
                    ? " · 服务端已配置"
                    : " · 未配置"}
              </option>
            ))}
          </select>
        </label>
        <label>
          模型名称
          <input
            aria-label="模型名称"
            maxLength={160}
            value={selection.model}
            placeholder={selected?.model || "填写账户可用的完整模型 ID"}
            onChange={(e) => onChange({ ...selection, model: e.target.value })}
          />
        </label>
        <div className="provider-info">
          <span>
            {pageConnection
              ? "正在使用本页配置"
              : selected?.configured
                ? "正在使用服务端配置"
                : "尚未配置密钥"}
          </span>
          <span>
            {(pageConnection?.protocol || selected?.protocol) === "anthropic"
              ? "Messages API"
              : "Chat Completions API"}
          </span>
          <small>
            {pageConnection?.baseURL || selected?.baseURL || "尚未设置接口地址"}
          </small>
        </div>
        {!configuration && (
          <p className="model-error" role="status">
            正在读取模型服务配置，如长时间未加载请点击下方“刷新配置”。
          </p>
        )}
        {configuration && !configuration.pageConfigurationAllowed && (
          <p className="model-error" role="status">
            当前运行模式未开放网页输入密钥。如需在网页直接配置 API Key，请在 <code>.env.local</code> 中设置 <code>AI_ALLOW_PAGE_KEYS=true</code> 后重启服务。
          </p>
        )}
        {configuration?.pageConfigurationAllowed && !editing && (
          <button type="button" className="outline wide" onClick={openEditor}>
            {pageConnection ? "重新配置本页服务" : "在网页配置密钥与地址"}
          </button>
        )}
        {editing && configuration?.pageConfigurationAllowed && (
          <div className="page-connection-editor">
            <strong>本页模型配置</strong>
            <p>
              密钥仅用于本页请求，不写入浏览器存储或服务端文件。刷新后需要重新填写。
            </p>
            <label>
              API 密钥
              <input
                type="password"
                aria-label="本页 API 密钥"
                autoComplete="off"
                maxLength={4096}
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder="填写该服务的密钥"
              />
            </label>
            <label>
              Base URL
              <input
                aria-label="本页 Base URL"
                maxLength={500}
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                placeholder="https://api.example.com/v1"
              />
            </label>
            <label>
              接口协议
              <select
                aria-label="本页接口协议"
                value={protocolDraft}
                onChange={(e) =>
                  setProtocolDraft(e.target.value as ModelProtocol)
                }
              >
                <option value="openai">Chat Completions（OpenAI 兼容）</option>
                <option value="anthropic">Messages（Anthropic 兼容）</option>
              </select>
            </label>
            {protocolDraft === "openai" && (
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={jsonDraft}
                  onChange={(e) => setJsonDraft(e.target.checked)}
                />
                使用 JSON 输出模式
              </label>
            )}
            {["deepseek", "custom"].includes(selection.provider) && (
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={disableThinking}
                  onChange={(e) => setDisableThinking(e.target.checked)}
                />
                关闭深度思考，减少等待与消耗
                {selection.provider === "custom" ? "（需接口支持）" : ""}
              </label>
            )}
            <div className="model-actions">
              <button
                type="button"
                className="outline"
                onClick={() => {
                  setEditing(false);
                  setKeyDraft("");
                }}
              >
                取消
              </button>
              <button type="button" className="primary" onClick={apply}>
                应用并检测连接
              </button>
            </div>
          </div>
        )}
        {pageConnection && !editing && (
          <button
            type="button"
            className="text-button wide"
            onClick={() => {
              onPageConnection(null);
              setResult(null);
              setError("");
            }}
          >
            清除此页密钥，使用服务端配置
          </button>
        )}
        {configuration?.requiresToken && (
          <label>
            体验口令
            <input
              type="password"
              value={token}
              onChange={(e) => onToken(e.target.value)}
              placeholder="仅保存在当前页面内存"
            />
          </label>
        )}
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={selection.allowFallback}
            onChange={(e) =>
              onChange({ ...selection, allowFallback: e.target.checked })
            }
          />
          失败时允许匹配的示例缓存降级
        </label>
      </fieldset>
      <div className="model-actions">
        <button
          className="outline"
          disabled={checking}
          onClick={() => void onRefresh()}
        >
          <RefreshCw size={14} />
          刷新配置
        </button>
        <button
          className="primary"
          disabled={
            checking ||
            (!pageConnection && !selected?.configured) ||
            !selection.model.trim()
          }
          onClick={() => void check()}
        >
          {checking ? (
            <LoaderCircle className="spin" size={14} />
          ) : (
            <Sparkles size={14} />
          )}
          检测连接
        </button>
      </div>
      {checking && <p role="status">正在向所选模型发送小型 JSON 测试请求…</p>}
      {error && (
        <p className="model-error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <div className="connection-result" role="status">
          <CheckCircle2 size={16} />
          <span>
            真实连接检测通过 · {(result.elapsed / 1000).toFixed(1)}s<br />
            <strong>
              {result.meta.providerLabel} / {result.meta.model}
            </strong>
            <small>仅证明连接和 JSON 输出；完整剧本联调另行验证。</small>
          </span>
        </div>
      )}
      <small>
        {pageConnection
          ? "本页密钥会经本应用服务端转发至你填写的模型接口；关闭或刷新页面后清除。"
          : configuration?.pageConfigurationAllowed
            ? "可使用已有服务端配置，或在网页填写自己的服务。本页密钥不会保存到磁盘。"
            : "本站未开放网页密钥配置，由管理员维护服务端设置。"}
        检测连接会实际调用模型。
      </small>
      <button
        className="text-button wide"
        disabled={checking}
        onClick={onClose}
      >
        完成设置
      </button>
    </div>
  );
}
