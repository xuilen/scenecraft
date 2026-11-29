import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "一幕成戏 · SceneCraft — AI 单场戏共创与工业精修工作台",
  description:
    "从一句灵感，到一场有分量的戏。支持原子级局部锁段改写、戏剧张力雷达诊断、卡片/工业双视图切换与 Fountain 工业标准导出的 AI 短剧创作工作台。",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
