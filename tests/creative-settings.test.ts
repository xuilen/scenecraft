import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { intentSchema, scriptSchemaForDuration } from "../types/scene";
import {
  durationToSeconds,
  formatDuration,
  scriptPlan,
} from "../lib/creative-settings";
import { constraints, exportScript } from "../lib/scene";
import { presets } from "../lib/golden-presets";

const preset = presets[0];
test("custom duration and ensemble cast are accepted, invalid targets and duplicate names are rejected", () => {
  const characters = Array.from({ length: 8 }, (_, i) => ({
    name: `人物${i + 1}`,
    surfaceGoal: "拿到钥匙",
    hiddenMotive: "",
  }));
  for (const durationTarget of ["15s", "75s", "0.5min", "6min", "600s"])
    assert.equal(
      intentSchema.safeParse({ ...preset.intent, characters, durationTarget })
        .success,
      true,
    );
  for (const durationTarget of [
    "14s",
    "601s",
    "1.5s",
    "s",
    "Infinitymin",
    "2min-extra",
  ])
    assert.equal(
      intentSchema.safeParse({ ...preset.intent, durationTarget }).success,
      false,
    );
  assert.equal(
    intentSchema.safeParse({ ...preset.intent, characters: [characters[0]] })
      .success,
    true,
  );
  assert.equal(
    intentSchema.safeParse({
      ...preset.intent,
      characters: [characters[0], characters[0]],
    }).success,
    false,
  );
});

test("short and long scene bounds are actually sent in JSON Schema and enforced at runtime", () => {
  for (const duration of [
    "15s",
    "30s",
    "45s",
    "1min",
    "75s",
    "3min",
    "4min",
    "10min",
  ]) {
    const plan = scriptPlan(duration),
      schema = scriptSchemaForDuration(duration);
    const array = z.toJSONSchema(schema).properties?.blocks;
    assert.ok(array && typeof array === "object");
    assert.equal(array.minItems, plan.min);
    assert.equal(array.maxItems, plan.max);
    const manuscript = (length: number) => ({
      title: "试戏",
      blocks: Array.from({ length }, (_, i) => ({
        id: String(i),
        type: i === 0 ? "scene_heading" : "action",
        content: "门边，他握住钥匙。",
      })),
    });
    assert.equal(schema.safeParse(manuscript(plan.min)).success, true);
    assert.equal(schema.safeParse(manuscript(plan.max)).success, true);
    assert.equal(schema.safeParse(manuscript(plan.min - 1)).success, false);
    assert.equal(schema.safeParse(manuscript(plan.max + 1)).success, false);
  }
});

test("custom seconds stay accurate in the duration estimate and both export formats", () => {
  const intent = { ...preset.intent, durationTarget: "75s" };
  assert.equal(durationToSeconds("2min"), 120);
  assert.equal(constraints(preset.blocks, intent).target, 75);
  assert.equal(formatDuration("75s"), "1 分 15 秒");
  for (const format of ["md", "txt"] as const) {
    const text = exportScript(preset.title, intent, preset.blocks, format);
    assert.match(text, /1 分 15 秒/);
    assert.ok(!text.includes("75 分钟"));
  }
});
