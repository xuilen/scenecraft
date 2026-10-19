import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { presets } from "../lib/golden-presets";
import { rewriteInstruction } from "../lib/ai";
import { responseSchemas } from "../types/scene";

const server = process.env.SCENECRAFT_URL;
if (!server) throw new Error("请设置 SCENECRAFT_URL 指向待验证站点。");
const startedAt = new Date().toISOString();
const checks: Record<string, boolean> = {};
async function post(path: string, payload: unknown, token?: string) {
  const response = await fetch(new URL(path, server), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30000),
  });
  assert.ok(
    response.headers.get("content-type")?.includes("application/json"),
    `HTTP ${response.status} did not return JSON`,
  );
  return { status: response.status, body: await response.json() };
}
async function main() {
  const home = await fetch(server!, { signal: AbortSignal.timeout(30000) });
  assert.equal(home.status, 200);
  assert.ok((await home.text()).includes("一幕成戏"));
  checks.anonymousHomepage = true;
  const config = await (await fetch(new URL("/api/ai", server))).json();
  assert.equal(config.requiresToken, true);
  assert.equal(config.configured, true);
  checks.sharedModelRequiresToken = true;
  const intent = presets[0].intent;
  for (const token of [undefined, "incorrect-test-token"]) {
    const live = await post(
      "/api/ai",
      { mode: "live", action: "directions", intent, allowFallback: false },
      token,
    );
    assert.equal(live.status, 401);
    const connection = await post(
      "/api/ai/check",
      { provider: "deepseek", model: "deepseek-flash" },
      token,
    );
    assert.equal(connection.status, 401);
  }
  checks.missingAndWrongTokensRejected = true;
  async function demo(action: string, payload: object) {
    const r = await post("/api/ai", { mode: "demo", action, ...payload });
    assert.equal(r.status, 200);
    assert.equal(r.body.source, "Demo Cache");
    return r.body.data;
  }
  const directions = responseSchemas.directions.parse(
    await demo("directions", { intent }),
  );
  const chosen = { ...intent, selectedDirection: directions.directions[0] };
  const script = responseSchemas.script.parse(
    await demo("script", { intent: chosen }),
  );
  const diagnosis = responseSchemas.diagnose.parse(
    await demo("diagnose", { intent: chosen, blocks: script.blocks }),
  );
  assert.ok(diagnosis.notes.length);
  const revision = responseSchemas.revise.parse(
    await demo("revise", {
      intent: chosen,
      blocks: script.blocks,
      targetBlockIds: [diagnosis.notes[0].blockId],
      instruction: rewriteInstruction,
    }),
  );
  assert.ok(revision.proposedBlocks.length);
  checks.anonymousDemoFourActions = true;
  mkdirSync("artifacts/public-verification", { recursive: true });
  const file = `artifacts/public-verification/${startedAt.replace(/[:.]/g, "-")}.json`;
  writeFileSync(
    file,
    JSON.stringify(
      {
        server,
        startedAt,
        finishedAt: new Date().toISOString(),
        status: "passed",
        checks,
      },
      null,
      2,
    ),
  );
  console.log(JSON.stringify({ status: "passed", checks, file }, null, 2));
}
void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "公开体验验证失败");
  process.exitCode = 1;
});
