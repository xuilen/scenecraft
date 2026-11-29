import { test } from "node:test";
import assert from "node:assert/strict";
import type { SceneBlock, RevisionProposal } from "../types/scene";
import { blockSchema, revisionSchema } from "../types/scene";
import { applyProposal } from "../lib/scene";

test("blockSchema supports shotHint for cinematic blocking", () => {
  const blockWithShot = {
    id: "b_action_01",
    type: "action",
    content: "老林颤抖着手按下发送键。",
    shotHint: "[特写]",
  };

  const parsed = blockSchema.safeParse(blockWithShot);
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.shotHint, "[特写]");
  }
});

test("applyProposal preserves shotHint and guarantees deterministic splice", () => {
  const originalBlocks: SceneBlock[] = [
    {
      id: "b01",
      type: "scene_heading",
      content: "内景. 客厅 - 夜",
    },
    {
      id: "b02",
      type: "action",
      content: "老林坐在沙发上。",
      shotHint: "[全景]",
    },
    {
      id: "b03",
      type: "dialogue",
      character: "老林",
      content: "我今天想你了。", // 待替换
    },
    {
      id: "b04",
      type: "action",
      content: "林悦推门而入。",
      shotHint: "[中景]",
    },
  ];

  const proposal: RevisionProposal = {
    id: "prop_01",
    targetBlockIds: ["b03"],
    userInstruction: "改为用动作外化思念",
    diagnosticReason: "使用具体道具擦拭动作替代直白台词 (Show Don't Tell)",
    originalBlocks: [originalBlocks[2]],
    proposedBlocks: [
      {
        id: "b03_new",
        type: "action",
        content: "老林用袖口反复擦拭着那个早已干涸的保温杯。",
        shotHint: "[特写]",
      },
    ],
    status: "pending",
    createdAt: Date.now(),
  };

  const newBlocks = applyProposal(originalBlocks, proposal);

  assert.equal(newBlocks.length, 4);
  // b01 未受破坏
  assert.equal(newBlocks[0].id, "b01");
  // b02 未受破坏且保留 shotHint
  assert.equal(newBlocks[1].id, "b02");
  assert.equal(newBlocks[1].shotHint, "[全景]");
  // b03 精确置换为新动作
  assert.equal(newBlocks[2].id, "b03_new");
  assert.equal(newBlocks[2].type, "action");
  assert.equal(newBlocks[2].shotHint, "[特写]");
  // b04 未受破坏且保留 shotHint
  assert.equal(newBlocks[3].id, "b04");
  assert.equal(newBlocks[3].shotHint, "[中景]");
});
