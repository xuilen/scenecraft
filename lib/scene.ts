import type {
  CreativeIntent,
  RevisionProposal,
  SceneBlock,
} from "@/types/scene";
import { blocksSchema } from "@/types/scene";
import { durationToSeconds, formatDuration } from "./creative-settings";

export function sameData(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return (
      a.length === b.length &&
      a.every((value, index) => sameData(value, b[index]))
    );
  if (
    a &&
    b &&
    typeof a === "object" &&
    typeof b === "object" &&
    !Array.isArray(a) &&
    !Array.isArray(b)
  ) {
    const left = a as Record<string, unknown>,
      right = b as Record<string, unknown>;
    const keys = Object.keys(left).filter((key) => left[key] !== undefined);
    return (
      keys.length ===
        Object.keys(right).filter((key) => right[key] !== undefined).length &&
      keys.every(
        (key) => Object.hasOwn(right, key) && sameData(left[key], right[key]),
      )
    );
  }
  return false;
}

export const sameBlock = (
  a: SceneBlock | undefined,
  b: SceneBlock | undefined,
) =>
  !!a &&
  !!b &&
  a.id === b.id &&
  a.type === b.type &&
  a.content === b.content &&
  a.character === b.character &&
  a.diagnosticNote === b.diagnosticNote &&
  a.shotHint === b.shotHint;

export function targetSlice(blocks: SceneBlock[], ids: string[]) {
  if (ids.length < 1 || ids.length > 3 || new Set(ids).size !== ids.length)
    throw new Error("请选择 1–3 个连续段落");
  const start = blocks.findIndex((b) => b.id === ids[0]);
  if (start < 0 || ids.some((id, i) => blocks[start + i]?.id !== id))
    throw new Error("选区已变化，请重新选择连续段落");
  return { start, original: blocks.slice(start, start + ids.length) };
}
export function applyProposal(blocks: SceneBlock[], p: RevisionProposal) {
  if (p.status !== "pending") throw new Error("该建议已经处理");
  const { start, original } = targetSlice(blocks, p.targetBlockIds);
  if (
    original.length !== p.originalBlocks.length ||
    original.some((b, i) => !sameBlock(b, p.originalBlocks[i]))
  )
    throw new Error("原文已被编辑，请重新生成建议");
  if (!p.proposedBlocks.length) throw new Error("替换内容不能为空");
  if (
    original.filter((b) => b.type === "scene_heading").length !==
    p.proposedBlocks.filter((b) => b.type === "scene_heading").length
  )
    throw new Error("局部修改不能新增或删除场景标题");
  const outside = blocks.filter((b) => !p.targetBlockIds.includes(b.id));
  const ids = [...outside, ...p.proposedBlocks].map((b) => b.id);
  if (new Set(ids).size !== ids.length) throw new Error("替换段落 ID 冲突");
  const result = [
    ...blocks.slice(0, start),
    ...p.proposedBlocks,
    ...blocks.slice(start + original.length),
  ];
  if (!blocksSchema.safeParse(result).success)
    throw new Error("替换结果不符合稿件格式或超过 100 段，请缩小修改范围");
  return result;
}
export function constraints(blocks: SceneBlock[], intent: CreativeIntent) {
  const names = [
    ...new Set(blocks.filter((b) => b.character).map((b) => b.character!)),
  ];
  const unknown = names.filter(
    (n) => !intent.characters.some((c) => c.name === n),
  );
  const dialogueChars = blocks
    .filter((b) => b.type === "dialogue")
    .reduce((n, b) => n + b.content.length, 0);
  const seconds = Math.round(
    dialogueChars / 3.5 + blocks.filter((b) => b.type === "action").length * 5,
  );
  const headings = blocks.filter((b) => b.type === "scene_heading").length;
  return {
    names,
    unknown,
    seconds,
    headings,
    target: durationToSeconds(intent.durationTarget),
  };
}
import { serializeToFountain } from "./fountain";

export function exportScript(
  title: string,
  intent: CreativeIntent,
  blocks: SceneBlock[],
  format: "md" | "txt" | "fountain",
) {
  if (format === "fountain") {
    return serializeToFountain(blocks, {
      title,
      author: intent.characters.map((c) => c.name).join("、"),
      notes: `${intent.tone} · 场地：${intent.location}`,
    });
  }

  const md = format === "md";
  return (
    `${md ? "# " : ""}${title}\n\n${intent.tone} · ${formatDuration(intent.durationTarget)}\n场地：${intent.location}\n人物：${intent.characters.map((c) => c.name).join("、")}\n\n` +
    blocks
      .map((b) =>
        b.type === "scene_heading"
          ? `${md ? "## " : ""}${b.content}`
          : b.type === "dialogue"
            ? `${md ? "**" : ""}${b.character}${md ? "**" : ""}\n${b.content}`
            : b.type === "parenthetical"
              ? `${b.character}${formatParenthetical(b.content)}`
              : `${b.shotHint ? b.shotHint + " " : ""}${b.content}`,
      )
      .join("\n\n")
  );
}

// Model responses sometimes include the display punctuation already.
export function formatParenthetical(content: string) {
  const text = content.trim();
  if (
    (text.startsWith("（") && text.endsWith("）")) ||
    (text.startsWith("(") && text.endsWith(")"))
  )
    return `（${text.slice(1, -1)}）`;
  return `（${text}）`;
}
