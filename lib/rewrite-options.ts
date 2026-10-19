export const rewriteOptions = [
  {
    id: "subtext",
    label: "潜台词化",
    instruction: "潜台词化：删掉直白抒情，改为具体动作与道具交互",
  },
  {
    id: "conflict",
    label: "强化交锋",
    instruction: "强化交锋：增加对方的回避或反制动作",
  },
  {
    id: "background",
    label: "去背景说明",
    instruction: "去背景说明：删掉生硬前史解释，用细节留白",
  },
  {
    id: "turn",
    label: "反转蓄力",
    instruction: "反转蓄力：让表面顺从暗藏反常举动",
  },
] as const;
