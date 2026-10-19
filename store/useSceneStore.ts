"use client";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { z } from "zod";
import type {
  CreativeIntent,
  ConflictDirection,
  Mode,
  RevisionProposal,
  SceneBlock,
} from "@/types/scene";
import {
  intentSchema,
  directionSchema,
  blockSchema,
  blocksSchema,
} from "@/types/scene";
import { presets } from "@/lib/golden-presets";
import { applyProposal } from "@/lib/scene";

const persistedSchema = z.object({
  title: z.string().max(80),
  // Drafts may contain temporarily blank fields while the author edits them.
  // Validate required input at generation time, never discard the manuscript on reload.
  intent: intentSchema.extend({
    durationTarget: z.string().max(20),
    premise: z.string().max(500),
    tone: z.string().max(500),
    location: z.string().max(500),
    characters: z
      .array(
        z.object({
          name: z.string().max(40),
          surfaceGoal: z.string().max(500),
          hiddenMotive: z.string().max(500),
        }),
      )
      .min(1),
    selectedDirection: directionSchema
      .extend({
        title: z.string().max(500),
        protagonistGoal: z.string().max(500),
        antagonistObstacle: z.string().max(500),
        keyActionTrigger: z.string().max(500),
        endingTurn: z.string().max(500),
      })
      .optional(),
  }),
  blocks: z.array(blockSchema).max(100),
  directions: z.array(directionSchema).max(3),
  stage: z.enum(["idea", "directions", "script"]),
  mode: z.enum(["demo", "live"]),
  presetId: z.enum(["voice", "key", "custom"]),
  undoStack: z.array(z.array(blockSchema)).max(30),
  redoStack: z.array(z.array(blockSchema)).max(30),
  proposals: z
    .array(
      z.object({
        id: z.string(),
        targetBlockIds: z.array(z.string()),
        userInstruction: z.string(),
        diagnosticReason: z.string(),
        originalBlocks: z.array(blockSchema),
        proposedBlocks: z.array(blockSchema),
        status: z.enum(["pending", "accepted", "rejected"]),
        createdAt: z.number(),
      }),
    )
    .max(20),
});
const warnStorage = () => {
  if (typeof window !== "undefined")
    window.dispatchEvent(new Event("scenecraft-storage-error"));
};
const storage = createJSONStorage(() => ({
  getItem: (name: string) => {
    try {
      return typeof window === "undefined"
        ? null
        : window.localStorage.getItem(name);
    } catch {
      warnStorage();
      return null;
    }
  },
  setItem: (name: string, value: string) => {
    try {
      if (typeof window !== "undefined")
        window.localStorage.setItem(name, value);
    } catch {
      warnStorage();
    }
  },
  removeItem: (name: string) => {
    try {
      if (typeof window !== "undefined") window.localStorage.removeItem(name);
    } catch {
      warnStorage();
    }
  },
}));

interface State {
  title: string;
  intent: CreativeIntent;
  blocks: SceneBlock[];
  directions: ConflictDirection[];
  stage: "idea" | "directions" | "script";
  mode: Mode;
  presetId: string;
  undoStack: SceneBlock[][];
  redoStack: SceneBlock[][];
  proposals: RevisionProposal[];
  setIntent: (intent: CreativeIntent) => void;
  setTitle: (title: string) => void;
  setMode: (mode: Mode) => void;
  newStory: () => void;
  setStage: (stage: State["stage"]) => void;
  reset: (id?: string) => void;
  setDirections: (directions: ConflictDirection[]) => void;
  choose: (d: ConflictDirection) => void;
  setScript: (title: string, blocks: SceneBlock[]) => void;
  commit: (blocks: SceneBlock[]) => void;
  accept: (p: RevisionProposal) => void;
  reject: (p: RevisionProposal) => void;
  removeProposal: (id: string) => void;
  clearProposals: () => void;
  restoreProposals: (records: RevisionProposal[]) => void;
  undo: () => void;
  redo: () => void;
}
export const useSceneStore = create<State>()(
  persist(
    (set, get) => ({
      title: "未命名作品",
      intent: structuredClone(presets[0].intent),
      blocks: [],
      directions: [],
      stage: "idea",
      mode: "demo",
      presetId: "voice",
      undoStack: [],
      redoStack: [],
      proposals: [],
      setIntent: (intent) => set({ intent }),
      setTitle: (title) => set({ title }),
      setMode: (mode) => set({ mode }),
      newStory: () =>
        set({
          title: "未命名作品",
          intent: {
            premise: "",
            durationTarget: "2min",
            tone: "克制温暖",
            location: "",
            characters: [
              { name: "人物 A", surfaceGoal: "", hiddenMotive: "" },
              { name: "人物 B", surfaceGoal: "", hiddenMotive: "" },
            ],
          },
          blocks: [],
          directions: [],
          stage: "idea",
          mode: "live",
          presetId: "custom",
          undoStack: [],
          redoStack: [],
          proposals: [],
        }),
      setStage: (stage) => {
        if (stage === "directions" && !get().directions.length) return;
        if (stage === "script" && !get().blocks.length) return;
        set({ stage });
      },
      reset: (id = "voice") => {
        const p = presets.find((p) => p.id === id);
        if (!p) {
          get().newStory();
          return;
        }
        set({
          title: p.title,
          intent: structuredClone(p.intent),
          blocks: [],
          directions: [],
          stage: "idea",
          mode: "demo",
          presetId: id,
          undoStack: [],
          redoStack: [],
          proposals: [],
        });
      },
      setDirections: (directions) =>
        set((s) => ({
          directions,
          intent: { ...s.intent, selectedDirection: undefined },
          stage: "directions",
        })),
      choose: (d) => set({ intent: { ...get().intent, selectedDirection: d } }),
      setScript: (title, blocks) =>
        set((s) => ({
          title,
          blocks,
          stage: "script",
          undoStack: s.blocks.length
            ? [...s.undoStack, s.blocks].slice(-30)
            : [],
          redoStack: [],
          proposals: s.blocks.length ? s.proposals : [],
        })),
      commit: (blocks) => {
        if (!blocksSchema.safeParse(blocks).success)
          throw new Error("稿件需要 1–100 个有效且 ID 唯一的段落");
        set((s) => ({
          blocks,
          undoStack: [...s.undoStack, s.blocks].slice(-30),
          redoStack: [],
        }));
      },
      accept: (p) => {
        const blocks = applyProposal(get().blocks, p);
        get().commit(blocks);
        set((s) => ({
          proposals: [
            ...s.proposals,
            { ...p, status: "accepted" as const },
          ].slice(-20),
        }));
      },
      reject: (p) =>
        set((s) => ({
          proposals: [
            ...s.proposals,
            { ...p, status: "rejected" as const },
          ].slice(-20),
        })),
      removeProposal: (id) =>
        set((s) => ({ proposals: s.proposals.filter((p) => p.id !== id) })),
      clearProposals: () => set({ proposals: [] }),
      restoreProposals: (records) =>
        set((s) => {
          const existing = new Set(s.proposals.map((p) => p.id));
          return {
            proposals: [
              ...s.proposals,
              ...records.filter((p) => !existing.has(p.id)),
            ]
              .sort((a, b) => a.createdAt - b.createdAt)
              .slice(-20),
          };
        }),
      undo: () =>
        set((s) =>
          s.undoStack.length
            ? {
                blocks: s.undoStack.at(-1)!,
                undoStack: s.undoStack.slice(0, -1),
                redoStack: [...s.redoStack, s.blocks],
              }
            : {},
        ),
      redo: () =>
        set((s) =>
          s.redoStack.length
            ? {
                blocks: s.redoStack.at(-1)!,
                redoStack: s.redoStack.slice(0, -1),
                undoStack: [...s.undoStack, s.blocks],
              }
            : {},
        ),
    }),
    {
      name: "scenecraft-v1",
      version: 1,
      storage,
      merge: (persisted, current) => {
        const parsed = persistedSchema.safeParse(persisted);
        return parsed.success ? { ...current, ...parsed.data } : current;
      },
    },
  ),
);
