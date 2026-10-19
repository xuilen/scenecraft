import type { CreativeIntent } from "../types/scene";

export interface LiveCase {
  id: string;
  label: string;
  intent: CreativeIntent;
  directionIndex: number;
  selection: "diagnosed-or-first" | "last-two" | "middle-three";
  instruction: string;
  reviewFocus: string[];
}

// Fixed inputs make failures reviewable. Outputs are always fresh API responses.
export const liveCases: LiveCase[] = [
  {
    id: "shoes",
    label: "父女修鞋摊：道具与潜台词",
    directionIndex: 0,
    selection: "diagnosed-or-first",
    instruction:
      "保留选区发生的事件，用更含蓄的动作和短句表达人物意图，保留鞋子的归属、位置与数量，不要改变相邻剧情，不增删场景标题。",
    reviewFocus: [
      "黑色平底鞋与舞鞋是否始终区分",
      "女儿从赶车到留下的转变是否有动作支撑",
      "神态块是否混入对白",
    ],
    intent: {
      premise:
        "凌晨修鞋摊即将收摊，赶末班车的女儿来取父亲补了多年的旧鞋，却发现父亲偷偷把她磨破的舞鞋换好了鞋底。",
      durationTarget: "2min",
      tone: "克制温暖，带一点父女间的倔强",
      location: "凌晨的街角修鞋摊",
      characters: [
        {
          name: "许禾",
          surfaceGoal: "拿回黑色平底鞋，赶上末班车",
          hiddenMotive: "不愿父亲知道自己准备放弃跳舞",
        },
        {
          name: "许成",
          surfaceGoal: "让女儿试穿修好的舞鞋再离开",
          hiddenMotive: "想支持女儿，却不擅长直接表达",
        },
      ],
    },
  },
  {
    id: "handover",
    label: "职场交接：信息权力与结尾改写",
    directionIndex: 1,
    selection: "last-two",
    instruction:
      "只改选中的结尾两段。保留演示故障尚未彻底解决、两人仍在会议室的事实。用一个具体交接动作表现权力变化，避免握手、和解宣言或突然完成全部修复。",
    reviewFocus: [
      "离职者与接任者是否有不同目标",
      "第二个方向的关键行动与结尾是否落实",
      "结尾改写是否擅自解决故障或强行和解",
    ],
    intent: {
      premise:
        "离职前最后十分钟，产品负责人要交出项目演示电脑，接任者却要求她先把一个从未公开的演示故障写进交接单。故障尚未修好，两人都不想在交接单上签第一个名字。",
      durationTarget: "1min",
      tone: "冷幽默，克制的职场角力",
      location: "空荡的项目会议室",
      characters: [
        {
          name: "宋宁",
          surfaceGoal: "完成签字交接，准时离开",
          hiddenMotive: "不想替团队长期忽略的故障独自背锅",
        },
        {
          name: "方远",
          surfaceGoal: "拿到真实的故障说明再接收电脑",
          hiddenMotive: "害怕接任后第一次演示失败",
        },
      ],
    },
  },
  {
    id: "repair",
    label: "雨夜修表：悬念与中段连续改写",
    directionIndex: 2,
    selection: "middle-three",
    instruction:
      "保留选区已有信息，不提前揭晓纸条内容。把直接解释人物顾虑的句子改成围绕手表和抽屉的动作交锋，保留道具持有人及抽屉开合状态，确保后文第一句仍成立。",
    reviewFocus: [
      "第三个方向是否落实而非套用温情模板",
      "悬念是否通过可见动作推进",
      "中段修改后手表、纸条和抽屉状态是否接得上",
    ],
    intent: {
      premise:
        "暴雨停电的修表铺里，年轻顾客坚持取回一只已经停走的旧表；修表师发现表盖夹着一张未展开的纸条，却不肯当面打开。纸条只牵涉这两个人，不出现第三个人物。",
      durationTarget: "3min",
      tone: "微悬疑，安静但有压迫感，不走恐怖路线",
      location: "停电后的修表铺柜台前",
      characters: [
        {
          name: "顾辰",
          surfaceGoal: "不拆开表盖，立刻取回旧表",
          hiddenMotive: "想亲手决定是否阅读纸条",
        },
        {
          name: "陆青",
          surfaceGoal: "让顾辰在取表单上确认表盖夹有纸条",
          hiddenMotive: "不想再次替别人决定要不要知道真相",
        },
      ],
    },
  },
];

// Opt-in cases for flexible cast/duration. The standard suite stays at three cases.
export const flexibilityCases: LiveCase[] = [
  {
    id: "ensemble",
    label: "五人门厅，75 秒",
    directionIndex: 0,
    selection: "middle-three",
    instruction:
      "只改选区，让不同人物围绕钥匙的行动更清楚，不添加第六个人，不改变钥匙交接后的持有人，确保下一段仍然成立。",
    reviewFocus: [
      "五个人是否各有可辨认的行动",
      "是否仍然在同一门厅",
      "目标75秒只作为节奏指引",
    ],
    intent: {
      premise:
        "停电的合租公寓门厅里，五位室友围着唯一的备用钥匙，必须在楼下锁门前决定谁下去取回错投的包裹。每个人都想留在屋里。",
      durationTarget: "75s",
      tone: "轻喜剧，快节奏，有具体动作",
      location: "停电的合租公寓门厅",
      characters: [
        {
          name: "苏禾",
          surfaceGoal: "把钥匙交给别人",
          hiddenMotive: "手机快没电，不想离开充电宝",
        },
        {
          name: "周临",
          surfaceGoal: "确认包裹是自己的再去取",
          hiddenMotive: "不想承认偷偷买了礼物",
        },
        {
          name: "孟夏",
          surfaceGoal: "让拿着钥匙的人去",
          hiddenMotive: "拖鞋湿了，不愿换鞋",
        },
        {
          name: "陆桥",
          surfaceGoal: "把取件责任算给抽签输的人",
          hiddenMotive: "习惯用规则逃避决定",
        },
        {
          name: "程安",
          surfaceGoal: "不被塞进钥匙",
          hiddenMotive: "已经帮大家取过三次",
        },
      ],
    },
  },
  {
    id: "solo",
    label: "一人录音，20 秒",
    directionIndex: 0,
    selection: "last-two",
    instruction:
      "保留选区中的决定，用更短的动作收尾；不要增加人物、声音角色或另一处场地。",
    reviewFocus: [
      "是否支持只有一个人物",
      "是否用动作构成一个小转折",
      "短场景是否不再强塞12段",
    ],
    intent: {
      premise:
        "一个人在空录音间准备删除自己唱跑调的生日歌，手指停在删除键上，最后决定保留。画面只有他一个人，不出现其他人的声音或消息。",
      durationTarget: "20s",
      tone: "克制温暖，不用独白解释",
      location: "空录音间",
      characters: [
        {
          name: "陈默",
          surfaceGoal: "删掉走调的录音",
          hiddenMotive: "不想再因不完美而放弃表达",
        },
      ],
    },
  },
];
