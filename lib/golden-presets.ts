import type {
  CreativeIntent,
  ConflictDirection,
  SceneBlock,
} from "@/types/scene";
import { sameData } from "./scene";

const block = (
  id: string,
  type: SceneBlock["type"],
  content: string,
  character?: string,
): SceneBlock => ({ id, type, content, ...(character ? { character } : {}) });
export interface Preset {
  id: string;
  title: string;
  subtitle: string;
  intent: CreativeIntent;
  directions: ConflictDirection[];
  blocks: SceneBlock[];
  notes: { blockId: string; reason: string }[];
  revisions: Record<
    string,
    { diagnosticReason: string; proposedBlocks: SceneBlock[] }
  >;
}
export const presets: Preset[] = [
  {
    id: "voice",
    title: "未发送的语音",
    subtitle: "一部旧手机，两个不肯说想念的人。",
    intent: {
      premise:
        "女儿发现，独居的父亲每天深夜都在给已经去世三年的母亲微信号发语音。",
      durationTarget: "2min",
      tone: "克制温暖",
      location: "深夜父亲家的旧客厅",
      characters: [
        {
          name: "林晓",
          surfaceGoal: "收走父亲的旧手机",
          hiddenMotive: "害怕父亲一直困在过去",
        },
        {
          name: "林建国",
          surfaceGoal: "保住手机，把今晚的语音发完",
          hiddenMotive: "替女儿留住一个可以回家的地方",
        },
      ],
    },
    directions: [
      {
        id: "voice-1",
        title: "把今天留给她",
        protagonistGoal: "林晓要收走旧手机，换成新机",
        antagonistObstacle: "父亲用身体挡住插座，不肯拔掉充电线",
        keyActionTrigger: "女儿碰到语音键，一条没发完的消息播放出来",
        endingTurn: "她听见父亲说的全是自己的近况，最后主动接过手机补上一句",
      },
      {
        id: "voice-2",
        title: "不能删除的三秒钟",
        protagonistGoal: "女儿想清理手机，腾出存储空间",
        antagonistObstacle: "父亲把手机锁屏，拒绝告诉她密码",
        keyActionTrigger: "两人争抢时，一条母亲的旧语音开始播放",
        endingTurn: "女儿第一次听完整条语音，放下了删除的手指",
      },
      {
        id: "voice-3",
        title: "替你报个平安",
        protagonistGoal: "女儿想逼父亲承认自己需要陪伴",
        antagonistObstacle: "父亲只肯谈她的生活，不肯谈自己的",
        keyActionTrigger: "女儿假装离开，却看见父亲删掉说到一半的语音",
        endingTurn: "她发现父亲不愿让自己担心，于是留下来一起录明天的消息",
      },
    ],
    blocks: [
      block("v01", "scene_heading", "内景 · 旧客厅 · 深夜"),
      block(
        "v02",
        "action",
        "挂钟走过十一点。茶几上的旧手机亮着，充电线被透明胶缠了两圈。林建国按住屏幕，凑近话筒。",
      ),
      block(
        "v03",
        "dialogue",
        "晓晓今天回来。带了一袋橘子，挑的倒是比你甜。",
        "林建国",
      ),
      block(
        "v04",
        "action",
        "门口响起钥匙声。林晓拎着新手机的纸袋，停在茶几边。父亲松开手，屏幕上冒出一个红色感叹号。",
      ),
      block("v05", "dialogue", "这台又充不上了？我给你买了新的。", "林晓"),
      block(
        "v06",
        "action",
        "她伸手去拔充电线。父亲的拖鞋挪了半寸，压住插排。",
      ),
      block("v07", "dialogue", "电还没满。", "林建国"),
      block(
        "v08",
        "dialogue",
        "妈已经走了三年了，你不能每天这样想她。",
        "林晓",
      ),
      block(
        "v09",
        "action",
        "父亲把手机翻扣在掌心。新手机的纸袋被林晓推到他面前，碰倒了一只空茶杯。",
      ),
      block("v10", "dialogue", "杯子放着。", "林建国"),
      block(
        "v11",
        "action",
        "她扶起茶杯，拿手机垫在湿掉的桌布上。指尖误触屏幕，刚才的语音重新响起。",
      ),
      block(
        "v12",
        "dialogue",
        "她瘦了点。说工作挺好。我没问，你也别问。",
        "林建国",
      ),
      block("v13", "action", "林晓的手停在纸袋提绳上。客厅只剩挂钟的声音。"),
      block(
        "v14",
        "dialogue",
        "我就是太想你妈了，也怕你以后不回来了。",
        "林建国",
      ),
      block(
        "v15",
        "action",
        "林晓蹲下，把插排从父亲脚下挪出来。她用指甲抵着断裂的接口，充电图标终于亮起。",
      ),
      block("v16", "dialogue", "按着。我说两句。", "林晓"),
      block(
        "v17",
        "action",
        "父亲将屏幕转向她。她按下语音键，看了一眼那只空茶杯。",
      ),
      block(
        "v18",
        "dialogue",
        "妈，橘子是楼下买的。明天……我和爸再去挑一袋。",
        "林晓",
      ),
    ],
    notes: [
      {
        blockId: "v08",
        reason: "这句直接交代前史并劝父亲放下，可以用收手机的动作让冲突发生。",
      },
      {
        blockId: "v14",
        reason: "人物直接解释了思念与恐惧，用保护旧物的动作留出潜台词。",
      },
    ],
    revisions: {
      v08: {
        diagnosticReason:
          "把“放下过去”的劝说变成收起旧物的行动，让父亲的抵抗有具体对象。",
        proposedBlocks: [
          block(
            "vr081",
            "action",
            "林晓打开新手机盒，把空盒推到父亲手边，伸出手掌。",
          ),
          block("vr082", "dialogue", "卡换过去。这台……我帮你收着。", "林晓"),
        ],
      },
      v14: {
        diagnosticReason:
          "收回情绪解释，用舍不得倒掉的茶和一句日常问话表达等待。",
        proposedBlocks: [
          block(
            "vr141",
            "action",
            "父亲用袖口擦干杯底，把那只杯子重新放回茶几另一边。",
          ),
          block("vr142", "dialogue", "明早的粥，多放一把米？", "林建国"),
        ],
      },
    },
  },
  {
    id: "key",
    title: "最后一把钥匙",
    subtitle: "退租前五分钟，一次没有说出口的挽留。",
    intent: {
      premise:
        "即将搬走的合租室友来还钥匙，却发现对方已经在门口放好了两双新拖鞋。",
      durationTarget: "2min",
      tone: "轻微酸涩",
      location: "雨夜的出租屋玄关",
      characters: [
        {
          name: "陈雨",
          surfaceGoal: "还钥匙并拿走最后的纸箱",
          hiddenMotive: "希望对方开口挽留",
        },
        {
          name: "周舟",
          surfaceGoal: "让陈雨再留下吃一顿饭",
          hiddenMotive: "不敢承认自己害怕一个人住",
        },
      ],
    },
    directions: [
      {
        id: "key-1",
        title: "再等水开",
        protagonistGoal: "陈雨要放下钥匙离开",
        antagonistObstacle: "周舟一直用小事拖延交接",
        keyActionTrigger: "钥匙落在两双新拖鞋之间",
        endingTurn: "陈雨把钥匙留在门外，自己却换上拖鞋走进来",
      },
      {
        id: "key-2",
        title: "打不开的纸箱",
        protagonistGoal: "陈雨要拿走最后一个箱子",
        antagonistObstacle: "周舟声称箱子还没封好",
        keyActionTrigger: "胶带断开，露出两人写过的便签",
        endingTurn: "陈雨只拿走一张便签，把箱子留到明天",
      },
      {
        id: "key-3",
        title: "备用钥匙",
        protagonistGoal: "陈雨想彻底结清所有东西",
        antagonistObstacle: "周舟坚持她少还了一把钥匙",
        keyActionTrigger: "周舟口袋里的备用钥匙掉了出来",
        endingTurn: "谎话被拆穿，两个人终于坐下谈告别",
      },
    ],
    blocks: [
      block("k01", "scene_heading", "内景 · 出租屋玄关 · 雨夜"),
      block(
        "k02",
        "action",
        "陈雨把湿伞斜靠在门边。纸箱搁在脚背上，她从钥匙圈上拆下一枚黄铜钥匙。",
      ),
      block("k03", "dialogue", "箱子拿走就齐了。", "陈雨"),
      block(
        "k04",
        "action",
        "周舟从厨房探出半个身子，手里攥着两双还连着吊牌的拖鞋。",
      ),
      block("k05", "dialogue", "先换鞋。地刚拖。", "周舟"),
      block(
        "k06",
        "action",
        "陈雨看了看干燥的地砖，把钥匙放在鞋柜边沿。周舟伸手去接，慢了一拍。",
      ),
      block("k07", "dialogue", "车在楼下等。", "陈雨"),
      block("k08", "dialogue", "我们住了三年，你走了我会很孤独。", "周舟"),
      block(
        "k09",
        "action",
        "钥匙滑进拖鞋里。陈雨俯身去捡，周舟把两双鞋摆得并排齐整。",
      ),
      block("k10", "dialogue", "水快开了。", "周舟"),
      block(
        "k11",
        "action",
        "厨房没有水声。陈雨望向厨房，又低头看了眼手机上尚未叫车的页面。",
      ),
      block("k12", "dialogue", "我其实也不想走，就是想听你留我。", "陈雨"),
      block("k13", "action", "周舟剪断鞋上的吊牌，剪刀在纸箱上方停了停。"),
      block("k14", "dialogue", "面下多了。", "周舟"),
      block(
        "k15",
        "action",
        "陈雨把手机扣在纸箱上。她脱下湿鞋，踩进其中一双拖鞋。",
      ),
      block("k16", "dialogue", "我那碗不放葱。", "陈雨"),
      block(
        "k17",
        "action",
        "周舟转身去厨房。陈雨把钥匙从拖鞋里捡出来，轻轻搁回门边。门没有关。",
      ),
    ],
    notes: [
      {
        blockId: "k08",
        reason: "台词把关系历史与孤独直接说出，削弱了拖延交接的潜台词。",
      },
      {
        blockId: "k12",
        reason: "直接点明挽留意图，使前面的“车在等”失去张力。",
      },
    ],
    revisions: {
      k08: {
        diagnosticReason:
          "用一双留好的鞋表现不愿告别，保留双方都不说破的克制。",
        proposedBlocks: [
          block(
            "kr081",
            "action",
            "周舟撕了两次也没撕下吊牌，把陈雨那双转向门内。",
          ),
          block("kr082", "dialogue", "你的码。换了三家才找到。", "周舟"),
        ],
      },
      k12: {
        diagnosticReason:
          "让没有叫出的车暴露真实意图，用一句询问给对方挽留的机会。",
        proposedBlocks: [
          block("kr121", "action", "陈雨按灭叫车页面，把纸箱往鞋柜旁推了推。"),
          block("kr122", "dialogue", "……烧的热水，还是煮面？", "陈雨"),
        ],
      },
    },
  },
];
export const getPreset = (id: string) => presets.find((p) => p.id === id);
export function exactPreset(intent: CreativeIntent) {
  return presets.find((p) =>
    sameData(
      { ...intent, selectedDirection: undefined },
      { ...p.intent, selectedDirection: undefined },
    ),
  );
}
