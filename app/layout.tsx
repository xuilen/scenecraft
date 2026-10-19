import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "一幕成戏 · SceneCraft",
  description: "从一句灵感，到一场有分量的戏。可控的 AI 单场戏共创工作台。",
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
