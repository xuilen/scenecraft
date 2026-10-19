import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { liveCases } from "./live-cases";

async function main() {
  const startedAt = new Date().toISOString();
  const results: Record<string, unknown>[] = [];
  // Sequential, fixed-size suite: three cases, four actions each, no outer retries.
  for (const sample of liveCases) {
    console.log(`\nCase: ${sample.id} · ${sample.label}`);
    let output = "";
    const exitCode = await new Promise<number>((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [
          join(process.cwd(), "node_modules/tsx/dist/cli.mjs"),
          "scripts/verify-live.ts",
          ...process.argv.slice(2),
          "--case",
          sample.id,
        ],
        { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] },
      );
      child.stdout.on("data", (chunk) => {
        output += chunk;
        process.stdout.write(chunk);
      });
      child.stderr.on("data", (chunk) => process.stderr.write(chunk));
      child.on("error", reject);
      child.on("close", (code) => resolve(code ?? 1));
    });
    const reportPath = output.match(/^Report: (.+)$/m)?.[1].trim();
    if (!reportPath) throw new Error(`${sample.id} 未生成报告；停止后续调用。`);
    const report = JSON.parse(readFileSync(reportPath, "utf8"));
    results.push({ caseId: sample.id, reportPath, ...report });
    if (exitCode !== 0) {
      process.exitCode = 1;
      // Shared auth/quota/network problems should not trigger more paid attempts.
      console.error("用例失败，停止本轮；已经完成的步骤保留在报告中。");
      break;
    }
  }
  const steps = results.flatMap(
    (r) =>
      r.steps as {
        elapsed: number;
        meta: { inputTokens?: number; outputTokens?: number };
      }[],
  );
  const summary = {
    status:
      results.length === liveCases.length &&
      results.every((r) => r.status === "passed")
        ? "passed"
        : "failed",
    scope:
      "HTTP integration and invariant checks only; semantic quality requires review",
    startedAt,
    finishedAt: new Date().toISOString(),
    casesPlanned: liveCases.length,
    casesCompleted: results.length,
    actionsCompleted: steps.length,
    inputTokens: steps.reduce((n, s) => n + (s.meta.inputTokens ?? 0), 0),
    outputTokens: steps.reduce((n, s) => n + (s.meta.outputTokens ?? 0), 0),
    usageComplete:
      results.every((r) => r.status === "passed") &&
      steps.every(
        (s) =>
          s.meta.inputTokens !== undefined && s.meta.outputTokens !== undefined,
      ),
    elapsedMs: steps.reduce((n, s) => n + s.elapsed, 0),
    results,
  };
  const directory = join(process.cwd(), "artifacts/live-verification");
  mkdirSync(directory, { recursive: true });
  const path = join(directory, `suite-${startedAt.replace(/[:.]/g, "-")}.json`);
  writeFileSync(path, JSON.stringify(summary, null, 2), "utf8");
  console.log(`Suite report: ${path}`);
  console.log(`Suite result: ${summary.status} (${steps.length}/12 actions)`);
}
void main().catch(() => {
  console.error("评测脚本执行失败，请检查已保存的逐用例报告。");
  process.exitCode = 1;
});
