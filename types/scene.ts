import { z } from "zod";
import {
  durationToSeconds,
  MIN_DURATION_SECONDS,
  MAX_DURATION_SECONDS,
  scriptPlan,
} from "@/lib/creative-settings";

const short = z.string().trim().min(1).max(500);
export const directionSchema = z.object({
  id: short,
  title: short,
  protagonistGoal: short,
  antagonistObstacle: short,
  keyActionTrigger: short,
  endingTurn: short,
});
export const intentSchema = z.object({
  premise: short,
  durationTarget: z
    .string()
    .max(20)
    .refine((value) => {
      const seconds = durationToSeconds(value);
      return (
        Number.isInteger(seconds) &&
        seconds >= MIN_DURATION_SECONDS &&
        seconds <= MAX_DURATION_SECONDS
      );
    }, "目标时长请填写 15–600 的整数秒"),
  tone: short,
  location: short,
  characters: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(40),
        surfaceGoal: short,
        hiddenMotive: z.string().max(500),
      }),
    )
    .min(1)
    .refine(
      (characters) =>
        new Set(characters.map((c) => c.name)).size === characters.length,
      "人物姓名不能重复",
    ),
  selectedDirection: directionSchema.optional(),
});
export const blockSchema = z
  .object({
    id: z.string().min(1).max(100),
    type: z.enum(["scene_heading", "action", "dialogue", "parenthetical"]),
    character: z.string().trim().max(40).optional(),
    content: z.string().trim().min(1).max(1500),
    diagnosticNote: z.string().max(500).optional(),
    shotHint: z.string().max(40).optional(),
  })
  .refine(
    (b) => !["dialogue", "parenthetical"].includes(b.type) || !!b.character,
    "对白和神态需要人物名称",
  );
export const blocksSchema = z
  .array(blockSchema)
  .min(1)
  .max(100)
  .refine(
    (bs) => new Set(bs.map((b) => b.id)).size === bs.length,
    "段落 ID 重复",
  );
export const directionsSchema = z.object({
  directions: z
    .array(directionSchema)
    .length(3)
    .refine(
      (ds) => new Set(ds.map((d) => d.id)).size === ds.length,
      "方向 ID 不能重复",
    ),
});
function makeScriptSchema(min: number, max: number) {
  return z.object({
    title: z.string().min(1).max(80),
    blocks: blocksSchema
      .min(min)
      .max(max)
      .refine(
        (bs) => bs.filter((b) => b.type === "scene_heading").length === 1,
        "单场戏应恰好包含一个场景标题",
      ),
  });
}
export const scriptSchema = makeScriptSchema(4, 60);
export function scriptSchemaForDuration(duration: string) {
  const plan = scriptPlan(duration);
  return makeScriptSchema(plan.min, plan.max);
}
export const revisionSchema = z.object({
  diagnosticReason: short,
  proposedBlocks: z
    .array(blockSchema)
    .min(1)
    .max(8)
    .refine(
      (bs) => new Set(bs.map((b) => b.id)).size === bs.length,
      "替换段落 ID 重复",
    ),
});
export const diagnosisSchema = z.object({
  notes: z
    .array(z.object({ blockId: z.string(), reason: short }))
    .max(2)
    .refine(
      (notes) => new Set(notes.map((n) => n.blockId)).size === notes.length,
      "体检段落重复",
    ),
});
export const responseSchemas = {
  directions: directionsSchema,
  script: scriptSchema,
  revise: revisionSchema,
  diagnose: diagnosisSchema,
};
export type AIAction = keyof typeof responseSchemas;
export type AIResults = {
  [K in AIAction]: z.infer<(typeof responseSchemas)[K]>;
};
export type CreativeIntent = z.infer<typeof intentSchema>;
export type ConflictDirection = z.infer<typeof directionSchema>;
export type SceneBlock = z.infer<typeof blockSchema>;
export type ScriptBlock = SceneBlock;
export type BlockType = SceneBlock["type"];
export const doctorTechniqueSchema = z.enum([
  "show_dont_tell",
  "inject_subtext",
  "tighten_pacing",
  "custom",
]);
export type DoctorTechnique = z.infer<typeof doctorTechniqueSchema>;

export const tensionBeatAnalysisSchema = z.object({
  blockId: z.string(),
  score: z.number().min(1).max(10),
  isFlatBeat: z.boolean(),
  doctorTip: z.string().optional(),
});
export type TensionBeatAnalysis = z.infer<typeof tensionBeatAnalysisSchema>;

export interface RevisionProposal {
  id: string;
  targetBlockIds: string[];
  userInstruction: string;
  diagnosticReason: string;
  originalBlocks: SceneBlock[];
  proposedBlocks: SceneBlock[];
  status: "pending" | "accepted" | "rejected";
  createdAt: number;
  technique?: DoctorTechnique;
}
export type Mode = "demo" | "live";
