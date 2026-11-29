"use client";
import { useEffect, useRef, useState } from "react";
import { ZodError } from "zod";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Clapperboard,
  Download,
  FileCode2,
  FileText,
  History,
  LayoutList,
  Lightbulb,
  LoaderCircle,
  LockKeyhole,
  Plus,
  Redo2,
  RotateCcw,
  ScanLine,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  WandSparkles,
  X,
  Zap,
} from "lucide-react";
import { useSceneStore } from "@/store/useSceneStore";
import { presets } from "@/lib/golden-presets";
import {
  constraints,
  exportScript,
  targetSlice,
  sameData,
  formatParenthetical,
} from "@/lib/scene";
import { analyzeSceneTension } from "@/lib/diagnostics";
import { rewriteOptions } from "@/lib/rewrite-options";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  ModelSettings,
  type ModelConfiguration,
  type ModelChoice,
} from "@/components/ModelSettings";
import {
  providerSchema,
  type ModelMeta,
  type PageConnection,
} from "@/types/model";
import {
  durationToSeconds,
  durationFromSeconds,
  durationInputValue,
  formatDuration,
  MIN_DURATION_SECONDS,
  MAX_DURATION_SECONDS,
} from "@/lib/creative-settings";
import type {
  ConflictDirection,
  RevisionProposal,
  SceneBlock,
  AIAction,
  CreativeIntent,
} from "@/types/scene";
import { blockSchema, intentSchema, responseSchemas } from "@/types/scene";

const chips = rewriteOptions.map((option) => option.instruction);
const labels: Record<SceneBlock["type"], string> = {
  scene_heading: "场景",
  action: "动作",
  dialogue: "对白",
  parenthetical: "神态",
};
type Notes = { blockId: string; reason: string }[];
function BlockText({ block }: { block: SceneBlock }) {
  return (
    <>
      {block.character && <span className="character">{block.character}</span>}
      <p>
        {block.shotHint && <span className="shot-hint">{block.shotHint}</span>}
        {block.type === "parenthetical"
          ? formatParenthetical(block.content)
          : block.content}
      </p>
    </>
  );
}

export default function Studio() {
  const s = useSceneStore();
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<"card" | "industry">("card");
  const [instruction, setInstruction] = useState<string>(chips[0]);
  const [proposal, setProposal] = useState<RevisionProposal | null>(null);
  const [notes, setNotes] = useState<Notes>([]);
  const [diagnosed, setDiagnosed] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [source, setSource] = useState("Demo Cache");
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [edit, setEdit] = useState<SceneBlock | null>(null);
  const [modePanel, setModePanel] = useState(false);
  const [exportMenu, setExportMenu] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const [configuration, setConfiguration] = useState<ModelConfiguration | null>(
    null,
  );
  const [modelChoice, setModelChoice] = useState<ModelChoice>({
    provider: "openai",
    model: "",
    allowFallback: false,
  });
  const [modelMeta, setModelMeta] = useState<ModelMeta | null>(null);
  // Credentials are deliberately excluded from the modelChoice localStorage effect.
  const [pageConnection, setPageConnection] = useState<PageConnection | null>(
    null,
  );
  const configured =
    !!pageConnection ||
    (configuration?.providers.find((p) => p.id === modelChoice.provider)
      ?.configured ??
      false);
  const [token, setToken] = useState("");
  const [resetId, setResetId] = useState<string | null>(null);
  const [removeCharacterIndex, setRemoveCharacterIndex] = useState<
    number | null
  >(null);
  const [storageError, setStorageError] = useState(false);
  const [retry, setRetry] = useState<AIAction | null>(null);
  const [history, setHistory] = useState(false);
  const [clearHistoryConfirm, setClearHistoryConfirm] = useState(false);
  const [deletedRecords, setDeletedRecords] = useState<
    RevisionProposal[] | null
  >(null);
  const [intentOpen, setIntentOpen] = useState(false);
  const requestLock = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const check = constraints(s.blocks, s.intent);
  function deleteRecord(record: RevisionProposal) {
    s.removeProposal(record.id);
    setDeletedRecords([record]);
  }
  function clearHistoryRecords() {
    setDeletedRecords(s.proposals);
    s.clearProposals();
    setClearHistoryConfirm(false);
  }
  useEffect(() => {
    setDeletedRecords(null);
  }, [s.presetId, s.intent.premise]);
  const durationSeconds = durationToSeconds(s.intent.durationTarget);
  const durationValid =
    Number.isInteger(durationSeconds) &&
    durationSeconds >= MIN_DURATION_SECONDS &&
    durationSeconds <= MAX_DURATION_SECONDS;

  function updateCreativeSettings(intent: CreativeIntent) {
    if (sameData(s.intent, intent)) return;
    s.setIntent(intent);
    if (s.mode === "demo") {
      s.setMode("live");
      setNotice(
        "设定已更新，已切换真实 AI。示例缓存仅对应原始人物和时长；已有稿件保留。",
      );
    }
  }
  function addCharacter() {
    let n = s.intent.characters.length + 1;
    while (s.intent.characters.some((c) => c.name === `人物 ${n}`)) n++;
    updateCreativeSettings({
      ...s.intent,
      characters: [
        ...s.intent.characters,
        { name: `人物 ${n}`, surfaceGoal: "", hiddenMotive: "" },
      ],
    });
  }
  function deleteCharacter(index: number) {
    if (s.intent.characters.length <= 1) return;
    updateCreativeSettings({
      ...s.intent,
      characters: s.intent.characters.filter((_, i) => i !== index),
    });
    setRemoveCharacterIndex(null);
  }
  function requestRemoveCharacter(index: number) {
    if (s.blocks.some((b) => b.character === s.intent.characters[index]?.name))
      setRemoveCharacterIndex(index);
    else deleteCharacter(index);
  }
  async function refreshConfiguration(initial = false) {
    try {
      const response = await fetch("/api/ai");
      if (!response.ok) throw new Error();
      const config: ModelConfiguration = await response.json();
      setConfiguration(config);
      setModelChoice((previous) => {
        if (!initial)
          return {
            ...previous,
            model:
              previous.model ||
              config.providers.find((p) => p.id === previous.provider)?.model ||
              "",
          };
        try {
          const saved = JSON.parse(
            localStorage.getItem("scenecraft-model") || "null",
          );
          if (
            saved &&
            providerSchema.safeParse(saved.provider).success &&
            typeof saved.model === "string" &&
            saved.model.length <= 160
          )
            return {
              provider: saved.provider,
              model: saved.model,
              allowFallback: saved.allowFallback === true,
            };
        } catch {}
        const selected = config.providers.find(
          (p) => p.id === config.defaultProvider,
        );
        return {
          provider: config.defaultProvider,
          model: selected?.model || "",
          allowFallback: false,
        };
      });
    } catch {
      setError("无法读取模型服务配置，请稍后刷新设置。");
    }
  }
  useEffect(() => {
    setReady(true);
    try {
      localStorage.setItem("scenecraft-check", "1");
      localStorage.removeItem("scenecraft-check");
    } catch {
      setStorageError(true);
    }
    void refreshConfiguration(true);
    const onStorageError = () => setStorageError(true);
    window.addEventListener("scenecraft-storage-error", onStorageError);
    return () => {
      abortRef.current?.abort();
      window.removeEventListener("scenecraft-storage-error", onStorageError);
    };
  }, []);
  useEffect(() => {
    if (configuration)
      try {
        localStorage.setItem("scenecraft-model", JSON.stringify(modelChoice));
      } catch {}
  }, [modelChoice, configuration]);
  useEffect(() => {
    setProposal(null);
    setNotes([]);
    setDiagnosed(false);
    setSelected((ids) => ids.filter((id) => s.blocks.some((b) => b.id === id)));
  }, [s.blocks]);
  useEffect(() => {
    setProposal(null);
  }, [s.intent]);
  useEffect(() => {
    if (!exportMenu) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setExportMenu(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExportMenu(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [exportMenu]);

  async function call(action: AIAction) {
    if (requestLock.current) return;
    let current = useSceneStore.getState();
    const valid = intentSchema.safeParse(current.intent);
    if (!valid.success) {
      setError(
        valid.error.issues[0]?.message === "人物姓名不能重复"
          ? "人物姓名不能重复，请为每位人物设置不同的名字。"
          : valid.error.issues.some(
                (issue) => issue.path[0] === "durationTarget",
              )
            ? "目标时长请填写 15–600 的整数秒。它是创作目标，不是精确计时。"
            : "请填写点子、场地、情绪基调，以及每个人物的姓名和行动目标。",
      );
      return;
    }
    if (!sameData(current.intent, valid.data)) {
      s.setIntent(valid.data);
      current = useSceneStore.getState();
    }
    if (action === "script" && !current.intent.selectedDirection) {
      setError("请先确认一个冲突方向。");
      return;
    }
    let original: SceneBlock[] = [];
    if (action === "revise") {
      try {
        original = targetSlice(current.blocks, selected).original;
      } catch (e) {
        setError((e as Error).message);
        return;
      }
      if (!instruction.trim()) {
        setError("请填写修改意见。");
        return;
      }
    }
    requestLock.current = true;
    setModePanel(false);
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(action);
    setError("");
    setNotice("");
    setRetry(null);
    const before = {
      blocks: current.blocks,
      intent: current.intent,
      mode: current.mode,
    };
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action,
          mode: current.mode,
          provider: modelChoice.provider,
          ...(modelChoice.model.trim()
            ? { model: modelChoice.model.trim() }
            : {}),
          allowFallback: modelChoice.allowFallback,
          ...(pageConnection ? { pageConnection } : {}),
          intent: current.intent,
          ...(["revise", "diagnose"].includes(action)
            ? { blocks: current.blocks }
            : {}),
          ...(action === "revise"
            ? { targetBlockIds: selected, instruction }
            : {}),
        }),
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(250000),
        ]),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "请求失败");
      const now = useSceneStore.getState();
      if (
        !sameData(
          { blocks: now.blocks, intent: now.intent, mode: now.mode },
          before,
        )
      )
        throw new Error("创作内容已经变化，请重新请求。");
      setSource(body.source);
      setElapsed(body.elapsed);
      setNotice(body.notice || "");
      setModelMeta(body.meta || null);
      if (action === "directions") {
        const data = responseSchemas.directions.parse(body.data);
        s.setDirections(data.directions);
      } else if (action === "script") {
        const data = responseSchemas.script.parse(body.data);
        s.setScript(data.title, data.blocks);
      } else if (action === "diagnose") {
        const data = responseSchemas.diagnose.parse(body.data);
        setNotes(data.notes);
        setDiagnosed(true);
      } else {
        const data = responseSchemas.revise.parse(body.data);
        setProposal({
          id: crypto.randomUUID(),
          targetBlockIds: [...selected],
          userInstruction: instruction,
          diagnosticReason: data.diagnosticReason,
          originalBlocks: original,
          proposedBlocks: data.proposedBlocks.map((b) => ({
            ...b,
            id: crypto.randomUUID(),
          })),
          status: "pending",
          createdAt: Date.now(),
        });
      }
    } catch (e) {
      if (controller.signal.aborted) setNotice("已取消本次请求，原文已保留。");
      else {
        setError(
          e instanceof ZodError
            ? "返回结果格式不正确，原文已保留，请重试。"
            : e instanceof Error && e.name === "TimeoutError"
              ? "等待 AI 超时，原文已保留。可以重试。"
              : e instanceof Error
                ? e.message
                : "网络暂时不可用，请重试",
        );
        setRetry(action);
      }
    } finally {
      setBusy("");
      requestLock.current = false;
      abortRef.current = null;
    }
  }
  function reset(id: string) {
    if (id === "custom") s.newStory();
    else s.reset(id);
    setSelected([]);
    setProposal(null);
    setEdit(null);
    setNotes([]);
    setError("");
    setNotice("");
    setSource(id === "custom" ? "Live AI" : "Demo Cache");
    setElapsed(null);
    setModelMeta(null);
    setResetId(null);
    setRetry(null);
    setInstruction(chips[0]);
    setDiagnosed(false);
    if (id === "custom") {
      setIntentOpen(true);
      setNotice(
        "写下你的故事，并补充场地与人物目标。自定义生成需要配置真实 AI。",
      );
    }
  }
  function select(id: string, shift = false) {
    if (busy || edit || proposal) return;
    if (shift && selected.length) {
      const a = s.blocks.findIndex((b) => b.id === selected[0]),
        b = s.blocks.findIndex((b) => b.id === id);
      if (Math.abs(a - b) > 2) {
        setNotice("一次最多精修 3 个连续段落。");
        return;
      }
      setSelected(
        s.blocks.slice(Math.min(a, b), Math.max(a, b) + 1).map((b) => b.id),
      );
    } else setSelected(selected.length === 1 && selected[0] === id ? [] : [id]);
  }
  function revise() {
    void call("revise");
  }
  function navigate(stage: "idea" | "directions" | "script") {
    if (busy || edit) return;
    setProposal(null);
    setSelected([]);
    setError("");
    setNotice("");
    setRetry(null);
    s.setStage(stage);
  }
  function extendSelection(direction: -1 | 1) {
    if (!selected.length || selected.length >= 3) return;
    const edge = s.blocks.findIndex(
      (b) => b.id === (direction === -1 ? selected[0] : selected.at(-1)),
    );
    const next = s.blocks[edge + direction];
    if (!next) return;
    setSelected(
      direction === -1 ? [next.id, ...selected] : [...selected, next.id],
    );
  }
  function download(format: "md" | "txt" | "fountain") {
    const ext = format === "fountain" ? "fountain" : format;
    const mime = format === "fountain" ? "text/vnd.fountain;charset=utf-8" : "text/plain;charset=utf-8";
    const url = URL.createObjectURL(
      new Blob([exportScript(s.title, s.intent, s.blocks, format)], {
        type: mime,
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `${s.title.replace(/[<>:"/\\|?*]/g, "_") || "一幕成戏"}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice(format === "fountain" ? "Fountain 工业剧本已导出。" : "作品已导出。");
  }
  function saveBlock() {
    if (!edit) return;
    const result = blockSchema.safeParse(edit);
    if (!result.success) {
      setError("正文不能为空；对白与神态必须选择人物。");
      return;
    }
    const clean = {
      ...result.data,
      ...(!["dialogue", "parenthetical"].includes(edit.type)
        ? { character: undefined }
        : {}),
    };
    s.commit(s.blocks.map((b) => (b.id === edit.id ? clean : b)));
    setEdit(null);
    setError("");
  }
  const patchDirection = (key: keyof ConflictDirection, value: string) => {
    if (s.intent.selectedDirection)
      s.choose({ ...s.intent.selectedDirection, [key]: value });
  };
  if (!ready)
    return (
      <main className="loading">
        <Clapperboard size={36} />
        <p>正在打开你的工作台…</p>
      </main>
    );
  return (
    <div className="studio">
      <header className="topbar">
        <a className="brand" href="/" aria-label="一幕成戏首页">
          <span className="brand-icon">
            <Clapperboard size={21} />
          </span>
          <strong>
            <span className="brand-title-row">
              一幕成戏
              <em className="version-pill">v2.0</em>
            </span>
            <span className="brand-sub">SCENECRAFT STUDIO</span>
          </strong>
        </a>
        <div className="project-name">
          <span className="divider" />
          <input
            aria-label="作品标题"
            maxLength={80}
            value={s.title}
            disabled={!!busy}
            onChange={(e) => s.setTitle(e.target.value)}
          />
          <span className="draft">草稿</span>
          <button
            className="new-story text-button"
            disabled={!!busy || !!edit}
            onClick={() => setResetId("custom")}
          >
            <Plus size={14} />
            新故事
          </button>
        </div>
        <div className="top-actions">
          <button
            className={`mode-badge ${s.mode}`}
            onClick={() => setModePanel(!modePanel)}
            disabled={!!busy}
            title="点击切换模式或配置 AI API 密钥与地址"
          >
            <span className="status-dot" />
            <Settings2 size={13} />
            {s.mode === "demo"
              ? "示例缓存 · 配置 AI"
              : source === "Fallback Cache"
                ? "缓存降级 · 配置 AI"
                : configured
                  ? "真实 AI · 已配置"
                  : "真实 AI · 点击配置 Key"}
            <ChevronDown size={13} />
          </button>
          <span className="desktop-only saved">
            {storageError ? "本地保存不可用" : "本地自动保存"}
          </span>
          <div className="undo-group">
            <button
              aria-label="撤销"
              title="撤销"
              disabled={!s.undoStack.length || !!busy || !!edit}
              onClick={() => s.undo()}
            >
              <Undo2 size={17} />
            </button>
            <button
              aria-label="重做"
              title="重做"
              disabled={!s.redoStack.length || !!busy || !!edit}
              onClick={() => s.redo()}
            >
              <Redo2 size={17} />
            </button>
          </div>
          <div className="export-dropdown" ref={exportMenuRef}>
            <button
              type="button"
              className="export-btn"
              disabled={!s.blocks.length || !!edit}
              aria-haspopup="menu"
              aria-expanded={exportMenu}
              onClick={() => setExportMenu((open) => !open)}
              title="导出当前剧本（支持 Fountain / Markdown / 纯文本）"
            >
              <Download size={14} />
              <span>导出剧本</span>
              <ChevronDown size={13} />
            </button>
            {exportMenu && (
              <div className="export-menu" role="menu" aria-label="选择导出格式">
                <button
                  type="button"
                  role="menuitem"
                  className="export-menu-item featured"
                  onClick={() => {
                    setExportMenu(false);
                    download("fountain");
                  }}
                >
                  <FileCode2 size={15} />
                  <span>
                    <strong>Fountain 工业剧本</strong>
                    <small>.fountain · 兼容 Final Draft / Highland</small>
                  </span>
                  <em>推荐</em>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="export-menu-item"
                  onClick={() => {
                    setExportMenu(false);
                    download("md");
                  }}
                >
                  <FileText size={15} />
                  <span>
                    <strong>Markdown 排版稿</strong>
                    <small>.md · 适合 Notion / 团队审阅</small>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="export-menu-item"
                  onClick={() => {
                    setExportMenu(false);
                    download("txt");
                  }}
                >
                  <FileText size={15} />
                  <span>
                    <strong>纯文本阅读稿</strong>
                    <small>.txt · 轻量分发与打印</small>
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      {modePanel && (
        <ModelSettings
          configuration={configuration}
          selection={modelChoice}
          onChange={(choice) => {
            if (choice.provider !== modelChoice.provider)
              setPageConnection(null);
            setModelChoice(choice);
          }}
          pageConnection={pageConnection}
          onPageConnection={setPageConnection}
          mode={s.mode}
          onMode={(mode) => {
            s.setMode(mode);
            setProposal(null);
            setSource(mode === "demo" ? "Demo Cache" : "Live AI");
            setModelMeta(null);
            setElapsed(null);
          }}
          onClose={() => setModePanel(false)}
          onRefresh={() => refreshConfiguration()}
          token={token}
          onToken={setToken}
        />
      )}
      <div className="workspace-banner">
        <div>
          <span className="eyebrow">THE SCENE STUDIO</span>
          <h1>
            把一个念头，写成一场戏<span>。</span>
          </h1>
        </div>
        <p>
          你决定故事的方向。
          <br />
          AI 帮你打磨每一个动作与停顿。
        </p>
        <span className="banner-mark">一幕 / 无限可能</span>
      </div>
      <nav className="steps" aria-label="创作进度">
        {["写下灵感", "选择冲突", "打磨这一幕"].map((label, i) => (
          <button
            key={label}
            disabled={
              !!busy ||
              !!edit ||
              (i === 1 && !s.directions.length) ||
              (i === 2 && !s.blocks.length)
            }
            aria-current={
              (s.stage === "idea" ? 0 : s.stage === "directions" ? 1 : 2) === i
                ? "step"
                : undefined
            }
            onClick={() =>
              navigate((["idea", "directions", "script"] as const)[i])
            }
            className={
              (s.stage === "idea" ? 0 : s.stage === "directions" ? 1 : 2) >= i
                ? "active"
                : ""
            }
          >
            <span>
              {(s.stage === "idea" ? 0 : s.stage === "directions" ? 1 : 2) >
              i ? (
                <Check size={13} />
              ) : (
                String(i + 1).padStart(2, "0")
              )}
            </span>
            {label}
            {i < 2 && <i />}
          </button>
        ))}
        <span className="step-note">
          <ShieldCheck size={14} /> 每次修改，都由你确认
        </span>
      </nav>
      {(notice || error || storageError) && (
        <div
          className={`message ${error || storageError ? "error" : ""}`}
          role={error ? "alert" : "status"}
        >
          <span>
            {error ||
              notice ||
              "浏览器无法保存作品，请及时导出，避免刷新丢失。"}
          </span>
          {retry && error && (
            <button onClick={() => void call(retry)} disabled={!!busy}>
              重试
            </button>
          )}
          <button
            aria-label="关闭提示"
            onClick={() => {
              setError("");
              setNotice("");
            }}
          >
            <X size={15} />
          </button>
        </div>
      )}
      <main className="workspace">
        <aside className={`intent-panel ${intentOpen ? "expanded" : ""}`}>
          <div className="panel-heading">
            <h2>
              <Settings2 size={16} /> 创作底稿
            </h2>
            <span className="intent-number">01</span>
            <button
              className="mobile-intent-toggle"
              aria-expanded={intentOpen}
              onClick={() => setIntentOpen(!intentOpen)}
            >
              {intentOpen ? "收起设定" : "展开设定"}
              <ChevronDown size={14} />
            </button>
          </div>
          <p className="section-description">
            给灵感一些边界，让故事更有力量。
          </p>
          <fieldset disabled={!!busy || !!proposal || !!edit}>
            <label>
              故事种子
              <textarea
                aria-label="故事种子"
                maxLength={500}
                rows={4}
                value={s.intent.premise}
                onChange={(e) =>
                  s.setIntent({ ...s.intent, premise: e.target.value })
                }
              />
            </label>
            <div className="field-row">
              <label>
                目标时长（秒）
                <input
                  type="number"
                  min={MIN_DURATION_SECONDS}
                  max={MAX_DURATION_SECONDS}
                  step={1}
                  aria-label="目标时长（秒）"
                  aria-describedby="duration-help"
                  aria-invalid={!durationValid}
                  value={durationInputValue(s.intent.durationTarget)}
                  onChange={(e) => {
                    const raw = e.target.value;
                    updateCreativeSettings({
                      ...s.intent,
                      durationTarget:
                        raw && Number.isInteger(Number(raw))
                          ? durationFromSeconds(Number(raw))
                          : `${raw}s`,
                    });
                  }}
                />
              </label>
              <label>
                情绪基调
                <input
                  maxLength={100}
                  value={s.intent.tone}
                  onChange={(e) =>
                    s.setIntent({ ...s.intent, tone: e.target.value })
                  }
                />
              </label>
            </div>
            <div
              className="duration-presets"
              role="group"
              aria-label="常用时长"
            >
              {[30, 60, 120, 180, 300, 600].map((seconds) => (
                <button
                  type="button"
                  key={seconds}
                  aria-pressed={durationSeconds === seconds}
                  onClick={() =>
                    updateCreativeSettings({
                      ...s.intent,
                      durationTarget: durationFromSeconds(seconds),
                    })
                  }
                >
                  {formatDuration(durationFromSeconds(seconds))}
                </button>
              ))}
            </div>
            <p
              className={`field-hint ${durationValid ? "" : "warning"}`}
              id="duration-help"
            >
              {durationValid
                ? `目标 ${formatDuration(s.intent.durationTarget)}。支持 15 秒–10 分钟；实际时长受语速、动作和停顿影响。`
                : "请填写 15–600 的整数秒。"}
            </p>
            <label>
              唯一场地
              <input
                maxLength={200}
                value={s.intent.location}
                onChange={(e) =>
                  s.setIntent({ ...s.intent, location: e.target.value })
                }
              />
            </label>
            <div className="subheading">
              登场人物 <span>{s.intent.characters.length} 位</span>
            </div>
            <p className="field-hint">
              按故事需要增删人物，并为每位人物写一个行动目标。
              {s.intent.characters.length > 6
                ? "人物较多，建议围绕一条核心冲突组织交锋。"
                : ""}
            </p>
            {s.intent.characters.map((c, i) => (
              <details className="person" key={i} open>
                <summary>
                  <span className={`avatar avatar-${i % 2}`}>{i + 1}</span>
                  <strong>{c.name || "未命名"}</strong>
                  <ChevronDown size={13} />
                </summary>
                <label>
                  姓名
                  <input
                    aria-label={`人物${i + 1}姓名`}
                    maxLength={40}
                    value={c.name}
                    onChange={(e) =>
                      updateCreativeSettings({
                        ...s.intent,
                        characters: s.intent.characters.map((p, j) =>
                          j === i ? { ...p, name: e.target.value } : p,
                        ),
                      })
                    }
                  />
                </label>
                <label>
                  这一场想要什么
                  <input
                    maxLength={500}
                    value={c.surfaceGoal}
                    onChange={(e) =>
                      updateCreativeSettings({
                        ...s.intent,
                        characters: s.intent.characters.map((p, j) =>
                          j === i ? { ...p, surfaceGoal: e.target.value } : p,
                        ),
                      })
                    }
                  />
                </label>
                <label>
                  没有说出口的动机
                  <input
                    maxLength={500}
                    value={c.hiddenMotive}
                    onChange={(e) =>
                      updateCreativeSettings({
                        ...s.intent,
                        characters: s.intent.characters.map((p, j) =>
                          j === i ? { ...p, hiddenMotive: e.target.value } : p,
                        ),
                      })
                    }
                  />
                </label>
                <button
                  type="button"
                  className="text-button remove-person"
                  aria-label={`移除人物 ${c.name || i + 1}`}
                  disabled={s.intent.characters.length <= 1}
                  onClick={() => requestRemoveCharacter(i)}
                >
                  <Trash2 size={13} /> 移除人物
                </button>
              </details>
            ))}
            <button
              type="button"
              className="outline wide"
              onClick={addCharacter}
            >
              <Plus size={15} /> 添加人物
            </button>
            {s.mode === "demo" && (
              <p className="field-hint">
                示例使用原始人物和时长；调整后将切换真实 AI。
              </p>
            )}
          </fieldset>
          <div className="constraints">
            <div className="subheading">
              <ShieldCheck size={15} /> 创作参考<span>实时</span>
            </div>
            <div className={check.unknown.length ? "warning" : ""}>
              <span>稿件已署名</span>
              <b>
                {check.names.length} 位 · 设定 {s.intent.characters.length} 位
              </b>
            </div>
            <div
              className={check.seconds > check.target * 1.3 ? "warning" : ""}
            >
              <span>预估表演时长</span>
              <b>
                {s.blocks.length ? `约 ${check.seconds} 秒` : "—"} /{" "}
                {durationValid ? `${check.target} 秒目标` : "未设置目标"}
              </b>
            </div>
            <div
              className={
                s.blocks.length && check.headings !== 1 ? "warning" : ""
              }
            >
              <span>场景标题数</span>
              <b>{check.headings} / 1</b>
            </div>
            <small>
              时长按对白与动作粗估；人物按署名、场地按标题计数，不替代语义审核。
            </small>
            {!!check.unknown.length && (
              <small className="warning">
                稿件中还有未登记人物：{check.unknown.join("、")}
                。请补回设定或编辑对应段落的署名。
              </small>
            )}
          </div>
          <button
            className="text-button reset-button"
            disabled={!!busy || !!edit}
            onClick={() => setResetId(s.presetId)}
          >
            <RotateCcw size={14} />{" "}
            {s.presetId === "custom" ? "重新开始这个故事" : "重新开始这则示例"}
          </button>
        </aside>
        <section className="canvas-area" aria-label="剧本工作区">
          <div className="canvas-top">
            <span>
              <FileText size={15} />{" "}
              {s.stage === "script" ? "场景稿件" : "灵感工作区"}
            </span>
            <span>
              {s.stage === "script"
                ? `${s.blocks.length} 个段落 · 可直接编辑`
                : "从具体的冲突开始"}
            </span>
          </div>
          {s.stage === "idea" && (
            <div className="idea-view">
              <span className="small-kicker">
                <Lightbulb size={15} /> 好故事，始于一个「如果」
              </span>
              <h2>
                故事的第一步，
                <br />
                交给你的直觉。
              </h2>
              <p>
                谁想得到什么，又是什么拦住了他？
                <br />
                写下一个念头，我们一起找到其中的戏。
              </p>
              <div className="premise-preview">
                <span>你的故事种子</span>
                <textarea
                  aria-label="输入你的故事点子"
                  maxLength={500}
                  rows={4}
                  disabled={!!busy}
                  value={s.intent.premise}
                  onChange={(e) =>
                    s.setIntent({ ...s.intent, premise: e.target.value })
                  }
                />
                <footer>
                  <span>{s.intent.premise.length} / 500</span>
                  <button
                    className="primary"
                    disabled={!!busy || !s.intent.premise.trim()}
                    onClick={() => void call("directions")}
                  >
                    {busy === "directions" ? (
                      <LoaderCircle className="spin" size={16} />
                    ) : (
                      <Sparkles size={16} />
                    )}
                    寻找戏剧冲突
                    <ArrowRight size={16} />
                  </button>
                </footer>
              </div>
              <div className="capability-strip" aria-label="核心创作能力">
                <span>
                  <LockKeyhole size={12} /> 原子锁段精修
                </span>
                <span>
                  <Activity size={12} /> 张力雷达诊断
                </span>
                <span>
                  <LayoutList size={12} /> 卡片 / 工业双视图
                </span>
                <span>
                  <FileCode2 size={12} /> Fountain 标准导出
                </span>
              </div>
              <div className="example-heading">
                或者，从一则故事开始 <span>完整示例 · 无需密钥</span>
              </div>
              <div className="examples">
                {presets.map((p, i) => (
                  <button
                    key={p.id}
                    disabled={!!busy}
                    className={`example-card ${s.presetId === p.id ? "current" : ""}`}
                    onClick={() => setResetId(p.id)}
                  >
                    <span className="example-number">
                      0{i + 1} <ArrowUpRight size={16} />
                    </span>
                    <strong>{p.title}</strong>
                    <p>{p.subtitle}</p>
                    <span className="example-tag">
                      {p.intent.tone} · 双人戏
                    </span>
                  </button>
                ))}
              </div>
              <div className="quiet-note">
                <LockKeyhole size={14} /> 创作保存在当前浏览器，随时回来继续。
              </div>
            </div>
          )}
          {s.stage === "directions" && (
            <div className="directions-view">
              <span className="small-kicker">让人物开始行动</span>
              <h2>同一个念头，三种可能。</h2>
              <p>选一个你想讲的方向。你也可以在生成前改写它。</p>
              <div className="direction-list">
                {s.directions.map((d, i) => (
                  <button
                    disabled={!!busy}
                    className={`direction-card ${s.intent.selectedDirection?.id === d.id ? "chosen" : ""}`}
                    key={d.id}
                    onClick={() => s.choose(d)}
                  >
                    <div>
                      <span>
                        方向 0{i + 1}
                        {s.mode === "demo" && i === 0
                          ? " · 可体验四种精修"
                          : ""}
                      </span>
                      {s.intent.selectedDirection?.id === d.id ? (
                        <Check size={18} />
                      ) : (
                        <ArrowUpRight size={18} />
                      )}
                    </div>
                    <h3>{d.title}</h3>
                    <p>
                      <b>想要</b>
                      {d.protagonistGoal}
                    </p>
                    <p>
                      <b>阻碍</b>
                      {d.antagonistObstacle}
                    </p>
                    <p>
                      <b>触发</b>
                      {d.keyActionTrigger}
                    </p>
                    <p>
                      <b>落点</b>
                      {d.endingTurn}
                    </p>
                  </button>
                ))}
              </div>
              {s.intent.selectedDirection && (
                <details className="direction-edit">
                  <summary>微调选中的方向</summary>
                  {(
                    [
                      "title",
                      "protagonistGoal",
                      "antagonistObstacle",
                      "keyActionTrigger",
                      "endingTurn",
                    ] as const
                  ).map((key, i) => (
                    <label key={key}>
                      {
                        [
                          "方向名称",
                          "人物目标",
                          "对方阻碍",
                          "触发动作",
                          "结尾转折",
                        ][i]
                      }
                      <textarea
                        rows={2}
                        maxLength={500}
                        disabled={!!busy}
                        value={s.intent.selectedDirection![key]}
                        onChange={(e) => patchDirection(key, e.target.value)}
                      />
                    </label>
                  ))}
                </details>
              )}
              <div className="direction-footer">
                <button
                  className="text-button"
                  disabled={!!busy}
                  onClick={() => void call("directions")}
                >
                  重新寻找方向
                </button>
                <button
                  className="primary"
                  disabled={!s.intent.selectedDirection || !!busy}
                  onClick={() => void call("script")}
                >
                  {busy === "script" ? (
                    <LoaderCircle className="spin" size={16} />
                  ) : (
                    <WandSparkles size={16} />
                  )}
                  {s.blocks.length ? "重写这一场戏" : "写出这一场戏"}
                  <ArrowRight size={16} />
                </button>
              </div>
              {!!s.blocks.length && (
                <button
                  className="outline wide return-draft"
                  disabled={!!busy}
                  onClick={() => navigate("script")}
                >
                  <FileText size={14} />
                  返回已有稿件 · {s.blocks.length} 段
                </button>
              )}
              {!!s.blocks.length && (
                <p className="cache-note">
                  重新生成会保留上一稿，可在编辑区撤销恢复。
                </p>
              )}
            </div>
          )}
          {s.stage === "script" && (() => {
            const tensionList = analyzeSceneTension(s.blocks);
            const flatCount = tensionList.filter((t) => t.isFlatBeat).length;
            const avgTension = (
              tensionList.reduce((acc, t) => acc + t.score, 0) /
              (tensionList.length || 1)
            ).toFixed(1);

            return (
              <>
                <div className="tension-radar-bar">
                  <div className="tension-radar-summary">
                    <span className="tension-label">
                      <Activity size={14} /> 张力雷达
                    </span>
                    <span
                      className={`tension-badge ${
                        Number(avgTension) >= 6
                          ? "high"
                          : Number(avgTension) >= 4
                            ? "medium"
                            : "low"
                      }`}
                    >
                      均分 {avgTension} / 10
                    </span>
                    {flatCount > 0 ? (
                      <span className="tension-badge flat">
                        <AlertTriangle size={12} /> {flatCount} 处平淡过场
                      </span>
                    ) : (
                      <span className="tension-badge crisp">
                        <Sparkles size={12} /> 节奏紧凑 · 冲突连贯
                      </span>
                    )}
                  </div>
                  <div
                    className="tension-beats-track"
                    title="段落张力起伏轨（点击直达对应段落）"
                  >
                    {tensionList.map((t, idx) => (
                      <button
                        type="button"
                        key={t.blockId}
                        aria-label={`定位到第 ${idx + 1} 段，张力 ${t.score} 分`}
                        className={`tension-beat-pill ${
                          selected.includes(t.blockId) ? "active" : ""
                        } ${
                          t.score >= 7
                            ? "peak"
                            : t.score >= 4
                              ? "steady"
                              : "flat"
                        }`}
                        style={{
                          height: `${Math.max(22, t.score * 10)}%`,
                        }}
                        title={`第 ${idx + 1} 段 · 张力 ${t.score}/10${t.isFlatBeat ? "（平淡过场，建议精修）" : ""}`}
                        onClick={() => {
                          setSelected([t.blockId]);
                          document
                            .getElementById(`block-${t.blockId}`)
                            ?.scrollIntoView({
                              behavior: "smooth",
                              block: "center",
                            });
                        }}
                      />
                    ))}
                  </div>
                  <div
                    className="view-mode-switch"
                    role="group"
                    aria-label="剧本排版视图"
                  >
                    <button
                      type="button"
                      className={viewMode === "card" ? "active" : ""}
                      aria-pressed={viewMode === "card"}
                      onClick={() => setViewMode("card")}
                    >
                      <LayoutList size={13} />
                      卡片排版
                    </button>
                    <button
                      type="button"
                      className={viewMode === "industry" ? "active" : ""}
                      aria-pressed={viewMode === "industry"}
                      onClick={() => setViewMode("industry")}
                    >
                      <FileCode2 size={13} />
                      工业剧本
                    </button>
                  </div>
                </div>
                <div className={`manuscript ${viewMode === "industry" ? "industry-view" : ""}`}>
                  <div className="paper-heading">
                    <span>SCENE 01 / 单场戏 {viewMode === "industry" ? "(Fountain 规范)" : ""}</span>
                    <h2>{s.title}</h2>
                    <p>
                      {s.intent.tone} <i />{" "}
                      {s.intent.characters.map((c) => c.name).join(" / ")}
                    </p>
                  </div>
                  <div className="selection-hint">
                    单击选段 · Shift 连选最多 3 段 · 双击编辑
                  </div>
                {s.blocks.map((b, i) => (
                  <div
                    id={`block-${b.id}`}
                    key={b.id}
                    className={`script-block ${b.type} ${selected.includes(b.id) ? "selected" : ""} ${notes.some((n) => n.blockId === b.id) ? "flagged" : ""}`}
                  >
                    <span className="block-number">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    {edit?.id === b.id ? (
                      <div className="inline-editor">
                        <div className="field-row">
                          <select
                            aria-label="段落类型"
                            value={edit.type}
                            onChange={(e) =>
                              setEdit({
                                ...edit,
                                type: e.target.value as SceneBlock["type"],
                              })
                            }
                          >
                            {Object.entries(labels).map(([v, l]) => (
                              <option key={v} value={v}>
                                {l}
                              </option>
                            ))}
                          </select>
                          {["dialogue", "parenthetical"].includes(
                            edit.type,
                          ) && (
                            <select
                              aria-label="段落人物"
                              value={edit.character || ""}
                              onChange={(e) =>
                                setEdit({ ...edit, character: e.target.value })
                              }
                            >
                              <option value="">选择人物</option>
                              {s.intent.characters.map((c) => (
                                <option key={c.name}>{c.name}</option>
                              ))}
                            </select>
                          )}
                        </div>
                        <textarea
                          autoFocus
                          aria-label="编辑段落正文"
                          maxLength={1500}
                          rows={5}
                          value={edit.content}
                          onChange={(e) =>
                            setEdit({ ...edit, content: e.target.value })
                          }
                        />
                        <div className="inline-actions">
                          <button onClick={() => setEdit(null)}>取消</button>
                          <button className="primary" onClick={saveBlock}>
                            保存段落
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        role="button"
                        tabIndex={busy || proposal ? -1 : 0}
                        aria-label={`段落 ${i + 1} ${labels[b.type]}`}
                        aria-pressed={selected.includes(b.id)}
                        className="block-content"
                        onClick={(e) => select(b.id, e.shiftKey)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            select(b.id, e.shiftKey);
                          }
                        }}
                        onDoubleClick={() => {
                          if (!busy && !proposal) setEdit({ ...b });
                        }}
                      >
                        <BlockText block={b} />
                      </div>
                    )}
                    {selected.includes(b.id) && !edit && !proposal && !busy && (
                      <div className="block-toolbar">
                        <button
                          title="编辑"
                          aria-label={`编辑段落 ${i + 1}`}
                          onClick={() => setEdit({ ...b })}
                        >
                          <FileText size={13} />
                        </button>
                        <button
                          title="在下方插入动作"
                          aria-label={`在段落 ${i + 1} 后插入`}
                          disabled={s.blocks.length >= 100}
                          onClick={() => {
                            const newBlock: SceneBlock = {
                              id: crypto.randomUUID(),
                              type: "action",
                              content: "在这里写下一个动作。",
                            };
                            s.commit([
                              ...s.blocks.slice(0, i + 1),
                              newBlock,
                              ...s.blocks.slice(i + 1),
                            ]);
                            setEdit(newBlock);
                          }}
                        >
                          <Plus size={14} />
                        </button>
                        <button
                          title="删除段落，可撤销"
                          aria-label={`删除段落 ${i + 1}`}
                          disabled={s.blocks.length <= 1}
                          onClick={() =>
                            s.commit(s.blocks.filter((x) => x.id !== b.id))
                          }
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                <div className="end-mark">— 本场完 —</div>
              </div>
              <div className="manuscript-footer">
                <span>
                  {s.blocks.reduce((n, b) => n + b.content.length, 0)} 字 ·{" "}
                  {s.blocks.length} 段
                </span>
                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => download("fountain")}
                    disabled={!!edit}
                    title="导出符合 Final Draft / Highland 工业标准的 Fountain 纯文本"
                  >
                    导出 Fountain <Download size={13} />
                  </button>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => download("md")}
                    disabled={!!edit}
                  >
                    导出 Markdown <Download size={13} />
                  </button>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => download("txt")}
                    disabled={!!edit}
                  >
                    导出纯文本 <Download size={13} />
                  </button>
                </div>
              </div>
            </>
          );})()}
        </section>
        <aside className="revision-panel">
          <div className="panel-heading">
            <h2>
              <Sparkles size={16} /> 精修这一幕
            </h2>
            <span className="ai-label">AI</span>
          </div>
          <p className="section-description">
            留住你的表达，只打磨需要的地方。
          </p>
          {s.stage !== "script" ? (
            <div className="revision-empty">
              <div className="empty-icon">
                <ScanLine size={29} />
              </div>
              <h3>好戏，值得再磨一遍。</h3>
              <p>
                写出初稿后，选中一个片段，
                <br />
                让情绪藏进动作里。
              </p>
              <div className="mini-demo">
                <span>直白的台词</span>
                <p>“我就是太想你妈了。”</p>
                <div>
                  <ArrowRight size={14} /> 换一种表达
                </div>
                <p>
                  他擦干杯底，把那只杯子
                  <br />
                  放回茶几的另一边。
                </p>
              </div>
              <div className="feature-note">
                <LockKeyhole size={15} />
                <p>
                  <strong>只改你选中的部分</strong>
                  <br />
                  其余段落由程序锁定，不受影响。
                </p>
              </div>
            </div>
          ) : (
            <>
              {!selected.length && !proposal && (
                <div className="diagnostics">
                  <div className="empty-icon">
                    <ScanLine size={26} />
                  </div>
                  <h3>让动作，替人物说话。</h3>
                  <p>
                    看看哪些台词说得太满，
                    <br />
                    可以给观众留一点想象。
                  </p>
                  <button
                    className="outline wide"
                    disabled={!!busy || !!edit}
                    onClick={() => void call("diagnose")}
                  >
                    {busy === "diagnose" ? (
                      <LoaderCircle className="spin" size={16} />
                    ) : (
                      <ScanLine size={16} />
                    )}
                    一键戏剧体检
                  </button>
                  {diagnosed && !notes.length && (
                    <p className="muted">
                      {source === "Live AI"
                        ? "这次没有发现明显的直白说明。"
                        : "当前没有匹配的预置片段。返回选择冲突，选方向一可体验体检与四种精修。"}
                    </p>
                  )}
                  {notes.map((n) => (
                    <button
                      className="diagnostic-item"
                      key={n.blockId}
                      onClick={() => {
                        setSelected([n.blockId]);
                        document
                          .getElementById(`block-${n.blockId}`)
                          ?.scrollIntoView({
                            behavior: "smooth",
                            block: "center",
                          });
                      }}
                    >
                      <span>
                        建议留白 <ArrowUpRight size={14} />
                      </span>
                      <p>{n.reason}</p>
                    </button>
                  ))}
                  <p className="tip">也可以直接在剧本里选中 1–3 段开始精修。</p>
                </div>
              )}
              {!!selected.length && !proposal && (
                <div className="rewrite-tools">
                  <div className="lock-note">
                    <LockKeyhole size={16} />
                    <span>
                      已锁定其余 {s.blocks.length - selected.length} 个段落
                      <br />
                      <b>仅修改选中的 {selected.length} 段</b>
                    </span>
                    <button
                      aria-label="取消选区"
                      disabled={!!busy}
                      onClick={() => setSelected([])}
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <div className="selected-preview">
                    {s.blocks
                      .filter((b) => selected.includes(b.id))
                      .map((b) => (
                        <p key={b.id}>
                          {b.character && `${b.character}：`}
                          {b.content}
                        </p>
                      ))}
                  </div>
                  <div className="selection-actions">
                    <button
                      className="outline"
                      disabled={
                        !!busy ||
                        !!edit ||
                        selected.length >= 3 ||
                        s.blocks[0]?.id === selected[0]
                      }
                      onClick={() => extendSelection(-1)}
                    >
                      向前扩选
                    </button>
                    <button
                      className="outline"
                      disabled={
                        !!busy ||
                        !!edit ||
                        selected.length >= 3 ||
                        s.blocks.at(-1)?.id === selected.at(-1)
                      }
                      onClick={() => extendSelection(1)}
                    >
                      向后扩选
                    </button>
                  </div>
                  <label>试试这些打磨方向</label>
                  <div className="chips">
                    {chips.map((c, i) => (
                      <button
                        key={c}
                        disabled={!!busy}
                        className={instruction === c ? "chosen" : ""}
                        title={c}
                        onClick={() => setInstruction(c)}
                      >
                        <span>{["↳", "⇄", "−", "↗"][i]}</span>
                        {c.split("：")[0]}
                      </button>
                    ))}
                  </div>
                  <label>
                    你想怎么改
                    <textarea
                      aria-label="修改意见"
                      disabled={!!busy}
                      maxLength={500}
                      rows={4}
                      value={instruction}
                      onChange={(e) => setInstruction(e.target.value)}
                    />
                  </label>
                  <button
                    className="primary wide"
                    disabled={!!busy || !instruction.trim() || !!edit}
                    onClick={revise}
                  >
                    {busy === "revise" ? (
                      <LoaderCircle className="spin" size={16} />
                    ) : (
                      <WandSparkles size={16} />
                    )}
                    生成修改建议
                  </button>
                  {s.mode === "demo" && (
                    <p className="cache-note">
                      示例模式：选区包含原始体检标记即可体验四种快捷精修，支持
                      1–3 个连续原始段落。自定义指令需要 Live AI。
                    </p>
                  )}
                </div>
              )}
              {proposal && (
                <div className="proposal">
                  <div className="lock-note">
                    <LockKeyhole size={16} />
                    <span>建议已生成，原文尚未更改。</span>
                  </div>
                  <p className="reason">{proposal.diagnosticReason}</p>
                  <div className="diff before">
                    <span>− 修改前 · {proposal.originalBlocks.length} 段</span>
                    {proposal.originalBlocks.map((b) => (
                      <div key={b.id}>
                        <BlockText block={b} />
                      </div>
                    ))}
                  </div>
                  <div className="diff after">
                    <span>+ 修改后 · {proposal.proposedBlocks.length} 段</span>
                    {proposal.proposedBlocks.map((b) => (
                      <div key={b.id}>
                        <BlockText block={b} />
                      </div>
                    ))}
                  </div>
                  <button
                    className="primary wide"
                    onClick={() => {
                      try {
                        s.accept(proposal);
                        setProposal(null);
                        setSelected([]);
                        setNotice(
                          "已替换选中片段，其余内容保持原样。可使用撤销恢复。",
                        );
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  >
                    <Check size={16} />
                    接受替换
                  </button>
                  <button
                    className="text-button wide"
                    onClick={() => {
                      s.reject(proposal);
                      setProposal(null);
                      setNotice("已放弃建议，原文未改动。");
                    }}
                  >
                    <X size={15} />
                    放弃并保留原文
                  </button>
                </div>
              )}
            </>
          )}
          <div className="revision-bottom">
            <div>
              <span className="status-dot" />
              <span>
                {elapsed === null
                  ? "等待创作"
                  : `${source} · ${(elapsed / 1000).toFixed(1)}s`}
              </span>
            </div>
            {modelMeta && (
              <p className="model-attribution">
                {modelMeta.providerLabel} / {modelMeta.model}
                <br />
                {modelMeta.inputTokens !== undefined
                  ? `输入 ${modelMeta.inputTokens} · 输出 ${modelMeta.outputTokens ?? "—"} tokens`
                  : ""}
                {modelMeta.attempts === 2 ? " · 已自动修复一次" : ""}
              </p>
            )}
            <button
              className="text-button"
              onClick={() => setHistory(!history)}
            >
              <History size={14} /> 修改记录 {s.proposals.length}
            </button>
            {history && (
              <div className="history-list">
                <div className="history-toolbar">
                  <small>删除记录不改变剧本，也不影响撤销与重做。</small>
                  {!!s.proposals.length && (
                    <button
                      className="text-button"
                      disabled={!!busy}
                      onClick={() => setClearHistoryConfirm(true)}
                    >
                      清空记录
                    </button>
                  )}
                </div>
                {!!deletedRecords?.length && (
                  <div className="history-deleted" role="status">
                    <span>已删除 {deletedRecords.length} 条记录</span>
                    <button
                      className="text-button"
                      onClick={() => {
                        s.restoreProposals(deletedRecords);
                        setDeletedRecords(null);
                      }}
                    >
                      撤销删除
                    </button>
                  </div>
                )}
                {!s.proposals.length ? (
                  <p>接受或放弃建议后会在这里留下记录。</p>
                ) : (
                  s.proposals
                    .slice()
                    .reverse()
                    .map((p, index) => (
                      <div className="history-record" key={p.id}>
                        <p>
                          <b>{p.status === "accepted" ? "已接受" : "已放弃"}</b>{" "}
                          · {p.originalBlocks.length} →{" "}
                          {p.proposedBlocks.length} 段
                          <br />
                          {p.userInstruction}
                        </p>
                        <button
                          className="icon-button"
                          disabled={!!busy}
                          aria-label={`删除第${index + 1}条修改记录`}
                          title="删除这条记录"
                          onClick={() => deleteRecord(p)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))
                )}
              </div>
            )}
          </div>
        </aside>
      </main>
      <footer className="page-footer">
        <span>
          SCENECRAFT <i /> 让每一场戏，都有发生的理由。
        </span>
        <span>你的故事，你的最终决定。</span>
      </footer>
      {busy && (
        <div className="busy-toast" role="status">
          <LoaderCircle size={18} className="spin" />
          {
            (
              {
                directions: "正在寻找三种冲突方向",
                script: "正在铺陈动作与对白",
                revise: "正在打磨选中的片段",
                diagnose: "正在阅读这一场戏",
              } as Record<string, string>
            )[busy]
          }
          <span>请稍候…</span>
          <button onClick={() => abortRef.current?.abort()}>取消</button>
        </div>
      )}
      {resetId && (
        <ConfirmDialog
          title={resetId === "custom" ? "开始一个新故事？" : "载入这则示例？"}
          description={
            s.blocks.length
              ? "当前草稿将被替换，撤销记录也会清空。你可以先导出当前剧本。"
              : "当前点子和人物设定将被替换。选择“继续创作”可保留当前输入。"
          }
          confirmLabel={resetId === "custom" ? "新建故事" : "载入示例"}
          onConfirm={() => reset(resetId)}
          onCancel={() => setResetId(null)}
          onExport={s.blocks.length ? () => download("md") : undefined}
        />
      )}
      {clearHistoryConfirm && (
        <ConfirmDialog
          title="清空修改记录？"
          description="将移除所有已处理的建议记录，当前剧本与撤销、重做仍然保留。清空后可在本页撤销这次删除。"
          confirmLabel="清空记录"
          onConfirm={clearHistoryRecords}
          onCancel={() => setClearHistoryConfirm(false)}
        />
      )}
      {removeCharacterIndex !== null && (
        <ConfirmDialog
          title={`移除 ${s.intent.characters[removeCharacterIndex]?.name || "这位人物"} 的设定？`}
          description="已有剧本包含这位人物的署名。移除后对白仍然保留，你可以重新分配署名，或补回人物设定后继续使用真实 AI。"
          confirmLabel="移除设定，保留对白"
          onConfirm={() => deleteCharacter(removeCharacterIndex)}
          onCancel={() => setRemoveCharacterIndex(null)}
        />
      )}
    </div>
  );
}
