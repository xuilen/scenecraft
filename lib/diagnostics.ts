import type { SceneBlock, TensionBeatAnalysis } from "@/types/scene";

// 高烈度冲突动词词典 (物理动作与肢体对抗)
const HIGH_TENSION_ACTION_TERMS = [
  "夺过", "抢", "摔", "砸", "推开", "撞", "撕", "扇", "冲", "拔", "抓紧", "甩",
  "死死盯着", "逼近", "颤抖", "按住", "猛然", "怒视", "僵住"
];

// 高冲突台词标记词 (情感对抗、质问、反转)
const HIGH_TENSION_DIALOGUE_TERMS = [
  "凭什么", "骗我", "骗自己", "到底还要", "绝不", "滚", "闭嘴", "去死", "死了",
  "你敢", "为什么不", "说实话", "不是我", "真相", "够了", "算了吧"
];

// 低冲突平淡词汇 (寒暄、客套、流水账)
const FLAT_BEAT_TERMS = [
  "你回来了", "看电视", "喝水", "坐在沙发上", "发呆", "天气", "吃了没", "今天降温", "好的"
];

/**
 * 戏剧张力与平淡段落体检分析器
 */
export function analyzeSceneTension(blocks: SceneBlock[]): TensionBeatAnalysis[] {
  if (!blocks || blocks.length === 0) return [];

  return blocks.map((block) => {
    let score = 5; // 基础中立分
    let isFlatBeat = false;
    let doctorTip: string | undefined;

    const content = block.content.trim();

    switch (block.type) {
      case "scene_heading":
        score = 4;
        break;

      case "action": {
        // 检查镜头景别提示
        if (block.shotHint?.includes("特写") || block.shotHint?.includes("大特写")) {
          score += 1;
        }

        const hasHighTensionAction = HIGH_TENSION_ACTION_TERMS.some((term) =>
          content.includes(term)
        );
        const hasExclamation = content.includes("！") || content.includes("!");

        if (hasHighTensionAction) {
          score += 3;
          if (hasExclamation) score += 1;
        } else if (FLAT_BEAT_TERMS.some((term) => content.includes(term))) {
          score -= 2;
        }
        break;
      }

      case "dialogue": {
        const hasHighTensionWords = HIGH_TENSION_DIALOGUE_TERMS.some((term) =>
          content.includes(term)
        );
        const hasQuestionAndExclamation =
          (content.includes("？") || content.includes("?")) &&
          (content.includes("！") || content.includes("!"));
        const hasExclamation = content.includes("！") || content.includes("!");

        if (hasHighTensionWords) {
          score += 3;
          if (hasQuestionAndExclamation) score += 2;
          else if (hasExclamation) score += 1;
        } else if (FLAT_BEAT_TERMS.some((term) => content.includes(term))) {
          score -= 3;
        }
        break;
      }

      case "parenthetical":
        if (content.includes("哽咽") || content.includes("冷笑") || content.includes("怒")) {
          score = 6;
        } else {
          score = 4;
        }
        break;
    }

    // 边界限制
    score = Math.max(1, Math.min(10, score));

    // 平淡段落判定与剧本医生处方
    if (score <= 3 && block.type !== "scene_heading") {
      isFlatBeat = true;
      if (block.type === "dialogue") {
        doctorTip = "对白偏平淡客套，建议使用【注入潜台词】增加言不由衷的张力，或直接删减。";
      } else if (block.type === "action") {
        doctorTip = "动作缺乏戏剧支点，建议使用【去说教·动作外化】增加人物与环境/道具的肢体交锋。";
      }
    } else if (score >= 8) {
      doctorTip = "戏剧高潮或剧烈对抗点，注意观察人物是否有不可逆的情绪或行动转变。";
    }

    return {
      blockId: block.id,
      score,
      isFlatBeat,
      doctorTip,
    };
  });
}
