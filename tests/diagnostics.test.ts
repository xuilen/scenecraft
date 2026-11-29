import { test } from "node:test";
import assert from "node:assert/strict";
import type { SceneBlock } from "../types/scene";
import { analyzeSceneTension } from "../lib/diagnostics";

test("Tension analyzer computes beat scores and identifies flat beats", () => {
  const blocks: SceneBlock[] = [
    {
      id: "b1",
      type: "scene_heading",
      content: "内景. 客厅 - 夜",
    },
    {
      id: "b2",
      type: "action",
      content: "老林坐在沙发上看电视。", // 平淡过场
    },
    {
      id: "b4",
      type: "dialogue",
      character: "老林",
      content: "你回来了啊。", // 平淡无冲突
    },
    {
      id: "b6",
      type: "action",
      content: "林悦一把夺过老林的手机，狠狠摔在茶几上！", // 激烈肢体动作冲突
      shotHint: "[特写]",
    },
    {
      id: "b7",
      type: "dialogue",
      character: "林悦",
      content: "你到底还要骗自己到什么时候？！她已经死了！", // 极高张力对白
    },
  ];

  const analysis = analyzeSceneTension(blocks);

  assert.equal(analysis.length, blocks.length);

  // 1. 验证平淡段落识别
  const flatBeat = analysis.find((a) => a.blockId === "b4");
  assert.ok(flatBeat);
  assert.ok(flatBeat.score <= 3);
  assert.equal(flatBeat.isFlatBeat, true);
  assert.ok(flatBeat.doctorTip && flatBeat.doctorTip.length > 0);

  // 2. 验证高潮动作与对白张力
  const climaxAction = analysis.find((a) => a.blockId === "b6");
  assert.ok(climaxAction);
  assert.ok(climaxAction.score >= 7);
  assert.equal(climaxAction.isFlatBeat, false);

  const climaxDialogue = analysis.find((a) => a.blockId === "b7");
  assert.ok(climaxDialogue);
  assert.ok(climaxDialogue.score >= 8);
});

test("Tension analyzer handles empty or minimal scenes gracefully", () => {
  const emptyAnalysis = analyzeSceneTension([]);
  assert.deepEqual(emptyAnalysis, []);

  const headingOnly: SceneBlock[] = [
    { id: "h1", type: "scene_heading", content: "内景. 房间 - 日" },
  ];
  const single = analyzeSceneTension(headingOnly);
  assert.equal(single.length, 1);
  assert.equal(single[0].blockId, "h1");
});
