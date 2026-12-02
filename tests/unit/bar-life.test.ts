// 时间轴学的第二种人生：段数多、一站讲的年月分成几截、公历纪日、自己带着几个数（sizes）和“图例”里的句子（legend）的行迹。
// 在 Node 里跑，不要浏览器。样本有三份：
//   苏轼的（content/figures/su-shi/itinerary.bar.json）：新添的字段一样也没有——这里查的是它同原来一模一样；
//   一份编出来的短的公历行迹（tests/content/fixtures/gregorian/figures/walker/itinerary.bar.json，工具做的，十一段，一站分两截）；
//   一份编出来的长的（tests/support/madeUpLife.ts 现做的，二百七十二段，八站十一截）。
// 钟、下一帧、定时器、沙盘栏都是这里交进去的假的（同 tests/unit/bar-state.test.ts 的那一套一样）。

import { describe, expect, it } from 'vitest';
import type { ItineraryBar } from '../../src/domain/itinerary';
import { noteLines } from '../../src/timebar/BarNote';
import { BAR_GREGORIAN_TEXT } from '../../src/timebar/barGregorianText';
import { BAR_NOTE_TEXT } from '../../src/timebar/barNoteText';
import { DEFAULT_UNITS, OTHER_MIN_UNITS, ROAD_UNITS, STAY_MIN_UNITS, awayBands, barDiscs, barScale, barTicks, blockUnits, dayAt, discAt, groupSpans, squeezed, unitsAt } from '../../src/timebar/barScale';
import type { BarDisc, BarRun } from '../../src/timebar/barScale';
import { PLAY_GAP_MAX_MS, PLAY_RUN_MIN_S, PLAY_UNITS_A_SECOND, barControl, gapMaxMs, sectionAt } from '../../src/timebar/barState';
import type { BarEnv, BarSection, PaneReport } from '../../src/timebar/barState';
import { barStore } from '../../src/timebar/barStore';
import { stretchIndexAt } from '../../src/timebar/barWhere';
import { wordsAt } from '../../src/timebar/barWords';
import { fitProblems, fontsFor, roomsOf, textWidth } from '../support/barFit';
import type { GlyphPlacing } from '../support/barFit';
import { BAR_PANES } from '../support/barPanes';
import { gregorianDate, gregorianDay } from '../support/itineraryTool';
import { MADE_UP_RUNS, MADE_UP_SIZES, madeUpBar, madeUpSections } from '../support/madeUpLife';
import { readBytes } from '../support/readBytes';

/** 编出来的长行迹在六种栏上（909、553、738、994、769、526）的圆点，从左到右；和各种栏上没有圆点的是第几截（从 0 数）。 */
const FROZEN_DISCS: string[] = ['一 二 一 三 四 五 六 五 八 七 八', '一 二 一 三 四 六 五 八 七 八', '一 二 一 三 四 五 六 五 八 七 八', '一 二 一 三 四 五 六 五 八 七 八', '一 二 一 三 四 五 六 五 八 七 八', '一 二 一 三 四 六 五 八 七 八'];
const FROZEN_WITHOUT: number[][] = [[], [5], [], [], [], [5]];

const readJson = <T>(path: string): T => JSON.parse(new TextDecoder().decode(readBytes(path))) as T;
const su = readJson<ItineraryBar>('content/figures/su-shi/itinerary.bar.json');
const suSections = readJson<{ sections: BarSection[] }>('content/figures/su-shi/scenes/route.json').sections;
const walker = readJson<ItineraryBar>('tests/content/fixtures/gregorian/figures/walker/itinerary.bar.json');
const walkerSections = readJson<{ sections: BarSection[] }>('tests/content/fixtures/gregorian/figures/walker/scenes/route.json').sections;
const long = madeUpBar();
const longSections: BarSection[] = madeUpSections();

/** 一份行迹里挨着的、落在同一站讲的年月里的各段：一截一截，各从第几段到第几段。 */
const runsOf = (bar: ItineraryBar): { stop: string; first: number; last: number }[] => {
  const out: { stop: string; first: number; last: number }[] = [];
  bar.stretches.forEach((stretch, i) => {
    const before = out[out.length - 1];
    if (stretch.group === undefined) return;
    if (before && before.stop === stretch.group && before.last === i - 1) before.last = i;
    else out.push({ stop: stretch.group, first: i, last: i });
  });
  return out;
};
const startOf = (bar: ItineraryBar, i: number): number => (i === 0 ? 0 : bar.stretches[i - 1].until);

let made = 0;
/** 搭一条时间轴：假的钟和假的沙盘栏。 */
function rig(bar: ItineraryBar, sections: readonly BarSection[], options: { calm?: boolean; pane?: Partial<PaneReport> } = {}) {
  const store = barStore(`第二种人生/${++made}`);
  let clock = 0;
  let ids = 1;
  const frames = new Map<number, () => void>();
  const timers = new Map<number, { at: number; run: () => void }>();
  const pane: PaneReport = { section: sections[0].heading, figure: true, moved: false, ...options.pane };
  const goals: string[] = [];
  const env: BarEnv = {
    now: () => clock,
    frame: (run) => {
      frames.set(ids, run);
      return ids++;
    },
    cancelFrame: (id) => void frames.delete(id),
    later: (run, ms) => {
      timers.set(ids, { at: clock + ms, run });
      return ids++;
    },
    cancelLater: (id) => void timers.delete(id),
    calm: options.calm === true,
    pane: () => ({ ...pane }),
    goal: (heading) => void goals.push(heading),
    reset: () => {
      pane.moved = false;
    },
  };
  const control = barControl(bar, sections, store, env);
  const ring = (): void => {
    for (const [id, timer] of [...timers]) {
      if (timer.at > clock + 1e-9) continue;
      timers.delete(id);
      timer.run();
    }
  };
  /** 钟走 ms 毫秒，分 steps 步；每一步先响到点的定时器，再画约好的那一帧。 */
  const advance = (ms: number, steps = 1): void => {
    for (let i = 0; i < steps; i++) {
      clock += ms / steps;
      ring();
      for (const [id, run] of [...frames]) {
        frames.delete(id);
        run();
      }
    }
  };
  /** 钟走 ms 毫秒，这一阵一帧也不画。 */
  const wait = (ms: number): void => {
    clock += ms;
    ring();
  };
  return { store, control, pane, goals, advance, wait, clock: () => clock };
}

/** 沙盘栏怎么跟着换节：过这么多毫秒换好（told：换好的时候叫不叫 paneChanged）；一直不换。 */
type Follow = { after: number; told: boolean } | 'never';
/**
 * 从出生那一天按“播放”，一直到它自己停下。返回：哪几段至少有一帧显示出来、圆钮一帧最多走了几个单位、停下的时候是不是在最后一天、
 * 一路上向沙盘栏报的各节、钟一共走了多少毫秒。
 */
function life(bar: ItineraryBar, sections: readonly BarSection[], gap: (n: number, asked: boolean) => number, follow: Follow, figure = true) {
  const t = rig(bar, sections, { pane: { figure } });
  const shown = new Set<number>();
  let before = 0;
  let widest = 0;
  const see = (): void => {
    const at = unitsAt(t.control.scale, t.store.get().day);
    shown.add(stretchIndexAt(bar, t.store.get().day));
    widest = Math.max(widest, at - before);
    before = at;
  };
  let heard = 0;
  let due: { left: number; section: string } | null = null;
  let frames = 0;
  t.control.play();
  see();
  while (t.store.get().playing && frames < 600_000) {
    const asked = t.goals.length > heard;
    if (asked) {
      heard = t.goals.length;
      if (follow !== 'never') due = { left: follow.after, section: t.goals[heard - 1] };
    }
    let ms = gap(frames, asked);
    if (due && due.left <= ms) {
      t.wait(due.left);
      ms -= due.left;
      t.pane.section = due.section;
      if (follow !== 'never' && follow.told) {
        t.control.paneChanged();
        see();
      }
      due = null;
    } else if (due) due.left -= ms;
    t.advance(ms);
    frames += 1;
    see();
  }
  const lastDay = bar.stretches[bar.stretches.length - 1].until;
  return { shown, frames, widest, ended: !t.store.get().playing && t.store.get().day === lastDay, goals: t.goals, ms: t.clock() };
}
const dice = (seed: number): (() => number) => {
  let x = seed >>> 0;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
};

describe('编出来的长行迹是说好的那个样子（tests/support/madeUpLife.ts）', () => {
  it('二百七十二段，八站十一截（一 二 一 三 四 五 六 五 八 七 八），一段接着一段；每一回做出来的一模一样；公历，带着 sizes、legend、wide、playIn、name', () => {
    expect(long.stretches.length).toBe(272);
    expect(JSON.stringify(madeUpBar())).toBe(JSON.stringify(long));
    const runs = runsOf(long);
    expect(runs.map((run) => run.stop)).toEqual(MADE_UP_RUNS.map((stop) => `m${stop + 1}`));
    // 每一段都落在一截里（没有哪一站都不讲的年月），每一截里至少一段是住在这一站的
    expect(long.stretches.every((stretch) => stretch.group !== undefined)).toBe(true);
    for (const run of runs) expect(long.stretches.slice(run.first, run.last + 1).some((stretch) => stretch.look === 'stop'), run.stop).toBe(true);
    let before = 0;
    for (const stretch of long.stretches) {
      expect(stretch.until, stretch.id).toBeGreaterThan(before + 1);
      before = stretch.until;
    }
    expect(new Set(long.stretches.map((stretch) => stretch.id)).size).toBe(272);
    expect(long.dating).toBe('gregorian');
    expect(long.sizes).toEqual(MADE_UP_SIZES);
    expect(Object.keys(long.legend ?? {})).toEqual(['figure', 'scale', 'narrow', 'names', 'moves', 'ages', 'camera', 'discs']);
    expect(long.stretches.filter((stretch) => stretch.wide).length).toBe(6);
    expect(long.stretches.filter((stretch) => stretch.playIn !== undefined).map((stretch) => stretch.playIn)).toEqual(['m1', 'm3', 'whole', 'whole', 'whole', 'whole']);
    expect(long.stretches.filter((stretch) => stretch.name !== undefined).length).toBeGreaterThan(30);
    expect(long.stretches.some((stretch) => stretch.look === 'off')).toBe(false);
    // 年月的表：从第 0 天、0 岁起，每一个 1 月 1 日、每一个生日一行，周岁在生日加一
    expect(long.years[0]).toEqual([1751, '', 0, 0]);
    expect(long.years[1]).toEqual([1752, '', 303, 0]);
    expect(long.years[2]).toEqual([1752, '', 366, 1]);
    for (let i = 1; i < long.years.length; i++) expect(long.years[i][2] as number, String(i)).toBeGreaterThan(long.years[i - 1][2] as number);
    expect(long.years[long.years.length - 1][3]).toBe(83);
    // 标题、句子的长短同第二位人物的规矩一样：“在哪”最多十二个字
    expect(Math.max(...long.stretches.map((stretch) => stretch.label.length))).toBeLessThanOrEqual(12);
  });
});

describe('每一段多宽、播放多快，照这一份行迹自己的数；没有写的照原来的', () => {
  it('没有写 sizes 的（苏轼的那一份）：每一格同原来的算法一格不差——路 5，住在一站 max(3, 2·√年数)，别的 max(1, 1.5·√年数)，没有哪一截放宽', () => {
    expect(su.sizes).toBeUndefined();
    expect(DEFAULT_UNITS).toEqual([ROAD_UNITS, STAY_MIN_UNITS, 2, OTHER_MIN_UNITS, 1.5]);
    const scale = barScale(su);
    let from = 0;
    let u = 0;
    su.stretches.forEach((stretch, i) => {
      const years = (stretch.until - from) / 365.25;
      const units = stretch.look === 'road' ? 5 : stretch.look === 'stop' ? Math.max(3, 2 * Math.sqrt(years)) : Math.max(1, 1.5 * Math.sqrt(years));
      expect([scale.blocks[i].u0, scale.blocks[i].u1], stretch.id).toEqual([u, u + units]);
      from = stretch.until;
      u += units;
    });
    expect(scale.total).toBe(u);
    expect(scale.least).toBe(1);
  });

  it('写了 sizes.units 的：路是第一个数，住在一站 max(第二个, 第三个·√年数)，别的 max(第四个, 第五个·√年数)', () => {
    const units = [1.25, 1.5, 3, 1, 1.25];
    expect(blockUnits('road', 400, units)).toBe(1.25);
    expect(blockUnits('stop', 30, units)).toBe(1.5);
    expect(blockUnits('stop', 365.25 * 4, units)).toBeCloseTo(6, 10);
    expect(blockUnits('quiet', 30, units)).toBe(1);
    expect(blockUnits('off', 365.25 * 4, units)).toBeCloseTo(2.5, 10);
    // 不交这五个数就是原来的
    expect(blockUnits('road', 400)).toBe(5);
    for (const bar of [walker, long]) {
      const scale = barScale({ stretches: bar.stretches, sizes: { ...bar.sizes!, runMin: 0 } });
      bar.stretches.forEach((stretch, i) => {
        expect(scale.blocks[i].u1 - scale.blocks[i].u0, stretch.id).toBeCloseTo(blockUnits(stretch.look, stretch.until - startOf(bar, i), bar.sizes!.units), 9);
      });
    }
  });

  it('sizes.runMin：一截加起来不到这么多单位的，每一段照同一个倍数放宽到正好这么多；够的不动；轴上还是一格接着一格', () => {
    for (const [name, bar, shortRuns] of [
      ['编出来的短的', walker, [0, 1]],
      ['编出来的长的', long, [1, 4, 5, 6, 7, 9]],
    ] as const) {
      const natural = barScale({ stretches: bar.stretches, sizes: { ...bar.sizes!, runMin: 0 } });
      const scale = barScale(bar);
      const runs = runsOf(bar);
      const stretched: number[] = [];
      runs.forEach((run, r) => {
        const width = scale.blocks[run.last].u1 - scale.blocks[run.first].u0;
        const before = natural.blocks[run.last].u1 - natural.blocks[run.first].u0;
        if (before < 11) {
          stretched.push(r);
          expect(width, `${name} 第 ${r + 1} 截`).toBeCloseTo(11, 9);
          // 这一截里每一段同原来的比都是同一个倍数
          for (let i = run.first; i <= run.last; i++) expect((scale.blocks[i].u1 - scale.blocks[i].u0) / (natural.blocks[i].u1 - natural.blocks[i].u0), bar.stretches[i].id).toBeCloseTo(11 / before, 9);
        } else {
          expect(width, `${name} 第 ${r + 1} 截`).toBeCloseTo(before, 9);
        }
      });
      expect(stretched, name).toEqual(shortRuns);
      for (let i = 1; i < scale.blocks.length; i++) expect(scale.blocks[i].u0, bar.stretches[i].id).toBe(scale.blocks[i - 1].u1);
      expect(scale.total).toBe(scale.blocks[scale.blocks.length - 1].u1);
      // 最窄的一格：放宽以后量
      expect(scale.least).toBeCloseTo(Math.min(...scale.blocks.map((block) => block.u1 - block.u0)), 9);
    }
    // 苏轼的那一份没有 runMin：每一截都是原来那么宽（上一条查的每一格）
    expect(groupSpans(barScale(su)).length).toBe(8);
  });

  it('sizes.runMin 只放宽一截一截的年月：不在哪一站讲的年月里的各段，加起来再窄也不放宽', () => {
    // 编出来的短的一份里第二截（丑泉讲的年月）原来不到 11 个单位、是放宽了的；把这几段从丑泉名下拿出来（不算在哪一站讲的年月里）
    const second = runsOf(walker)[1];
    const loose: ItineraryBar = { ...walker, stretches: walker.stretches.map((stretch, i) => (i >= second.first && i <= second.last ? (({ group: _gone, ...rest }) => rest)(stretch) : stretch)) };
    const natural = barScale({ stretches: loose.stretches, sizes: { ...loose.sizes!, runMin: 0 } });
    const scale = barScale(loose);
    let sum = 0;
    for (let i = second.first; i <= second.last; i++) {
      expect(scale.blocks[i].group, loose.stretches[i].id).toBeUndefined();
      expect(scale.blocks[i].u1 - scale.blocks[i].u0, loose.stretches[i].id).toBeCloseTo(natural.blocks[i].u1 - natural.blocks[i].u0, 12);
      sum += scale.blocks[i].u1 - scale.blocks[i].u0;
    }
    // 这几段加起来不到 11 个单位（算在一站名下的时候就放宽了），现在照原样
    expect(sum).toBeLessThan(11);
    // 别的截照旧：头一截不到 11 的还是放宽到 11
    const first = runsOf(loose)[0];
    expect(scale.blocks[first.last].u1 - scale.blocks[first.first].u0).toBeCloseTo(11, 9);
  });

  it('两帧之间最多算多久跟着这一份里最窄的一格走：最窄的一格不是 1 个单位的行迹，算出来的是它自己的数', () => {
    // 五个数都不小于 2：最窄的一格是 2 个单位（不是 1）；每秒 4 个单位
    const wideUnits: ItineraryBar = { ...walker, sizes: { ...walker.sizes!, units: [3, 4, 2, 2, 1.5], runMin: 0, pace: 4 } };
    const scale = barScale(wideUnits);
    const narrowest = Math.min(...wideUnits.stretches.map((stretch, i) => blockUnits(stretch.look, stretch.until - startOf(wideUnits, i), wideUnits.sizes!.units)));
    expect(narrowest).toBeGreaterThanOrEqual(2);
    expect(scale.least).toBe(narrowest);
    const t = rig(wideUnits, walkerSections);
    expect(t.control.pace).toBe(4);
    // 最窄的一格照每秒 4 个单位走完要的时间少一毫秒（最窄的一格要是当成 1 个单位，就成了 249）
    expect(t.control.gapMax).toBeCloseTo((narrowest * 1000) / 4 - 1, 9);
    expect(t.control.gapMax).toBeGreaterThan(498);
    expect((t.control.pace * t.control.gapMax) / 1000).toBeLessThan(narrowest);
  });

  it('sizes.pace 是播放时每秒走几个单位；两帧之间最多算多久，是照这一份里最窄的一格和这个速度算的：苏轼的正好是原来写死的 799 毫秒，编出来的两份是 399 毫秒', () => {
    const suRig = rig(su, suSections);
    expect(suRig.control.pace).toBe(PLAY_UNITS_A_SECOND);
    expect(suRig.control.gapMax).toBe(PLAY_GAP_MAX_MS);
    expect(suRig.control.gapMax).toBe(799);
    expect(gapMaxMs({ least: 1 }, 1.25)).toBe(799);
    for (const [bar, sections] of [
      [walker, walkerSections],
      [long, longSections],
    ] as const) {
      const t = rig(bar, sections);
      expect(t.control.pace).toBe(2.5);
      expect(t.control.scale.least).toBe(1);
      expect(t.control.gapMax).toBe(399);
      // 隔得最久的一帧，圆钮走的比最窄的一格短；多算一毫秒就同它一样长了
      expect((t.control.pace * t.control.gapMax) / 1000).toBeLessThan(t.control.scale.least - 1e-6);
      expect((t.control.pace * (t.control.gapMax + 1)) / 1000).toBeGreaterThanOrEqual(t.control.scale.least);
    }
    // 照钟走：每秒 2.5 个单位，画得多画得少都一样；隔得太久的一帧只算 399 毫秒
    const run = (ms: number, frames: number): number => {
      const t = rig(long, longSections, { pane: { section: longSections[1].heading } });
      t.control.play();
      t.advance(ms, frames);
      return unitsAt(t.control.scale, t.store.get().day);
    };
    expect(run(2000, 8)).toBeCloseTo(5, 9);
    expect(run(2000, 100)).toBeCloseTo(5, 9);
    expect(run(2000, 1)).toBeCloseTo((2.5 * 399) / 1000, 9);
  });

  it('编出来的长行迹从头播到尾，两帧之间隔 16 毫秒到 5 秒，沙盘栏跟得快、跟得慢、不跟：二百七十二段每一段至少有一帧显示出来，圆钮一帧走的不超过最窄的一格', { timeout: 120_000 }, () => {
    const scale = barScale(long);
    const follows: [string, Follow, boolean][] = [
      ['沙盘栏马上换好', { after: 0, told: true }, true],
      ['沙盘栏过 2.2 秒换好，换好就说', { after: 2200, told: true }, true],
      ['沙盘栏过 2.2 秒换好，不说', { after: 2200, told: false }, true],
      ['沙盘栏一直摆着全程', 'never', true],
      ['放着图片，栏不换', 'never', false],
    ];
    const gaps: [string, (n: number, asked: boolean) => number][] = [
      ...[16.7, 100, 250, 398, 399, 400, 401, 640, 800, 1000, 2000, 5000].map((ms): [string, (n: number, asked: boolean) => number] => [`每两帧隔 ${ms} 毫秒`, () => ms]),
      ['每回换节以后停住 3 秒', (_, asked) => (asked ? 3000 : 16.7)],
      ...[1, 2, 3].map((seed): [string, (n: number, asked: boolean) => number] => {
        const roll = dice(seed);
        return [`忽长忽短（种子 ${seed}）`, () => 16 + roll() * 4984];
      }),
    ];
    const bad: string[] = [];
    let widest = 0;
    for (const [how, follow, figure] of follows) {
      for (const [name, gap] of gaps) {
        const got = life(long, longSections, gap, follow, figure);
        widest = Math.max(widest, got.widest);
        const lost = long.stretches.filter((_, i) => !got.shown.has(i)).map((stretch) => stretch.id);
        if (lost.length > 0) bad.push(`${how}，${name}：没有显示 ${lost.join('、')}`);
        if (!got.ended) bad.push(`${how}，${name}：没有播到最后一天（画了 ${got.frames} 帧）`);
        if (got.widest > scale.least) bad.push(`${how}，${name}：有一帧圆钮走了 ${got.widest} 个单位，比最窄的一格（${scale.least}）还宽`);
      }
    }
    expect(bad).toEqual([]);
    // 确实有迟到的帧走满了那一步
    expect(widest).toBeGreaterThan(((2.5 * 399) / 1000) * 0.999);
  });
});

describe('轴的另一种画法（sizes.band）里的两样算法：哪几段连成浅色的一条，哪几格画两道斜线', () => {
  it('浅色的一条从一次住在站里的后面到下一次住在站里的前面；最前、最后不是住在站里的各段也各是一条；住在站里的两段挨着的，中间没有浅色的', () => {
    const made = (looks: string): ItineraryBar['stretches'] => [...looks].map((look, i) => ({ id: `x${i}`, look: look === 's' ? 'stop' : look === 'r' ? 'road' : look === 'q' ? 'quiet' : 'off', label: '', says: '', until: (i + 1) * 10, group: 'g' }));
    const bands = (looks: string): number[][] => {
      const scale = barScale({ stretches: made(looks) });
      return awayBands(scale).map((away) => [away.first, scale.blocks.findIndex((block) => block.u1 === away.u1)]);
    };
    // r 路上，q 别的地方，o 沙盘上没有他，s 住在站里：每一条从第几格到第几格
    expect(bands('srqrs')).toEqual([[1, 3]]);
    expect(bands('rqsrrsqo')).toEqual([[0, 1], [3, 4], [6, 7]]);
    expect(bands('ssrs')).toEqual([[2, 2]]);
    expect(bands('sss')).toEqual([]);
    expect(bands('rqo')).toEqual([[0, 2]]);
  });

  it('两道斜线：平常的画法里住下来的格子（一站的、别的地方的）够 10 像素宽的都画；这一种画法里别的地方的格子并在带子里，不画，只有一站的格子画', () => {
    const scale = barScale({ stretches: [
      { id: 'a', look: 'stop', label: '', says: '', until: 3000, group: 'g' },
      { id: 'b', look: 'quiet', label: '', says: '', until: 9000, group: 'g' },
      { id: 'c', look: 'road', label: '', says: '', until: 9010, group: 'g' },
      { id: 'd', look: 'off', label: '', says: '', until: 15000 },
    ] });
    const [stay, quiet, road, off] = scale.blocks;
    // 每个单位 5 像素：四格都比 10 像素宽
    for (const block of scale.blocks) expect((block.u1 - block.u0) * 5, block.id).toBeGreaterThan(10);
    expect([stay, quiet, road, off].map((block) => squeezed(block, 5))).toEqual([true, true, false, false]);
    expect([stay, quiet, road, off].map((block) => squeezed(block, 5, true))).toEqual([true, false, false, false]);
    // 不够 10 像素宽的哪一种画法都不画
    expect(squeezed(stay, 9.9 / (stay.u1 - stay.u0), true)).toBe(false);
    expect(squeezed(stay, 10 / (stay.u1 - stay.u0), true)).toBe(true);
  });
});

describe('公历的行迹的第一行：公元年只写一次，周岁；刻度每十年一道', () => {
  /** 第 day 天是公历的哪年、哪月、哪日（day0 是第 0 天）。 */
  const dateOf = (bar: ItineraryBar, day: number): [number, number, number] => {
    const [y, m, d] = bar.day0.split('-').map(Number);
    return gregorianDate(gregorianDay(y, m, d) + Math.floor(day));
  };

  it('年份是“1802年”（没有年名，没有括号），岁数是“3岁”（周岁，生日那一天长一岁），“在哪”是这一段的；过第一个生日以前岁数是“不满1岁”；给读屏念的那一句照样', () => {
    for (const bar of [walker, long]) {
      const [, birthMonth, birthDay] = dateOf(bar, 0);
      const lastDay = bar.stretches[bar.stretches.length - 1].until;
      for (let day = 0.5; day < lastDay; day += 61.3) {
        const words = wordsAt(bar, day);
        const [y, m, d] = dateOf(bar, day);
        const stretch = bar.stretches[stretchIndexAt(bar, day)];
        expect(words.year, `${bar.name} 第 ${day} 天`).toBe(`${y}年`);
        // 周岁：过了今年的生日是今年减出生那一年，没过的再减一
        const full = y - dateOf(bar, 0)[0] - (m < birthMonth || (m === birthMonth && d < birthDay) ? 1 : 0);
        expect(words.age, `${bar.name} 第 ${day} 天`).toBe(full > 0 ? `${full}岁` : '不满1岁');
        expect(words.label).toBe(stretch.label);
        expect(words.says).toBe(stretch.says);
        expect(words.spoken).toBe(`${y}年，${full > 0 ? `${full}岁` : '不满1岁'}，${stretch.label}。${stretch.says}。`);
        expect(words.year + words.age).not.toMatch(/[（）虚]/);
      }
    }
    // 生日的前一天、生日那一天（编出来的短的一份：6 月 1 日生）
    expect(wordsAt(walker, 364.9).age).toBe('不满1岁');
    expect(wordsAt(walker, 0.01).age).toBe('不满1岁');
    expect(wordsAt(walker, 365).age).toBe('1岁');
    expect(wordsAt(walker, 730).age).toBe('2岁');
    // 1 月 1 日换年份，不长岁数
    expect([wordsAt(walker, 213.9).year, wordsAt(walker, 214).year]).toEqual(['1799年', '1800年']);
    expect([wordsAt(walker, 578.9).age, wordsAt(walker, 579).age]).toEqual(['1岁', '1岁']);
    // 最前、最后两个位置是 first、last 的两行字，年份和岁数照那一天的
    expect(wordsAt(walker, 0)).toMatchObject({ year: '1799年', age: '不满1岁', label: walker.first.label, says: walker.first.says });
    expect(wordsAt(walker, 0).spoken).toBe(`1799年，不满1岁，${walker.first.label}。${walker.first.says}。`);
    expect(wordsAt(walker, 99999)).toMatchObject({ year: '1804年', age: '5岁', label: walker.last.label, says: walker.last.says });
    // 只放图片的栏上最前一个位置的第二行多半句（同原来一样）
    expect(wordsAt(walker, 0, true).says).toBe(`${walker.first.says}；图片上没有他的小像`);
    expect(wordsAt(walker, 400, true).says).toBe(walker.stretches[0].says);
  });

  it('没有写 dating 的（苏轼的那一份）第一行同原来一样：年名、括号里的公元年、虚岁', () => {
    expect(su.dating).toBeUndefined();
    expect(wordsAt(su, 0)).toMatchObject({ year: '景祐三年（1037年1月）', age: '虚岁一岁', label: '生在眉州' });
    const day = su.years.find((row) => row[0] === 1082)![2] as number;
    expect(wordsAt(su, day + 100)).toMatchObject({ year: '元丰五年（1082）', age: '虚岁四十七' });
    expect(wordsAt(su, day + 100).spoken.startsWith('元丰五年，1082 年，虚岁四十七，')).toBe(true);
  });

  it('刻度：最前面一道在第 0 天，后面是每一个整十的公元年的 1 月 1 日——那张表里一年有两行，一年只算头一行，没有重的；苏轼的照原来', () => {
    for (const bar of [walker, long]) {
      const scale = barScale(bar);
      const ticks = barTicks(bar, scale);
      const years = ticks.map((tick) => tick.year);
      expect(new Set(years).size, bar.name).toBe(years.length);
      const [bornYear] = dateOf(bar, 0);
      const [diedYear] = dateOf(bar, scale.lastDay);
      const tens: number[] = [];
      for (let year = bornYear + 1; year <= diedYear; year++) if (year % 10 === 0) tens.push(year);
      expect(years, bar.name).toEqual([bornYear, ...tens]);
      expect(ticks[0].u).toBe(0);
      ticks.slice(1).forEach((tick) => {
        const day = dayAt(scale, tick.u);
        expect(dateOf(bar, day + 1e-6), `${bar.name} ${tick.year}`).toEqual([tick.year, 1, 1]);
      });
      for (let i = 1; i < ticks.length; i++) expect(ticks[i].u).toBeGreaterThan(ticks[i - 1].u);
    }
    expect(barTicks(long, barScale(long)).map((tick) => tick.year)).toEqual([1751, 1760, 1770, 1780, 1790, 1800, 1810, 1820, 1830]);
    expect(barTicks(walker, barScale(walker)).map((tick) => tick.year)).toEqual([1799, 1800]);
    // 苏轼的：头一个有正月初一的年份，后面每一个整十的年份（同 tests/unit/bar-scale.test.ts 查的是一样的）
    const his = barTicks(su, barScale(su)).map((tick) => tick.year);
    expect(his).toEqual([1037, 1040, 1050, 1060, 1070, 1080, 1090, 1100]);
  });
});

describe('“图例”里的句子：行迹自己写了哪一句，那一句站在固定的同一件事的那一句的地方', () => {
  const FIXED = BAR_NOTE_TEXT;

  it('没有写 legend 的（苏轼的那一份）还是原来的八句，先后也是原来的；放着图片的时候头一句换成说图片的那一句，说那几处名字的一句不说', () => {
    expect(su.legend).toBeUndefined();
    const spots = [...new Set(su.stretches.flatMap((stretch) => (stretch.spot ? [stretch.spot[2]] : [])))].join('、');
    expect(noteLines(su, false)).toEqual([FIXED.figure('苏轼'), FIXED.scale, FIXED.even, FIXED.spots(spots), FIXED.off, FIXED.west, FIXED.camera, FIXED.discs('八')]);
    expect(noteLines(su, true)).toEqual([FIXED.pictures, FIXED.scale, FIXED.even, FIXED.off, FIXED.west, FIXED.camera, FIXED.discs('八')]);
  });

  it('只写了两句的（编出来的短的一份：figure、ages）：这两句是它自己的，别的还是固定的；公历的行迹不印讲农历年和括号的那一句，它的位置上是 ages；没有“沙盘上没有他”的一段，讲空着的虚线格子的那一句不印', () => {
    expect(Object.keys(walker.legend ?? {})).toEqual(['figure', 'ages']);
    expect(noteLines(walker, false)).toEqual([walker.legend!.figure, FIXED.scale, FIXED.even, FIXED.spots('辰关'), walker.legend!.ages, FIXED.camera, FIXED.discs('二')]);
    // 放着图片：头一句是固定的那一句（不是它自己的 figure），说名字的一句不说
    expect(noteLines(walker, true)).toEqual([FIXED.pictures, FIXED.scale, FIXED.even, walker.legend!.ages, FIXED.camera, FIXED.discs('二')]);
    for (const line of noteLines(walker, false)) expect(line).not.toBe(FIXED.west);
  });

  it('八句都写了的（编出来的长的一份）：九句，照 figure、scale、narrow、固定的“匀着走”那一句、names、moves、ages、camera、discs 的先后；even 写了也不用（总是固定的那一句）', () => {
    const own = long.legend!;
    expect(noteLines(long, false)).toEqual([own.figure, own.scale, own.narrow, FIXED.even, own.names, own.moves, own.ages, own.camera, own.discs]);
    expect(noteLines(long, true)).toEqual([FIXED.pictures, own.scale, own.narrow, FIXED.even, own.moves, own.ages, own.camera, own.discs]);
    const withEven: ItineraryBar = { ...long, legend: { ...own, even: '这一句不该印出来' } };
    expect(noteLines(withEven, false)).toEqual(noteLines(long, false));
  });

  it('讲空着的虚线格子的那一句只在行迹里有“沙盘上没有他”的一段的时候印；公历的行迹没有写 ages 的，那个位置上什么也不印', () => {
    const off: ItineraryBar = { ...walker, legend: { figure: walker.legend!.figure }, stretches: walker.stretches.map((stretch, i) => (i === 5 ? { id: stretch.id, look: 'off', label: stretch.label, says: stretch.says, until: stretch.until, group: stretch.group } : stretch)) };
    expect(noteLines(off, false)).toEqual([walker.legend!.figure, FIXED.scale, FIXED.even, FIXED.spots('辰关'), FIXED.off, FIXED.camera, FIXED.discs('二')]);
    // 苏轼的那一份里去掉每一段“沙盘上没有他”的：那一句就不印了
    const never: ItineraryBar = { ...su, stretches: su.stretches.filter((stretch) => stretch.look !== 'off') };
    expect(noteLines(never, false)).not.toContain(FIXED.off);
    expect(noteLines(su, false)).toContain(FIXED.off);
  });
});

describe('看哪一节：停着的时候看这一段所在那一截的那一站，写了 wide 的看全程；播放只在走进另一截的时候换', () => {
  const WHOLE = longSections[0].heading;
  const headingOfStop = (stop: string): string => longSections.find((section) => section.stop === stop)!.heading;
  const mid = (bar: ItineraryBar, i: number): number => (startOf(bar, i) + bar.stretches[i].until) / 2;
  /** 从头播到尾（沙盘栏马上跟上），一路上报的各节。 */
  const told = (bar: ItineraryBar, sections: readonly BarSection[]): string[] => life(bar, sections, () => 16.7, { after: 0, told: true }).goals;

  it('停着：每一段是它那一截的那一站的那一节；写了 wide 的一段是全程。按“下一段”停到写了 wide 的一段上报的是全程，再按一下离开它，报回那一站的那一节；拖到那里放手、按键停手也一样', () => {
    const wide = long.stretches.findIndex((stretch) => stretch.wide);
    expect(wide).toBeGreaterThan(0);
    long.stretches.forEach((stretch, i) => {
      expect(sectionAt(long, longSections, mid(long, i)), stretch.id).toBe(stretch.wide ? WHOLE : headingOfStop(stretch.group!));
    });
    // 写了 wide 的三段挨着（去的路、在外面住、回来的路），前后都是住在站里的
    expect([long.stretches[wide - 1].look, long.stretches[wide + 3].look]).toEqual(['stop', 'stop']);
    const home = headingOfStop(long.stretches[wide].group!);
    const t = rig(long, longSections, { pane: { section: home } });
    t.store.set({ day: startOf(long, wide - 1) });
    t.control.step(1);
    expect(t.goals).toEqual([WHOLE]);
    t.control.step(1);
    t.control.step(1);
    t.control.step(1);
    expect(t.goals).toEqual([WHOLE, WHOLE, WHOLE, home]);
    // 拖：按在写了 wide 的一段上、放手
    const d = rig(long, longSections, { pane: { section: home } });
    d.control.press(unitsAt(d.control.scale, mid(long, wide + 1)));
    d.control.release();
    expect(d.goals[d.goals.length - 1]).toBe(WHOLE);
    // 按键：停手 350 毫秒以后报
    const k = rig(long, longSections, { pane: { section: home } });
    k.store.set({ day: startOf(long, wide - 1) });
    k.control.key('PageUp');
    k.advance(400);
    expect(k.goals[k.goals.length - 1]).toBe(WHOLE);
    // 没有写 wide 的行迹（苏轼的、编出来的短的）：同原来一样，这一段落在哪一站就是哪一站的那一节，不在哪一站里的是全程
    su.stretches.forEach((stretch, i) => {
      expect(sectionAt(su, suSections, mid(su, i)), stretch.id).toBe((suSections.find((section) => stretch.group !== undefined && section.stop === stretch.group) ?? suSections[0]).heading);
    });
  });

  it('播放（编出来的长行迹，十一截）：走进播得满五秒的一截看它那一站；不满五秒的，playIn 写的那一站的那一节正摆着就不换，写着 whole 的换到全程——一共换六回；一截里面从不换，走过写了 wide 的几段也不换', () => {
    const scale = barScale(long);
    const seconds = groupSpans(scale).map((run) => (run.u1 - run.u0) / 2.5);
    // 哪几截不满五秒：第二、五、六、七、八、十截（都放宽到了 11 个单位：4.4 秒）
    expect(seconds.map((s) => s < PLAY_RUN_MIN_S)).toEqual([false, true, false, false, true, true, true, true, false, true, false]);
    expect(PLAY_RUN_MIN_S).toBe(5);
    expect(told(long, longSections)).toEqual([headingOfStop('m1'), headingOfStop('m3'), WHOLE, headingOfStop('m8'), WHOLE, headingOfStop('m8')]);
    // 沙盘栏跟得慢（2.2 秒）、不说，报的也是这六回
    expect(life(long, longSections, () => 16.7, { after: 2200, told: false }).goals).toEqual(told(long, longSections));
  });

  it('播放：不满五秒的一截没有写 playIn 的换到全程；playIn 写的那一站的那一节没有摆着的（读者是从这一截里开始播的）也换到全程', () => {
    const bare: ItineraryBar = { ...long, stretches: long.stretches.map(({ playIn: _gone, ...stretch }) => stretch) };
    expect(told(bare, longSections)).toEqual([headingOfStop('m1'), WHOLE, headingOfStop('m1'), headingOfStop('m3'), WHOLE, headingOfStop('m8'), WHOLE, headingOfStop('m8')]);
    // 从第二截（不满五秒，playIn 是第一站）的头一段的中间按“播放”：摆着的是第二站自己的那一节，不是第一站的——换到全程
    const runs = runsOf(long);
    const t = rig(long, longSections, { pane: { section: headingOfStop('m2') } });
    t.store.set({ day: mid(long, runs[1].first) });
    t.control.play();
    expect(t.goals).toEqual([WHOLE]);
    // 摆着的正是第一站的那一节：不换
    const kept = rig(long, longSections, { pane: { section: headingOfStop('m1') } });
    kept.store.set({ day: mid(long, runs[1].first) });
    kept.control.play();
    kept.advance(1000, 20);
    expect(kept.goals).toEqual([]);
    // 从这一截的第二段的中间按“播放”：看的还是这一截头一段上写的 playIn（第二段自己没有写）——摆着的是第一站的那一节，不换
    expect(long.stretches[runs[1].first].playIn).toBe('m1');
    expect(long.stretches[runs[1].first + 1].playIn).toBeUndefined();
    expect(runs[1].last).toBeGreaterThan(runs[1].first);
    const later = rig(long, longSections, { pane: { section: headingOfStop('m1') } });
    later.store.set({ day: mid(long, runs[1].first + 1) });
    later.control.play();
    later.advance(1000, 20);
    expect(later.goals).toEqual([]);
  });

  it('播放：正好播五秒的一截算播得满五秒——走进它的时候看它那一站的那一节；差一点不到五秒的（没有写 playIn）看全程', () => {
    // 三段：不在哪一站里的，住在子城的（一截），不在哪一站里的。住在站里的一段最窄 10 个单位，每秒 2 个单位：正好五秒
    const three = (stay: number): ItineraryBar => ({
      ...walker,
      sizes: { ...walker.sizes!, units: [1, stay, 0.001, 4, 0.001], runMin: 0, pace: 2 },
      stretches: [
        { id: 'a1', look: 'quiet', label: '在外面', says: '甲', until: 100 },
        { id: 'a2', look: 'stop', label: '在子城', says: '乙', until: 200, group: 'zi' },
        { id: 'a3', look: 'quiet', label: '在外面', says: '丙', until: 300 },
      ],
    });
    const zi = walkerSections.find((section) => section.stop === 'zi')!.heading;
    const whole = walkerSections[0].heading;
    const exact = three(10);
    expect((barScale(exact).blocks[1].u1 - barScale(exact).blocks[1].u0) / 2).toBe(PLAY_RUN_MIN_S);
    const heard = life(exact, walkerSections, () => 16.7, { after: 0, told: true });
    expect(heard.ended).toBe(true);
    expect(heard.goals.filter((heading) => heading !== whole)).toEqual([zi]);
    // 9.99 个单位：差一点不到五秒，不看那一站
    const short = life(three(9.99), walkerSections, () => 16.7, { after: 0, told: true });
    expect(short.ended).toBe(true);
    expect(short.goals.filter((heading) => heading !== whole)).toEqual([]);
  });

  it('苏轼的各截都播得满五秒：从头播到尾报的各节同原来一样——走进哪一站讲的年月报哪一站的那一节，走出各站的年月报全程', () => {
    const scale = barScale(su);
    for (const run of groupSpans(scale)) expect((run.u1 - run.u0) / 1.25, run.stop).toBeGreaterThanOrEqual(PLAY_RUN_MIN_S);
    const expected: string[] = [];
    let shown = suSections[0].heading;
    su.stretches.forEach((_, i) => {
      const wants = sectionAt(su, suSections, mid(su, i));
      if (wants !== shown) expected.push((shown = wants));
    });
    expect(told(su, suSections)).toEqual(expected);
    expect(expected.length).toBeGreaterThan(10);
  });

  it('头一段就落在一站讲的年月里的行迹（没有哪一段在各站的年月外面）：从出生那天按“播放”，头一下就报那一站的那一节，圆钮在原处等沙盘栏摆好再走；沙盘栏一直摆着全程的，等满三秒接着走', () => {
    // 编出来的短的一份头一截不满五秒、又没有写 playIn：按“播放”不报什么（摆着的就是全程），圆钮马上走
    expect(walker.stretches.every((stretch) => stretch.group !== undefined)).toBe(true);
    const short = rig(walker, walkerSections);
    short.control.play();
    short.advance(1000, 10);
    expect(short.goals).toEqual([]);
    expect(unitsAt(short.control.scale, short.store.get().day)).toBeCloseTo(2.5, 6);
    for (const [bar, sections] of [[long, longSections]] as const) {
      expect(bar.stretches.every((stretch) => stretch.group !== undefined), bar.name).toBe(true);
      const first = sections.find((section) => section.stop === bar.stretches[0].group)!.heading;
      const t = rig(bar, sections);
      t.control.play();
      expect(t.goals, bar.name).toEqual([first]);
      t.advance(1000, 10);
      expect(t.store.get(), bar.name).toMatchObject({ day: 0, playing: true });
      // 摆好了：从第 0 天起照钟走
      t.pane.section = first;
      t.control.paneChanged();
      t.advance(1000, 10);
      expect(unitsAt(t.control.scale, t.store.get().day), bar.name).toBeCloseTo(2.5, 6);
      expect(t.goals).toEqual([first]);
      // 一直摆着全程：等满三秒，接着走，不再报
      const stuck = rig(bar, sections);
      stuck.control.play();
      stuck.advance(2900, 29);
      expect(stuck.store.get().day).toBe(0);
      stuck.advance(1100, 11);
      expect(stuck.store.get().day).toBeGreaterThan(0);
      expect(stuck.store.get().playing).toBe(true);
      expect(stuck.goals).toEqual([first]);
    }
  });
});

describe('两行字放不放得下，在 Node 里算（tests/support/barFit.ts）', () => {
  const suFonts = fontsFor('su-shi');
  const frame = fontsFor();

  it('一个字多宽是字体文件里写的：汉字、全角的标点正好一个字宽，数字窄；“图例”那块小板算出来 43.12 像素（浏览器里量到的是 43.13）', () => {
    const sans = frame.sans[0];
    for (const ch of '图例上一段下站年岁（），') expect(sans.get(ch.codePointAt(0) as number), ch).toBe(1);
    for (const ch of '0123456789') {
      expect(sans.get(ch.codePointAt(0) as number), ch).toBeGreaterThan(0.4);
      expect(sans.get(ch.codePointAt(0) as number), ch).toBeLessThan(0.7);
    }
    expect(textWidth('图例', frame.sans, 14, 0.04).width + 14).toBeCloseTo(43.12, 6);
    expect(textWidth('元丰五年', suFonts.sans, 16).missing).toEqual([]);
    // 字体文件里没有的字：汉字照一个字宽算、记下来；别的字算不了
    expect(textWidth('龘', frame.sans, 16)).toEqual({ width: 16, missing: ['龘'] });
    expect(() => textWidth('ж', frame.sans, 16)).toThrow(/算不出它多宽/);
  });

  it('每一种栏上两行各有多少地方：没有“上一段”“下一段”的（苏轼的那一种），同在发布出去的页面上量到的是一个数——第一行 789.88、433.88、618.88、874.88、649.88、406.88，第二行 849、493、678、934、709、466', () => {
    const rooms = BAR_PANES.map((pane) => roomsOf(pane, { steps: false, calm: false, entry: false }, suFonts));
    expect(rooms.map((room) => Math.round(room.when * 100) / 100)).toEqual([789.88, 433.88, 618.88, 874.88, 649.88, 406.88]);
    expect(rooms.map((room) => room.known)).toEqual([849, 493, 678, 934, 709, 466]);
    expect(rooms.map((room) => [room.size, room.spacing, room.between])).toEqual([[17, 0.02, 0.75], [16, 0, 0.75], [17, 0.02, 0.75], [17, 0.02, 0.75], [17, 0.02, 0.75], [15, 0, 0.5]]);
    // 有入口的时候第一行少一截：栏够宽的是“进第N站”那块板（58.24 的字，12 的垫空，2 的边，6 的空，6 的箭头），窄的是圆点和箭头
    const withEntry = BAR_PANES.map((pane) => roomsOf(pane, { steps: false, calm: false, entry: true }, suFonts));
    expect(withEntry.map((room, i) => Math.round((rooms[i].when - room.when) * 100) / 100)).toEqual([84.24, 36, 84.24, 84.24, 84.24, 36]);
    // 设了“减少动态效果”：没有“播放”，两行都从左边排起，各多出 66 像素
    const calm = BAR_PANES.map((pane) => roomsOf(pane, { steps: false, calm: true, entry: false }, suFonts));
    expect(calm.map((room, i) => [room.when - rooms[i].when, room.known - rooms[i].known])).toEqual(BAR_PANES.map(() => [66, 66]));
    // 有“上一段”“下一段”的：第一行再少这两块板、它们之间的 4 像素、多出来的那一列的 8 像素；栏不到 640 像素宽的两种上板垫得窄，少 8 像素
    const steps = BAR_PANES.map((pane) => roomsOf(pane, { steps: true, calm: false, entry: false }, suFonts));
    expect(steps.map((room, i) => Math.round((rooms[i].when - room.when) * 100) / 100)).toEqual([127.36, 119.36, 127.36, 127.36, 127.36, 119.36]);
    expect(steps.map((room, i) => room.known - rooms[i].known)).toEqual(BAR_PANES.map(() => 0));
  });

  it('苏轼的行迹照这个办法算：六种栏上每一段碰到的每一个农历年、连最前最后两个位置，两行都放得下（设了“减少动态效果”的、只放图片的也是）——同浏览器里一段一段量的那一条的结论一样；用到的字都在随站的字体里', () => {
    const fit = fitProblems(su, BAR_PANES, { fonts: suFonts, stopYears: false, calm: true });
    expect(fit.problems).toEqual([]);
    expect(fit.missing).toEqual([]);
    expect(fit.checked).toBeGreaterThan(2 * 2 * 6 * 100);
    const still = fitProblems(su, BAR_PANES, { fonts: suFonts, stopYears: false, pictures: true });
    expect(still.problems).toEqual([]);
    // 最挤的一处还剩多少地方：第一行最窄的那一种栏上剩得最少，但是有余
    const narrowest = fit.tightest.find((row) => row.pane === '553 × 768' && !row.calm)!;
    expect(narrowest.first).toBeGreaterThan(0);
    expect(narrowest.first).toBeLessThan(60);
    console.log(['苏轼的两行字，各种栏上最挤的一处还剩多少像素（第一行，第二行）：', ...fit.tightest.map((row) => `  ${row.pane}${row.calm ? '（减少动态效果）' : ''}：${row.first.toFixed(1)}，${row.second.toFixed(1)}`)].join('\n'));
    // 把一段的“在哪”写长：最窄的栏上算得出放不下
    const longer: ItineraryBar = { ...su, stretches: su.stretches.map((stretch, i) => (i === 20 ? { ...stretch, label: `${stretch.label}${stretch.label}${stretch.label}${stretch.label}` } : stretch)) };
    const bad = fitProblems(longer, BAR_PANES, { fonts: suFonts, stopYears: false }).problems;
    expect(bad.length).toBeGreaterThan(0);
    expect(bad.every((problem) => problem.id === su.stretches[20].id && problem.line === 'first')).toBe(true);
    expect(bad.some((problem) => problem.pane === '553 × 768')).toBe(true);
  });

  it('编出来的长行迹（二百七十二段，带着“上一段”“下一段”）：六种栏上两行都放得下，平常和设了“减少动态效果”的都是；它的地名、句子用的字都在框架和苏轼那个范围的字体里（浏览器里抽几段量的时候量的是随站的字体）——只有公历的第一行过第一个生日以前的“不满”两个字不在：它们归公历的人物自己的黑体，这里照一个字宽算', { timeout: 20_000 }, () => {
    for (const stopYears of [true, false]) {
      const fit = fitProblems(long, BAR_PANES, { fonts: suFonts, stopYears, calm: true });
      expect(fit.problems, String(stopYears)).toEqual([]);
      // 不在这两个范围的字体里的正好是公历的第一行上固定的那两个字（src/timebar/barGregorianText.ts），别的一个也没有
      expect(fit.missing, String(stopYears)).toEqual([...BAR_GREGORIAN_TEXT.under]);
      expect(wordsAt(long, 1).age).toBe(`${BAR_GREGORIAN_TEXT.under}1岁`);
      // 二百七十二段、每一段碰到的每一截年月、两种、六种栏、两行
      expect(fit.checked).toBeGreaterThan(272 * 2 * 6 * 2);
    }
    // “在哪”写到十二个字、带着四位数的年份和两位数的周岁：最窄的栏上也放得下（那里入口只在住在站里的短标题上有）
    const road = long.stretches.findIndex((stretch, i) => stretch.look === 'road' && startOf(long, i) > 12000);
    const twelve: ItineraryBar = { ...long, stretches: long.stretches.map((stretch, i) => (i === road ? { ...stretch, label: '从东明新水回西白北新的路上' } : stretch)) };
    expect(twelve.stretches[road].label.length).toBe(13);
    const tight = fitProblems(twelve, BAR_PANES, { fonts: suFonts, stopYears: true });
    console.log(['编出来的长行迹的两行字，各种栏上最挤的一处还剩多少像素（第一行，第二行；有一段的“在哪”是十三个字）：', ...tight.tightest.map((row) => `  ${row.pane}：${row.first.toFixed(1)}，${row.second.toFixed(1)}`)].join('\n'));
    // 十三个字在窄的两种栏上（横着拿的平板上的人物页、首页）放不下了，算得出来，说的就是这一段；别的四种栏上放得下
    expect(tight.problems.map((problem) => [problem.pane, problem.id, problem.line])).toEqual([
      ['584 × 768', long.stretches[road].id, 'first'],
      ['553 × 768', long.stretches[road].id, 'first'],
    ]);
    // 十二个字（规矩许的最长）在这两种栏上还放得下，剩十来个像素
    const atLimit: ItineraryBar = { ...long, stretches: long.stretches.map((stretch, i) => (i === road ? { ...stretch, label: '从东明新水回西白北新路上' } : stretch)) };
    expect(atLimit.stretches[road].label.length).toBe(12);
    const limit = fitProblems(atLimit, BAR_PANES, { fonts: suFonts, stopYears: true });
    expect(limit.problems).toEqual([]);
    const left = limit.tightest.find((row) => row.pane === '553 × 768')!.first;
    expect(left).toBeGreaterThan(8);
    expect(left).toBeLessThan(15);
  });

  it('首页上栏够宽的时候第一行最前面是人物的名字，算宽的时候也算进去：名字长到那一行放不下的，说得出来——只在那一种栏上，说的那一行以名字打头', { timeout: 20_000 }, () => {
    const plain = fitProblems(long, BAR_PANES, { fonts: suFonts, stopYears: true });
    expect(plain.problems).toEqual([]);
    // 首页的两种栏里只有一种够宽（800 × 900）；那一种栏上最挤的一处还剩多少，名字就加长到比它多
    const roomyHome = BAR_PANES.filter((pane) => pane.home && pane.inner >= 640).map((pane) => pane.name);
    expect(roomyHome).toEqual(['800 × 900']);
    const left = plain.tightest.find((row) => row.pane === roomyHome[0])!.first;
    const named: ItineraryBar = { ...long, name: long.name + '东'.repeat(Math.ceil(left / 17) + 1) };
    const fit = fitProblems(named, BAR_PANES, { fonts: suFonts, stopYears: true });
    expect(fit.problems.length).toBeGreaterThan(0);
    expect([...new Set(fit.problems.map((problem) => `${problem.pane}|${problem.line}`))]).toEqual([`${roomyHome[0]}|first`]);
    expect(fit.problems.every((problem) => problem.text.startsWith(named.name))).toBe(true);
  });

  it('摆字的另一种办法（每个字往前走的像素数先取成整数，再加字距）：17 像素上一个数字从 9.69 成了 10，汉字不变；“1768年　17岁　到新水的路上”留着小数算 224.06，取整像素算 225.92——取整像素的浏览器上量到过 226.28125，同后一个差不到一个像素，同前一个差两个多；不说哪一种的同原来一个数', () => {
    // 一个数字：17、16、15 像素上留着小数是 9.69、9.12、8.55，取整是 10、9、9（宽一点、窄一点、宽一点）
    expect([17, 16, 15].map((size) => Math.round(textWidth('7', frame.sans, size).width * 100) / 100)).toEqual([9.69, 9.12, 8.55]);
    expect([17, 16, 15].map((size) => textWidth('7', frame.sans, size, 0, 'whole').width)).toEqual([10, 9, 9]);
    // 汉字正好一个字宽，字号是整数：两种办法一样
    for (const size of [14, 15, 16, 17]) expect(textWidth('年岁路上', frame.sans, size, 0, 'whole').width, String(size)).toBe(textWidth('年岁路上', frame.sans, size).width);
    // 字距不取整，加在取整以后的字上
    expect(textWidth('17岁', frame.sans, 17, 0.02, 'whole').width).toBeCloseTo(10 + 10 + 17 + 3 * 0.34, 9);
    // 字体文件里没有的汉字两种办法都照一个字宽算
    expect(textWidth('龘', frame.sans, 16, 0, 'whole')).toEqual({ width: 16, missing: ['龘'] });
    // 不说哪一种的，就是留着小数的那一种：一个数不差
    for (const [text, size, spacing] of [['1768年', 17, 0.02], ['图例', 14, 0.04], ['元丰五年', 16, 0], ['4月24日离开东明', 14, 0]] as const) {
      expect(textWidth(text, suFonts.sans, size, spacing, 'fractional').width, text).toBe(textWidth(text, suFonts.sans, size, spacing).width);
    }
    // 那一处：编出来的长行迹第二段的起头，940 × 900 的栏（人物页，够宽：17 像素，字距 0.02，三样之间隔 0.75 个字）
    const pane = BAR_PANES[0];
    const room = roomsOf(pane, { steps: true, calm: false, entry: false }, suFonts);
    expect([pane.name, long.stretches[1].id, room.size, room.spacing, room.between]).toEqual(['940 × 900', 'u002', 17, 0.02, 0.75]);
    const words = wordsAt(long, startOf(long, 1) + 0.01);
    const pieces = [words.year, words.age, words.label];
    expect(pieces).toEqual(['1768年', '17岁', '到新水的路上']);
    const gaps = (pieces.length - 1) * room.between * room.size;
    // 浏览器里对的那一遍是这样算的（tests/e2e/bar-life.spec.ts）：三样的宽，加两处空，去掉最后一个字后面的字距
    const reckoned = (placing: GlyphPlacing): number => pieces.reduce((sum, piece) => sum + textWidth(piece, suFonts.sans, room.size, room.spacing, placing).width, 0) + gaps - room.spacing * room.size;
    expect(reckoned('fractional')).toBeCloseTo(224.06, 9);
    expect(reckoned('whole')).toBeCloseTo(225.92, 9);
    // 取整像素的浏览器（Linux 上的 Chromium）在这一处量到的
    const seen = 226.28125;
    expect(Math.abs(seen - reckoned('whole'))).toBeLessThan(1);
    expect(Math.abs(seen - reckoned('fractional'))).toBeGreaterThan(2);
    // 剩下的 0.36 是怎么来的：量的时候最后一个字后面的字距（0.34）也在里面，三样的宽又各往上取到六十四分之一像素——照这样算，一个不差
    const upTo64th = (px: number): number => Math.ceil(px * 64) / 64;
    expect(pieces.reduce((sum, piece) => sum + upTo64th(textWidth(piece, suFonts.sans, room.size, room.spacing, 'whole').width), 0) + gaps).toBe(seen);
  });

  it('照取整像素的办法再算一遍放不放得下：苏轼的行迹和编出来的长行迹在六种栏上两行也都放得下（设了“减少动态效果”的、只放图片的也算）；每一种栏上最挤的一处同留着小数算的差不到三个像素；十二个字的“在哪”还放得下，十三个字的还是那两种栏上放不下', { timeout: 40_000 }, () => {
    const lines: string[] = [];
    /**
     * 一份行迹两种办法各算一遍：算的是同样多处，用到的字都在随站的字体里（公历的那一份除了第一行上固定的“不满”两个字——
     * 它们归公历的人物自己的黑体，苏轼那个范围里没有，照一个字宽算），每一种栏上最挤的一处两种办法差不到三个像素。
     */
    const bothWays = (name: string, bar: ItineraryBar, options: { stopYears: boolean; calm?: boolean; pictures?: boolean }) => {
      const fractional = fitProblems(bar, BAR_PANES, { fonts: suFonts, ...options });
      const whole = fitProblems(bar, BAR_PANES, { fonts: suFonts, ...options, placing: 'whole' });
      expect(whole.checked, name).toBe(fractional.checked);
      expect(whole.missing, name).toEqual(bar.dating === 'gregorian' ? [...BAR_GREGORIAN_TEXT.under] : []);
      expect(fractional.missing, name).toEqual(whole.missing);
      expect(whole.tightest.map((row) => [row.pane, row.calm]), name).toEqual(fractional.tightest.map((row) => [row.pane, row.calm]));
      whole.tightest.forEach((row, i) => {
        expect(Math.abs(row.first - fractional.tightest[i].first), `${name}，${row.pane}，第一行`).toBeLessThan(3);
        expect(Math.abs(row.second - fractional.tightest[i].second), `${name}，${row.pane}，第二行`).toBeLessThan(3);
      });
      lines.push(`  ${name}：`, ...whole.tightest.filter((row) => !row.calm).map((row, i) => `    ${row.pane}：第一行 ${fractional.tightest[i].first.toFixed(2)} → ${row.first.toFixed(2)}，第二行 ${fractional.tightest[i].second.toFixed(2)} → ${row.second.toFixed(2)}`));
      return { fractional, whole };
    };
    /** 各种栏上最挤的一处里最挤的。 */
    const least = (rows: readonly { first: number; second: number }[]): { first: number; second: number } => ({ first: Math.min(...rows.map((row) => row.first)), second: Math.min(...rows.map((row) => row.second)) });

    // 苏轼的：都放得下。他的第一行里数字少（农历年末括号里的公历年月），第二行没有数字
    const suCalm = bothWays('苏轼的行迹', su, { stopYears: false, calm: true });
    expect(suCalm.whole.problems).toEqual([]);
    expect(bothWays('苏轼的行迹，只放图片', su, { stopYears: false, pictures: true }).whole.problems).toEqual([]);
    expect(least(suCalm.whole.tightest).first).toBeGreaterThan(20);
    expect(least(suCalm.whole.tightest).second).toBeGreaterThan(15);

    // 编出来的长行迹：两种入口的摆法都放得下
    for (const stopYears of [true, false]) {
      const fit = bothWays(`编出来的长行迹${stopYears ? '' : '（每一截的每一段都有入口）'}`, long, { stopYears, calm: true });
      expect(fit.whole.problems, String(stopYears)).toEqual([]);
      expect(least(fit.whole.tightest).first, String(stopYears)).toBeGreaterThan(15);
      expect(least(fit.whole.tightest).second, String(stopYears)).toBeGreaterThan(150);
      // 第一行里有六个数字（年份和周岁）：17、15 像素的栏上数字宽了，地方少一两个像素；16 像素的那一种栏上数字窄了，地方反倒多一点。
      // 第二行（宋体，14 像素）的数字取整以后都宽一点，地方少
      fit.whole.tightest.forEach((row, i) => {
        const size = roomsOf(BAR_PANES[i % BAR_PANES.length], { steps: true, calm: row.calm, entry: false }, suFonts).size;
        expect(Math.sign(row.first - fit.fractional.tightest[i].first), `${row.pane}，${size} 像素`).toBe(size === 16 ? 1 : -1);
        expect(row.second, row.pane).toBeLessThan(fit.fractional.tightest[i].second);
      });
    }

    // “在哪”写到规矩许的十二个字：最窄的栏上取整像素算还放得下，剩得比留着小数算的少两三个像素
    const road = long.stretches.findIndex((stretch, i) => stretch.look === 'road' && startOf(long, i) > 12000);
    const relabelled = (label: string): ItineraryBar => ({ ...long, stretches: long.stretches.map((stretch, i) => (i === road ? { ...stretch, label } : stretch)) });
    const limit = bothWays('编出来的长行迹，有一段的“在哪”是十二个字', relabelled('从东明新水回西白北新路上'), { stopYears: true });
    expect(limit.whole.problems).toEqual([]);
    const left = limit.whole.tightest.find((row) => row.pane === '553 × 768')!.first;
    expect(left).toBeGreaterThan(5);
    expect(left).toBeLessThan(limit.fractional.tightest.find((row) => row.pane === '553 × 768')!.first - 2);
    // 十三个字：两种办法说的是同一段、同两种栏放不下
    const over = bothWays('编出来的长行迹，有一段的“在哪”是十三个字', relabelled('从东明新水回西白北新的路上'), { stopYears: true });
    expect(over.whole.problems.map((problem) => [problem.pane, problem.id, problem.line])).toEqual(over.fractional.problems.map((problem) => [problem.pane, problem.id, problem.line]));
    expect(over.whole.problems.map((problem) => problem.pane)).toEqual(['584 × 768', '553 × 768']);
    console.log(['两行字在各种栏上最挤的一处还剩多少像素，留着小数算 → 每个字取整像素算：', ...lines].join('\n'));
  });
});

describe('一截一截：一截一道线；哪几截有圆点、各摆在哪，是一个函数（barDiscs）', () => {
  const NUM = '一二三四五六七八';
  /** 六种栏上轴各多宽，照人物页四种、首页两种的先后。 */
  const AXES = BAR_PANES.map((pane) => pane.axis);
  /**
   * 对照用的一份：把每一种取法都试一遍的笨办法（规格里那三句话照字面写出来），和程序里一截一截试、试不过就不往下试的那一个各算各的。
   * spans 是各截在轴上从哪到哪（像素），width 是轴宽。
   */
  function plain(spans: readonly { stop: string; x0: number; x1: number }[], width: number): { run: number; stop: string; x: number }[] {
    const box = spans.map((span) => ({ lo: Math.max(span.x0, 10), hi: Math.min(span.x1, width - 10), mid: (span.x0 + span.x1) / 2, wide: span.x1 - span.x0 }));
    const earlier = (a: number[], b: number[]): boolean => {
      for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] < b[i];
      return false;
    };
    let best: { key: number[]; pick: number[] } | null = null;
    for (let mask = 1; mask < 1 << spans.length; mask++) {
      const pick: number[] = [];
      for (let i = 0; i < spans.length; i++) if (mask & (1 << i)) pick.push(i);
      let at = -Infinity;
      let fits = true;
      for (const i of pick) {
        at = Math.max(box[i].lo, at + 22);
        if (box[i].lo > box[i].hi || at > box[i].hi + 1e-9) {
          fits = false;
          break;
        }
      }
      if (!fits) continue;
      const key = [new Set(pick.map((i) => spans[i].stop)).size, pick.length, pick.reduce((sum, i) => sum + box[i].wide, 0)];
      const better = !best || key[0] > best.key[0] || (key[0] === best.key[0] && (key[1] > best.key[1] || (key[1] === best.key[1] && (key[2] > best.key[2] + 1e-9 || (Math.abs(key[2] - best.key[2]) <= 1e-9 && earlier(pick, best.pick))))));
      if (better) best = { key, pick };
    }
    if (!best) return [];
    const pick = best.pick;
    const x: number[] = [];
    pick.forEach((i, k) => {
      x[k] = Math.max(Math.min(box[i].hi, Math.max(box[i].lo, box[i].mid)), k > 0 ? x[k - 1] + 22 : -Infinity);
    });
    for (let k = pick.length - 1; k >= 0; k--) x[k] = Math.min(x[k], box[pick[k]].hi, k < pick.length - 1 ? x[k + 1] - 22 : Infinity);
    return pick.map((i, k) => ({ run: i, stop: spans[i].stop, x: x[k] }));
  }
  const pixels = (runs: readonly BarRun[], px: number): { stop: string; x0: number; x1: number }[] => runs.map((run) => ({ stop: run.stop, x0: run.u0 * px, x1: run.u1 * px }));
  /** 两份算的是不是一样：哪几截、哪一站一个不差；位置差不出小数点后六位（两边各自先乘后加、先加后乘，末一位会不一样）。 */
  const same = (got: readonly BarDisc[], want: readonly { run: number; stop: string; x: number }[], where: string): void => {
    expect(got.map((disc) => [disc.run, disc.stop]), where).toEqual(want.map((disc) => [disc.run, disc.stop]));
    got.forEach((disc, k) => expect(disc.x, `${where} 第 ${disc.run + 1} 截`).toBeCloseTo(want[k].x, 6));
  };

  it('六种栏上轴的宽是 909、553、738、994（人物页）和 769、526（首页）', () => {
    expect(AXES).toEqual([909, 553, 738, 994, 769, 526]);
    expect(BAR_PANES.map((pane) => [pane.inner, pane.pad])).toEqual([[939, 12], [583, 12], [768, 12], [1024, 12], [799, 12], [552, 10]]);
  });

  it('一截是挨着的、落在同一站讲的年月里的各段：同一站可以有两截；编出来的短的三截，长的十一截，苏轼的还是八截、一站一截', () => {
    expect(groupSpans(barScale(walker)).map((run) => run.stop)).toEqual(['zi', 'chou', 'zi']);
    expect(groupSpans(barScale(long)).map((run) => run.stop)).toEqual(MADE_UP_RUNS.map((stop) => `m${stop + 1}`));
    const his = groupSpans(barScale(su));
    expect(his.map((run) => run.stop)).toEqual([...new Set(su.stretches.flatMap((stretch) => (stretch.group ? [stretch.group] : [])))]);
    expect(his.length).toBe(8);
    // 每一截从它头一格的左头到最后一格的右头；截和截不叠
    for (const bar of [walker, long, su]) {
      const scale = barScale(bar);
      const runs = groupSpans(scale);
      runsOf(bar).forEach((run, r) => expect([runs[r].u0, runs[r].u1], `${bar.name} 第 ${r + 1} 截`).toEqual([scale.blocks[run.first].u0, scale.blocks[run.last].u1]));
      for (let r = 1; r < runs.length; r++) expect(runs[r].u0).toBeGreaterThanOrEqual(runs[r - 1].u1);
    }
    // 中间隔着哪一站都不讲的年月的，前后算两截（不并成一截）
    const split = barScale({ stretches: [
      { id: 'a', look: 'stop', label: '', says: '', until: 100, group: 'x' },
      { id: 'b', look: 'off', label: '', says: '', until: 200 },
      { id: 'c', look: 'stop', label: '', says: '', until: 300, group: 'x' },
    ] });
    expect(groupSpans(split).map((run) => [run.stop, run.u0, run.u1])).toEqual([['x', 0, 3], ['x', 4, 7]]);
  });

  it('苏轼的八站：从 330 到 1000 像素宽的每一种轴上（量过的六种栏、设了“减少动态效果”时短一截的轴都在里面），八个圆点一个不少，每一个正在它那一截的正中——同原来算的是一个数', () => {
    const scale = barScale(su);
    const runs = groupSpans(scale);
    for (let width = 330; width <= 1000; width++) {
      const px = width / scale.total;
      const discs = barDiscs(runs, px, width);
      expect(discs.map((disc) => [disc.run, disc.stop, disc.x]), `轴宽 ${width}`).toEqual(runs.map((run, i) => [i, run.stop, discAt(run, px)]));
    }
    // 再窄下去，原来会叠在一起的圆点让开：318 像素以下相邻两个不到 22 像素
    const narrow = barDiscs(runs, 300 / scale.total, 300);
    for (let k = 1; k < narrow.length; k++) expect(narrow[k].x - narrow[k - 1].x).toBeGreaterThanOrEqual(22 - 1e-9);
  });

  it('编出来的长行迹，六种栏上的圆点是这几串（冻住的）：宽的四种十一个都在；窄的两种各让掉几个，八站的号码一个不少', () => {
    const scale = barScale(long);
    const runs = groupSpans(scale);
    const lists = AXES.map((width) => barDiscs(runs, width / scale.total, width));
    const said = lists.map((discs) => discs.map((disc) => NUM[Number(disc.stop.slice(1)) - 1]).join(' '));
    expect(said).toEqual(FROZEN_DISCS);
    const without = lists.map((discs) => runs.map((_, i) => i).filter((i) => !discs.some((disc) => disc.run === i)));
    expect(without).toEqual(FROZEN_WITHOUT);
    lists.forEach((discs, k) => {
      const px = AXES[k] / scale.total;
      // 每一站都有它的号码；每一个圆点的正中在自己那一截上、整个在轴里；相邻两个至少隔 22 像素
      expect(new Set(discs.map((disc) => disc.stop)).size, `轴宽 ${AXES[k]}`).toBe(8);
      discs.forEach((disc, i) => {
        expect(disc.x, `轴宽 ${AXES[k]} 第 ${disc.run + 1} 截`).toBeGreaterThanOrEqual(Math.max(runs[disc.run].u0 * px, 10) - 1e-9);
        expect(disc.x, `轴宽 ${AXES[k]} 第 ${disc.run + 1} 截`).toBeLessThanOrEqual(Math.min(runs[disc.run].u1 * px, AXES[k] - 10) + 1e-9);
        if (i > 0) expect(disc.x - discs[i - 1].x, `轴宽 ${AXES[k]} 第 ${disc.run + 1} 截`).toBeGreaterThanOrEqual(22 - 1e-9);
      });
    });
    // 没有让开的地方，圆点就在那一截的正中
    const wide = lists[3];
    expect(wide.filter((disc) => Math.abs(disc.x - discAt(runs[disc.run], AXES[3] / scale.total)) < 1e-9).length).toBeGreaterThanOrEqual(5);
  });

  it('同把每一种取法都试一遍的笨办法算的一样：三份行迹在 200 到 1200 像素宽的轴上，和六百组随便编的截', () => {
    for (const bar of [su, walker, long]) {
      const scale = barScale(bar);
      const runs = groupSpans(scale);
      for (let width = 200; width <= 1200; width += 7) {
        const px = width / scale.total;
        same(barDiscs(runs, px, width), plain(pixels(runs, px), width), `${bar.name} 轴宽 ${width}`);
      }
    }
    const roll = dice(41);
    for (let round = 0; round < 600; round++) {
      const n = 1 + Math.floor(roll() * 11);
      const stops = Array.from({ length: n }, () => `s${Math.floor(roll() * 6)}`);
      let u = roll() * 30;
      const runs: BarRun[] = stops.map((stop) => {
        // 有的截挨着，有的隔开；有的一样宽（一样宽的时候比的是哪一个靠前）
        const u0 = u + (roll() < 0.3 ? roll() * 25 : 0);
        const u1 = u0 + (roll() < 0.4 ? 14 : 3 + roll() * 60);
        u = u1;
        return { stop, u0, u1 };
      });
      const width = u + roll() * 20;
      same(barDiscs(runs, 1, width), plain(pixels(runs, 1), width), `第 ${round} 组`);
    }
  });
});
