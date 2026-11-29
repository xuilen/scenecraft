import type { SceneBlock } from "@/types/scene";

export interface FountainMetadata {
  title?: string;
  author?: string;
  date?: string;
  notes?: string;
}

/**
 * 将结构化剧本块序列化为符合国际编剧规范的 Fountain 纯文本
 */
export function serializeToFountain(
  blocks: SceneBlock[],
  metadata: FountainMetadata = {}
): string {
  const lines: string[] = [];

  // 1. Title Page Metadata
  const title = metadata.title || "未命名短剧单场戏";
  lines.push(`Title: ${title}`);
  if (metadata.author) {
    lines.push(`Credit: ${metadata.author}`);
  }
  lines.push(`Draft date: ${metadata.date || new Date().toISOString().split("T")[0]}`);
  lines.push(`Contact: Created via SceneCraft Studio`);
  lines.push("");
  lines.push("===");
  lines.push("");

  let lastCharacter: string | undefined;

  // 2. Elements Processing
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const content = block.content.trim();
    if (!content) continue;

    switch (block.type) {
      case "scene_heading": {
        lines.push("");
        const isStandardEnglish = /^(INT|EXT|INT\.\/EXT|I\/E)[\s.]/i.test(content);
        const headingText = isStandardEnglish || content.startsWith(".")
          ? content.toUpperCase()
          : `.${content.toUpperCase()}`;
        lines.push(headingText);
        lines.push("");
        lastCharacter = undefined;
        break;
      }

      case "action": {
        lines.push("");
        const shotPrefix = block.shotHint ? `${block.shotHint} ` : "";
        lines.push(`${shotPrefix}${content}`);
        lines.push("");
        lastCharacter = undefined;
        break;
      }

      case "parenthetical": {
        const charName = block.character?.trim();
        if (charName && charName !== lastCharacter) {
          lines.push("");
          lines.push(charName.toUpperCase());
          lastCharacter = charName;
        }
        const cleanContent = content.replace(/[（）()]/g, "").trim();
        lines.push(`(${cleanContent})`);
        break;
      }

      case "dialogue": {
        const charName = block.character?.trim() || "角色";
        if (charName !== lastCharacter) {
          lines.push("");
          lines.push(charName.toUpperCase());
          lastCharacter = charName;
        }
        lines.push(content);
        break;
      }
    }
  }

  // 压缩多余连续空行
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}
