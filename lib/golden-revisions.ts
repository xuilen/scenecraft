import { presets } from "./golden-presets";
import { rewriteOptions } from "./rewrite-options";
import type { SceneBlock } from "@/types/scene";

type Rewrite = { diagnosticReason: string; proposedBlocks: SceneBlock[] };
const action = (id: string, content: string): SceneBlock => ({
  id,
  type: "action",
  content,
});
const dialogue = (
  id: string,
  character: string,
  content: string,
): SceneBlock => ({ id, type: "dialogue", character, content });
const variants: Record<string, Record<string, Rewrite>> = {
  v08: {
    conflict: {
      diagnosticReason:
        "把劝说变成拔线与护线的交锋，双方的反制动作让冲突落地。",
      proposedBlocks: [
        action(
          "v08-c1",
          "林晓按住插排开关。父亲先一步把旧手机抱进怀里，用脚将插排勾回椅子底下。",
        ),
        dialogue("v08-c2", "林晓", "一晚上了。你也该歇歇。"),
      ],
    },
    background: {
      diagnosticReason:
        "删掉“三年”的前史解释，用新旧手机的交接留下关系的空白。",
      proposedBlocks: [
        action("v08-b1", "林晓把新手机放到旧手机旁边，解开新机上的封条。"),
        dialogue("v08-b2", "林晓", "旧的我带走，好不好？"),
      ],
    },
    turn: {
      diagnosticReason:
        "先给出顺从，再让手指停留的反常细节为后续语音播放蓄力。",
      proposedBlocks: [
        dialogue("v08-t1", "林晓", "行，先不换。"),
        action(
          "v08-t2",
          "她放下纸袋，手却没有松开充电线，视线停在屏幕上的红色感叹号。",
        ),
      ],
    },
  },
  v14: {
    conflict: {
      diagnosticReason:
        "让追问被父亲的日常动作挡回来，保留父女互相靠近又回避的阻力。",
      proposedBlocks: [
        action(
          "v14-c1",
          "林晓刚要开口，父亲便伸手将纸袋推回她膝前，自己去捡那只茶杯。",
        ),
        dialogue("v14-c2", "林建国", "新的你留着。我这台，还能用。"),
      ],
    },
    background: {
      diagnosticReason:
        "删去人物对思念和恐惧的自我说明，用预留饭量暗示父亲一直在等。",
      proposedBlocks: [
        dialogue("v14-b1", "林建国", "米在柜子里。你走的时候，别都带上。"),
        action("v14-b2", "他把手机压在茶杯旁，空出茶几另一边的位置。"),
      ],
    },
    turn: {
      diagnosticReason:
        "父亲看似同意换机，却先保护聊天记录，让顺从中保留一个小小的秘密。",
      proposedBlocks: [
        dialogue("v14-t1", "林建国", "换吧。"),
        action(
          "v14-t2",
          "他说得很轻，拇指却先按灭了屏幕，把手机向自己掌心转了半圈。",
        ),
      ],
    },
  },
  k08: {
    conflict: {
      diagnosticReason:
        "让“留下”的愿望变成阻拦与绕开的动作，同时保持两人不明说的关系。",
      proposedBlocks: [
        action(
          "k08-c1",
          "周舟把新拖鞋摆在门槛正中。陈雨往左挪，他便低头把另一只也摆过去。",
        ),
        dialogue("k08-c2", "周舟", "外头雨还大。"),
      ],
    },
    background: {
      diagnosticReason:
        "去掉同住三年的背景和孤独的说明，用磨旧的鞋印留下共同生活的痕迹。",
      proposedBlocks: [
        action(
          "k08-b1",
          "周舟把陈雨那双旧拖鞋从鞋柜底层抽出来，鞋底磨出与她脚跟一样的斜角。",
        ),
        dialogue("k08-b2", "周舟", "这双也带走？"),
      ],
    },
    turn: {
      diagnosticReason:
        "先允许离开，再用藏起钥匙的动作暴露挽留，为后面的没有叫车形成呼应。",
      proposedBlocks: [
        dialogue("k08-t1", "周舟", "行，你去吧。"),
        action(
          "k08-t2",
          "他伸手替她扶稳纸箱，另一只手却把鞋柜边的钥匙轻轻拨进了拖鞋。",
        ),
      ],
    },
  },
  k12: {
    conflict: {
      diagnosticReason: "不承认想留下，让“等谁开口”成为一次可见的交锋。",
      proposedBlocks: [
        dialogue("k12-c1", "陈雨", "你每次都只会说等一下。"),
        action(
          "k12-c2",
          "她把钥匙推到周舟面前。周舟没接，反而将纸箱向门内挪了两寸。",
        ),
      ],
    },
    background: {
      diagnosticReason:
        "用空白的叫车页面替代自白，让观众自己发现她也在拖延告别。",
      proposedBlocks: [
        action(
          "k12-b1",
          "手机屏幕亮起，叫车页面上的目的地还是空白。陈雨用拇指盖住它。",
        ),
        dialogue("k12-b2", "陈雨", "你买的哪种面？"),
      ],
    },
    turn: {
      diagnosticReason:
        "表面上催促结束交接，身体却先靠近屋里，为最后换鞋留出反差。",
      proposedBlocks: [
        dialogue("k12-t1", "陈雨", "那就快点吧。"),
        action(
          "k12-t2",
          "她说完却把门外的湿伞拖回玄关，伞尖的水滴落在自己鞋边。",
        ),
      ],
    },
  },
};

/** Exact preset fragments only: no heuristic or generated result is presented as cache. */
export function cachedRewrite(
  presetId: string,
  original: SceneBlock[],
  instruction: string,
): Rewrite | undefined {
  const preset = presets.find((p) => p.id === presetId);
  const style = rewriteOptions.find(
    (option) => option.instruction === instruction,
  );
  if (!preset || !style) return;
  const compare = (a: SceneBlock, b: SceneBlock) =>
    a.id === b.id &&
    a.type === b.type &&
    a.character === b.character &&
    a.content === b.content &&
    a.diagnosticNote === b.diagnosticNote;
  if (original.some((b) => !preset.blocks.some((source) => compare(b, source))))
    return;
  const changes = original.map((b) =>
    style.id === "subtext"
      ? preset.revisions[b.id]
      : variants[b.id]?.[style.id],
  );
  if (!changes.some(Boolean)) return;
  return {
    diagnosticReason: changes
      .filter((c): c is Rewrite => !!c)
      .map((c) => c.diagnosticReason)
      .join(" "),
    proposedBlocks: original.flatMap(
      (b, i) => changes[i]?.proposedBlocks ?? [b],
    ),
  };
}
