import { z } from "zod";

export const providerSchema = z.enum([
  "openai",
  "deepseek",
  "kimi",
  "claude",
  "glm",
  "custom",
]);
export type ProviderId = z.infer<typeof providerSchema>;
export type ModelProtocol = "openai" | "anthropic";
export const pageConnectionSchema = z.object({
  apiKey: z.string().trim().min(1).max(4096),
  baseURL: z.string().trim().min(1).max(500),
  protocol: z.enum(["openai", "anthropic"]),
  jsonMode: z.boolean(),
  disableThinking: z.boolean(),
});
export type PageConnection = z.infer<typeof pageConnectionSchema>;
export const modelSelectionSchema = z.object({
  provider: providerSchema.optional(),
  model: z.string().trim().min(1).max(160).optional(),
  pageConnection: pageConnectionSchema.optional(),
});
export interface ModelProfile {
  id: ProviderId;
  label: string;
  protocol: ModelProtocol;
  model: string;
  baseURL: string;
  configured: boolean;
  jsonMode: boolean;
  timeoutMs: number;
}
export interface ModelMeta {
  provider: ProviderId;
  providerLabel: string;
  model: string;
  requestedModel: string;
  protocol: ModelProtocol;
  requestId?: string;
  inputTokens?: number;
  outputTokens?: number;
  attempts?: number;
  repairReason?: string;
}
