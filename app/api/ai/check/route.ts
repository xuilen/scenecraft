import { NextResponse } from "next/server";
import { modelSelectionSchema } from "@/types/model";
import {
  callModel,
  parseModelJSON,
  safeModelError,
  ModelError,
} from "@/lib/model-provider";
export const runtime = "nodejs";
export const maxDuration = 120;
let active = 0;
export async function POST(req: Request) {
  if (
    process.env.AI_ACCESS_TOKEN &&
    req.headers.get("authorization") !== `Bearer ${process.env.AI_ACCESS_TOKEN}`
  )
    return NextResponse.json(
      { error: "连接检测需要体验口令。" },
      { status: 401 },
    );
  const start = Date.now();
  try {
    const raw = await req.text();
    if (raw.length > 16384)
      return NextResponse.json({ error: "检测请求过大。" }, { status: 413 });
    const input = modelSelectionSchema.safeParse(JSON.parse(raw));
    if (!input.success)
      return NextResponse.json(
        { error: "请选择供应商和有效模型名称。" },
        { status: 400 },
      );
    if (active >= 1)
      return NextResponse.json(
        { error: "已有连接检测正在运行，请稍后重试。" },
        { status: 429 },
      );
    active++;
    try {
      const result = await callModel(
        input.data,
        {
          system: "你是接口联调助手，只返回 JSON 对象，不要解释。",
          user: '请返回且仅返回 {"ok":true}。',
        },
        {
          signal: req.signal,
          maxTokens: 512,
          connection: input.data.pageConnection,
        },
      );
      const data = parseModelJSON(result.content);
      if (
        !data ||
        typeof data !== "object" ||
        !("ok" in data) ||
        data.ok !== true
      )
        throw new ModelError(
          "INVALID_RESPONSE",
          "接口已响应，但未通过结构化 JSON 连接检测。",
        );
      return NextResponse.json({
        connected: true,
        source: "Live AI",
        elapsed: Date.now() - start,
        checkedAt: new Date().toISOString(),
        meta: result.meta,
      });
    } finally {
      active--;
    }
  } catch (error) {
    const failure =
      error instanceof SyntaxError
        ? new ModelError("INVALID_INPUT", "检测请求不是有效 JSON。", 400)
        : safeModelError(error);
    return NextResponse.json(
      { error: failure.message, code: failure.code },
      { status: failure.status },
    );
  }
}
