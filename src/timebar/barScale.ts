// 时间轴的刻度：哪一天落在轴的哪里。只算数，不碰页面。
// 轴不是匀的。行迹里的每一段是轴上的一格，从上一段的 until 到它自己的 until：
//   一趟画出来的路 5 个单位（几十天的路和几年的住处差不多宽，路上的日子才拖得动）；
//   一站住下来的年月 max(3, 2·√年数)；
//   别的（沙盘上有、不在各站年份里的地方，沙盘上没有他的年月）max(1, 1.5·√年数)。
// 这五个数是行迹没有写 sizes 的时候用的；写了的照它的 sizes.units，一截（挨着的、落在同一站讲的年月里的各段）
// 加起来不到 sizes.runMin 个单位的，这一截的每一段照同一个倍数放宽到正好那么多（docs/data-spec.md“时间轴照做出来的那一份做什么”）。
// 一格里面是匀的：过了这一格几成的日子，就在这一格几成的地方（路上的一格也一样，路上有日子的各处之间都照日子匀着排）。
// 位置的单位是“单位”，乘上“一个单位多少像素”（轴宽 ÷ 一共多少单位）才是像素。

import type { ItineraryBar, ItineraryLook } from '../domain/itinerary';

/** 一趟路在轴上占几个单位（行迹没有写 sizes 的时候；下面几个也是）。 */
export const ROAD_UNITS = 5;
/** 一站住下来的年月至少占几个单位；别的至少几个。 */
export const STAY_MIN_UNITS = 3;
export const OTHER_MIN_UNITS = 1;
/** 行迹没有写 sizes 的时候的五个数，照 sizes.units 的先后：路；住在一站的最窄、每“年数的平方根”；别的最窄、每“年数的平方根”。 */
export const DEFAULT_UNITS: readonly number[] = [ROAD_UNITS, STAY_MIN_UNITS, 2, OTHER_MIN_UNITS, 1.5];
/** 一年多少天（算“年数”用）。 */
const DAYS_A_YEAR = 365.25;
/**
 * 住下来的格子至少这么宽（像素）才画两道斜线。两道斜线连线的粗细一共占 7 像素（TimeBar.tsx 的 squeezeMark），格子左右各有 1 像素的边：
 * 9 像素宽的格子里它们正顶着两条边（设了“减少动态效果”、轴的两头多了两个按钮的窄栏上有这样的格子），所以要 10 像素。
 */
export const SQUEEZE_MIN_PX = 10;
/** 两个年份的数字至少隔这么远（像素），不到的后一个不写。 */
export const YEAR_GAP_PX = 40;
/** 不到这么宽（像素）的空格子、白底格子不画左右两条边：好几格挤在一起的地方只剩上下两道线。 */
export const THIN_BLOCK_PX = 4;

/** 轴上的一格。 */
export interface BarBlock {
  /** 行迹里的第几段（从 0 数）。 */
  index: number;
  id: string;
  look: ItineraryLook;
  /** 落在哪一站讲的年月里；不在哪一站的没有。 */
  group?: string;
  /** 路上的一格是不是画虚线（有一截是示意的）。 */
  dashed: boolean;
  /** 从第几天到第几天。 */
  from: number;
  until: number;
  /** 在轴上从第几个单位到第几个单位。 */
  u0: number;
  u1: number;
}

export interface BarScale {
  blocks: BarBlock[];
  /** 一共多少单位。 */
  total: number;
  /** 最后一天是第几天（头一天是第 0 天）。 */
  lastDay: number;
  /** 最窄的一格占几个单位（播放的时候一帧最多走多远，照它定：barState.ts 的 gapMaxMs）。 */
  least: number;
}

/** 这样一段、这么多天，在轴上占几个单位。units 是那五个数（不写就是没有 sizes 的行迹用的那五个）。 */
export function blockUnits(look: ItineraryLook, days: number, units: readonly number[] = DEFAULT_UNITS): number {
  const years = Math.max(0, days) / DAYS_A_YEAR;
  if (look === 'road') return units[0];
  return look === 'stop' ? Math.max(units[1], units[2] * Math.sqrt(years)) : Math.max(units[3], units[4] * Math.sqrt(years));
}

/** 照一位人物的行迹排出轴上的每一格。 */
export function barScale(bar: Pick<ItineraryBar, 'stretches' | 'sizes'>): BarScale {
  const list = bar.stretches;
  const widths = list.map((stretch, i) => blockUnits(stretch.look, stretch.until - (i > 0 ? list[i - 1].until : 0), bar.sizes?.units));
  // 一截加起来不到 runMin 个单位的：每一段照同一个倍数放宽
  const runMin = bar.sizes?.runMin ?? 0;
  for (let i = 0; runMin > 0 && i < list.length; ) {
    let j = i + 1;
    while (j < list.length && list[j].group === list[i].group) j++;
    if (list[i].group !== undefined) {
      const natural = widths.slice(i, j).reduce((sum, units) => sum + units, 0);
      if (natural < runMin) for (let k = i; k < j; k++) widths[k] *= runMin / natural;
    }
    i = j;
  }
  const blocks: BarBlock[] = [];
  let from = 0;
  let u = 0;
  list.forEach((stretch, index) => {
    const units = widths[index];
    blocks.push({ index, id: stretch.id, look: stretch.look, group: stretch.group, dashed: stretch.dashed?.some(Boolean) ?? false, from, until: stretch.until, u0: u, u1: u + units });
    from = stretch.until;
    u += units;
  });
  return { blocks, total: u, lastDay: from, least: Math.min(...widths) };
}

/** 第 day 天在轴上的第几个单位。出了两头的算两头。 */
export function unitsAt(scale: BarScale, day: number): number {
  if (day <= 0) return 0;
  if (day >= scale.lastDay) return scale.total;
  const block = scale.blocks.find((b) => day < b.until) ?? scale.blocks[scale.blocks.length - 1];
  return block.u0 + ((day - block.from) / (block.until - block.from)) * (block.u1 - block.u0);
}

/** 轴上的第 units 个单位是第几天（unitsAt 倒过来）。出了两头的算两头。 */
export function dayAt(scale: BarScale, units: number): number {
  if (units <= 0) return 0;
  if (units >= scale.total) return scale.lastDay;
  const block = scale.blocks.find((b) => units < b.u1) ?? scale.blocks[scale.blocks.length - 1];
  return block.from + ((units - block.u0) / (block.u1 - block.u0)) * (block.until - block.from);
}

/** 轴下面的一道刻度：公元哪一年，在第几个单位。 */
export interface BarTick {
  year: number;
  u: number;
}

/**
 * 每十年一道的刻度，再加最前面的一道（行迹里头一个有正月初一的年份：1037）。一道刻度就在那一个农历年正月初一的地方，
 * 所以它们之间不一样远——这是说“这条轴不匀”的一样记号。
 * 公历的行迹的那张表里一年有两行（1 月 1 日起的一行，生日起的一行）：一年只算头一行，刻度在整十的那一年的 1 月 1 日；
 * 最前面的一道是第 0 天。
 */
export function barTicks(bar: Pick<ItineraryBar, 'years'>, scale: BarScale): BarTick[] {
  const dated = bar.years.filter((row): row is [number, string, number, number] => row[2] !== null);
  return dated.filter((row, i) => i === 0 || (row[0] % 10 === 0 && row[0] !== dated[i - 1][0])).map((row) => ({ year: row[0], u: unitsAt(scale, row[2]) }));
}

/** 两道刻度至少隔得比这么远（像素）才都画：离前面画了的那一道不超过这么远的一道不画。 */
export const TICK_GAP_PX = 2;

/**
 * 哪几道刻度画出来：头一道总画；后面的，离前面画了的那一道不超过 TICK_GAP_PX 像素的不画（两道细线挨着，看上去是一道粗的）。
 * 公历的行迹最前面的一道是出生那一天，下一道是下一个整十的年份的 1 月 1 日：生在 1749 年 8 月的人，这两道哪一种栏上都只隔半个像素上下。
 * 苏轼的轴上最挨近的两道（1037、1040）在最窄的一种栏上也隔三个多像素，轴窄到 277 像素以下才挨到 2 像素：平板和电脑的栏上画的同原来一道不差
 *（tests/unit/bar-scale.test.ts 一个像素一个像素地查着）。pxPerUnit 是一个单位多少像素。
 */
export function drawnTicks(ticks: readonly BarTick[], pxPerUnit: number): BarTick[] {
  const out: BarTick[] = [];
  for (const tick of ticks) {
    const last = out[out.length - 1];
    if (!last || (tick.u - last.u) * pxPerUnit > TICK_GAP_PX) out.push(tick);
  }
  return out;
}

/** 一个年份的数字算多宽（像素）：四个黑体的数字、14 像素的字，留着小数摆是 31.9，每个字取整像素摆是 32。 */
export const YEAR_NUMERAL_PX = 32;

/**
 * 哪几道刻度下面写年份：头一道总写；后面的，离上一个写了的不到 YEAR_GAP_PX 像素就不写。
 * 头一个年份是从它那一道刻度往右写的（不往轴的左头外面探，src/styles/timebar.css 的 .bar-year.is-first），后面的都正对着自己那一道：
 * 紧跟着头一个写的那一个所以要多隔半个数字的宽（YEAR_GAP_PX + YEAR_NUMERAL_PX ÷ 2，56 像素）——两个正对着刻度的数字之间最少空着
 * 40 − 32 = 8 像素，头两个之间也不比这个少（原来隔 40 到 48 像素的时候它们是叠着的）。pxPerUnit 是一个单位多少像素。
 */
export function labelledTicks(ticks: readonly BarTick[], pxPerUnit: number): BarTick[] {
  const out: BarTick[] = [];
  for (const tick of ticks) {
    const last = out[out.length - 1];
    if (!last || (tick.u - last.u) * pxPerUnit >= YEAR_GAP_PX + (out.length === 1 ? YEAR_NUMERAL_PX / 2 : 0)) out.push(tick);
  }
  return out;
}

/**
 * 这一格画不画两道斜线（“这一格是压窄了画的”）：住下来的格子（一站的，和沙盘上有的别的地方的）够宽才画；路上的、没有他的不画。
 * band 是行迹写了 sizes.band 的那一种画法：别的地方的格子不单画（并在浅色的带子里），只有一站的格子画。
 */
export function squeezed(block: BarBlock, pxPerUnit: number, band = false): boolean {
  return (block.look === 'stop' || (!band && block.look === 'quiet')) && (block.u1 - block.u0) * pxPerUnit >= SQUEEZE_MIN_PX;
}

/**
 * 行迹写了 sizes.band 的那一种画法里的浅色带子：两次住在站里之间的各段（路上的、别的地方的、沙盘上没有他的）连成一条，
 * 从头一段的左头到最后一段的右头（单位）；first 是头一段是第几格。最前、最后不是住在站里的各段也各是一条。
 */
export function awayBands(scale: BarScale): { first: number; u0: number; u1: number }[] {
  const out: { first: number; u0: number; u1: number }[] = [];
  let open = false;
  for (const block of scale.blocks) {
    if (block.look === 'stop') open = false;
    else if (open) out[out.length - 1].u1 = block.u1;
    else {
      out.push({ first: block.index, u0: block.u0, u1: block.u1 });
      open = true;
    }
  }
  return out;
}

/** 圆点多宽（像素）。 */
export const DISC_PX = 20;

/**
 * 一站的圆点摆在哪：正对着这一站那一段的中间（圆点的中心，像素，从轴的左头量）。圆点旁边不写这一站的年份——
 * 八站的年份哪一种栏上也放不全，只写得下的几个像是散落的数字；每一站的年份在目录里已经有了。
 */
export function discAt(span: { u0: number; u1: number }, pxPerUnit: number): number {
  return ((span.u0 + span.u1) / 2) * pxPerUnit;
}

/** 一截：挨着的、落在同一站讲的年月里的各段。哪一站的，在轴上从哪到哪（单位）。 */
export interface BarRun {
  stop: string;
  u0: number;
  u1: number;
}

/**
 * 一截一截，照先后：挨着的、落在同一站讲的年月里的各段（来路加上住下来的年月）在轴上从哪到哪。
 * 一站讲的年月可以分成前后几截（校验的规则 22 第七句：每一截里至少一段是住在这一站的），那一站在这里就有几项。
 */
export function groupSpans(scale: BarScale): BarRun[] {
  const out: BarRun[] = [];
  let before: string | undefined;
  for (const block of scale.blocks) {
    if (block.group && block.group === before) out[out.length - 1].u1 = block.u1;
    else if (block.group) out.push({ stop: block.group, u0: block.u0, u1: block.u1 });
    before = block.group;
  }
  return out;
}

/** 相邻两个圆点的正中至少隔这么远（像素）。 */
export const DISC_GAP_PX = 22;

/** 轴上的一个圆点：是第几截的（从 0 数）、哪一站的，正中在哪（像素，从轴的左头量）。 */
export interface BarDisc {
  run: number;
  stop: string;
  x: number;
}

/**
 * 哪几截有圆点、各摆在哪（docs/data-spec.md“圆点摆在哪”）。runs 是各截（groupSpans 给的），pxPerUnit 是一个单位多少像素，width 是轴宽（像素）。
 *   圆点的正中要在自己那一截的上面，整个圆点要在轴里面：只能在 max(x0, 10) 到 min(x1, width − 10) 之间；相邻两个的正中至少隔 22 像素。
 *   哪几截有：摆得下的各种取法里（从左到右，每一个摆在“它那个范围的左头”和“前一个往右 22 像素”里靠右的那一处，不出它那个范围的右头），
 *   先取有圆点的站多的，一样多的取圆点多的，再一样的取这几截加起来宽的，还一样的取头一个不一样的那一截靠前的。
 *   摆在哪：从左到右各摆在自己那一截的正中（出了范围的收回来），离前一个不到 22 像素的往右挪；再从右到左，出了范围的、离后一个不到 22 像素的往左挪。
 * 各截都够宽的时候（苏轼的八站）每一个圆点正在它那一截的正中，同 discAt 给的是一个数。
 * 取法是一截一截试的（取它、不取它），先试取的：先试到的就是“头一个不一样的那一截靠前的”；后面的全取上也比不过手上最好的，这一路就不试了。
 */
export function barDiscs(runs: readonly BarRun[], pxPerUnit: number, width: number): BarDisc[] {
  const half = DISC_PX / 2;
  const tiny = 1e-9;
  const box = runs.map((run) => ({ lo: Math.max(run.u0 * pxPerUnit, half), hi: Math.min(run.u1 * pxPerUnit, width - half), mid: discAt(run, pxPerUnit), wide: (run.u1 - run.u0) * pxPerUnit }));
  const n = runs.length;
  /** 从第 i 截起，后面各截一共多宽。 */
  const rest: number[] = new Array(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) rest[i] = rest[i + 1] + box[i].wide;
  let best: { stops: number; pick: number[]; wide: number } | null = null;
  const pick: number[] = [];
  /** 取了的各截是哪几站：站 → 取了它的几截。 */
  const taken = new Map<string, number>();
  const go = (i: number, at: number, wide: number): void => {
    if (best) {
      // 后面的全取上：最多这么多站、这么多个、这么宽
      let stops = taken.size;
      const more = new Set<string>();
      for (let k = i; k < n; k++) if (!taken.has(runs[k].stop)) more.add(runs[k].stop);
      stops += more.size;
      const count = pick.length + n - i;
      if (stops < best.stops || (stops === best.stops && (count < best.pick.length || (count === best.pick.length && wide + rest[i] <= best.wide + tiny)))) return;
    }
    if (i === n) {
      best = { stops: taken.size, pick: [...pick], wide };
      return;
    }
    // 取这一截：摆得下才行
    const here = Math.max(box[i].lo, at + DISC_GAP_PX);
    if (box[i].lo <= box[i].hi && here <= box[i].hi + tiny) {
      pick.push(i);
      taken.set(runs[i].stop, (taken.get(runs[i].stop) ?? 0) + 1);
      go(i + 1, here, wide + box[i].wide);
      pick.pop();
      const left = (taken.get(runs[i].stop) ?? 1) - 1;
      if (left > 0) taken.set(runs[i].stop, left);
      else taken.delete(runs[i].stop);
    }
    // 不取这一截
    go(i + 1, at, wide);
  };
  go(0, -Infinity, 0);
  const chosen: number[] = best === null ? [] : (best as { pick: number[] }).pick;
  const x: number[] = [];
  chosen.forEach((i, k) => {
    x[k] = Math.max(Math.min(box[i].hi, Math.max(box[i].lo, box[i].mid)), k > 0 ? x[k - 1] + DISC_GAP_PX : -Infinity);
  });
  for (let k = chosen.length - 1; k >= 0; k--) x[k] = Math.min(x[k], box[chosen[k]].hi, k < chosen.length - 1 ? x[k + 1] - DISC_GAP_PX : Infinity);
  return chosen.map((i, k) => ({ run: i, stop: runs[i].stop, x: x[k] }));
}
