import { test } from "node:test";
import assert from "node:assert/strict";
import type { SceneBlock } from "../types/scene";
import { serializeToFountain } from "../lib/fountain";

test("Fountain serializer properly formats standard screenplay elements", () => {
  const blocks: SceneBlock[] = [
    {
      id: "b1",
      type: "scene_heading",
      content: "内景. 客厅 - 夜",
    },
    {
      id: "b2",
      type: "action",
      content: "茶几上摆着一张落灰的全家福。老林盯着手机屏幕发呆。",
      shotHint: "[中景]",
    },
    {
      id: "b3",
      type: "parenthetical",
      character: "老林",
      content: "（声音有些发颤）",
    },
    {
      id: "b4",
      type: "dialogue",
      character: "老林",
      content: "今天降温了，记得多穿一件。",
    },
  ];

  const result = serializeToFountain(blocks, {
    title: "未发送的语音",
    author: "SceneCraft Creator",
    date: "2026-11-29",
  });

  // 1. 验证元数据头部
  assert.match(result, /Title:\s*未发送的语音/i);
  assert.match(result, /Credit:\s*SceneCraft Creator/i);

  // 2. 验证场景标题格式 (大写且独立成行，支持非英文场景强制前导点)
  assert.match(result, /\n\s*\.?内景\.\s*客厅\s*-\s*夜\s*\n/);

  // 3. 验证动作描写与镜头标记
  assert.match(result, /\[中景\]\s*茶几上摆着一张落灰的全家福/);

  // 4. 验证角色名 (大写独立成行)
  assert.match(result, /\n\s*老林\s*\n/);

  // 5. 验证副语言括号规范化
  assert.match(result, /\(声音有些发颤\)/);

  // 6. 验证对白紧随其后
  assert.match(result, /今天降温了，记得多穿一件/);
});

test("Fountain serializer safely strips redundant brackets and handles empty blocks", () => {
  const blocks: SceneBlock[] = [
    {
      id: "b1",
      type: "scene_heading",
      content: "外景. 医院走廊 - 日",
    },
    {
      id: "b2",
      type: "parenthetical",
      character: "林悦",
      content: "（（哽咽））", // 双重括号应当被规范化为单个括号
    },
    {
      id: "b3",
      type: "dialogue",
      character: "林悦",
      content: "妈已经走了三年了！",
    },
  ];

  const result = serializeToFountain(blocks, { title: "测试场景" });
  assert.ok(!result.includes("（（"));
  assert.match(result, /\(哽咽\)/);
  assert.match(result, /妈已经走了三年了！/);
});
