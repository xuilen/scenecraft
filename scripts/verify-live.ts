import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { applyProposal, exportScript } from "../lib/scene";
import {
  responseSchemas,
  type CreativeIntent,
  type RevisionProposal,
} from "../types/scene";
import { defaultProvider, profile } from "../lib/model-provider";
import { providerSchema, type ModelMeta } from "../types/model";
import { liveCases, flexibilityCases } from "./live-cases";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const args = process.argv.slice(2);
const option = (name: string) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
};
const provider = providerSchema.parse(option("provider") || defaultProvider());
const model = option("model") || profile(provider).model;
const caseId = option("case") || "shoes";
const availableCases = [...liveCases, ...flexibilityCases];
const sample = availableCases.find((c) => c.id === caseId);
if (!sample)
  throw new Error(
    `未知用例：${caseId}。可选：${availableCases.map((c) => c.id).join(", ")}`,
  );
const server = (process.env.SCENECRAFT_URL || "http://localhost:3000").replace(
  /\/+$/,
  "",
);
const report: {
  server: string;
  status: "running" | "passed" | "failed";
  provider: string;
  model: string;
  startedAt: string;
  finishedAt?: string;
  cacheUsed: boolean;
  caseId: string;
  reviewFocus: string[];
  steps: { action: string; elapsed: number; meta: ModelMeta }[];
  failedStep?: {
    action: string;
    elapsed?: number;
    meta?: ModelMeta;
    code?: string;
  };
  checks: Record<string, boolean | number>;
  error?: string;
  artifacts: Record<string, unknown>;
} = {
  server,
  status: "running",
  provider,
  model,
  startedAt: new Date().toISOString(),
  cacheUsed: false,
  caseId,
  reviewFocus: sample.reviewFocus,
  steps: [],
  checks: {},
  artifacts: {},
};
async function request(action: string, payload: Record<string, unknown>) {
  const response = await fetch(`${server}/api/ai`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(process.env.AI_ACCESS_TOKEN
        ? { authorization: `Bearer ${process.env.AI_ACCESS_TOKEN}` }
        : {}),
    },
    body: JSON.stringify({
      action,
      mode: "live",
      provider,
      model,
      allowFallback: false,
      ...payload,
    }),
    signal: AbortSignal.timeout(250000),
  });
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw new Error(
      `${action}: HTTP ${response.status}，站点没有返回 JSON，请检查代理、访问策略或托管错误。`,
    );
  const body = await response.json();
  if (!response.ok) {
    report.failedStep = {
      action,
      elapsed: body.elapsed,
      meta: body.meta,
      code: body.code,
    };
    throw new Error(
      `${action}: ${body.code || response.status} · ${body.error || "请求失败"}`,
    );
  }
  if (
    body.source !== "Live AI" ||
    !body.meta ||
    body.meta.provider !== provider
  )
    throw new Error(`${action}: 没有得到指定供应商的真实响应`);
  report.steps.push({ action, elapsed: body.elapsed, meta: body.meta });
  report.artifacts[action] = body.data;
  console.log(
    `${action}: Live AI / ${body.meta.model} / ${(body.elapsed / 1000).toFixed(1)}s`,
  );
  return body.data;
}
const intent: CreativeIntent = sample.intent;
async function main() {
  try {
    if (!profile(provider).configured)
      throw new Error(
        `请先在 .env.local 配置 ${provider} 的服务端密钥和地址，再启动应用。`,
      );
    if (!model) throw new Error("请通过 --model 或环境变量设置完整模型 ID。");
    const directions = responseSchemas.directions.parse(
      await request("directions", { intent }),
    );
    const chosen = {
      ...intent,
      selectedDirection: directions.directions[sample!.directionIndex],
    };
    report.artifacts.intent = chosen;
    const scene = responseSchemas.script.parse(
      await request("script", { intent: chosen }),
    );
    const diagnostics = responseSchemas.diagnose.parse(
      await request("diagnose", { intent: chosen, blocks: scene.blocks }),
    );
    const suggestedIndex = Math.max(
      1,
      diagnostics.notes.length
        ? scene.blocks.findIndex((b) => b.id === diagnostics.notes[0].blockId)
        : scene.blocks.findIndex((b) => b.type === "dialogue"),
    );
    const count = sample!.selection === "middle-three" ? 3 : 2;
    const index =
      sample!.selection === "last-two"
        ? scene.blocks.length - 2
        : sample!.selection === "middle-three"
          ? Math.floor(scene.blocks.length / 2) - 1
          : suggestedIndex;
    const original = scene.blocks
      .slice(index, Math.min(index + count, scene.blocks.length))
      .filter((b) => b.type !== "scene_heading");
    const targetBlockIds = original.map((b) => b.id);
    const before = JSON.stringify(scene.blocks);
    const instruction = sample!.instruction;
    report.artifacts.revisionRequest = { targetBlockIds, instruction };
    const revision = responseSchemas.revise.parse(
      await request("revise", {
        intent: chosen,
        blocks: scene.blocks,
        targetBlockIds,
        instruction,
      }),
    );
    const proposal: RevisionProposal = {
      id: randomUUID(),
      targetBlockIds,
      userInstruction: instruction,
      diagnosticReason: revision.diagnosticReason,
      originalBlocks: original,
      proposedBlocks: revision.proposedBlocks.map((b) => ({
        ...b,
        id: randomUUID(),
      })),
      status: "pending",
      createdAt: Date.now(),
    };
    const after = applyProposal(scene.blocks, proposal);
    const outside = scene.blocks.filter((b) => !targetBlockIds.includes(b.id));
    const preserved = outside.every(
      (b) =>
        after.includes(b) &&
        JSON.stringify(after.find((a) => a.id === b.id)) === JSON.stringify(b),
    );
    if (!preserved || before !== JSON.stringify(scene.blocks))
      throw new Error("未选中段落被修改或原稿快照变化");
    report.checks = {
      directionsValidated: true,
      scriptValidated: true,
      diagnosticsValidated: true,
      revisionValidated: true,
      unselectedBlocksPreserved: preserved,
      originalManuscriptPreserved: true,
      exportContainsCurrentDraft: exportScript(
        scene.title,
        chosen,
        after,
        "md",
      ).includes(after.at(-1)!.content),
      originalBlockCount: scene.blocks.length,
      afterBlockCount: after.length,
    };
    if (Object.values(report.checks).some((value) => value === false))
      throw new Error("至少一项关键路径校验未通过");
    report.artifacts = {
      intent: chosen,
      directions: directions.directions,
      scene,
      diagnostics,
      proposal,
      acceptedBlocks: after,
    };
    report.artifacts.export = exportScript(scene.title, chosen, after, "md");
    report.status = "passed";
  } catch (error) {
    report.status = "failed";
    report.error = error instanceof Error ? error.message : "联调失败";
    console.error(report.error);
    process.exitCode = 1;
  } finally {
    report.finishedAt = new Date().toISOString();
    const directory = join(process.cwd(), "artifacts", "live-verification");
    mkdirSync(directory, { recursive: true });
    const file = join(
      directory,
      `${provider}-${caseId}-${report.startedAt.replace(/[:.]/g, "-")}.json`,
    );
    writeFileSync(file, JSON.stringify(report, null, 2), "utf8");
    if (typeof report.artifacts.export === "string")
      writeFileSync(
        file.replace(/\.json$/, ".md"),
        report.artifacts.export,
        "utf8",
      );
    console.log(`Report: ${file}`);
    console.log(`Result: ${report.status} (${report.steps.length}/4 actions)`);
  }
}
void main();
