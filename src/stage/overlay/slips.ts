// 另一种题签：平着的纸条（docs/data-spec.md“题签摆在哪”末尾的“另一种题签”）。约定见 ./types.ts 的 LabelKit。
// 这是单独的一小块程序：样式的登记表里写了 labels: 'slip' 的沙盘才下载（取它的那一句动态 import 在 src/stage/engines.ts）；
// 页面的程序、竖着的纸条的沙盘都不带它。它什么程序也不引（只取类型）：不碰 three，不碰地面，连 ./placeStrips.ts 也不引——
// 引了它，打包的工具会把它从页面的程序里单拆成一个文件，每一位读者一打开页面就多一次请求（tests/build/dist-size.test.ts 守着）。
//
// 里面三样：
//   一、造一条平着的纸条的元素（make）：不竖写；站的号码是名字前头的圆（一站一个，每一个是通到那一站的链接）；名字自己包一层，
//       纸和细线只垫在名字下面。是站的地名，它那一点上的圆点做一个记号（data-stop），样式表把它画成印的颜色。样子在 src/styles/stage.css。
//   二、摆法（placeSlips）。同竖着的纸条的摆法（./placeStrips.ts）是一套规矩——要紧的先摆，每条在它那一点周围有一批带号的候选位置，
//       取摆得下的里面代价最小的；号认位置，转动沙盘时能不换就不换；手还在动时一条也不重新挑——只有四处不一样：
//         先试右边，再试左边，然后上边、下边（平着的纸条站在点的旁边，不站在它头上）；离那一点近一些；
//         摆在上边、下边时左右挪的一格是 20 像素，摆在左右时上下挪的一格是纸条高的一半（纸条宽而矮）；
//         没有点的名字（strip.area）：纸条的正中摆在写的那个位置上，摆不下就绕着它一圈一圈往外找，最远 48 像素；没有引线，
//         那个位置不算一个点（别的题签可以压过去）；还摆不下就不摆，缘故记成 area，题签层什么也不画；
//         给了地面的四个角（input.ground）：纸条的四个角都要落在那一块里面、离边至少 3 像素——出去的先朝那一块的中间横着推回来，
//         推不回来再竖着推，还不行就不要这个位置。远处的题签不查这一条（它本来就站在沙盘边上、朝着外面）。
//       竖着的纸条的摆法一个字没有动：这里是另写的一份，不是在它里面加岔路。
//       还有一处：给了不许压的那几块（全程沙盘上停着的小像）、读者的手又没有在动的那一回——每一条都躲着那几块的“整个重摆”——
//       不是照先后从头挑，是从没有那几块的时候摆的那一份起找出来的（searchSlips，讲法在它头上）。没有那几块的时候不走它。
//   三、定格图那一边地面的四个角怎么算（ground）：照清单里记的镜头，和沙盘程序投一点到画面上是同一个算法。

import type { LabelKit, LabelKitMaker, ScreenPoint, StripInput, StripPlacement, StripPlacer, YieldingPlacer } from './types';

type Side = 'above' | 'right' | 'left' | 'below';
type Anchor = StripInput['anchors'][number];
type Strip = StripInput['strips'][number];

/** 同 placeStrips.ts 里的是一个意思的几个数（各自的讲法见那里）。 */
const MARGIN = 4;
const GUTTER = 4;
const DOT = 6;
const SEEN_OUTSIDE = 8;
const GAP_FULL_WIDTH = 800;
const GAPS = [1, 1.7, 2.6, 3.8];
const SLIDES_ACROSS = [0, 1, -1, 2, -2, 3, -3];
const SLIDES_ALONG = [0, 1, -1, 1.5, -1.5];
const COST_SIDE = 8;
const COST_GAP = 5;
const COST_SLIDE = 3;
const COST_PUSHED = 0.3;
const COST_LEADER = 0.05;
const RING_DIRECTIONS = 16;
const RING_STEP = 14;
const RING_COST = 60;
const RING_COST_PER_PX = 0.4;
const STAY_BONUS = 20;
const REPAIR_TRIES = 8;
const INWARD_BELOW = -0.2;
const SIDE_VEC: Record<Side, readonly [number, number]> = { above: [0, -1], right: [1, 0], left: [-1, 0], below: [0, 1] };
const SIDE_CODE: Record<Side, number> = { above: 0, right: 1, left: 2, below: 3 };
const RING_SLOT = 1000;

/** 平着的纸条不一样的几个数。 */
/** 先试哪一边。 */
export const SLIP_SIDES: readonly Side[] = ['right', 'left', 'above', 'below'];
/** 纸条离它指的那一点多远：按 800 宽的画面定，画面窄了按比例收近，最多收到一半（竖着的纸条是 26）。 */
export const SLIP_GAP = 14;
/** 摆在上边、下边时左右挪的一格（像素）。 */
export const SLIP_STEP_ACROSS = 20;
/** 没有点的名字绕着写的那个位置找，最远这么多像素。 */
export const AREA_REACH_PX = 48;
/** 纸条离地面的边至少这么远（像素）。 */
export const GROUND_INSET_PX = 3;
/** 出了地面的边的位置，最多推回来这么多像素；一步两像素。 */
const PUSH_MAX = 80;
const PUSH_STEP = 2;

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface Candidate {
  slot: number;
  cost: number;
  x: number;
  y: number;
  rect: Rect;
  /** 没有点的名字没有引线：这里放的是它正中的那一点（两头是同一点），画的时候不画。 */
  leader: [number, number, number, number];
}

interface Taken {
  id: string;
  index: number;
  cand: Candidate;
  all: Candidate[];
  area: boolean;
}

/**
 * 平着的纸条的摆法。接的东西、交回去的东西和 placeStrips 一样（见 ./types.ts）；多看两样：strips 里的 area，和 ground。
 */
export function placeSlips(input: StripInput, prev?: StripPlacement[], opts?: { moving?: boolean }): StripPlacement[] {
  // 给了不许压的那几块、读者的手又没有在动：这是每一条都躲着那几块的“整个重摆”，平着的纸条是找出来的（见 searchSlips）。
  // 这时候交来的 prev 是没有那几块的时候摆的那一份（让开小像的那一个交的就是它）
  if (input.avoid?.length && opts?.moving !== true) return searchSlips(input, prev);
  const moving = opts?.moving === true && prev !== undefined;
  const placed = arrange(input, prev, moving);
  if (moving || prev === undefined || !placed.some(leftOut)) return placed;
  const fresh = arrange(input, undefined, false);
  return fresh.filter(leftOut).length < placed.filter(leftOut).length ? fresh : placed;
}

/** 看得见但是摆不下的（有点的名字）。 */
function leftOut(p: StripPlacement): boolean {
  return p.hidden && p.why === 'room';
}

/** ready：每一条的候选位置已经算好了的（照 strips 的先后，看不见的一条是 undefined），就不再算一遍——只有 searchSlips 交。 */
function arrange(input: StripInput, prev: StripPlacement[] | undefined, moving: boolean, ready?: (Candidate[] | undefined)[]): StripPlacement[] {
  const { size, insets } = input;
  const free: Rect = { x0: insets.left + MARGIN, y0: insets.top + MARGIN, x1: size.width - insets.right - MARGIN, y1: size.height - insets.bottom - MARGIN };
  const gap = SLIP_GAP * clamp(size.width / GAP_FULL_WIDTH, 0.5, 1);
  const anchors = new Map(input.anchors.map((anchor) => [anchor.id, anchor]));
  const before = new Map((prev ?? []).map((p) => [p.id, p]));
  const avoid = input.avoid ?? [];
  const inside = insideOf(input.ground);

  const order = input.strips.map((strip, index) => ({ strip, index })).sort((a, b) => a.strip.rank - b.strip.rank || a.index - b.index);

  // 每一条有点的、看得见的题签指的那一点，都不让别的题签压住；没有点的名字写的那个位置不算
  const dots: { id: string; rect: Rect }[] = [];
  for (const { strip } of order) {
    const anchor = anchors.get(strip.id);
    if (anchor && !strip.area && seen(anchor, free)) dots.push({ id: strip.id, rect: dotRect(anchor) });
  }

  const taken: Taken[] = [];
  const result = new Array<StripPlacement>(input.strips.length);

  const allowed = (id: string, c: Candidate, others: Taken[]): boolean => {
    for (const dot of dots) if (dot.id !== id && overlaps(dot.rect, c.rect)) return false;
    for (const other of others) {
      if (overlaps(grow(other.cand.rect, GUTTER), c.rect)) return false;
      if (crosses(c.leader, other.cand.rect)) return false;
      if (crosses(other.cand.leader, c.rect)) return false;
    }
    return true;
  };

  const makeRoom = (id: string, all: Candidate[]): Candidate | undefined => {
    for (let j = taken.length - 1; j >= 0; j--) {
      const earlier = taken[j];
      const rest = taken.filter((_, k) => k !== j);
      let tried = 0;
      for (const alt of earlier.all) {
        if (alt === earlier.cand || !allowed(earlier.id, alt, rest)) continue;
        if (++tried > REPAIR_TRIES) break;
        const mine = all.find((c) => allowed(id, c, [...rest, { ...earlier, cand: alt }]));
        if (!mine) continue;
        earlier.cand = alt;
        result[earlier.index] = shown(earlier.id, alt, earlier.area);
        return mine;
      }
    }
    return undefined;
  };

  for (const { strip, index } of order) {
    const anchor = anchors.get(strip.id);
    const was = before.get(strip.id);
    const area = strip.area === true;
    const kept = moving && was?.slot !== undefined ? { slot: was.slot } : {};
    if (!anchor || !seen(anchor, free)) {
      result[index] = { id: strip.id, x: anchor?.x ?? 0, y: anchor?.y ?? 0, hidden: true, leader: null, why: 'unseen', ...kept };
      continue;
    }
    // 手还在动的时候，摆过的一条只问它原来那个号上的位置（别的号一个也不算：算了也不用）；上一回摆不下的这一回不给它挑，一个也不算（-1 不是哪一个号）。
    // 没摆过的、手没有在动的，照常把每一个候选的位置都算出来。让开小像的那一个（./placeAround.ts）给他旁边的名字一个号一个号地试的时候，
    // 每试一个号就照“手还在动”摆一遍：这样每一遍只算各条原来的那一个位置
    const only = moving ? (was?.slot ?? (was?.why === 'room' || was?.why === 'area' ? -1 : undefined)) : undefined;
    const all = ready?.[index] ?? (area ? areaCandidates(strip, anchor, free, was?.slot, avoid, inside, only) : candidates(strip, anchor, free, gap, was?.slot, avoid, inside, only));

    let pick: Candidate | undefined;
    if (moving && was?.slot !== undefined) {
      const same = all.find((c) => c.slot === was.slot);
      if (same && allowed(strip.id, same, taken)) pick = same;
    } else if (!moving || (was?.why !== 'room' && was?.why !== 'area')) {
      pick = all.find((c) => allowed(strip.id, c, taken));
      // 没有点的名字不为自己去挪别的题签
      if (!pick && !moving && !area) pick = makeRoom(strip.id, all);
    }

    if (!pick) {
      result[index] = { id: strip.id, x: anchor.x, y: anchor.y, hidden: true, leader: null, why: area ? 'area' : 'room', ...kept };
      continue;
    }
    taken.push({ id: strip.id, index, cand: pick, all, area });
    result[index] = shown(strip.id, pick, area);
  }

  return result;
}

function shown(id: string, c: Candidate, area: boolean): StripPlacement {
  return { id, x: c.x, y: c.y, hidden: false, leader: area ? null : c.leader, slot: c.slot };
}

// ---------------------------------------------------------------- 整个重摆：找出来的

/** 有点的一条的引线超过这么多像素算“太远”。同 ./placeAround.ts 的 LEADER_MAX_PX 是一个数（这一块不引那个文件；两个数一样由测试守着）。 */
export const SEARCH_FAR_PX = 70;
/** 他旁边立出的名字（整个重摆的那一回它的 rank 小于 0）从他占的那一块的边上量，超过这么多像素算太远。同 NAME_LEADER_MAX_PX 是一个数。 */
export const SEARCH_NAME_FAR_PX = 40;
/**
 * 找的工夫的上限：一遍最多试这么多步（一步是给一条题签定一个位置试试），到了就用已经找到的里面最好的一份。一共最多找两遍
 *（先找“没有一条不摆、没有一条太远”的；一份也没找到，再找只要比原来的整个重摆好的），所以一回整个重摆最多试两倍这么多步。
 */
export const SEARCH_STEPS = 2000;
/**
 * 比两份摆法用的数：一份摆法算多少，是下面各样加起来，越小越好。
 * 一条有点的题签不摆、一条引线太远，比后面哪一样都重得多：平常的画面上后面几样加起来到不了一条太远的那么多，所以差不多总是先比不摆的有几条，
 * 一样多再比太远的有几条，都一样多才比后面的。这不是算得出来的保证——三十条题签的引线两两交叉最多 435 处，一处 COST_CROSS 加起来是 17,400，
 * 比一条太远的还多；挪了的一条比 SEARCH_NEAR_PX 长出来的那一截最多再加 75，他脚下那一条 200。找到的两份之间就只是“差不多总是”；
 * 同 greedy 那一份比的时候这个先后有东西守着：最后明着数的那一遍（searchSlips 里的 tale）。
 */
const COST_LOST = 1e6;
const COST_FAR = 1e4;
/** 一条有点的题签挪了地方：这么多，另加新位置的代价（四边的位置是摆法自己算的那个数：哪一边、多远、偏几格）。 */
const COST_MOVED = 6;
/**
 * 绕着那一点一圈一圈找出来的位置：摆法自己一律从 60 算起、照圈的半径（到纸条正中）加，一条宽纸条紧挨着它的点也算得很贵。
 * 找的时候照引线真的多长算：这么多起，每像素再加这么多。
 */
const COST_RING = 24;
const COST_RING_PX = 0.6;
/** 指着不许压的一块里面一点的题签（他脚下那个地名点自己的，他旁边立出的名字）：引线露在那一块外面的一截，每像素另加这么多——它离他越近越好。 */
const COST_UNDER_PX = 1;
/**
 * 挪了地方的有点的一条，引线（指着那几块里面一点的，只量露在外面的一截）比这么多像素还长的那一截，每像素另加这么多：
 * 还没到“太远”，可是一条五六十像素的引线已经要读的人顺着线去找——宁可多挪一条近处的，也不留一条这么长的。
 */
const SEARCH_NEAR_PX = 45;
const COST_LONG_PX = 3;
/** 指着那几块里面一点的一条（他脚下那个地名点自己的题签：读的人头一个找的就是它），长出来的那一截每像素加的是这么多。 */
const COST_UNDER_LONG_PX = 8;
/** 两条引线交叉（两条都留在原处的不算：那是没有那几块的时候就有的），一处这么多。 */
const COST_CROSS = 40;
/** 一个没有点的名字挪了地方：这么多，另加摆法给新位置算的代价的四分之一；不画了：这么多。 */
const COST_AREA_MOVED = 20;
const COST_AREA_GONE = 60;
/** 一条题签太远的候选位置只留最便宜的这么多个（近处都站不下的时候才用得上）。 */
const FAR_KEPT = 8;
/** 一条题签的各个位置里，要挤开的是同样几条题签的，只试最便宜的这么多个。 */
const SAME_KICKS = 3;
/** 照上面那个数找完了、工夫还有剩的时候，放宽到这么多个再找。 */
const SAME_KICKS_WIDE = 8;
/**
 * 一遍里先只要算下来比这么多便宜的一份（平常找到的一份是一两百、三百多），一份也没有才放到那一遍的上限：
 * 起头要得松（原来的整个重摆里有一条太远的时候，上限是 COST_FAR），走不通的路断得晚，两千步里可能一份也碰不上。
 */
const COST_EASY = 400;

/**
 * 找的时候一条题签能取的一样：站在 c 上（null 是这一回不摆），算多少；ext 是 c 连引线一起占的方块、放宽了一圈，两样碰不碰先拿它粗比；
 * hits 是它同别的哪几条题签“留在原处”的位置碰（一条一位）；line 是它的引线（没有点的名字、不摆的没有），
 * xs 是它的引线同别的哪几条题签“留在原处”的引线交叉（一条一位）。
 */
interface Choice {
  c: Candidate | null;
  cost: number;
  ext: Rect | null;
  hits: number;
  line: Candidate['leader'] | null;
  xs: number;
}

/**
 * 平着的纸条的“整个重摆”（给了不许压的那几块 input.avoid，读者的手没有在动）。base 是没有那几块的时候摆的那一份
 *（让开小像的那一个交来的；不交就在这里照没有那几块摆一遍，rank 小于 0 的那一条——他旁边立出的名字——不在里面）。
 *
 * 原来的整个重摆是每一条照要紧的先后躲着那几块从头挑（下面的 greedy，现在还每一回算出来）：先挑的占了近处，后挑的被挤到很远。这里是找。
 *
 * 一份摆法算多少（price，越小越好）：
 *   base 里摆着、现在还站得住的一条（没有压着那几块，引线也没有从上面穿过去）留在原处，不算钱；
 *   别的位置都算钱——挪了地方的那一份，加上那个位置的代价；引线太远另加 COST_FAR，有点的一条不摆是 COST_LOST；
 *   引线比 SEARCH_NEAR_PX 还长的那一截每像素另加（他脚下那个地名点自己的题签加得更多）；
 *   两条引线交叉、里头至少有一条是挪了的，一处加 COST_CROSS；
 *   没有点的名字挪了、不画了各有各的数（见上面那几个数的讲法）。
 *   所以一条已经站着的题签只在给别的腾地方的时候才挪（不用腾地方的话，留在原处是它最便宜的），挪了就挑它自己最好的位置；
 *   他和挪了的题签都没有碰着的名字留在原处；别的都一样的时候，挪得少的一份便宜。
 *   这个数只算他弄出来的：base 里就没摆下的一条不参加（找出来的一份里它也不摆），base 里就站得远的一条留在原处不算钱。
 * 找法（go）是一条一条定下去、走不通就退回来：
 *   每一步先看还没定的各条在“同已经定了的都不碰”的位置里最便宜的是哪一个。这些加起来已经不比找到过的最好的一份便宜，就不往下走。
 *   还没定的各条最便宜的都是“留在原处”：这一份就成了（base 里的各条本来互不相碰），记下来，往后只要比它便宜的。
 *   不然挑一条来定：有点的先于没有点的名字；有点的里面，近处只剩一个位置的最先，然后是最便宜的位置最贵的那一条。
 *   它的位置先试挤开别的题签少的（少挪几条），一样多的先试便宜的；要挤开的是同样几条的，只试最便宜的 SAME_KICKS 个——
 *   这样找完了工夫还有剩，放宽到 SAME_KICKS_WIDE 个，用剩下的工夫再找（只要比已经找到的还便宜的）。
 *   一遍最多试 SEARCH_STEPS 步。参加找的题签多过三十条的画面不找（一条一位地记，记不下），用 greedy 那一份。
 * 先找一遍“比 greedy 那一份好、又没有一条不摆、没有一条太远”的（这一遍起头只要算下来比 COST_EASY 便宜的，一份也没有才放开）；
 * 一份也没找到，再找一遍只要比 greedy 那一份好的；还没有，就用 greedy 那一份。
 * 找到了的，最后明着数一遍（tale：看得见的有点的题签有几条没摆、几条引线太远，不管 base 里它们怎样）：比 greedy 那一份多一条没摆的，
 * 或者一样多而多一条太远的，还用 greedy 那一份——base 里就有没摆下的、站得远的题签的画面才会这样（greedy 会把它们重新摆一遍，找的时候不碰它们）。
 * 明着数以前还先看三样（dropped 问两回，nameGone），哪一样中了都用 greedy 那一份。说的都是看得见的有点的题签里，指着不许压的一块里面一点的：
 * 他脚下那个地名点自己的那一条，点也落在他占的那一块里面的别的地名，他旁边立出的名字（它指的是他脚下）。
 *   一、只看 base 里摆着的那几条：找到的这一份里有没摆的，greedy 那一份里一条也没有；
 *   二、每一条都看（base 里就没摆下的、不参加找的也算，名字也算）：找到的这一份里有没摆的，greedy 那一份里一条也没有；
 *   三、他旁边立出的名字（rank 小于 0）：找到的这一份里没摆，greedy 那一份里摆着。
 * 缘故：实在摆不全的时候，“不摆它、别的都不动”常常是算下来最便宜的一份（它在原处碰着他，挪到哪里都要算钱；名字没有原处，站在哪里都要算；
 * 不摆是哪一条都一样的 COST_LOST），明着数又同 greedy 那一份一样多；可是让开小像的那一个见指着他占的那一块里面、base 里摆着的一条没摆，
 * 就不要整个重摆了（./placeAround.ts 的 under），它留在原处、压着他——greedy 那一份是把它挪到他旁边、不摆另一条。
 * 一和二分开问：under 认的只是 base 里摆着的；greedy 那一份里另有一条 base 里就没摆下的也没摆的时候，二不中，要一来问。
 * 名字另问：greedy 那一份里只要另有一条指着那一块里面的没摆，二也不中，名字就没有摆出来（greedy 那一份里它是头一个挑位置的）。
 * 所以不管照 price 算还是明着数，摆出来的都不会比原来的整个重摆差；让开小像的那一个照 under 会不要的一份，要么 greedy 那一份它照样不要，
 * 要么交回去的就是 greedy 那一份；greedy 那一份里指着那几块里面的各条都摆着的，交回去的一份里也都摆着；greedy 那一份里名字摆着的，
 * 交回去的一份里也摆着。不是一条一条地守：base 里就没摆下的一条，greedy 那一份摆出来了、找到的这一份没摆，而 greedy 那一份里指着那几块
 * 里面的另有一条没摆的，交回去的还可能是找到的这一份。他旁边立了名字的那一回还有一种：找到的这一份里指着那几块里面的两条都没摆
 *（base 里都摆着），greedy 那一份只不摆其中一条——三样都不中，交回去的是找到的这一份（名字摆着，没有一条压着他，那两个地名都没有题签）。
 * 只看交来的东西：同样的 input 和 base，摆出来的总是同一份。
 * 要改的话：几样东西孰轻孰重改上面那几个数；怎么找改 go 里“挑哪一条”“先试哪个位置”两处——“一份摆法算多少”和“不比 greedy 差”不用动。
 * tally 是给测试看的：试了几步；找到的那一份（没找到是 undefined）、greedy 那一份各算多少。
 */
export function searchSlips(input: StripInput, base?: StripPlacement[], tally?: { steps: number; found?: number; greedy?: number }): StripPlacement[] {
  const { size, insets } = input;
  const free: Rect = { x0: insets.left + MARGIN, y0: insets.top + MARGIN, x1: size.width - insets.right - MARGIN, y1: size.height - insets.bottom - MARGIN };
  const gap = SLIP_GAP * clamp(size.width / GAP_FULL_WIDTH, 0.5, 1);
  const anchors = new Map(input.anchors.map((anchor) => [anchor.id, anchor]));
  const avoid = input.avoid ?? [];
  const inside = insideOf(input.ground);
  const without = new Map((base ?? arrange({ ...input, strips: input.strips.filter((strip) => strip.rank >= 0), avoid: undefined }, undefined, false)).map((p) => [p.id, p]));

  // 每一条看得见的题签的候选位置（躲着那几块的），算一遍，原来的摆法和找都用它
  const lists = input.strips.map((strip) => {
    const anchor = anchors.get(strip.id);
    if (!anchor || !seen(anchor, free)) return undefined;
    return strip.area ? areaCandidates(strip, anchor, free, undefined, avoid, inside) : candidates(strip, anchor, free, gap, undefined, avoid, inside);
  });
  const greedy = arrange(input, undefined, false, lists);

  /** 每一条有点的、看得见的题签指的那一点：别的题签不压它。 */
  const dots = input.strips.flatMap((strip, i) => (lists[i] && !strip.area ? [{ id: strip.id, rect: dotRect(anchors.get(strip.id) as Anchor) }] : []));
  /**
   * 一条引线全长多少，在不许压的那几块外面的一截多长。它指的那一点在一块里面的（他脚下那个地名点自己的题签，他旁边立出的名字），
   * 外面的一截比全长短；别的两个数一样。
   */
  const spans = ([ax, ay, bx, by]: Candidate['leader']): [number, number] => {
    let from = 0;
    for (const box of avoid) {
      if (!(ax > box.x0 && ax < box.x1 && ay > box.y0 && ay < box.y1)) continue;
      const tx = bx === ax ? 1 : ((bx > ax ? box.x1 : box.x0) - ax) / (bx - ax);
      const ty = by === ay ? 1 : ((by > ay ? box.y1 : box.y0) - ay) / (by - ay);
      from = Math.max(from, Math.min(1, tx, ty));
    }
    const whole = Math.hypot(bx - ax, by - ay);
    return [whole, whole * (1 - from)];
  };
  /** 一条题签站在 c 上算多少；home 是它在 base 里的位置（还站得住的话）。 */
  const price = (strip: Strip, c: Candidate, home: Candidate | undefined): number => {
    if (c === home) return 0;
    if (strip.area) return COST_AREA_MOVED + c.cost / 4;
    const [whole, outside] = spans(c.leader);
    const far = strip.rank < 0 ? outside > SEARCH_NAME_FAR_PX : whole > SEARCH_FAR_PX;
    const long = Math.max(0, outside - SEARCH_NEAR_PX) * (outside < whole ? COST_UNDER_LONG_PX : COST_LONG_PX);
    return COST_MOVED + (c.slot < RING_SLOT ? c.cost : COST_RING + whole * COST_RING_PX) + (outside < whole ? outside * COST_UNDER_PX : 0) + long + (far ? COST_FAR : 0);
  };
  /**
   * 一份摆好的里面，看得见的有点的题签有几条没摆、几条引线太远——明着数，不管没有那几块的时候它们怎样
   *（price 只算他弄出来的：base 里就没摆下的不参加，base 里就站得远的留在原处不算钱）。
   */
  const tale = (placed: StripPlacement[]): [number, number] => {
    let lost = 0;
    let far = 0;
    input.strips.forEach((strip, index) => {
      if (!lists[index] || strip.area) return;
      const { hidden, leader } = placed[index];
      if (hidden || !leader) return void lost++;
      const [whole, outside] = spans(leader);
      if (strip.rank < 0 ? outside > SEARCH_NAME_FAR_PX : whole > SEARCH_FAR_PX) far++;
    });
    return [lost, far];
  };
  const extent = (c: Candidate): Rect =>
    grow({ x0: Math.min(c.rect.x0, c.leader[0]), y0: Math.min(c.rect.y0, c.leader[1]), x1: Math.max(c.rect.x1, c.leader[0]), y1: Math.max(c.rect.y1, c.leader[1]) }, GUTTER);

  /** 参加找的各条：看得见、base 里摆着的（和 base 里没有的——他旁边立出的名字）。base 里就没摆下的不参加，这一回也不摆。 */
  const labels = input.strips.flatMap((strip, index) => {
    const all = lists[index];
    const was = without.get(strip.id);
    if (!all || was?.hidden) return [];
    const open = all.filter((c) => dots.every((dot) => dot.id === strip.id || !overlaps(dot.rect, c.rect)));
    const home = was && open.find((c) => c.slot === was.slot && c.x === was.x && c.y === was.y);
    // 能取的各样从便宜到贵：留在原处（不算钱）最前，太远的只留头几个，最后是不摆
    const priced = open.map((c): Choice => ({ c, cost: price(strip, c, home), ext: extent(c), hits: 0, line: strip.area ? null : c.leader, xs: 0 })).sort((a, b) => a.cost - b.cost);
    const choices = [...priced.filter((choice) => choice.cost < COST_FAR), ...priced.filter((choice) => choice.cost >= COST_FAR).slice(0, FAR_KEPT)];
    choices.push({ c: null, cost: strip.area ? COST_AREA_GONE : COST_LOST, ext: null, hits: 0, line: null, xs: 0 });
    return [{ strip, index, all, home, choices }];
  });
  // 一条一位地记（下面的 hits、calm、pointed）：题签多得一个数记不下的画面不找，照原来的摆
  if (labels.length > 30) return greedy;

  /** 两个位置碰不碰（同 arrange 里的 allowed 是一样的三条：纸条挨得太近、引线穿过对方的纸条）。 */
  const clash = (a: Choice, b: Choice): boolean => {
    if (!a.c || !b.c || !overlaps(a.ext as Rect, b.ext as Rect)) return false;
    return overlaps(grow(a.c.rect, GUTTER), b.c.rect) || crosses(a.c.leader, b.c.rect) || crosses(b.c.leader, a.c.rect);
  };
  /** 哪几条是有点的（一条一位）。 */
  let pointed = 0;
  labels.forEach(({ strip, choices }, i) => {
    if (!strip.area) pointed |= 1 << i;
    // 每一样同别的哪几条“留在原处”的位置碰（hits）：取了它，那几条就得挪；不碰、只是两条引线交叉的记在 xs 里
    for (const choice of choices) labels.forEach((other, j) => {
      if (j === i || !other.home) return;
      if (clash(other.choices[0], choice)) choice.hits |= 1 << j;
      else if (choice.line && other.choices[0].line && meets(choice.line, other.choices[0].line)) choice.xs |= 1 << j;
    });
  });
  /** greedy 那一份照同一种算法算多少（交叉的引线也照样数：两条都留在原处的不算）。 */
  const stood = labels.map(({ index, all, home }) => {
    const p = greedy[index];
    const c = p.hidden ? undefined : all.find((item) => item.slot === p.slot);
    return { c, moved: c !== home };
  });
  let worth = labels.reduce((sum, { strip, home }, i) => {
    const { c } = stood[i];
    return sum + (c ? price(strip, c, home) : strip.area ? COST_AREA_GONE : COST_LOST);
  }, 0);
  stood.forEach((a, i) => {
    for (let j = 0; j < i; j++) {
      const b = stood[j];
      if (a.c && b.c && (a.moved || b.moved) && !labels[i].strip.area && !labels[j].strip.area && meets(a.c.leader, b.c.leader)) worth += COST_CROSS;
    }
  });

  /** 已经定了的各条取的那一样（照定的先后）；open 是哪几条还没定。 */
  const picked: Choice[] = [];
  const open = labels.map(() => true);
  /** 找到过的最好的一份算多少（起头是“要比它好才算数”的那个数）、每一条取的第几样。 */
  let best = 0;
  let found: number[] | undefined;
  let steps = 0;
  let left = 0;
  /** 要挤开的是同样几条的位置，这一回试几个。 */
  let width = SAME_KICKS;
  /** 一份也还没找到的时候，工夫剩到这么多步就先停（留给后面放开了找）；找到过了就一直用到完。 */
  let hold = 0;
  const fits = (choice: Choice): boolean => {
    for (const other of picked) if (clash(other, choice)) return false;
    return true;
  };
  /**
   * sum 是已经定了的各条加起来多少；from 是每一条从第几样看起（定了的就是它取的那一样；没定的，这以前的各样同已经定了的碰，不用再看）。
   */
  const go = (sum: number, from: number[]): void => {
    const first = from.slice();
    let bound = sum;
    let next = -1;
    let most = 0;
    /** 还没定、又还留得在原处的各条（一条一位）。 */
    let calm = 0;
    labels.forEach(({ choices, strip }, i) => {
      if (!open[i]) return;
      // 同已经定了的都不碰的里面最便宜的一样（最后一样——不摆——同谁都不碰，一定找得到）
      let k = first[i];
      while (!fits(choices[k])) k++;
      first[i] = k;
      const cost = choices[k].cost;
      bound += cost;
      if (cost <= 0) {
        calm |= 1 << i;
        return;
      }
      // 先定哪一条：有点的排在没有点的名字前头（名字摆不下只是不画，卡不住别的）；有点的里面，近处只剩这一个位置的最先
      //（它没得挑，早定了好早知道别的还站不站得下），然后是最便宜的位置最贵的
      let key = cost;
      if (!strip.area) {
        key += 4 * COST_LOST;
        let other = k + 1;
        while (cost < COST_FAR && choices[other].cost < COST_FAR && !fits(choices[other])) other++;
        if (cost < COST_FAR && choices[other].cost >= COST_FAR) key += 4 * COST_LOST;
      }
      if (key > most) {
        most = key;
        next = i;
      }
    });
    if (bound >= best) return;
    if (next < 0) {
      // 剩下的各条最便宜的都是留在原处：这一份成了（base 里的各条本来就互不相碰）。定了的各条的引线同留在原处的引线交叉的，这时候才数得出来
      let total = bound;
      for (const choice of picked) for (let set = choice.xs & calm; set; set &= set - 1) total += COST_CROSS;
      if (total >= best) return;
      best = total;
      found = first;
      return;
    }
    const { choices } = labels[next];
    const rest = bound - choices[first[next]].cost;
    /** 这一条取第 k 样算多少：它自己的，加上它的引线同已经定了的各条的引线交叉的。 */
    const costs: number[] = [];
    // 这一条能取的各样（同已经定了的都不碰、又还可能比找到过的便宜的），照“要挤开几条还留在原处的有点的题签”分开放：
    // 先试挤开得少的（少挪几条），一样多的先试便宜的
    const tries: number[][] = [];
    for (let k = first[next]; k < choices.length && rest + choices[k].cost < best; k++) {
      const { line } = choices[k];
      if (!fits(choices[k])) continue;
      costs[k] = choices[k].cost;
      if (line) for (const other of picked) if (other.line && meets(other.line, line)) costs[k] += COST_CROSS;
      let kicks = 0;
      for (let set = choices[k].hits & calm & pointed; set; set &= set - 1) kicks++;
      (tries[kicks] = tries[kicks] ?? []).push(k);
    }
    // 要挤开的是同样几条的位置，只试最便宜的 SAME_KICKS 个
    const tried = new Map<number, number>();
    open[next] = false;
    for (const group of tries) {
      for (const k of group ?? []) {
        const set = choices[k].hits & calm;
        const times = tried.get(set) ?? 0;
        if (left <= (found ? 0 : hold)) break;
        if (times >= width || rest + costs[k] >= best) continue;
        tried.set(set, times + 1);
        left--;
        steps++;
        first[next] = k;
        picked.push(choices[k]);
        go(sum + costs[k], first);
        picked.pop();
      }
    }
    open[next] = true;
  };
  /**
   * 找一遍（一共最多试 SEARCH_STEPS 步）：只要比 limit 便宜的。先照“要挤开的是同样几条的只试 SAME_KICKS 个”找
   *（easy 的那一遍起头只要比 COST_EASY 便宜的，没有再放到 limit）；这样找完了工夫还有剩，
   * 放宽到 SAME_KICKS_WIDE 个，用剩下的工夫再找（只要比已经找到的还便宜的）。
   */
  const run = (limit: number, easy: boolean): void => {
    left = SEARCH_STEPS;
    width = SAME_KICKS;
    // easy：先只要算得便宜的（比 COST_EASY 便宜）——要得紧，走不通的路早早就断了，平常的画面这一下就找到了；一份也没有，再放到 limit
    best = easy ? Math.min(limit, COST_EASY) : limit;
    // 要得紧的这一下一份也找不到的话，最多用这一遍一半的工夫（很挤的画面上最好的一份也比 COST_EASY 贵）
    hold = best < limit ? SEARCH_STEPS / 2 : 0;
    go(0, labels.map(() => 0));
    hold = 0;
    if (!found && best < limit && left > 0) {
      best = limit;
      go(0, labels.map(() => 0));
    }
    if (left <= 0) return;
    width = SAME_KICKS_WIDE;
    go(0, labels.map(() => 0));
  };
  // 先找比原来的整个重摆好、又没有一条不摆、没有一条太远的；找不到（没有这样的摆法，或者工夫用完了），再找只要比原来好的
  run(Math.min(worth, COST_FAR), true);
  if (!found && worth > COST_FAR) run(worth, false);
  if (tally) Object.assign(tally, { steps, found: found ? best : undefined, greedy: worth });
  if (!found) return greedy;
  const chosen = found;
  const result = input.strips.map((strip, index): StripPlacement => {
    const anchor = anchors.get(strip.id);
    return { id: strip.id, x: anchor?.x ?? 0, y: anchor?.y ?? 0, hidden: true, leader: null, why: lists[index] ? (strip.area ? 'area' : 'room') : 'unseen' };
  });
  labels.forEach(({ strip, index, choices }, i) => {
    const { c } = choices[chosen[i]];
    if (c) result[index] = shown(strip.id, c, strip.area === true);
  });
  // 最后明着数一遍：找到的这一份比 greedy 那一份多一条没摆的，或者一样多而多一条太远的（base 里就有没摆下的、站得远的才会这样：
  // greedy 那一份会把它们重新摆一遍，找的时候不碰它们），就还用 greedy 那一份
  const [lost, far] = tale(result);
  const [lostBefore, farBefore] = tale(greedy);
  // 还有三样先看，哪一样中了都用 greedy 那一份。说的都是指着不许压的一块里面一点的有点的题签（他脚下那个地名点自己的那一条，
  // 他旁边立出的名字）：实在摆不全的时候，找出来最便宜的常常是“不摆它、别的都不动”（它反正碰着他，挪到哪里都要算钱）；可是让开小像的
  // 那一个见这样一条没摆就不要整个重摆了（./placeAround.ts 的 under），它留在原处、压着他——greedy 那一份是把它挪开、不摆另一条。
  //   一、只看 base 里摆着的（under 认的就是这些）：找到的这一份里有没摆的，greedy 那一份里没有；
  //   二、看每一条看得见的（base 里就没摆下的也算）：找到的这一份里有没摆的，greedy 那一份里没有；
  //   三、他旁边立出的名字（rank 小于 0）：找到的这一份里没摆，greedy 那一份里摆着。
  // 一和二分开问：greedy 那一份里要是另有一条 base 里就没摆下的也没摆，只问二就漏过去了。
  // 三同前两样不是一个缘故：他旁边立了名字的那一回，让开小像的那一个不看 under；找到的这一份不摆名字，名字就是没有摆出来
  const dropped = (placed: StripPlacement[], stood: boolean): boolean =>
    input.strips.some((strip, index) => {
      const p = placed[index];
      if (lists[index] === undefined || strip.area || !p.hidden || (stood && without.get(strip.id)?.hidden !== false)) return false;
      return avoid.some((box) => p.x > box.x0 && p.x < box.x1 && p.y > box.y0 && p.y < box.y1);
    });
  const nameGone = input.strips.some((strip, index) => strip.rank < 0 && lists[index] !== undefined && result[index].hidden && !greedy[index].hidden);
  if ((dropped(result, true) && !dropped(greedy, true)) || (dropped(result, false) && !dropped(greedy, false)) || nameGone) return greedy;
  return lost > lostBefore || (lost === lostBefore && far > farBefore) ? greedy : result;
}

function seen(anchor: Anchor, free: Rect): boolean {
  return anchor.visible && anchor.x >= free.x0 - SEEN_OUTSIDE && anchor.x <= free.x1 + SEEN_OUTSIDE && anchor.y >= free.y0 - SEEN_OUTSIDE && anchor.y <= free.y1 + SEEN_OUTSIDE;
}

/** 地面那一块：一点在不在里面（已经往里收过），和这一块的中间。没有给四个角（或者给的不成一块）是 null：都算在里面。 */
type Inside = { has(x: number, y: number): boolean; midX: number; midY: number } | null;

/** 地面的四个角围成的那一块，往里收 GROUND_INSET_PX：一点在不在里面。四个角要照绕一圈的先后给。 */
function insideOf(ground: StripInput['ground']): Inside {
  if (!ground || ground.length < 3 || ground.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return null;
  // 绕的方向：面积的正负
  let twice = 0;
  ground.forEach((p, i) => {
    const q = ground[(i + 1) % ground.length];
    twice += p.x * q.y - q.x * p.y;
  });
  if (twice === 0) return null;
  const turn = Math.sign(twice);
  const edges = ground.map((p, i) => {
    const q = ground[(i + 1) % ground.length];
    const length = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    return { px: p.x, py: p.y, nx: (-(q.y - p.y) / length) * turn, ny: ((q.x - p.x) / length) * turn };
  });
  return {
    // 离每一条边（朝里量）都不少于 GROUND_INSET_PX
    has: (x, y) => edges.every((e) => (x - e.px) * e.nx + (y - e.py) * e.ny >= GROUND_INSET_PX),
    midX: ground.reduce((sum, p) => sum + p.x, 0) / ground.length,
    midY: ground.reduce((sum, p) => sum + p.y, 0) / ground.length,
  };
}

/** 这一块的四个角都在地面里面。 */
function fits(rect: Rect, inside: Inside): boolean {
  return !inside || (inside.has(rect.x0, rect.y0) && inside.has(rect.x1, rect.y0) && inside.has(rect.x1, rect.y1) && inside.has(rect.x0, rect.y1));
}

/**
 * 中心在 x、y 的一条纸条出了地面的边：朝地面那一块的中间推回来，先横着、再竖着，一步两像素，最多 PUSH_MAX。
 * 交回推过以后的中心，和推了多少像素；本来就在里面的原样交回（推了 0）；推不回来是 null。
 */
function pushInside(x: number, y: number, halfW: number, halfH: number, inside: Inside): { x: number; y: number; pushed: number } | null {
  const at = (cx: number, cy: number): Rect => ({ x0: cx - halfW, y0: cy - halfH, x1: cx + halfW, y1: cy + halfH });
  if (!inside || fits(at(x, y), inside)) return { x, y, pushed: 0 };
  for (const [dx, dy] of [
    [Math.sign(inside.midX - x), 0],
    [0, Math.sign(inside.midY - y)],
  ]) {
    if (dx === 0 && dy === 0) continue;
    for (let by = PUSH_STEP; by <= PUSH_MAX; by += PUSH_STEP) if (fits(at(x + dx * by, y + dy * by), inside)) return { x: x + dx * by, y: y + dy * by, pushed: by };
  }
  return null;
}

/** 一条有点的纸条的候选位置，从便宜到贵。给了 only：只算这一个号上的位置（别的号一个也不算；摆出来的那一个同都算的时候一个数不差）。 */
function candidates(strip: Strip, anchor: Anchor, free: Rect, gap: number, stay: number | undefined, avoid: readonly Rect[], inside: Inside, only?: number): Candidate[] {
  const halfW = strip.w / 2;
  const halfH = strip.h / 2;
  const loX = Math.ceil(free.x0 + halfW);
  const hiX = Math.floor(free.x1 - halfW);
  const loY = Math.ceil(free.y0 + halfH);
  const hiY = Math.floor(free.y1 - halfH);
  if (loX > hiX || loY > hiY) return [];

  const out = outward(anchor);
  const own = dotRect(anchor);
  const foot = anchor.foot && Number.isFinite(anchor.foot.x) && Number.isFinite(anchor.foot.y) ? anchor.foot : null;
  // 远处的题签站在沙盘边上、朝着外面：不查地面的边
  const within = out ? null : inside;
  const found: Candidate[] = [];
  const wanted = (slot: number): boolean => only === undefined || slot === only;
  const add = (slot: number, cost: number, wantX: number, wantY: number): void => {
    const back = pushInside(wantX, wantY, halfW, halfH, within);
    if (!back) return;
    const { x, y } = back;
    if (x < loX || x > hiX || y < loY || y > hiY) return;
    const rect: Rect = { x0: x - halfW, y0: y - halfH, x1: x + halfW, y1: y + halfH };
    if (overlaps(rect, own)) return;
    if (foot && crosses([anchor.x, anchor.y, foot.x, foot.y], grow(rect, DOT))) return;
    const nearX = clamp(anchor.x, rect.x0, rect.x1);
    const nearY = clamp(anchor.y, rect.y0, rect.y1);
    for (const box of avoid) {
      if (overlaps(rect, box)) return;
      const on = anchor.x > box.x0 && anchor.x < box.x1 && anchor.y > box.y0 && anchor.y < box.y1;
      if (!on && crosses([anchor.x, anchor.y, nearX, nearY], box)) return;
    }
    const total = cost + back.pushed * COST_PUSHED + Math.hypot(nearX - anchor.x, nearY - anchor.y) * COST_LEADER - (slot === stay ? STAY_BONUS : 0);
    found.push({ slot, cost: total, x, y, rect, leader: [anchor.x, anchor.y, nearX, nearY] });
  };

  sidesFor(strip, out).forEach((side, sideIndex) => {
    const [vx, vy] = SIDE_VEC[side];
    const upright = vx === 0;
    const slides = upright ? SLIDES_ACROSS : SLIDES_ALONG;
    const step = upright ? SLIP_STEP_ACROSS : strip.h / 2;
    const lean = !out && strip.lean && side === strip.side ? SIDE_VEC[strip.lean][upright ? 0 : 1] : 0;
    GAPS.forEach((times, gapIndex) => {
      slides.forEach((slide, slideIndex) => {
        const slot = SIDE_CODE[side] * 100 + gapIndex * 10 + slideIndex;
        if (!wanted(slot)) return;
        const wantX = anchor.x + vx * (gap * times + halfW) + (upright ? slide * step : 0);
        const wantY = anchor.y + vy * (gap * times + halfH) + (upright ? 0 : slide * step);
        const pushed = Math.hypot(clamp(wantX, free.x0 + halfW, free.x1 - halfW) - wantX, clamp(wantY, free.y0 + halfH, free.y1 - halfH) - wantY);
        add(
          slot,
          sideIndex * COST_SIDE + gapIndex * COST_GAP + (lean ? Math.abs(slide - lean) * 2 : slideIndex) * COST_SLIDE + pushed * COST_PUSHED,
          clamp(Math.round(wantX), loX, hiX),
          clamp(Math.round(wantY), loY, hiY),
        );
      });
    });
  });

  // 最后的办法：绕着那一点一圈一圈往外找
  const reach = Math.min(free.x1 - free.x0, free.y1 - free.y0) / 2;
  const first = gap + Math.max(halfW, halfH);
  for (let ring = 0; first + ring * RING_STEP <= reach + Math.max(halfW, halfH); ring++) {
    const radius = first + ring * RING_STEP;
    for (let k = 0; k < RING_DIRECTIONS; k++) {
      const slot = RING_SLOT + ring * RING_DIRECTIONS + k;
      if (!wanted(slot)) continue;
      const angle = (k / RING_DIRECTIONS) * Math.PI * 2;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      if (out && dx * out[0] + dy * out[1] < 0) continue;
      add(slot, RING_COST + radius * RING_COST_PER_PX, Math.round(anchor.x + dx * radius), Math.round(anchor.y + dy * radius));
    }
  }

  return found.sort((a, b) => a.cost - b.cost);
}

/**
 * 一个没有点的名字的候选位置：头一个是正中摆在写的那个位置上（0 号），然后绕着它一圈一圈往外，一圈远 RING_STEP，最远 AREA_REACH_PX。
 * 出了地面的边、出了留出来的那一块、压着不许压的那几块的不要（不往回推：推过的位置离写的地方就说不准多远了）。
 * 给了 only：只算这一个号上的位置（同 candidates）。
 */
function areaCandidates(strip: Strip, anchor: Anchor, free: Rect, stay: number | undefined, avoid: readonly Rect[], inside: Inside, only?: number): Candidate[] {
  const halfW = strip.w / 2;
  const halfH = strip.h / 2;
  const found: Candidate[] = [];
  const wanted = (slot: number): boolean => only === undefined || slot === only;
  const add = (slot: number, cost: number, x: number, y: number): void => {
    const rect: Rect = { x0: x - halfW, y0: y - halfH, x1: x + halfW, y1: y + halfH };
    if (rect.x0 < free.x0 || rect.x1 > free.x1 || rect.y0 < free.y0 || rect.y1 > free.y1) return;
    if (!fits(rect, inside) || avoid.some((box) => overlaps(rect, box))) return;
    found.push({ slot, cost: cost - (slot === stay ? STAY_BONUS : 0), x, y, rect, leader: [x, y, x, y] });
  };
  if (wanted(0)) add(0, 0, Math.round(anchor.x), Math.round(anchor.y));
  for (let ring = 0; (ring + 1) * RING_STEP <= AREA_REACH_PX; ring++) {
    const radius = (ring + 1) * RING_STEP;
    for (let k = 0; k < RING_DIRECTIONS; k++) {
      const slot = RING_SLOT + ring * RING_DIRECTIONS + k;
      if (!wanted(slot)) continue;
      const angle = (k / RING_DIRECTIONS) * Math.PI * 2;
      add(slot, RING_COST + radius * RING_COST_PER_PX, Math.round(anchor.x + Math.cos(angle) * radius), Math.round(anchor.y + Math.sin(angle) * radius));
    }
  }
  return found.sort((a, b) => a.cost - b.cost);
}

/** 先试哪一边：远处的题签按哪一边最朝外；别的先试场景里写的那一边（写了 lean 的接着试 lean 说的那一边），再照右、左、上、下。 */
function sidesFor(strip: Strip, out: readonly [number, number] | null): Side[] {
  if (out) {
    const along = (side: Side): number => SIDE_VEC[side][0] * out[0] + SIDE_VEC[side][1] * out[1];
    return SLIP_SIDES.filter((side) => along(side) > INWARD_BELOW).sort((a, b) => along(b) - along(a));
  }
  const wish = strip.side;
  if (!wish) return [...SLIP_SIDES];
  const lean = strip.lean && (SIDE_VEC[strip.lean][0] === 0) !== (SIDE_VEC[wish][0] === 0) ? strip.lean : undefined;
  return [wish, ...(lean ? [lean] : []), ...SLIP_SIDES.filter((side) => side !== wish && side !== lean)];
}

function outward(anchor: Anchor): [number, number] | null {
  if (!anchor.out) return null;
  const length = Math.hypot(anchor.out[0], anchor.out[1]);
  return length > 0 && Number.isFinite(length) ? [anchor.out[0] / length, anchor.out[1] / length] : null;
}

function dotRect(anchor: Anchor): Rect {
  return { x0: anchor.x - DOT, y0: anchor.y - DOT, x1: anchor.x + DOT, y1: anchor.y + DOT };
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

function grow(r: Rect, by: number): Rect {
  return { x0: r.x0 - by, y0: r.y0 - by, x1: r.x1 + by, y1: r.y1 + by };
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

/** 一条线段有没有从一块里面穿过去。只是碰到边不算；两头是同一点的（没有点的名字）算“这一点在不在里面”。 */
function crosses([ax, ay, bx, by]: readonly [number, number, number, number], r: Rect): boolean {
  let enter = 0;
  let leave = 1;
  const dx = bx - ax;
  const dy = by - ay;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q > 0;
    const t = q / p;
    if (p < 0) {
      if (t > leave) return false;
      if (t > enter) enter = t;
    } else {
      if (t < enter) return false;
      if (t < leave) leave = t;
    }
    return true;
  };
  return clip(-dx, ax - r.x0) && clip(dx, r.x1 - ax) && clip(-dy, ay - r.y0) && clip(dy, r.y1 - ay) && enter < leave;
}

/** 两条引线交叉：各自的两头分在对方那条线的两边（只是碰着一头的不算）。 */
function meets(a: Candidate['leader'], b: Candidate['leader']): boolean {
  const side = (p: Candidate['leader'], x: number, y: number): number => (p[2] - p[0]) * (y - p[1]) - (p[3] - p[1]) * (x - p[0]);
  return side(a, b[0], b[1]) * side(a, b[2], b[3]) < 0 && side(b, a[0], a[1]) * side(b, a[2], a[3]) < 0;
}

// ---------------------------------------------------------------- 定格图那一边：地面的四个角

/**
 * 地面的四个角（海面那么高）落在沙盘栏的哪里。镜头是清单里记的那一个（从 position 看着 target，上面是 +y，视角是竖着量的）；
 * 画面的中心挪到留出来的那一块中间（和沙盘程序摆镜头时一样）；算出来的是整张图里的像素，再照这张图现在摆在哪换到栏里。
 * 沙盘程序自己是用 three 的镜头投的（src/stage/three/rig.ts 的 project）；两边差多少由 tests/unit/still-fit.test.ts 查。
 */
export const stillGround: LabelKit['ground'] = (frame, pose, shape, fit) => {
  // 整张图多大：沙盘栏的宽加上左右各多拍的；四边留的空是 [上, 右, 下, 左]（左右多拍的那两截一样宽，中心不跟着它们挪）
  const size = { width: shape.pane[0] + 2 * shape.extra, height: shape.pane[1] };
  const [top, rightIn, bottom, leftIn] = shape.insets;
  // 场景的范围换成沙盘里的米：全程沙盘除以它的比例
  const k = frame.scale ?? 1;
  const sub = (a: readonly number[], b: readonly number[]): [number, number, number] => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a: readonly number[]): [number, number, number] => {
    const length = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / length, a[1] / length, a[2] / length];
  };
  // 镜头自己的三根轴：back 从对准的那一点指向镜头，right 朝右，up 朝上
  const back = unit(sub(pose.position, pose.target));
  const right = unit([back[2], 0, -back[0]]);
  const up: [number, number, number] = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];
  const focal = size.height / 2 / Math.tan((pose.fov * Math.PI) / 360);
  const shiftX = (leftIn - rightIn) / 2;
  const shiftY = (top - bottom) / 2;
  const corners: [number, number][] = [
    [-frame.westM / k, -frame.northM / k],
    [frame.eastM / k, -frame.northM / k],
    [frame.eastM / k, frame.southM / k],
    [-frame.westM / k, frame.southM / k],
  ];
  const out: ScreenPoint[] = [];
  for (const [x, z] of corners) {
    const d = sub([x, 0, z], pose.position);
    const depth = -dot(d, back);
    // 这个角到了镜头背后（近看一处的小节）：四个角围不成一块，不给——沙盘程序那一边也是这样（rig.ts 的 groundCorners）
    if (!(depth > 0)) return undefined;
    const px = size.width / 2 + (focal * dot(d, right)) / depth + shiftX;
    const py = size.height / 2 - (focal * dot(d, up)) / depth + shiftY;
    out.push({ x: fit.left + (px / size.width) * fit.width, y: fit.top + (py / size.height) * fit.height });
  }
  return out;
};

// ---------------------------------------------------------------- 一层题签用的那一份

/**
 * 给一层题签造一份。root 是那一层的元素：在它上面记下这一层是平着的纸条（data-kind），样式表照它挑。
 */
export const slipKit: LabelKitMaker = (root) => {
  root.dataset.kind = 'slip';
  /** 这一层里哪几条是没有点的名字（造元素的时候记下，摆的时候告诉摆法）。 */
  const areas = new Set<string>();
  const slip: StripPlacer = (input, prev, opts) => placeSlips({ ...input, strips: input.strips.map((strip) => (areas.has(strip.id) ? { ...strip, area: true } : strip)) }, prev, opts);
  return {
    make(doc, spec, dot) {
      const el = doc.createElement('div');
      el.className = spec.seals?.length ? 'strip-slip has-seals' : 'strip-slip';
      el.dataset.stripId = spec.id;
      el.dataset.tone = spec.tone;
      if (spec.area) {
        el.dataset.area = 'true';
        areas.add(spec.id);
      } else areas.delete(spec.id);
      // 先藏着：量得出大小，但还没摆好位置的时候不让人看见。圆和名字排成一行
      el.style.cssText = 'position:absolute;left:0;top:0;transform:translate(-50%,-50%);display:flex;align-items:center;white-space:nowrap;visibility:hidden';
      for (const seal of spec.seals ?? []) {
        const a = doc.createElement('a');
        a.className = 'strip-disc';
        a.setAttribute('href', seal.href);
        a.dataset.stopId = seal.stop;
        a.dataset.filled = String(seal.filled);
        a.dataset.here = String(seal.here);
        a.setAttribute('aria-label', seal.title);
        // 站的先后在正文那一栏的目录里，键盘从那里走；这里不再排一遍
        a.setAttribute('tabindex', '-1');
        a.textContent = seal.label;
        el.append(a);
      }
      const name = doc.createElement('span');
      name.className = 'strip-name';
      name.textContent = spec.text;
      el.append(name);
      // 是站的地名：它指的那一点画成印的颜色
      if (spec.seals?.length) dot.setAttribute('data-stop', 'true');
      return el;
    },
    // 交进来的带着“让开小像”的记号（./placeAround.ts 造的那一个，见 ./types.ts 的 YieldingPlacer）：让它拿平着的纸条的摆法去让。
    // 别的——平常的 placeStrips，或者谁另写的一个——都换成平着的纸条的摆法：这一层里没有一条照别的规矩摆
    place: (base) => ((base as Partial<YieldingPlacer>).yields ? (input, prev, opts) => (base as YieldingPlacer)(input, prev, opts, slip) : slip),
    ground: stillGround,
  };
};
