import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import {
  callModel,
  defaultProvider,
  modelProfiles,
  parseModelJSON,
} from "../lib/model-provider";
import { POST as checkConnection } from "../app/api/ai/check/route";
import { GET, POST } from "../app/api/ai/route";
import { presets } from "../lib/golden-presets";
import type { ProviderId } from "../types/model";
import { z } from "zod";
import { scriptSchemaForDuration } from "../types/scene";
import { scriptPlan } from "../lib/creative-settings";
import { makeInput } from "../lib/ai";
import type { PageConnection } from "../types/model";

async function env<T>(
  values: Record<string, string | undefined>,
  fn: () => Promise<T>,
) {
  const previous = Object.fromEntries(
    Object.keys(values).map((key) => [key, process.env[key]]),
  );
  try {
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    return await fn();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}
async function fixture(
  fn: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>,
) {
  const server = createServer(fn);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      ),
  };
}
const prefixes = {
  openai: "OPENAI",
  deepseek: "DEEPSEEK",
  kimi: "MOONSHOT",
  claude: "ANTHROPIC",
  glm: "GLM",
  custom: "CUSTOM_AI",
};
const completion = (content: string, model = "actual-model") => ({
  id: "fixture-request",
  model,
  choices: [{ message: { role: "assistant", content }, finish_reason: "stop" }],
  usage: { prompt_tokens: 12, completion_tokens: 8 },
});
test("provider redirects never forward credentials or request bodies to another endpoint", async () => {
  let redirectedRequests = 0;
  const destination = await fixture((_req, res) => {
    redirectedRequests++;
    res.end("unexpected redirect");
  });
  const upstream = await fixture((_req, res) => {
    res.writeHead(307, { location: destination.url });
    res.end();
  });
  try {
    for (const protocol of ["openai", "anthropic"]) {
      await env(
        {
          CUSTOM_AI_API_KEY: "redirect-test-secret",
          CUSTOM_AI_BASE_URL: upstream.url,
          CUSTOM_AI_MODEL: "test-model",
          CUSTOM_AI_PROTOCOL: protocol,
        },
        async () => {
          await assert.rejects(
            callModel(
              { provider: "custom" },
              { system: "test", user: "private draft" },
            ),
            /模型服务没有返回可用响应/,
          );
        },
      );
    }
    assert.equal(redirectedRequests, 0);
  } finally {
    await upstream.close();
    await destination.close();
  }
});
test("model-visible JSON Schema carries the same manuscript bounds as runtime validation", () => {
  const schema = z.toJSONSchema(scriptSchemaForDuration("2min"));
  const blocks = schema.properties?.blocks;
  assert.ok(blocks && typeof blocks === "object");
  assert.equal(blocks.minItems, 12);
  assert.equal(blocks.maxItems, 22);
});

test("HTTP generation uses each duration's bounds and budget with more than four characters", async () => {
  for (const durationTarget of ["20s", "75s", "6min"]) {
    const plan = scriptPlan(durationTarget);
    const characters = Array.from({ length: 5 }, (_, i) => ({
      name: `角色${i + 1}`,
      surfaceGoal: "决定钥匙归属",
      hiddenMotive: "",
    }));
    const blocks = Array.from({ length: plan.target }, (_, i) => ({
      id: `b${i}`,
      type: i === 0 ? "scene_heading" : "dialogue",
      ...(i ? { character: characters[(i - 1) % 5].name } : {}),
      content: i ? "把钥匙给我。" : "内景 门厅 日",
    }));
    const mock = await fixture(async (req, res) => {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const body = JSON.parse(raw);
      assert.equal(body.max_completion_tokens, plan.maxTokens);
      assert.ok(body.messages[0].content.includes(`"minItems":${plan.min}`));
      assert.ok(body.messages[0].content.includes(`"maxItems":${plan.max}`));
      assert.ok(body.messages[1].content.includes("角色5"));
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify(completion(JSON.stringify({ title: "钥匙", blocks }))),
      );
    });
    try {
      await env(
        {
          OPENAI_API_KEY: "dummy",
          OPENAI_BASE_URL: mock.url,
          AI_ACCESS_TOKEN: undefined,
        },
        async () => {
          const response = await POST(
            new Request("http://localhost/api/ai", {
              method: "POST",
              body: JSON.stringify({
                action: "script",
                mode: "live",
                provider: "openai",
                allowFallback: false,
                intent: {
                  ...presets[0].intent,
                  durationTarget,
                  characters,
                  selectedDirection: presets[0].directions[0],
                },
              }),
            }),
          );
          assert.equal(response.status, 200);
          assert.equal((await response.json()).data.blocks.length, plan.target);
        },
      );
    } finally {
      await mock.close();
    }
  }
});
test("each provider uses its own credentials, endpoint, wire protocol and token parameter", async () => {
  for (const id of Object.keys(prefixes) as ProviderId[]) {
    let checked = false;
    const mock = await fixture(async (req, res) => {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const body = JSON.parse(raw);
      assert.equal(body.model, "my-custom-model");
      if (id === "claude") {
        assert.equal(req.url, "/v1/messages");
        assert.equal(req.headers["x-api-key"], `dummy-${id}`);
        assert.equal(req.headers["anthropic-version"], "2023-06-01");
        assert.equal(body.messages.length, 1);
        assert.equal(typeof body.system, "string");
        assert.ok(!body.response_format);
        res.setHeader("content-type", "application/json");
        res.end(
          JSON.stringify({
            id: "claude-fixture",
            model: "actual-claude",
            stop_reason: "end_turn",
            content: [
              { type: "thinking", thinking: "private reasoning" },
              { type: "text", text: '{"ok":true}' },
            ],
            usage: { input_tokens: 12, output_tokens: 8 },
          }),
        );
      } else {
        assert.equal(req.url, "/v1/chat/completions");
        assert.equal(req.headers.authorization, `Bearer dummy-${id}`);
        assert.equal(body.response_format.type, "json_object");
        assert.ok(
          id === "openai" ? body.max_completion_tokens : body.max_tokens,
        );
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify(completion('{"ok":true}')));
      }
      checked = true;
    });
    const prefix = prefixes[id];
    try {
      await env(
        {
          [`${prefix}_API_KEY`]: `dummy-${id}`,
          [`${prefix}_BASE_URL`]: mock.url,
          [`${prefix}_MODEL`]: "my-custom-model",
          [`${prefix}_EXTRA_BODY`]: undefined,
          [`${prefix}_JSON_MODE`]: "true",
          [`${prefix}_TOKEN_PARAMETER`]:
            id === "openai" ? "max_completion_tokens" : "max_tokens",
          CUSTOM_AI_PROTOCOL: "openai",
        },
        async () => {
          const response = await callModel(
            { provider: id, model: "my-custom-model" },
            { system: "Only JSON", user: "return ok" },
          );
          assert.equal(parseModelJSON(response.content) && checked, true);
          assert.equal(response.meta.provider, id);
          assert.equal(response.meta.inputTokens, 12);
          assert.equal(response.meta.outputTokens, 8);
          assert.ok(!JSON.stringify(response.meta).includes("dummy-"));
          assert.ok(!response.content.includes("private reasoning"));
        },
      );
    } finally {
      await mock.close();
    }
  }
});
test("native Messages protocol can also be selected for custom gateways", async () => {
  const mock = await fixture((req, res) => {
    assert.equal(req.url, "/v1/messages");
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        model: "custom-claude",
        stop_reason: "end_turn",
        content: [{ type: "text", text: '```json\n{"ok":true}\n```' }],
      }),
    );
  });
  try {
    await env(
      {
        CUSTOM_AI_API_KEY: "dummy",
        CUSTOM_AI_BASE_URL: mock.url,
        CUSTOM_AI_PROTOCOL: "anthropic",
      },
      async () => {
        const response = await callModel(
          { provider: "custom", model: "custom-claude" },
          { system: "JSON", user: "ok" },
        );
        assert.deepEqual(parseModelJSON(response.content), { ok: true });
      },
    );
  } finally {
    await mock.close();
  }
});
test("profiles never expose keys; top-level request URLs cannot redirect server credentials", async () => {
  await env(
    {
      AI_PROVIDER: "deepseek",
      DEEPSEEK_API_KEY: "private-key-test",
      AI_ACCESS_TOKEN: undefined,
    },
    async () => {
      assert.equal(defaultProvider(), "deepseek");
      assert.equal(
        modelProfiles().find((p) => p.id === "deepseek")?.configured,
        true,
      );
      const body = await (await GET()).json();
      assert.ok(!JSON.stringify(body).includes("private-key-test"));
      assert.equal(body.defaultProvider, "deepseek");
      const { requestSchema } = await import("../lib/ai");
      const parsed = requestSchema.parse({
        action: "directions",
        mode: "live",
        provider: "deepseek",
        intent: presets[0].intent,
        baseURL: "http://attacker.invalid",
      });
      assert.ok(!("baseURL" in parsed));
    },
  );
});
test("strict live mode never falls back when configuration is missing", async () => {
  await env(
    { OPENAI_API_KEY: undefined, AI_ACCESS_TOKEN: undefined },
    async () => {
      const response = await POST(
        new Request("http://localhost/api/ai", {
          method: "POST",
          body: JSON.stringify({
            provider: "openai",
            mode: "live",
            action: "directions",
            allowFallback: false,
            intent: presets[0].intent,
          }),
        }),
      );
      assert.equal(response.status, 503);
      const body = await response.json();
      assert.equal(body.code, "NOT_CONFIGURED");
      assert.ok(!body.data);
      assert.ok(!body.source);
    },
  );
});
test("connection detection uses real adapter response and never returns cache", async () => {
  const mock = await fixture((_req, res) => {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(completion('{"ok":true}')));
  });
  try {
    await env(
      {
        OPENAI_API_KEY: "dummy",
        OPENAI_BASE_URL: mock.url,
        AI_ACCESS_TOKEN: undefined,
      },
      async () => {
        const result = await checkConnection(
          new Request("http://localhost/api/ai/check", {
            method: "POST",
            body: JSON.stringify({ provider: "openai", model: "my-model" }),
          }),
        );
        assert.equal(result.status, 200);
        const data = await result.json();
        assert.equal(data.connected, true);
        assert.equal(data.source, "Live AI");
        assert.equal(data.meta.model, "actual-model");
        assert.ok(!JSON.stringify(data).includes("dummy"));
      },
    );
  } finally {
    await mock.close();
  }
});
test("one bounded structure repair preserves the action budget and aggregates usage", async () => {
  let calls = 0;
  const mock = await fixture(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    assert.equal(JSON.parse(raw).max_completion_tokens, 2200);
    calls++;
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify(
        completion(
          calls === 1
            ? '{"directions":[]}'
            : JSON.stringify({ directions: presets[0].directions }),
        ),
      ),
    );
  });
  try {
    await env(
      {
        OPENAI_API_KEY: "dummy",
        OPENAI_BASE_URL: mock.url,
        AI_ACCESS_TOKEN: undefined,
      },
      async () => {
        const result = await POST(
          new Request("http://localhost/api/ai", {
            method: "POST",
            body: JSON.stringify({
              provider: "openai",
              model: "my-model",
              action: "directions",
              mode: "live",
              allowFallback: false,
              intent: presets[0].intent,
            }),
          }),
        );
        assert.equal(result.status, 200);
        const body = await result.json();
        assert.equal(calls, 2);
        assert.equal(body.meta.attempts, 2);
        assert.equal(body.meta.inputTokens, 24);
        assert.equal(body.data.directions.length, 3);
      },
    );
  } finally {
    await mock.close();
  }
});
test("provider authentication errors are actionable and do not echo upstream secrets", async () => {
  let calls = 0;
  const mock = await fixture((_req, res) => {
    calls++;
    res.statusCode = 401;
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({ error: { message: "bad key: PRIVATE-DUMMY-KEY" } }),
    );
  });
  try {
    await env(
      { DEEPSEEK_API_KEY: "PRIVATE-DUMMY-KEY", DEEPSEEK_BASE_URL: mock.url },
      async () => {
        await assert.rejects(
          () =>
            callModel(
              { provider: "deepseek", model: "example" },
              { system: "JSON", user: "ok" },
            ),
          (error) =>
            error instanceof Error &&
            error.message.includes("鉴权") &&
            !error.message.includes("PRIVATE-DUMMY-KEY"),
        );
        assert.equal(calls, 1);
      },
    );
  } finally {
    await mock.close();
  }
});

test("failed structure repair reports block counts and both attempts' usage without publishing a draft", async () => {
  const blocks = Array.from({ length: 23 }, (_, i) => ({
    ...presets[0].blocks[i % presets[0].blocks.length],
    id: `block-${i}`,
    type: i === 0 ? "scene_heading" : "action",
  }));
  let calls = 0;
  const mock = await fixture((_req, res) => {
    calls++;
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify(
        completion(JSON.stringify({ title: "Too many blocks", blocks })),
      ),
    );
  });
  try {
    await env(
      {
        OPENAI_API_KEY: "dummy",
        OPENAI_BASE_URL: mock.url,
        AI_ACCESS_TOKEN: undefined,
      },
      async () => {
        const response = await POST(
          new Request("http://localhost/api/ai", {
            method: "POST",
            body: JSON.stringify({
              action: "script",
              mode: "live",
              provider: "openai",
              allowFallback: false,
              intent: {
                ...presets[0].intent,
                selectedDirection: presets[0].directions[0],
              },
            }),
          }),
        );
        const body = await response.json();
        assert.equal(response.status, 502);
        assert.equal(body.code, "INVALID_STRUCTURE");
        assert.match(body.error, /23 段、1 个场景标题/);
        assert.equal(calls, 2);
        assert.equal(body.meta.attempts, 2);
        assert.equal(body.meta.inputTokens, 24);
        assert.equal(body.meta.outputTokens, 16);
        assert.ok(!body.data && !body.source);
        assert.ok(!JSON.stringify(body).includes("Too many blocks"));
      },
    );
  } finally {
    await mock.close();
  }
});

test("page configuration uses its own credentials through both HTTP routes without changing global profiles or prompts", async () => {
  let calls = 0;
  const mock = await fixture(async (req, res) => {
    calls++;
    assert.equal(req.headers.authorization, "Bearer PAGE-ONLY-KEY");
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw);
    assert.ok(!raw.includes("PAGE-ONLY-KEY"));
    assert.ok(!raw.includes("SERVER-ONLY-KEY"));
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify(
        completion(
          body.max_completion_tokens === 512
            ? '{"ok":true}'
            : JSON.stringify({ directions: presets[0].directions }),
        ),
      ),
    );
  });
  const pageConnection: PageConnection = {
    apiKey: "PAGE-ONLY-KEY",
    baseURL: mock.url,
    protocol: "openai",
    jsonMode: true,
    disableThinking: true,
  };
  try {
    await env(
      {
        OPENAI_API_KEY: "SERVER-ONLY-KEY",
        OPENAI_BASE_URL: "https://server.example/v1",
        AI_ACCESS_TOKEN: undefined,
        AI_ALLOW_PAGE_KEYS: "true",
        NODE_ENV: "test",
      },
      async () => {
        const payload = {
          action: "directions" as const,
          mode: "live" as const,
          provider: "openai" as const,
          model: "page-model",
          allowFallback: false,
          intent: presets[0].intent,
          pageConnection,
        };
        assert.ok(!makeInput(payload).includes("PAGE-ONLY-KEY"));
        assert.ok(!makeInput(payload).includes(mock.url));
        const response = await POST(
          new Request("http://localhost/api/ai", {
            method: "POST",
            body: JSON.stringify(payload),
          }),
        );
        const body = await response.json();
        assert.equal(response.status, 200);
        assert.equal(body.source, "Live AI");
        assert.ok(!JSON.stringify(body).includes("KEY"));
        const check = await checkConnection(
          new Request("http://localhost/api/ai/check", {
            method: "POST",
            body: JSON.stringify({
              provider: "openai",
              model: "page-model",
              pageConnection,
            }),
          }),
        );
        assert.equal(check.status, 200);
        assert.equal((await check.json()).connected, true);
        const config = await (await GET()).json();
        assert.equal(config.pageConfigurationAllowed, true);
        assert.equal(
          config.providers.find((p: { id: string }) => p.id === "openai")
            .baseURL,
          "https://server.example/v1",
        );
        assert.ok(!JSON.stringify(config).includes("KEY"));
        assert.equal(calls, 2);
      },
    );
  } finally {
    await mock.close();
  }
});

test("a page endpoint cannot borrow an environment key and the shared access token is still enforced", async () => {
  let calls = 0;
  const mock = await fixture((_req, res) => {
    calls++;
    res.end("{}");
  });
  const pageConnection = {
    apiKey: "",
    baseURL: mock.url,
    protocol: "openai" as const,
    jsonMode: true,
    disableThinking: true,
  };
  try {
    await env(
      {
        OPENAI_API_KEY: "SERVER-KEY",
        AI_ACCESS_TOKEN: undefined,
        AI_ALLOW_PAGE_KEYS: "true",
      },
      async () => {
        await assert.rejects(
          () =>
            callModel(
              { provider: "openai" },
              { system: "JSON", user: "ok" },
              { connection: pageConnection },
            ),
          /尚未配置/,
        );
        const response = await POST(
          new Request("http://localhost/api/ai", {
            method: "POST",
            body: JSON.stringify({
              action: "directions",
              mode: "live",
              provider: "openai",
              intent: presets[0].intent,
              pageConnection,
            }),
          }),
        );
        assert.equal(response.status, 400);
      },
    );
    await env(
      { AI_ACCESS_TOKEN: "SHARED-TOKEN", AI_ALLOW_PAGE_KEYS: "true" },
      async () => {
        const payload = {
          provider: "openai",
          model: "page-model",
          pageConnection: { ...pageConnection, apiKey: "OWN-KEY" },
        };
        const response = await POST(
          new Request("http://localhost/api/ai", {
            method: "POST",
            body: JSON.stringify({
              ...payload,
              action: "directions",
              mode: "live",
              intent: presets[0].intent,
            }),
          }),
        );
        assert.equal(response.status, 401);
        const check = await checkConnection(
          new Request("http://localhost/api/ai/check", {
            method: "POST",
            body: JSON.stringify(payload),
          }),
        );
        assert.equal(check.status, 401);
      },
    );
    assert.equal(calls, 0);
  } finally {
    await mock.close();
  }
});

test("production page configuration is opt-in and arbitrary endpoints remain blocked", async () => {
  const pageConnection: PageConnection = {
    apiKey: "OWN-KEY",
    baseURL: "https://untrusted.example/v1",
    protocol: "openai",
    jsonMode: true,
    disableThinking: true,
  };
  await env(
    { NODE_ENV: "production", AI_ALLOW_PAGE_KEYS: undefined },
    async () => {
      await assert.rejects(
        () =>
          callModel(
            { provider: "openai", model: "example" },
            { system: "JSON", user: "ok" },
            { connection: pageConnection },
          ),
        /未开放网页/,
      );
      assert.equal(
        (await (await GET()).json()).pageConfigurationAllowed,
        false,
      );
    },
  );
  await env(
    {
      NODE_ENV: "production",
      AI_ALLOW_PAGE_KEYS: "true",
      OPENAI_BASE_URL: "https://server.example/v1",
    },
    async () => {
      await assert.rejects(
        () =>
          callModel(
            { provider: "openai", model: "example" },
            { system: "JSON", user: "ok" },
            { connection: pageConnection },
          ),
        /仅允许管理员/,
      );
    },
  );
});

test("an unconfigured custom service can use page-only native Messages credentials", async () => {
  const mock = await fixture(async (req, res) => {
    assert.equal(req.url, "/v1/messages");
    assert.equal(req.headers["x-api-key"], "PAGE-NATIVE-KEY");
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw);
    assert.equal(body.model, "native-page-model");
    assert.ok(!raw.includes("PAGE-NATIVE-KEY"));
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        model: "native-page-model",
        stop_reason: "end_turn",
        content: [{ type: "text", text: '{"ok":true}' }],
      }),
    );
  });
  try {
    await env(
      {
        CUSTOM_AI_API_KEY: undefined,
        CUSTOM_AI_BASE_URL: undefined,
        AI_ALLOW_PAGE_KEYS: "true",
        NODE_ENV: "test",
      },
      async () => {
        const response = await callModel(
          { provider: "custom", model: "native-page-model" },
          { system: "JSON only", user: "ok" },
          {
            connection: {
              apiKey: "PAGE-NATIVE-KEY",
              baseURL: mock.url,
              protocol: "anthropic",
              jsonMode: false,
              disableThinking: false,
            },
          },
        );
        assert.equal(response.meta.protocol, "anthropic");
        assert.deepEqual(parseModelJSON(response.content), { ok: true });
        assert.equal(
          modelProfiles().find((p) => p.id === "custom")?.configured,
          false,
        );
      },
    );
  } finally {
    await mock.close();
  }
});
