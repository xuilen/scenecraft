import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { POST } from "../app/api/ai/route";
import { presets } from "../lib/golden-presets";
import { rewriteInstruction } from "../lib/ai";

const p = presets[0];
async function post(body: unknown, token?: string) {
  return POST(
    new Request("http://localhost/api/ai", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(
        body && typeof body === "object"
          ? { provider: "openai", ...body }
          : body,
      ),
    }),
  );
}
test("HTTP request validation preserves cache matches despite schema property reordering", async () => {
  const response = await post({
    action: "diagnose",
    mode: "demo",
    intent: p.intent,
    blocks: p.blocks,
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.notes.length, 2);
  const revision = await post({
    action: "revise",
    mode: "demo",
    intent: p.intent,
    blocks: p.blocks,
    targetBlockIds: ["v08"],
    instruction: rewriteInstruction,
  });
  assert.equal(revision.status, 200);
  assert.equal((await revision.json()).data.proposedBlocks.length, 2);
});
test("invalid requests and discontinuous selections return controlled errors", async () => {
  const malformed = await POST(
    new Request("http://localhost/api/ai", { method: "POST", body: "{" }),
  );
  assert.equal(malformed.status, 400);
  const response = await post({
    action: "revise",
    mode: "demo",
    intent: p.intent,
    blocks: p.blocks,
    targetBlockIds: ["v08", "v10"],
    instruction: "修改",
  });
  assert.equal(response.status, 400);
  const large = await post({
    action: "directions",
    mode: "demo",
    intent: { ...p.intent, premise: "x".repeat(501) },
  });
  assert.equal(large.status, 400);
});
test("actions require their own input and reject duplicate character names", async () => {
  for (const body of [
    { action: "script", mode: "demo", intent: p.intent },
    { action: "revise", mode: "demo", intent: p.intent, blocks: p.blocks },
    { action: "diagnose", mode: "demo", intent: p.intent },
    {
      action: "directions",
      mode: "demo",
      intent: {
        ...p.intent,
        characters: [p.intent.characters[0], p.intent.characters[0]],
      },
    },
  ])
    assert.equal((await post(body)).status, 400);
});
test("oversized request bodies are rejected with and without content-length", async () => {
  const bytes = "x".repeat(512 * 1024 + 1);
  for (const headers of [{}, { "content-length": String(bytes.length) }]) {
    const response = await POST(
      new Request("http://localhost/api/ai", {
        method: "POST",
        headers: headers as Record<string, string>,
        body: bytes,
      }),
    );
    assert.equal(response.status, 413);
  }
});
test("missing live key falls back only for exact supported preset input", async () => {
  const key = process.env.OPENAI_API_KEY,
    token = process.env.AI_ACCESS_TOKEN;
  delete process.env.OPENAI_API_KEY;
  delete process.env.AI_ACCESS_TOKEN;
  try {
    const response = await post({
      action: "directions",
      mode: "live",
      intent: p.intent,
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).source, "Fallback Cache");
    const custom = await post({
      action: "directions",
      mode: "live",
      intent: { ...p.intent, premise: "写一个全新的故事" },
    });
    assert.equal(custom.status, 503);
    assert.equal("data" in (await custom.json()), false);
  } finally {
    if (key !== undefined) process.env.OPENAI_API_KEY = key;
    if (token !== undefined) process.env.AI_ACCESS_TOKEN = token;
  }
});
test("live endpoint access token is enforced while demo remains available", async () => {
  const before = process.env.AI_ACCESS_TOKEN;
  process.env.AI_ACCESS_TOKEN = "test-only-token";
  try {
    assert.equal(
      (await post({ action: "directions", mode: "live", intent: p.intent }))
        .status,
      401,
    );
    assert.equal(
      (await post({ action: "directions", mode: "demo", intent: p.intent }))
        .status,
      200,
    );
  } finally {
    if (before === undefined) delete process.env.AI_ACCESS_TOKEN;
    else process.env.AI_ACCESS_TOKEN = before;
  }
});
test("OpenAI-compatible protocol handles structured success, invalid JSON and unapproved cast (mock upstream)", async () => {
  let content = JSON.stringify({ directions: p.directions });
  let finishReason = "stop";
  let received: any;
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    received = JSON.parse(body);
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        id: "mock",
        object: "chat.completion",
        choices: [
          {
            index: 0,
            message: { role: "assistant", content },
            finish_reason: finishReason,
          },
        ],
      }),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const saved = {
    key: process.env.OPENAI_API_KEY,
    url: process.env.OPENAI_BASE_URL,
    token: process.env.AI_ACCESS_TOKEN,
  };
  process.env.OPENAI_API_KEY = "mock-key";
  process.env.OPENAI_BASE_URL = `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`;
  delete process.env.AI_ACCESS_TOKEN;
  const intent = { ...p.intent, premise: "测试用自定义故事" };
  try {
    const ok = await post({ action: "directions", mode: "live", intent });
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).source, "Live AI");
    assert.equal(received.response_format.type, "json_object");
    content = "{not-json";
    const invalid = await post({ action: "directions", mode: "live", intent });
    assert.equal(invalid.status, 502);
    content = JSON.stringify({
      diagnosticReason: "测试",
      proposedBlocks: [
        {
          id: "new",
          type: "dialogue",
          character: "未授权角色",
          content: "你好",
        },
      ],
    });
    const wrongCast = await post({
      action: "revise",
      mode: "live",
      intent,
      blocks: p.blocks,
      targetBlockIds: ["v08"],
      instruction: "改写",
    });
    assert.equal(wrongCast.status, 502);
    content = JSON.stringify({
      title: "违规多场景",
      blocks: [
        ...p.blocks,
        { id: "extra", type: "scene_heading", content: "外景 · 公园" },
      ],
    });
    assert.equal(
      (
        await post({
          action: "script",
          mode: "live",
          intent: { ...intent, selectedDirection: p.directions[0] },
        })
      ).status,
      502,
    );
    content = JSON.stringify({
      diagnosticReason: "换个场地",
      proposedBlocks: [
        { id: "heading", type: "scene_heading", content: "外景 · 公园" },
      ],
    });
    assert.equal(
      (
        await post({
          action: "revise",
          mode: "live",
          intent,
          blocks: p.blocks,
          targetBlockIds: ["v08"],
          instruction: "换动作",
        })
      ).status,
      502,
    );
    content = JSON.stringify({ directions: p.directions });
    finishReason = "length";
    assert.equal(
      (await post({ action: "directions", mode: "live", intent })).status,
      502,
    );
  } finally {
    for (const [key, value] of Object.entries({
      OPENAI_API_KEY: saved.key,
      OPENAI_BASE_URL: saved.url,
      AI_ACCESS_TOKEN: saved.token,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await new Promise<void>((resolve, reject) =>
      server.close((e) => (e ? reject(e) : resolve())),
    );
  }
});
