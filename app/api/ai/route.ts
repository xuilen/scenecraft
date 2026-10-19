import { NextResponse } from "next/server";
import {
  requestSchema,
  makeInput,
  cachedResponse,
  liveResponse,
} from "@/lib/ai";
import {
  defaultProvider,
  modelProfiles,
  safeModelError,
  pageConfigurationAllowed,
} from "@/lib/model-provider";

export const runtime = "nodejs";
export const maxDuration = 300;
let active = 0;
class PayloadTooLarge extends Error {}
async function readBody(req: Request) {
  const limit = 512 * 1024;
  if (Number(req.headers.get("content-length")) > limit)
    throw new PayloadTooLarge();
  const reader = req.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let bytes = 0,
    raw = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > limit) {
        await reader.cancel();
        throw new PayloadTooLarge();
      }
      raw += decoder.decode(chunk.value, { stream: true });
    }
    return raw + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}
export async function GET() {
  return NextResponse.json({
    configured: modelProfiles().some((p) => p.configured),
    requiresToken: !!process.env.AI_ACCESS_TOKEN,
    defaultProvider: defaultProvider(),
    pageConfigurationAllowed: pageConfigurationAllowed(),
    providers: modelProfiles().map((p) => ({
      ...p,
      baseURL: safeURL(p.baseURL),
    })),
  });
}
function safeURL(value: string) {
  try {
    const url = new URL(value);
    url.username = "";
    url.password = "";
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return "";
  }
}
export async function POST(req: Request) {
  const start = Date.now();
  try {
    const raw = await readBody(req);
    if (raw.length > 150000)
      return NextResponse.json({ error: "请求过大" }, { status: 413 });
    const parsed = requestSchema.safeParse(JSON.parse(raw));
    if (!parsed.success)
      return NextResponse.json(
        { error: "输入格式不正确，请检查必填项、字符长度和人物名称。" },
        { status: 400 },
      );
    const r = parsed.data;
    if (["revise", "diagnose"].includes(r.action) && !r.blocks)
      return NextResponse.json({ error: "请先生成剧本" }, { status: 400 });
    makeInput(r);
    if (r.mode === "demo")
      return NextResponse.json({
        data: cachedResponse(r),
        source: "Demo Cache",
        elapsed: Date.now() - start,
      });
    if (
      process.env.AI_ACCESS_TOKEN &&
      req.headers.get("authorization") !==
        `Bearer ${process.env.AI_ACCESS_TOKEN}`
    )
      return NextResponse.json(
        { error: "Live AI 需要体验口令，请在模式设置中输入。" },
        { status: 401 },
      );
    if (active >= 3)
      return NextResponse.json(
        { error: "AI 正忙，请稍后重试。" },
        { status: 429 },
      );
    active++;
    try {
      const { data, meta } = await liveResponse(r, req.signal);
      return NextResponse.json({
        data,
        source: "Live AI",
        elapsed: Date.now() - start,
        meta,
      });
    } catch (error) {
      if (req.signal.aborted)
        return NextResponse.json(
          { error: "请求已取消，原文已保留。" },
          { status: 499 },
        );
      try {
        if (r.allowFallback === false) throw new Error("禁止缓存降级");
        return NextResponse.json({
          data: cachedResponse(r),
          source: "Fallback Cache",
          elapsed: Date.now() - start,
          notice: "真实 AI 当前不可用，已使用与输入匹配的示例缓存。",
        });
      } catch {
        const failure = safeModelError(error);
        return NextResponse.json(
          {
            error: failure.message,
            code: failure.code,
            ...(failure.meta
              ? { meta: failure.meta, elapsed: Date.now() - start }
              : {}),
          },
          { status: failure.status },
        );
      }
    } finally {
      active--;
    }
  } catch (e) {
    if (e instanceof PayloadTooLarge)
      return NextResponse.json(
        { error: "请求过大，请缩小稿件范围。" },
        { status: 413 },
      );
    return NextResponse.json(
      {
        error:
          e instanceof SyntaxError
            ? "请求不是有效 JSON"
            : e instanceof Error
              ? e.message
              : "请求失败，请重试",
      },
      { status: 400 },
    );
  }
}
