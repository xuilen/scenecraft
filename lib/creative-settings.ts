export const MIN_DURATION_SECONDS = 15;
export const MAX_DURATION_SECONDS = 600;

// Keep existing `2min` drafts and cached examples readable.
export function durationToSeconds(value: string) {
  const match = value.match(/^(\d+(?:\.\d+)?)(min|s)$/);
  return match ? Number(match[1]) * (match[2] === "min" ? 60 : 1) : NaN;
}

export function durationFromSeconds(seconds: number) {
  return seconds % 60 === 0 ? `${seconds / 60}min` : `${seconds}s`;
}

export function durationInputValue(value: string) {
  if (value.endsWith("s")) return value.slice(0, -1);
  const seconds = durationToSeconds(value);
  return Number.isFinite(seconds) ? String(seconds) : "";
}

export function formatDuration(value: string) {
  const seconds = durationToSeconds(value);
  if (!Number.isFinite(seconds)) return "未设置";
  if (seconds < 60) return `${seconds} 秒`;
  const minutes = Math.floor(seconds / 60);
  return seconds % 60 ? `${minutes} 分 ${seconds % 60} 秒` : `${minutes} 分钟`;
}

export function scriptPlan(duration: string) {
  const seconds = durationToSeconds(duration);
  if (seconds <= 30) return { min: 4, max: 10, target: 7, maxTokens: 2048 };
  if (seconds <= 60) return { min: 6, max: 16, target: 12, maxTokens: 3072 };
  if (seconds <= 180)
    return {
      min: 12,
      max: 22,
      target: seconds <= 120 ? 16 : 20,
      maxTokens: 4096,
    };
  if (seconds <= 300) return { min: 18, max: 40, target: 30, maxTokens: 6144 };
  return { min: 24, max: 60, target: 48, maxTokens: 8192 };
}
