// content/ 里真的公历纪日的行迹（做出来的那一份里写着 dating: "gregorian" 的；现在是歌德的）在时间轴上：在 Node 里算，不要浏览器。
//   两行字放不放得下：六种栏、平常的和设了“减少动态效果”的、摆着沙盘的和只放图片的，留着小数算一遍，照每个字取整像素再算一遍
//  （发布流程的浏览器是后一种：tests/support/barFit.ts 开头）——哪一种都放得下，用到的字都在框架和他自己那个范围的字体里；
//   头一天第一行是“某年　不满1岁　在哪”；刻度里离前一道不超过 2 像素的不画；圆点在六种轴宽上各是哪几个。
// 编出来的长行迹的同样几样在 tests/unit/bar-life.test.ts；浏览器里对着页面的在 tests/e2e/goethe-bar.spec.ts。

import { describe, expect, it } from 'vitest';
import type { ItineraryBar } from '../../src/domain/itinerary';
import type { RouteScene } from '../../src/domain/scene';
import type { Figure } from '../../src/domain/types';
import { BAR_GREGORIAN_TEXT } from '../../src/timebar/barGregorianText';
import { barDiscs, barScale, barTicks, drawnTicks, groupSpans, labelledTicks } from '../../src/timebar/barScale';
import { wordsAt } from '../../src/timebar/barWords';
import { fitProblems, fontsFor } from '../support/barFit';
import { BAR_PANES } from '../support/barPanes';
import { namesIn, readBytes } from '../support/readBytes';

const readJson = <T>(path: string): T => JSON.parse(new TextDecoder().decode(readBytes(path))) as T;

/** content/ 里做出来的那一份是公历的每一位人物。 */
const FIGURES = namesIn('content/figures')
  .filter((name) => !name.includes('.') && namesIn(`content/figures/${name}`).includes('itinerary.bar.json'))
  .filter((name) => readJson<ItineraryBar>(`content/figures/${name}/itinerary.bar.json`).dating === 'gregorian');

describe('content/ 里真的公历纪日的行迹', () => {
  it('现在有一份：歌德的', () => {
    expect(FIGURES).toEqual(['goethe']);
  });
});

describe.each(FIGURES)('%s 的行迹在时间轴上（在 Node 里算）', (id) => {
  const bar = readJson<ItineraryBar>(`content/figures/${id}/itinerary.bar.json`);
  const figure = readJson<Figure>(`content/figures/${id}/figure.json`);
  const route = readJson<RouteScene>(`content/figures/${id}/scenes/route.json`);
  const stopYears = route.roads?.stopShows === 'stop-years';
  const fonts = fontsFor(id);
  const scale = barScale(bar);

  it('两行字：六种栏上每一段碰到的每一截年月、连最前最后两个位置都放得下——平常的和设了“减少动态效果”的，摆着沙盘的和只放图片的，留着小数算和照每个字取整像素算都是；用到的字都在框架和他自己那个范围的字体里（“不满”也在）；两种算法每一种栏上最挤的一处差不到三个像素第一行、不到五个像素第二行，各剩多少印出来', { timeout: 120_000 }, () => {
    const lines: string[] = [];
    const least = { fractional: { first: Infinity, second: Infinity }, whole: { first: Infinity, second: Infinity } };
    let checked = 0;
    for (const pictures of [false, true]) {
      const fractional = fitProblems(bar, BAR_PANES, { fonts, stopYears, calm: true, pictures });
      const whole = fitProblems(bar, BAR_PANES, { fonts, stopYears, calm: true, pictures, placing: 'whole' });
      const what = pictures ? '只放图片' : '摆着沙盘';
      expect(fractional.problems, `${what}，留着小数`).toEqual([]);
      expect(whole.problems, `${what}，取整像素`).toEqual([]);
      // 用到的每一个字都在随站的字体里：没有一个是照“一个字宽”估的
      expect(fractional.missing, what).toEqual([]);
      expect(whole.missing, what).toEqual([]);
      expect(whole.checked, what).toBe(fractional.checked);
      // 每一段、每一截年月、六种栏、平常的和减少动态效果的、两行
      expect(fractional.checked, what).toBeGreaterThan(bar.stretches.length * 6 * 2 * 2);
      checked += fractional.checked;
      whole.tightest.forEach((row, i) => {
        const other = fractional.tightest[i];
        expect([row.pane, row.calm], what).toEqual([other.pane, other.calm]);
        expect(Math.abs(row.first - other.first), `${what}，${row.pane}，第一行`).toBeLessThan(3);
        expect(Math.abs(row.second - other.second), `${what}，${row.pane}，第二行`).toBeLessThan(5);
        least.fractional.first = Math.min(least.fractional.first, other.first);
        least.fractional.second = Math.min(least.fractional.second, other.second);
        least.whole.first = Math.min(least.whole.first, row.first);
        least.whole.second = Math.min(least.whole.second, row.second);
        if (!row.calm) lines.push(`  ${what}，${row.pane}：第一行 ${other.first.toFixed(2)} → ${row.first.toFixed(2)}，第二行 ${other.second.toFixed(2)} → ${row.second.toFixed(2)}`);
      });
    }
    console.log([`${id} 的两行字（${bar.stretches.length} 段，一共算了 ${checked} 处，两种摆字的办法各一遍）：各种栏上最挤的一处还剩多少像素（留着小数 → 取整像素）`, ...lines, `  最挤的：第一行 ${least.fractional.first.toFixed(2)} → ${least.whole.first.toFixed(2)}，第二行 ${least.fractional.second.toFixed(2)} → ${least.whole.second.toFixed(2)}`].join('\n'));
    // 哪一种算法都有余：第一行最挤的一处还剩五个像素以上，第二行十五个以上
    expect(least.whole.first).toBeGreaterThan(5);
    expect(least.fractional.first).toBeGreaterThan(5);
    expect(least.whole.second).toBeGreaterThan(15);
    expect(least.fractional.second).toBeGreaterThan(15);
  });

  it('第一行：头一天是“某年　不满1岁　在哪”（“不满”在他自己的黑体里），满了一岁以后是周岁；人物的名字、最前最后两个位置的两行字是做出来的那一份里的', () => {
    const first = wordsAt(bar, 0);
    expect(first.age).toBe(`${BAR_GREGORIAN_TEXT.under}1岁`);
    expect(first.year).toBe(`${bar.day0.slice(0, 4)}年`);
    expect([first.label, first.says]).toEqual([bar.first.label, bar.first.says]);
    expect(first.spoken).toBe(`${first.year}，不满1岁，${bar.first.label}。${bar.first.says}。`);
    expect(wordsAt(bar, 0, true).says).toBe(`${bar.first.says}；图片上没有他的小像`);
    // 头一个生日的前一天、那一天
    const birthday = bar.years.find((row) => row[3] === 1)![2] as number;
    expect(wordsAt(bar, birthday - 0.5).age).toBe('不满1岁');
    expect(wordsAt(bar, birthday).age).toBe('1岁');
    const sans = fonts.sans[1];
    for (const sign of BAR_GREGORIAN_TEXT.under) expect(sans.has(sign.codePointAt(0) as number), `他的黑体里的“${sign}”`).toBe(true);
    expect(bar.name).toBe(figure.name);
    const last = wordsAt(bar, scale.lastDay);
    expect([last.label, last.says]).toEqual([bar.last.label, bar.last.says]);
  });

  it('刻度：最前面一道是出生那一天，后面是每一个整十的年份的 1 月 1 日；离前面画了的一道不超过 2 像素的不画——六种栏上画出来的、下面写着年份的各是哪几道，印出来', () => {
    const ticks = barTicks(bar, scale);
    const years = ticks.map((tick) => tick.year);
    const born = Number(bar.day0.slice(0, 4));
    expect(years[0]).toBe(born);
    expect(years.slice(1).every((year) => year % 10 === 0)).toBe(true);
    const lines: string[] = [];
    for (const pane of BAR_PANES) {
      const px = pane.axis / scale.total;
      const drawn = drawnTicks(ticks, px);
      // 画出来的两道之间都隔着 2 像素以上；没画的每一道，离它前面画了的那一道不超过 2 像素
      for (let i = 1; i < drawn.length; i++) expect((drawn[i].u - drawn[i - 1].u) * px, `${pane.name} ${drawn[i].year}`).toBeGreaterThan(2);
      for (const tick of ticks.filter((one) => !drawn.includes(one))) {
        const before = [...drawn].reverse().find((one) => one.u <= tick.u)!;
        expect((tick.u - before.u) * px, `${pane.name} ${tick.year}`).toBeLessThanOrEqual(2);
      }
      const shown = labelledTicks(drawn, px);
      expect(shown[0]).toBe(drawn[0]);
      lines.push(`  ${pane.name}（轴 ${pane.axis} 像素）：画 ${drawn.map((tick) => tick.year).join(' ')}；没画 ${ticks.filter((one) => !drawn.includes(one)).map((tick) => `${tick.year}（离前一道 ${((tick.u - ticks[ticks.indexOf(tick) - 1].u) * px).toFixed(1)} 像素）`).join(' ') || '—'}；写年份 ${shown.map((tick) => tick.year).join(' ')}`);
    }
    console.log([`${id} 的刻度：`, ...lines].join('\n'));
  });

  it('歌德的那一份：刻度是 1749 和 1760 到 1830——1750 年的那一道离出生那一天的一道不到 2 像素，六种栏上都不画；圆点在四种宽的轴上是 一 二 一 三 四 五 六 五 八 七 八，轴 553 像素的少头一个五，526 像素的再少头一个八；十一截各有一道线', () => {
    if (id !== 'goethe') return;
    const ticks = barTicks(bar, scale);
    expect(ticks.map((tick) => tick.year)).toEqual([1749, 1750, 1760, 1770, 1780, 1790, 1800, 1810, 1820, 1830]);
    const runs = groupSpans(scale);
    expect(runs).toHaveLength(11);
    const numbers = '一二三四五六七八';
    const label = (stop: string): string => numbers[figure.stops.findIndex((one) => one.id === stop)];
    const seen: Record<number, string> = {};
    for (const pane of BAR_PANES) {
      const px = pane.axis / scale.total;
      expect(drawnTicks(ticks, px).map((tick) => tick.year), pane.name).toEqual([1749, 1760, 1770, 1780, 1790, 1800, 1810, 1820, 1830]);
      expect((ticks[1].u - ticks[0].u) * px, pane.name).toBeLessThan(2);
      seen[pane.axis] = barDiscs(runs, px, pane.axis).map((disc) => label(disc.stop)).join(' ');
    }
    const all = '一 二 一 三 四 五 六 五 八 七 八';
    expect(Object.keys(seen).map(Number).sort((a, b) => a - b)).toEqual([526, 553, 738, 769, 909, 994]);
    expect([seen[909], seen[769], seen[738], seen[994]]).toEqual([all, all, all, all]);
    expect(seen[553]).toBe('一 二 一 三 四 六 五 八 七 八');
    expect(seen[526]).toBe('一 二 一 三 四 六 五 七 八');
  });

  // 沙盘照做出来的这一份摆：它没有给的名字，沙盘不会自己立出来（tests/stage/piece-tables.test.ts 立的也是这一份要的那些）。
  // 工具少给了哪一段，要在这里看得出来：哪几段带着，钉在这里。行迹改了、这些段变了，照工具现在做出来的改这几行
  // wide 的二十一段里，十二段是他的脚出了那一站那一节的沙盘（t043–t046、t079、t088、t089、t096、t097、t140–t142），
  // 九段是脚在里面、人却站到了栏上边那一排按钮的后面（t022、t023、t065、t069、t093、t099、t126、t127、t128：2026-12-02 起工具也问这一样）
  it('歌德的那一份：工具给了五十九段一个要在他旁边立出来的名字（name，十九个不同的），二十一段看全程（wide：十二段是脚出了那一节的沙盘，九段是他会站到按钮后面），六段写了播放时看哪一节（playIn）——哪几段，钉在这里', () => {
    if (id !== 'goethe') return;
    const named = bar.stretches.filter((stretch) => stretch.name !== undefined);
    expect(named).toHaveLength(59);
    expect(named.map((stretch) => stretch.id).join(' ')).toBe(
      't003 t014 t040 t052 t060 t066 t072 t074 t082 t087 t090 t096 t098 t102 t106 t110 t114 t119 t136 t146 t148 t151 t154 t157 t160 t164 t169 t171 t173 t175 t177 t181 t183 t186 t188 t190 t194 t204 t206 t209 t217 t219 t222 t228 t230 t232 t235 t238 t240 t242 t246 t248 t251 t253 t255 t258 t260 t264 t266',
    );
    for (const stretch of named) expect(stretch.name, stretch.id).not.toBe('');
    expect(new Set(named.map((stretch) => stretch.name)).size).toBe(19);
    expect(bar.stretches.find((stretch) => stretch.id === 't052')?.name).toBe('爱森纳赫');
    const wide = bar.stretches.filter((stretch) => stretch.wide).map((stretch) => stretch.id);
    expect(wide.join(' ')).toBe('t022 t023 t043 t044 t045 t046 t065 t069 t079 t088 t089 t093 t096 t097 t099 t126 t127 t128 t140 t141 t142');
    expect(wide).toHaveLength(21);
    // 原来的十二段都还在
    for (const id of 't043 t044 t045 t046 t079 t088 t089 t096 t097 t140 t141 t142'.split(' ')) expect(wide).toContain(id);
    expect(bar.stretches.filter((stretch) => stretch.playIn !== undefined).map((stretch) => `${stretch.id}:${stretch.playIn}`).join(' ')).toBe('t006:frankfurt t063:weimar-1 t065:whole t069:whole t077:whole t093:whole');
  });
});
