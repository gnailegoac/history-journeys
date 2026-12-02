// 行迹的工具里公历的那一段（tests/support/itineraryTool.ts 第四段）和核对原话的工具（tests/support/itineraryCopies.ts）自己的测试：
//   公历的日子算得对不对（对着另一种算法、对着知道的几天）；年月的表；头尾和路上各处排在哪（一种情形一个编出来的小行迹）；
//   做出来的那一份（样本的那一份就是工具做的；新添的字段只在手写的那一份有的时候才写；苏轼的那一份一个字节不变）；
//   照镜头算的两样（wide、playIn，工具的第五段）：样本的那一份里是哪几段、为什么；规矩一条一条用编出来的回答查；
//   原话在抄本里找得到找不到（对着样本旁边那几页编出来的抄本）。
// 规则 22 的公历查法，测试在 itineraryGregorian.test.ts。

import { describe, expect, it } from 'vitest';
import type { Itinerary, ItineraryBar, ItineraryMoment, ItineraryStretch, ItineraryWaypoint } from '../../src/domain/itinerary';
import type { RouteScene } from '../../src/domain/scene';
import type { Figure } from '../../src/domain/types';
import type { PiecePlace } from '../../src/stage/types';
import { madeUpRouteOf } from '../stage/support/madeUpRoute';
import { style as madeUpStyle } from '../stage/support/madeUpStyle';
import { checkCopies, copiesFailed, copiesReport, filesOf, findPassage, indexNotUsed, plainText } from '../support/itineraryCopies';
import {
  PLACING_SHARED_PERIOD,
  PLACING_SQUEEZED,
  PLACING_TWO_PERIODS,
  barText,
  birthdayIn,
  easterOf,
  gregorianDate,
  gregorianDay,
  gregorianDayOfIso,
  gregorianIso,
  gregorianPeriods,
  gregorianWindow,
  placeInstants,
  placeNameOf,
  projectItinerary,
  stretchPlaces,
  VIEW_ROAD_STEPS,
  viewFields,
  weekdayOf,
} from '../support/itineraryTool';
import { BAR_PANES, footInside, tableViews } from '../support/itineraryViews';
import type { BarViews } from '../support/itineraryViews';
import { feastDays, gregorianPlacingProblems, relativeDays } from './itineraryGregorian';

const texts = import.meta.glob<string>('./fixtures/gregorian/**/*.{json,txt}', { query: '?raw', import: 'default', eager: true });
const firstFigure = import.meta.glob<string>('/content/figures/su-shi/{figure.json,itinerary.json,itinerary.bar.json,scenes/route.json}', { query: '?raw', import: 'default', eager: true });
const read = (name: string): string => texts[`./fixtures/gregorian/figures/walker/${name}`];
const FIGURE = JSON.parse(read('figure.json')) as Figure;
const ROUTE = JSON.parse(read('scenes/route.json')) as RouteScene;
const GOOD = JSON.parse(read('itinerary.json')) as Itinerary;
const copyOf = (): Itinerary => JSON.parse(read('itinerary.json')) as Itinerary;
/**
 * 样本的全程沙盘各节的镜头（工具照它算 wide、playIn）。样本自己没有带地形文件：地面借编出来的那一座沙盘的
 *（tests/content/fixtures/made-up/，同一个范围、同一张高程网格），样式是编出来的那一种。
 */
const VIEWS = tableViews(madeUpRouteOf(ROUTE), madeUpStyle);
/** 样本旁边那几页编出来的抄本：相对 pages/ 的路径 → 文件里的字。 */
const PAGES: Record<string, string> = Object.fromEntries(
  Object.entries(texts)
    .filter(([path]) => path.includes('/pages/'))
    .map(([path, text]) => [path.replace('./fixtures/gregorian/pages/', ''), text]),
);

// ---------------------------------------------------------------- 编小行迹用的几样

const day = (iso: string, more: Partial<ItineraryMoment> = {}): ItineraryMoment => {
  const [year, month, d] = iso.split('-').map(Number);
  return { text: 'x', year, precision: 'day', month, day: d, zh: iso, ...more };
};
const span = (precision: ItineraryMoment['precision'], earliest: string, latest: string): ItineraryMoment => ({ text: 'x', year: Number(earliest.slice(0, 4)), precision, earliest, latest, zh: `${earliest}…${latest}` });
const base = { stopYearsOf: 'a', sourceIds: [], class: 'text' as const, unsure: '', label: '', says: '', saysDates: [] };
const stay = (id: string, start: ItineraryMoment, end: ItineraryMoment): ItineraryStretch => ({ ...base, id, kind: 'stop', stop: 'a', place: 'p', start, end });
const road = (id: string, start: ItineraryMoment, end: ItineraryMoment, waypoints: ItineraryWaypoint[] = []): ItineraryStretch => ({ ...base, id, kind: 'road', journey: 'j', from: '甲', to: '乙', parts: [], start, end, waypoints });
const station = (name: string, date?: ItineraryMoment, at: [number, number] | null = [10, 50]): ItineraryWaypoint => ({ name, ...(at ? { at } : {}), ...(date ? { date } : {}), sourceIds: [], note: '' });
/** 一段接一段：给出各个日子，一段的 end 就是下一段的 start。kinds 里写 r 的是路。 */
const life = (moments: ItineraryMoment[], kinds = '', waypoints: Record<number, ItineraryWaypoint[]> = {}): Pick<Itinerary, 'stretches'> => ({
  stretches: moments.slice(1).map((end, i) => (kinds[i] === 'r' ? road(`s${i + 1}`, moments[i], end, waypoints[i] ?? []) : stay(`s${i + 1}`, moments[i], end))),
});
const n = (iso: string): number => gregorianDayOfIso(iso) ?? NaN;
/** 另一种算法：JavaScript 自己的日历（它的公历往前也是照格里历推的）。 */
const utc = (iso: string): Date => new Date(`${iso}T00:00:00Z`);
const daysBetween = (a: string, b: string): number => Math.round((utc(b).getTime() - utc(a).getTime()) / 86_400_000);

// ---------------------------------------------------------------- 公历的日子

describe('公历的日子：第几天、星期几、有没有这一天', () => {
  it('对着知道的几天：1749 年 8 月 28 日是星期四，1788 年 6 月 18 日是星期三，1832 年 3 月 22 日是星期四', () => {
    // weekdayOf：0 是星期一
    expect(weekdayOf(gregorianDay(1749, 8, 28))).toBe(3);
    expect(weekdayOf(gregorianDay(1788, 6, 18))).toBe(2);
    expect(weekdayOf(gregorianDay(1832, 3, 22))).toBe(3);
    // 这几天也用另一种算法查过：一样
    for (const iso of ['1749-08-28', '1788-06-18', '1832-03-22', '1794-08-10', '1801-08-23', '1802-04-02']) expect(weekdayOf(n(iso)), iso).toBe((utc(iso).getUTCDay() + 6) % 7);
    expect(weekdayOf(n('1794-08-10'))).toBe(6); // 1794 年 8 月 10 日是星期日
    expect(weekdayOf(n('1801-08-23'))).toBe(6); // 样本里信头写“星期六，23 日”的那一天是星期日
  });

  it('从 1749 年 8 月 28 日到 1832 年 3 月 22 日是 30,156 天；两种算法一天不差', () => {
    expect(gregorianDay(1832, 3, 22) - gregorianDay(1749, 8, 28)).toBe(30156);
    expect(daysBetween('1749-08-28', '1832-03-22')).toBe(30156);
    // 1807 年 5 月 16 日是第 21,079 天
    expect(gregorianDay(1807, 5, 16) - gregorianDay(1749, 8, 28)).toBe(21079);
    for (const iso of ['1749-08-28', '1750-01-01', '1799-12-31', '1800-02-28', '1800-03-01', '1804-02-29', '1804-03-01', '1832-03-22', '1900-03-01', '2000-02-29']) {
      expect(n(iso) - n('1749-08-28'), iso).toBe(daysBetween('1749-08-28', iso));
    }
  });

  it('1800 年 2 月 29 日没有这一天，1804 年 2 月 29 日有；写法不对的不认；来回换不走样', () => {
    expect(gregorianDayOfIso('1800-02-29')).toBeNull();
    expect(gregorianDayOfIso('1804-02-29')).not.toBeNull();
    expect(gregorianDayOfIso('1900-02-29')).toBeNull();
    expect(gregorianDayOfIso('2000-02-29')).not.toBeNull();
    expect(gregorianDayOfIso('1801-04-31')).toBeNull();
    expect(gregorianDayOfIso('1801-4-3')).toBeNull();
    expect(gregorianDayOfIso(18010403)).toBeNull();
    for (const iso of ['1749-08-28', '1799-12-31', '1800-01-01', '1800-03-01', '1804-02-29', '1832-03-22']) expect(gregorianIso(n(iso))).toBe(iso);
    expect(gregorianDate(gregorianDay(1804, 2, 29) + 1)).toEqual([1804, 3, 1]);
    expect(gregorianDate(gregorianDay(1800, 2, 28) + 1)).toEqual([1800, 3, 1]);
    // 同一天，公历的儒略日数比儒略历的写法晚：1800 年 3 月以后差 12 天——这里只认公历
    expect(gregorianDay(1801, 1, 1) - gregorianDay(1800, 1, 1)).toBe(365);
    expect(gregorianDay(1805, 1, 1) - gregorianDay(1804, 1, 1)).toBe(366);
  });

  it('一个日子占哪几天：day 是那一天；about 说的是那一天、范围另写；plan 说的是打算的那一天、最晚到 latest', () => {
    expect(gregorianWindow(day('1801-05-04'))).toEqual({ named: n('1801-05-04'), lo: n('1801-05-04'), hi: n('1801-05-04') });
    expect(gregorianWindow({ ...day('1801-05-04'), precision: 'about', earliest: '1801-05-03', latest: '1801-05-05' })).toEqual({ named: n('1801-05-04'), lo: n('1801-05-03'), hi: n('1801-05-05') });
    expect(gregorianWindow({ ...day('1801-05-04'), precision: 'plan', latest: '1801-05-09' })).toEqual({ named: n('1801-05-04'), lo: n('1801-05-04'), hi: n('1801-05-09') });
    expect(gregorianWindow(span('before', '1801-05-01', '1801-05-04'))).toEqual({ named: null, lo: n('1801-05-01'), hi: n('1801-05-04') });
    expect(gregorianWindow({ ...day('1801-02-30') })).toEqual({ named: null, lo: null, hi: null });
  });
});

/** 复活节的另一种算法（高斯的办法，连它的两处例外）。 */
function easterByGauss(year: number): [number, number] {
  const [a, b, c] = [year % 19, year % 4, year % 7];
  const k = Math.floor(year / 100);
  const p = Math.floor((13 + 8 * k) / 25);
  const q = Math.floor(k / 4);
  const M = (15 - p + k - q) % 30;
  const N = (4 + k - q) % 7;
  const d = (19 * a + M) % 30;
  const e = (2 * b + 4 * c + 6 * d + N) % 7;
  let date = 22 + d + e; // 3 月的第几天
  if (d === 29 && e === 6) date = 50; // 4 月 19 日
  if (d === 28 && e === 6 && (11 * M + 11) % 30 < 19) date = 49; // 4 月 18 日
  return date > 31 ? [4, date - 31] : [3, date];
}

describe('复活节和照它算的节日', () => {
  it('四个年份对着印出来的日子：1775 年 4 月 16 日，1787 年 4 月 8 日，1802 年 4 月 18 日，1818 年 3 月 22 日（最早的一种）', () => {
    expect(easterOf(1775)).toEqual([4, 16]);
    expect(easterOf(1787)).toEqual([4, 8]);
    expect(easterOf(1802)).toEqual([4, 18]);
    expect(easterOf(1818)).toEqual([3, 22]);
  });

  it('两种算法从 1700 年到 1899 年年年一样，而且都是星期日', () => {
    for (let year = 1700; year < 1900; year++) {
      expect(easterOf(year), String(year)).toEqual(easterByGauss(year));
      expect(weekdayOf(gregorianDay(year, ...easterOf(year))), String(year)).toBe(6);
    }
  });

  it('照复活节算的几个节日：1787 年的圣体节是 6 月 7 日；各是星期几', () => {
    const on = (word: string, year: number): string => gregorianIso(feastDays(word, year)[0].day);
    expect([on('Charfreytag', 1787), on('Ostermontag', 1787), on('Himmelfahrt', 1787), on('Pfingstsonntag', 1787), on('Pfingst Montag', 1787), on('Frohnleichnam', 1787)]).toEqual(['1787-04-06', '1787-04-09', '1787-05-17', '1787-05-27', '1787-05-28', '1787-06-07']);
    expect([on('Karfreitag', 1802), on('Himmelfahrt', 1802), on('Pfingstmontag', 1802), on('Fronleichnam', 1802)]).toEqual(['1802-04-16', '1802-05-27', '1802-06-07', '1802-06-17']);
    expect([on('Pfingstsonntag', 1775), on('Fronleichnam', 1775), on('Himmelfahrt', 1818), on('Fronleichnam', 1818)]).toEqual(['1775-06-04', '1775-06-15', '1818-04-30', '1818-05-21']);
    for (const year of [1775, 1787, 1802, 1818]) {
      const weekday = (word: string): number => weekdayOf(feastDays(word, year)[0].day);
      expect([weekday('Karfreitag'), weekday('Ostermontag'), weekday('Himmelfahrt'), weekday('Pfingstsonntag'), weekday('Pfingstmontag'), weekday('Fronleichnam')], String(year)).toEqual([4, 0, 3, 6, 0, 3]);
    }
    // 固定的几个
    expect([on('Michaelis', 1765), on('Johannistag', 1801), on('Martini', 1801)]).toEqual(['1765-09-29', '1801-06-24', '1801-11-11']);
  });

  it('节日前面同一个半句里说相对日子的词；“Morgens”不是“明天”', () => {
    expect(feastDays('Vorgestern Abend sind wir eingetroffen; gestern war Ostertag.', 1802)[0].shift).toBe(-1);
    expect(feastDays('Am Ostertag sind wir eingetroffen.', 1802)[0].shift).toBeNull();
    expect(feastDays('Gestern kamen wir an; heute ist Ostertag.', 1802)[0].shift).toBe(0);
    expect(relativeDays('Morgen früh gehe ich von hier ab.')).toEqual([1]);
    expect(relativeDays('Morgens um neun Uhr')).toEqual([]);
    expect(relativeDays('bei unserer vorgestrigen Ankunft')).toEqual([-2]);
    expect(relativeDays('Übermorgen reisen wir weiter')).toEqual([2]);
    expect(relativeDays('Vorgestern Abend sind wir eingetroffen')).toEqual([-2]);
  });
});

// ---------------------------------------------------------------- 年月的表

describe('年月的表：从出生那天起，每一个 1 月 1 日、每一个生日一行', () => {
  it('1749 年 8 月 28 日到 1832 年 3 月 22 日的一生是 166 行；周岁在每一个 8 月 28 日加一，去世的时候 82 岁', () => {
    const rows = gregorianPeriods(life([day('1749-08-28'), day('1832-03-22')]));
    expect(rows).toHaveLength(166);
    expect(rows[0]).toEqual({ year: 1749, first: n('1749-08-28'), age: 0 });
    expect(rows.slice(1, 5).map((row) => [gregorianIso(row.first), row.year, row.age])).toEqual([
      ['1750-01-01', 1750, 0],
      ['1750-08-28', 1750, 1],
      ['1751-01-01', 1751, 1],
      ['1751-08-28', 1751, 2],
    ]);
    expect([gregorianIso(rows[164].first), rows[164].age]).toEqual(['1831-08-28', 82]);
    expect([gregorianIso(rows[165].first), rows[165].year, rows[165].age]).toEqual(['1832-01-01', 1832, 82]);
    rows.forEach((row, i) => {
      const [year, month, d] = gregorianDate(row.first);
      // 另数一遍：过了几个生日
      expect(row.age, gregorianIso(row.first)).toBe(year - 1749 - (month < 8 || (month === 8 && d < 28) ? 1 : 0));
      expect(row.year).toBe(year);
      if (i > 0) {
        expect(row.first).toBeGreaterThan(rows[i - 1].first);
        expect(row.age - rows[i - 1].age).toBe(month === 8 && d === 28 ? 1 : 0);
        expect([`${month}-${d}`]).toEqual([i % 2 === 1 ? '1-1' : '8-28']);
      }
    });
    // 83 个 1 月 1 日（1750 到 1832），82 个生日（1750 到 1831）
    expect(rows.filter((row) => gregorianDate(row.first)[1] === 1)).toHaveLength(83);
    expect(rows.slice(1).filter((row) => gregorianDate(row.first)[1] === 8)).toHaveLength(82);
  });

  it('2 月 29 日生的，平年的生日算 3 月 1 日；1 月 1 日生的一年只有一行；头尾还没有写对的时候是空的', () => {
    const born = n('1804-02-29');
    expect([1805, 1806, 1807, 1808].map((year) => gregorianIso(birthdayIn(born, year)))).toEqual(['1805-03-01', '1806-03-01', '1807-03-01', '1808-02-29']);
    const leap = gregorianPeriods(life([day('1804-02-29'), day('1806-06-01')]));
    expect(leap.map((row) => [gregorianIso(row.first), row.age])).toEqual([['1804-02-29', 0], ['1805-01-01', 0], ['1805-03-01', 1], ['1806-01-01', 1], ['1806-03-01', 2]]);
    const newYear = gregorianPeriods(life([day('1800-01-01'), day('1802-06-01')]));
    expect(newYear.map((row) => [gregorianIso(row.first), row.age])).toEqual([['1800-01-01', 0], ['1801-01-01', 1], ['1802-01-01', 2]]);
    expect(gregorianPeriods(life([span('month', '1800-01-01', '1800-01-31'), day('1802-06-01')]))).toEqual([]);
    expect(gregorianPeriods({ stretches: [] })).toEqual([]);
  });
});

// ---------------------------------------------------------------- 排位置

describe('头尾和路上各处排在哪（公历）：placeInstants', () => {
  /** 排出来的各个位置，从第 0 天数起。 */
  const placed = (itinerary: Pick<Itinerary, 'stretches'>): number[] => {
    const placing = placeInstants(itinerary);
    return placing.instants.map((instant) => Math.round((instant.at - placing.zero) * 1e6) / 1e6);
  };
  const D = daysBetween('1800-03-01', '1801-05-10');

  it('精确到日的各在那一天的正中；第 0 天是头一段的 start 那一天', () => {
    const placing = placeInstants(life([day('1800-03-01'), day('1801-05-10'), day('1805-06-01')]));
    expect(placing.zero).toBe(n('1800-03-01'));
    expect(placing.problems).toEqual([]);
    expect(placed(life([day('1800-03-01'), day('1801-05-10'), day('1805-06-01')]))).toEqual([0.5, D + 0.5, daysBetween('1800-03-01', '1805-06-01') + 0.5]);
    expect(placing.numbers).toEqual(placing.instants.map((instant) => instant.at));
  });

  it('一天里走完的一趟路：头在这一天的三分之一处，尾在三分之二处', () => {
    const at = placed(life([day('1800-03-01'), day('1801-05-10'), day('1801-05-10'), day('1805-06-01')], ' r'));
    expect(at[1]).toBeCloseTo(D + 1 / 3, 5);
    expect(at[2]).toBeCloseTo(D + 2 / 3, 5);
    // 一天里去了又回来（去的路、回来的路，中间没有住下来的一段）：四分之一、二分之一、四分之三
    const round = placed(life([day('1800-03-01'), day('1801-05-10'), day('1801-05-10'), day('1801-05-10'), day('1805-06-01')], ' rr'));
    expect(round.slice(1, 4)).toEqual([D + 0.25, D + 0.5, D + 0.75]);
  });

  it('头一天动身、“当天或者第二天”到：动身在那一天的正中，到在第二天的四分之一处', () => {
    const at = placed(life([day('1800-03-01'), day('1801-05-10'), span('either', '1801-05-10', '1801-05-11'), day('1805-06-01')], ' r'));
    expect(at.slice(1, 3)).toEqual([D + 0.5, D + 1.25]);
  });

  it('路上精确到日又有位置的一处同动身是一天：动身在三分之一处，这一处在三分之二处，从不排到这一段开始以前', () => {
    const itinerary = life([day('1800-03-01'), day('1801-05-10'), day('1801-05-12'), day('1805-06-01')], ' r', { 1: [station('丙', day('1801-05-10'))] });
    const placing = placeInstants(itinerary);
    expect(placing.instants.map((instant) => instant.waypoint)).toEqual([null, null, 0, null, null]);
    const at = placed(itinerary);
    expect(at[1]).toBeCloseTo(D + 1 / 3, 5);
    expect(at[2]).toBeCloseTo(D + 2 / 3, 5);
    expect(at[3]).toBe(D + 2.5);
    // 链上的各个日子（numbers）里没有路上的那一处
    expect(placing.numbers).toHaveLength(4);
  });

  it('路上歇下来的一处（到、离开两个日子都精确到日）：两个位置之间小像站在那里；不精确到日的、没有位置的一处不排', () => {
    const points = [station('丙', day('1801-05-11')), station('离开丙', day('1801-05-14')), station('丁', span('month', '1801-05-01', '1801-05-31')), station('戊', day('1801-05-15'), null), station('己')];
    const itinerary = life([day('1800-03-01'), day('1801-05-10'), day('1801-05-20'), day('1805-06-01')], ' r', { 1: points });
    expect(placeInstants(itinerary).instants.map((instant) => instant.waypoint)).toEqual([null, null, 0, 1, null, null]);
    expect(placed(itinerary).slice(1, 5)).toEqual([D + 0.5, D + 1.5, D + 4.5, D + 10.5]);
  });

  it('打算的一天、“前后”的一天，占的是它说的那一天', () => {
    const plan = { ...day('1801-05-10'), precision: 'plan' as const, latest: '1801-05-15' };
    const about = { ...day('1801-05-20'), precision: 'about' as const, earliest: '1801-05-19', latest: '1801-05-21' };
    expect(placed(life([day('1800-03-01'), plan, about, day('1805-06-01')])).slice(1, 3)).toEqual([D + 0.5, D + 10.5]);
  });

  it('范围里正好有一个年月的起头（1 月 1 日、生日）、又只有它一个日子：放在那个起头上', () => {
    const newYear = placed(life([day('1800-03-01'), span('after', '1800-12-28', '1801-01-03'), day('1805-06-01')]));
    expect(newYear[1]).toBe(daysBetween('1800-03-01', '1801-01-01'));
    const birthday = placed(life([day('1800-03-01'), span('before', '1801-02-26', '1801-03-03'), day('1805-06-01')]));
    expect(birthday[1]).toBe(daysBetween('1800-03-01', '1801-03-01'));
    // 范围的头一天就是 1 月 1 日的：起头不在范围里面，放在正中
    const from = placed(life([day('1800-03-01'), span('month', '1801-01-01', '1801-01-10'), day('1805-06-01')]));
    expect(from[1]).toBe(daysBetween('1800-03-01', '1801-01-01') + 5);
    // 前一个日子已经放在起头以后：可用的这一截里没有起头了
    const after = placed(life([day('1800-03-01'), day('1801-01-01'), span('before', '1800-12-28', '1801-01-03'), day('1805-06-01')]));
    expect(after.slice(1, 3)).toEqual([daysBetween('1800-03-01', '1801-01-01') + 0.5, daysBetween('1800-03-01', '1801-01-01') + 0.5 + 1.25]);
    // 路上的一处不放到起头上（只有链上的日子才放）
    const way = life([day('1800-03-01'), day('1800-12-30'), day('1801-01-02'), day('1805-06-01')], ' r', { 1: [station('丙', { ...day('1800-12-31') })] });
    expect(placeInstants(way).problems).toEqual([]);
  });

  it('范围里有两个年月的起头：排不下；共用的一截里有一个年月的起头：排不下（位置还是匀着排出来）', () => {
    const two = placeInstants(life([day('1800-03-01'), span('after', '1800-12-28', '1801-03-05'), day('1805-06-01')]));
    expect(two.problems).toEqual([{ instant: 1, problem: PLACING_TWO_PERIODS }]);
    const shared = life([day('1800-03-01'), span('after', '1800-12-28', '1801-01-03'), span('before', '1800-12-28', '1801-01-03'), day('1805-06-01')], ' r');
    expect(placeInstants(shared).problems).toEqual([{ instant: 1, problem: PLACING_SHARED_PERIOD }]);
    const at = placed(shared);
    const from = daysBetween('1800-03-01', '1800-12-28');
    expect(at[1]).toBeCloseTo(from + 7 / 3, 5);
    expect(at[2]).toBeCloseTo(from + 14 / 3, 5);
    // 共用的一截里没有年月的起头：照样匀着排，不报
    const fine = life([day('1800-03-01'), span('after', '1800-10-01', '1800-10-06'), span('before', '1800-10-01', '1800-10-06'), day('1805-06-01')], ' r');
    expect(placeInstants(fine).problems).toEqual([]);
    expect(placed(fine).slice(1, 3)).toEqual([daysBetween('1800-03-01', '1800-10-01') + 2, daysBetween('1800-03-01', '1800-10-01') + 4]);
  });

  it('一个日子被前后两个日子挤得没有地方：排不下', () => {
    // 到的那一天写在动身的前一天
    const back = placeInstants(life([day('1800-03-01'), day('1801-05-10'), day('1801-05-09'), day('1805-06-01')], ' r'));
    expect(back.problems.map((item) => item.problem)).toEqual([PLACING_SQUEEZED, PLACING_SQUEEZED]);
    expect(back.instants[1].at).toBeNaN();
    // 一个范围整个落在前一个日子以前
    const before = placeInstants(life([day('1800-03-01'), day('1801-05-10'), span('month', '1801-04-01', '1801-04-30'), day('1805-06-01')]));
    expect(before.problems.map((item) => item.problem)).toContain(PLACING_SQUEEZED);
    // 范围没有写全的另报一句
    const open = placeInstants(life([day('1800-03-01'), { text: 'x', year: 1801, precision: 'after', earliest: '1801-05-10' }, day('1805-06-01')]));
    expect(open.problems).toEqual([{ instant: 1, problem: expect.stringContaining('范围没有写全') }]);
  });

  it('收紧：一个范围的头不早于前一个日子，尾不晚于后一个日子', () => {
    // “5 月 10 日以后”，范围写到 5 月 20 日，可后一个日子是 5 月 13 日：它只能在 10 日到 13 日里
    const at = placed(life([day('1800-03-01'), span('after', '1801-05-10', '1801-05-20'), day('1801-05-13'), day('1805-06-01')], ' r'));
    expect(at.slice(1, 3)).toEqual([D + 2, D + 3.5]);
    const placing = placeInstants(life([day('1800-03-01'), span('after', '1801-05-10', '1801-05-20'), day('1801-05-13'), day('1805-06-01')], ' r'));
    expect([placing.instants[1].lo, placing.instants[1].hi]).toEqual([n('1801-05-10'), n('1801-05-14')]);
  });

  it('排出来的位置取到小数点后两位以后还要一个比一个靠后（规则 22 第一句）：一天里挤了两百处的排不开', () => {
    const points = Array.from({ length: 200 }, (_, i) => station(`丙${i}`, day('1801-05-10')));
    const crowded = life([day('1800-03-01'), day('1801-05-10'), day('1801-05-10'), day('1805-06-01')], ' r', { 1: points }) as Itinerary;
    expect(placeInstants(crowded).problems).toEqual([]);
    const found = gregorianPlacingProblems(crowded, 'x.json').map((v) => v.problem);
    expect(found.length).toBeGreaterThan(0);
    expect(found[0]).toContain('取到小数点后两位是同一个位置');
    const few = life([day('1800-03-01'), day('1801-05-10'), day('1801-05-10'), day('1805-06-01')], ' r', { 1: points.slice(0, 20) }) as Itinerary;
    expect(gregorianPlacingProblems(few, 'x.json')).toEqual([]);
  });
});

// ---------------------------------------------------------------- 做出来的那一份

describe('时间轴用的那一份（公历）', () => {
  const made = projectItinerary(GOOD, FIGURE, ROUTE, VIEWS);

  it('样本旁边的那一份就是工具现在做出来的', () => {
    expect(read('itinerary.bar.json')).toBe(barText(made));
  });

  it('手写的那一份有 dating、sizes、legend 的才写，原样抄；没有的不写', () => {
    expect(Object.keys(made)).toEqual(['day0', 'name', 'dating', 'sizes', 'legend', 'years', 'first', 'last', 'stretches']);
    expect([made.dating, made.sizes, made.legend]).toEqual([GOOD.dating, GOOD.sizes, GOOD.legend]);
    const bare = copyOf();
    delete bare.sizes;
    delete bare.legend;
    expect(Object.keys(projectItinerary(bare, FIGURE, ROUTE))).toEqual(['day0', 'name', 'dating', 'years', 'first', 'last', 'stretches']);
  });

  it('第 0 天、年月的表、每一段到第几天、路上的一处', () => {
    expect(made.day0).toBe('1799-06-01');
    expect(made.name).toBe(FIGURE.name);
    // 一行是从一个 1 月 1 日或者一个生日起的一截：公元年、""、从第几天起、周岁
    expect(made.years).toEqual([
      [1799, '', 0, 0],
      [1800, '', 214, 0],
      [1800, '', 365, 1],
      [1801, '', 579, 1],
      [1801, '', 730, 2],
      [1802, '', 944, 2],
      [1802, '', 1095, 3],
      [1803, '', 1309, 3],
      [1803, '', 1460, 4],
      [1804, '', 1674, 4],
      [1804, '', 1826, 5],
    ]);
    const until = Object.fromEntries(made.stretches.map((s) => [s.id, s.until]));
    // 一天里走完的那趟路（s08）：头在三分之一处，尾在三分之二处
    expect([until.s07, until.s08]).toEqual([1136.33, 1136.67]);
    // “22 日或 23 日”放在两天的正中；打算的一天在那一天的正中；“已在”排在它以后剩下的那一截的正中
    expect([until.s04, until.s09, until.s10]).toEqual([813, 1147.5, 1149.25]);
    expect(until.s11).toBe(daysBetween('1799-06-01', '1804-09-15') + 0.5);
    expect(made.stretches[1].legs).toEqual([[[159.8, 20.25], 703.5]]);
    expect(made.stretches.every((s) => s.plainMonths === undefined)).toBe(true);
    expect(made.stretches.map((s) => s.look)).toEqual(['stop', 'road', 'stop', 'road', 'stop', 'quiet', 'stop', 'road', 'quiet', 'road', 'stop']);
  });

  it('name：全程沙盘写了 stop-years、站的又不是这一截年月那一站的地名点，才写那个地名点的名字', () => {
    expect(made.stretches.filter((s) => s.name !== undefined).map((s) => [s.id, s.place, s.name])).toEqual([['s06', 'p-yin', '寅镇']]);
    // 没有给全程沙盘、沙盘没有写 stopShows 的：不写
    expect(projectItinerary(GOOD, FIGURE).stretches.some((s) => s.name !== undefined)).toBe(false);
    const plain = JSON.parse(read('scenes/route.json')) as RouteScene;
    delete plain.roads.stopShows;
    expect(projectItinerary(GOOD, FIGURE, plain).stretches.some((s) => s.name !== undefined)).toBe(false);
    // 站在一站的地名点上、年月却算在另一站名下的一段（stop-point）也写；就是这一截年月那一站的不写
    const copy = copyOf();
    const stayed = copy.stretches[5];
    if (stayed.kind === 'elsewhere') stayed.tablePoint = { type: 'stop-point', place: 'p-chou' };
    expect(placeNameOf(copy.stretches[5], ROUTE)).toBe('丑泉');
    copy.stretches[5].stopYearsOf = 'chou';
    expect(placeNameOf(copy.stretches[5], ROUTE)).toBeUndefined();
    expect(placeNameOf(copy.stretches[0], ROUTE)).toBeUndefined();
  });

  it('不写 dating 的行迹（苏轼的那一份）：给不给全程沙盘，做出来的都是仓库里的那一份，一个字节不差；里面没有新添的字段', () => {
    const itinerary = JSON.parse(firstFigure['/content/figures/su-shi/itinerary.json']) as Itinerary;
    const figure = JSON.parse(firstFigure['/content/figures/su-shi/figure.json']) as Figure;
    const route = JSON.parse(firstFigure['/content/figures/su-shi/scenes/route.json']) as RouteScene;
    const committed = firstFigure['/content/figures/su-shi/itinerary.bar.json'];
    expect(barText(projectItinerary(itinerary, figure, route))).toBe(committed);
    expect(barText(projectItinerary(itinerary, figure))).toBe(committed);
    // 他的全程沙盘没有写 stop-years：交了镜头（哪怕说哪一处都装不下）也不照它算，还是那一份
    expect(barText(projectItinerary(itinerary, figure, route, { holds: () => false }))).toBe(committed);
    expect(barText(projectItinerary(itinerary, figure, route, VIEWS))).toBe(committed);
    const bar = JSON.parse(committed) as Record<string, unknown>;
    expect(Object.keys(bar)).toEqual(['day0', 'name', 'years', 'first', 'last', 'stretches']);
    expect((bar.stretches as Record<string, unknown>[]).some((s) => 'name' in s || 'wide' in s || 'playIn' in s)).toBe(false);
  });
});

// ---------------------------------------------------------------- 照镜头算的两样

describe('时间轴用的那一份：工具照镜头和地面算的 wide、playIn（全程沙盘写了 stop-years 的才算）', () => {
  const made = projectItinerary(GOOD, FIGURE, ROUTE, VIEWS);
  const index = (id: string): number => made.stretches.findIndex((s) => s.id === id);
  /** 一份抄本，换几个数（给编出来的回答用：不碰样本）。 */
  const withSizes = (sizes: Partial<NonNullable<ItineraryBar['sizes']>>): ItineraryBar => {
    const bar = JSON.parse(JSON.stringify(projectItinerary(GOOD, FIGURE, ROUTE))) as ItineraryBar;
    bar.sizes = { ...(bar.sizes as NonNullable<ItineraryBar['sizes']>), ...sizes };
    return bar;
  };
  const marks = (bar: ItineraryBar, views: BarViews) => {
    const { wide, playIn } = viewFields(bar, views);
    return { wide: bar.stretches.filter((_, i) => wide[i]).map((s) => s.id), playIn: bar.stretches.flatMap((s, i) => (playIn[i] !== undefined ? [[s.id, playIn[i]]] : [])) };
  };

  it('样本的那一份：从丑泉回子城的那一段路（s04）写了 wide；头两截播放起来都不满五秒，头一段各写了 playIn——都是 "whole"；这两样写在一段的最后；没有给镜头、沙盘没有写 stop-years 的，一样也不写', () => {
    expect(made.stretches.filter((s) => s.wide !== undefined).map((s) => [s.id, s.wide])).toEqual([['s04', true]]);
    expect(made.stretches.filter((s) => s.playIn !== undefined).map((s) => [s.id, s.playIn])).toEqual([
      ['s01', 'whole'],
      ['s02', 'whole'],
    ]);
    expect(Object.keys(made.stretches[index('s04')]).slice(-1)).toEqual(['wide']);
    expect(Object.keys(made.stretches[index('s01')]).slice(-1)).toEqual(['playIn']);
    const none = (bar: ItineraryBar): boolean => bar.stretches.every((s) => s.wide === undefined && s.playIn === undefined);
    expect(none(projectItinerary(GOOD, FIGURE, ROUTE))).toBe(true);
    expect(none(projectItinerary(GOOD, FIGURE, undefined, VIEWS))).toBe(true);
    const plain = JSON.parse(read('scenes/route.json')) as RouteScene;
    delete plain.roads.stopShows;
    expect(none(projectItinerary(GOOD, FIGURE, plain, VIEWS))).toBe(true);
    // 这两样以外，同不照镜头做出来的一个字不差
    const bare = made.stretches.map(({ wide: _wide, playIn: _playIn, ...rest }) => rest);
    expect(bare).toEqual(projectItinerary(GOOD, FIGURE, ROUTE).stretches);
  });

  it('为什么是 s04：那一段路从丑泉起，子城那一节在两种窄的栏上装不下它的起头——别的十段，子城、丑泉各自的那一节在十一种栏上都装得下', () => {
    const outside = (id: string): string[] => {
      const i = index(id);
      const section = VIEWS.sectionOf(made.stretches[i].group);
      return BAR_PANES.filter((pane) => stretchPlaces(made, i).some((where) => !footInside(VIEWS.figure(section, pane, where, 0) ?? { x: -1, y: -1 }, pane))).map((pane) => pane.name);
    };
    // 问的是带时间轴的这十一种栏（工具、校验的第十句、照沙盘查小像的测试用的都是这一份）：人物页的四种，首页宽屏上的两种，别的竖着拿的平板五种
    expect(BAR_PANES.map((pane) => pane.name)).toEqual([
      '940 × 900，带时间轴',
      '584 × 768，带时间轴',
      '768 × 669，带时间轴',
      '1024 × 861，带时间轴',
      '800 × 900，带时间轴',
      '553 × 768，带时间轴',
      '744 × 730，带时间轴',
      '800 × 813，带时间轴',
      '810 × 701，带时间轴',
      '820 × 757，带时间轴',
      '834 × 765，带时间轴',
    ]);
    expect(outside('s04')).toEqual(['584 × 768，带时间轴', '553 × 768，带时间轴']);
    for (const s of made.stretches) if (s.id !== 's04') expect(outside(s.id), s.id).toEqual([]);
    // 那一段路的起头（丑泉）在外面，走到头（子城）在里面
    const places = stretchPlaces(made, index('s04'));
    expect(VIEWS.holds('zi', places[0])).toBe(false);
    expect(VIEWS.holds('zi', places[places.length - 1])).toBe(true);
    expect(VIEWS.holds('chou', places[0])).toBe(true);
    // 沙盘上没有的地方算装不下
    expect(VIEWS.holds('zi', { on: 'place', place: 'no-such-place' })).toBe(false);
    // “装得下”的头一样说的是脚在沙盘的那一块里——四边留出来的空以内：出了左边、右边，在按钮那一排上面，落到时间轴底下，都不算；正在边上的算
    //（第二样是他画出来的那一块不碰着栏上边那一排按钮里的哪一样：tests/stage/piece-tables.test.ts 照编出来的栏和位置查；这一份编出来的行迹里没有碰着的）
    for (const pane of BAR_PANES) {
      const [left, right, top, bottom] = [pane.insets.left, pane.size.width - pane.insets.right, pane.insets.top, pane.size.height - pane.insets.bottom];
      const middle = { x: (left + right) / 2, y: (top + bottom) / 2 };
      expect(bottom, pane.name).toBeLessThan(pane.size.height - 90);
      expect(footInside(middle, pane), pane.name).toBe(true);
      expect(footInside({ x: left - 1, y: middle.y }, pane), pane.name).toBe(false);
      expect(footInside({ x: right + 1, y: middle.y }, pane), pane.name).toBe(false);
      expect(footInside({ x: middle.x, y: top - 1 }, pane), pane.name).toBe(false);
      expect(footInside({ x: middle.x, y: bottom + 1 }, pane), pane.name).toBe(false);
      expect(footInside({ x: left, y: top }, pane), pane.name).toBe(true);
      expect(footInside({ x: right, y: bottom }, pane), pane.name).toBe(true);
    }
  });

  it('他在一段里站过哪里：站着的一段是他的那一处；路上的一段是沿着走的六十五处，头一处在起头、最后一处在尽头，路上有日子的那一处把它分成两程；沙盘上没有他的一段一处也没有', () => {
    expect(VIEW_ROAD_STEPS).toBe(64);
    expect(stretchPlaces(made, index('s01'))).toEqual([{ on: 'place', place: 'p-zi' }]);
    expect(stretchPlaces(made, index('s06'))).toEqual([{ on: 'place', place: 'p-yin', name: '寅镇' }]);
    expect(stretchPlaces(made, index('s09')).map((where) => where.on)).toEqual(['spot']);
    const road = stretchPlaces(made, index('s02')) as Extract<PiecePlace, { on: 'road' }>[];
    expect(road).toHaveLength(65);
    expect(road.every((where) => where.on === 'road')).toBe(true);
    expect([road[0].from, road[0].k]).toEqual(['start', 0]);
    expect([road[64].to, road[64].k]).toEqual(['end', 1]);
    // 卯村那一处（第 703.5 天）以前从起头走到它，以后从它走到尽头
    expect(road.filter((where) => where.from === 'start').length).toBeGreaterThan(20);
    expect(road.filter((where) => where.to === 'end').length).toBeGreaterThan(20);
    expect(road.every((where, k) => k === 0 || where.from !== road[k - 1].from || where.k >= road[k - 1].k)).toBe(true);
    const off: ItineraryBar = { ...made, stretches: [{ id: 'x', look: 'off', label: '', says: '', until: 10 }] };
    expect(stretchPlaces(off, 0)).toEqual([]);
  });

  it('wide：一段落在一站讲的年月里、那一站的那一节装不下他站过的哪一处，就写；问的是这一段自己那一站的那一节，路上的一段六十五处都问到；不在哪一站年月里的一段不问', () => {
    const asked: [string, string][] = [];
    const all: BarViews = {
      holds: (stop, where) => {
        asked.push([stop, where.on]);
        return true;
      },
    };
    const bar = withSizes({ runMin: 14 });
    expect(marks(bar, all)).toEqual({ wide: [], playIn: [] });
    // 每一段问的都是它自己那一站；站着的问一处，路上的问六十五处
    const count = (stop: string, on: string): number => asked.filter((item) => item[0] === stop && item[1] === on).length;
    expect(count('zi', 'place')).toBe(5);
    expect(count('zi', 'spot')).toBe(1);
    expect(count('zi', 'road')).toBe(65 * 3);
    expect(count('chou', 'place')).toBe(1);
    expect(count('chou', 'road')).toBe(65);
    expect(asked.length).toBe(5 + 1 + 65 * 3 + 1 + 65);
    // 只有一处装不下：站在寅镇的那一段；路上只有一处装不下也算
    expect(marks(bar, { holds: (_stop, where) => !(where.on === 'place' && where.place === 'p-yin') }).wide).toEqual(['s06']);
    let n = 0;
    expect(marks(bar, { holds: (stop, where) => !(stop === 'chou' && where.on === 'road' && ++n === 40) }).wide).toEqual(['s02']);
    // 不在哪一站年月里的一段：不问，也不写
    const loose: ItineraryBar = { ...bar, stretches: bar.stretches.map((s) => (s.id === 's06' ? (({ group: _group, ...rest }) => rest)(s) : s)) };
    expect(marks(loose, { holds: () => false }).wide).toEqual(bar.stretches.filter((s) => s.id !== 's06').map((s) => s.id));
  });

  it('playIn：从头播起一截一截走——播得满五秒的一截不写，眼前换成它那一站的那一节；不满的一截写在头一段上：眼前是某一站的那一节、这一截的每一段它又都装得下，写那一站，不然写 "whole"，从这里起眼前是全程', () => {
    const yes: BarViews = { holds: () => true };
    // 样本的数：三截是 11、11、13.9 个单位，每秒 2.5 个——头两截 4.4 秒，不满；一开头眼前是全程，所以都是 whole
    expect(marks(withSizes({}), yes).playIn).toEqual([
      ['s01', 'whole'],
      ['s02', 'whole'],
    ]);
    // 每一截至少 12.5 个单位（正好五秒）：都算播得满，一处也不写；差一点（12.49）就不满
    expect(marks(withSizes({ runMin: 12.5 }), yes).playIn).toEqual([]);
    expect(marks(withSizes({ runMin: 12.49 }), yes).playIn).toEqual([
      ['s01', 'whole'],
      ['s02', 'whole'],
    ]);
    // 头一截播得满（住在一站的年月画宽些，不设最窄）：眼前是子城那一节；丑泉那一截不满，子城那一节装得下它的每一段——留在子城那一节
    const long = withSizes({ units: [1.25, 1.5, 10, 1, 1.25], runMin: 0 });
    expect(marks(long, yes).playIn).toEqual([['s02', 'zi']]);
    // 丑泉那一截里有一处子城那一节装不下（住在丑泉的那一段）：换到全程
    expect(marks(long, { holds: (stop, where) => !(stop === 'zi' && where.on === 'place' && where.place === 'p-chou') }).playIn).toEqual([['s02', 'whole']]);
    // 问“留不留”的时候问的是眼前那一站的那一节（子城），不是这一截自己那一站的（丑泉）
    const seen = new Set<string>();
    marks(long, {
      holds: (stop, where) => {
        if (where.on === 'place' && where.place === 'p-chou') seen.add(stop);
        return true;
      },
    });
    expect([...seen].sort()).toEqual(['chou', 'zi']);
    // 走出各站的年月以后眼前是全程：丑泉那一截前面隔着一段不在哪一站年月里的，就不留在子城那一节了
    const gap: ItineraryBar = { ...long, stretches: long.stretches.flatMap((s) => (s.id === 's02' ? [{ id: 'gap', look: 'off' as const, label: '', says: '', until: 703 }, s] : [s])) };
    expect(marks(gap, yes).playIn).toEqual([['s02', 'whole']]);
  });

  it('playIn：写了 "whole" 以后眼前就是全程——接着的一截不满五秒，哪怕原来那一站的那一节装得下它，也不写那一站，还是 "whole"（文件里写的同播放时真的摆的一样）', () => {
    // 头一截播得满（眼前是子城那一节）；丑泉那一截不满，里面住在丑泉的那一段子城那一节装不下——换到全程
    const long = withSizes({ units: [1.25, 1.5, 10, 1, 1.25], runMin: 0 });
    const run = long.stretches.filter((s) => s.group === 'chou');
    const first = long.stretches.findIndex((s) => s.group === 'chou');
    const from = long.stretches[first - 1].until;
    const end = run[run.length - 1].until;
    // 接着添一截（编出来的一站“yin”）：只有一段路，照丑泉那一截的头一段路抄，日子往后挪到那一截的后面——一段路播起来不满五秒
    const road = run[0];
    expect(road.ways).toBeDefined();
    const shift = end - from;
    const extra = { ...road, id: 'x01', group: 'yin', until: road.until + shift, ...(road.legs ? { legs: road.legs.map(([at, day]): [[number, number], number] => [at, day + shift]) } : {}) };
    const life: ItineraryBar = { ...long, stretches: [...long.stretches.slice(0, first + run.length), extra] };
    // 子城那一节装得下每一段路，只装不下住在丑泉的那一段
    const notChou: BarViews = { holds: (stop, where) => !(stop === 'zi' && where.on === 'place' && where.place === 'p-chou') };
    expect(marks(life, notChou).playIn).toEqual([
      ['s02', 'whole'],
      ['x01', 'whole'],
    ]);
    // 对照：丑泉那一截子城那一节装得下的话，两截都留在子城那一节
    expect(marks(life, { holds: () => true }).playIn).toEqual([
      ['s02', 'zi'],
      ['x01', 'zi'],
    ]);
  });
});

// ---------------------------------------------------------------- 核对原话

describe('核对原话的工具：原话在不在它的抄本里，head 是不是原话前面最近的一行日子', () => {
  it('样本的每一句原话都在旁边那几页编出来的抄本里：整句、照 copyReads 换过以后、分两截在两份里、不引的', () => {
    const findings = checkCopies(GOOD, PAGES);
    const moments = findings.filter((item) => !item.where.includes(' also '));
    expect(moments).toHaveLength(13);
    const by = (outcome: string): string[] => moments.filter((item) => item.outcome === outcome).map((item) => item.where);
    expect(by('found-after-copyReads')).toEqual(['s03 end']);
    expect(by('found-in-two')).toEqual(['s11 end']);
    expect(by('not-shown')).toEqual(['s02 wp:卯村']);
    expect(by('found')).toHaveLength(10);
    expect(findings.filter((item) => item.where.includes(' also ')).map((item) => [item.where, item.outcome])).toEqual([['s06 end also 1', 'found'], ['s09 end also 1', 'found']]);
    // 写了 head 的八个，都是原话前面最近的一行日子
    expect(moments.filter((item) => item.head !== 'none').map((item) => [item.where, item.head])).toEqual(['s01 end', 's02 end', 's03 end', 's04 end', 's05 end', 's07 end', 's08 end', 's09 end'].map((where) => [where, 'nearest']));
    expect(copiesFailed(findings)).toEqual([]);
    const report = copiesReport(findings);
    expect(report[0]).toBe('日子 13 个：找到 10，照 copyReads 换过以后找到 1，分两截在两份里找到 1，没有找到 0，没有抄本的文件 0，不引（notShown）1');
    expect(report[1]).toBe('head 写了 8 个：是原话前面最近的一行日子 8，在原话前面、要用眼睛看一眼 0，不是最近的 0，原话前面没有 0');
    expect(report[2]).toBe('also 2 条：找到 2，没有找到 0，没有抄本的文件 0');
    expect(report.slice(3)).toEqual([
      '  s02 wp:卯村（1801年5月5日）：不引；存下来的这一页这一条认不清，原话不引',
      '  s03 end（1801年8月20日）：照 copyReads 换过以后找到，在 first/tb-1801-08.txt',
      '  s11 end（1804年9月15日早上九点）：分两截在两份里找到，在 first/nachruf-a.txt + second/nachruf-b.txt',
    ]);
  });

  it('“一字不差”：连着的空白算一个空格，方括号里的页码不算，别的一个字不让', () => {
    expect(plainText('  Abends in Chouborn   angekommen. [41]\n')).toBe('Abends in Chouborn angekommen.');
    const one = (text: string, head?: string) => findPassage({ text, head, copy: 'tb-1801-05' }, [], PAGES, { diary: true });
    expect(one('Abends in Chouborn angekommen.', '6.')).toMatchObject({ found: 'whole', head: 'nearest', files: ['first/tb-1801-05.txt'] });
    expect(one('Abends in Chouborn angekommen', '6.').found).toBe('whole');
    expect(one('Abends in Chuborn angekommen.', '6.').found).toBe('missing');
    expect(one('abends in Chouborn angekommen.', '6.').found).toBe('missing');
    // 一句话不许跨着两条日记接起来算数以外的字：两行接起来中间是一个空格
    expect(one('Mittags gerastet. 5. Mittags in Ma-hof.').found).toBe('whole');
  });

  it('head：不是最近的一行、不在原话前面，都说得出来', () => {
    const one = (head: string) => findPassage({ text: 'Früh von Zistadt abgefahren.', head, copy: 'tb-1801-05' }, [], PAGES, { diary: true });
    expect(one('4.')).toMatchObject({ found: 'whole', head: 'nearest' });
    expect(one('3.')).toMatchObject({ found: 'whole', head: 'not-nearest', between: '4. Früh von Zistadt abgefahren. Mittags gerastet.' });
    expect(one('6.')).toMatchObject({ found: 'whole', head: 'not-found' });
    const copy = copyOf();
    copy.stretches[0].end.head = '6.';
    copy.stretches[1].start.head = '6.';
    const findings = checkCopies(copy, PAGES);
    expect(copiesFailed(findings).map((item) => [item.where, item.note])).toEqual([['s01 end', '原话前面没有 head 写的那一行']]);
    // 书信：信上的日期是那一行日子；信的号码也算一行
    const letter = (head: string) => findPassage({ text: 'Heute wieder in Zistadt angekommen.', head, copy: 'br-1801' }, [], PAGES);
    expect(letter('Sonnabends d. 23. Aug. 1801.').head).toBe('nearest');
    expect(letter('Chouborn d. 1. Aug. 1801.')).toMatchObject({ head: 'not-nearest', between: 'Sonnabends d. 23. Aug. 1801.' });
  });

  it('head 抄的是前面一条的：和原话之间还夹着一行日子，算核对不过', () => {
    // 6 日到丑泉的那一条，head 写成了前一条的“5.”。规则 22 把 head 里的数当成有着落的，日子跟着错成 5 日它查不出来：只有这里查得出来
    const copy = copyOf();
    for (const moment of [copy.stretches[1].end, copy.stretches[2].start]) moment.head = '5.';
    const findings = checkCopies(copy, PAGES);
    expect(copiesFailed(findings).map((item) => [item.where, item.head, item.note])).toEqual([['s02 end', 'not-nearest', 'head 和原话之间还有一行日子：6. Abends in Chouborn angekommen.']]);
    expect(copiesReport(findings)[1]).toBe('head 写了 8 个：是原话前面最近的一行日子 7，在原话前面、要用眼睛看一眼 0，不是最近的 1，原话前面没有 0');
    expect(copiesReport(findings)).toContain('  s02 end（1801年5月6日）：找到，在 first/tb-1801-05.txt；head 和原话之间还有一行日子：6. Abends in Chouborn angekommen.');
  });

  it('一个月的日记里，一条里回头说前几天的一句不是一条的开头；日子往后的一行才算夹在中间', () => {
    const pages = { 'tb-1801-05.txt': ['4. Früh von Zistadt abgefahren.', 'Am 3. Abends hatte ich noch gepackt.', 'Mittags gerastet.', '5. Mittags in Ma-hof.'].join('\n') };
    const one = (oneMonth: boolean) => findPassage({ text: 'Mittags gerastet.', head: '4.', copy: 'tb-1801-05' }, [], pages, { diary: true, oneMonth });
    // 抄本那一行写了 month 的（一个月的日记）：“Am 3. Abends …”比 head 的 4 日还早，是 4 日那一条里的一句话
    expect(one(true).head).toBe('nearest');
    // 不知道是不是一个月的：照样算夹在中间
    expect(one(false)).toMatchObject({ head: 'not-nearest', between: 'Am 3. Abends hatte ich noch gepackt.' });
    // 日子往后的一行夹在中间：一个月的日记里也通不过
    expect(findPassage({ text: 'Mittags in Ma-hof.', head: '4.', copy: 'tb-1801-05' }, [], pages, { diary: true, oneMonth: true })).toMatchObject({ head: 'not-nearest', between: '5. Mittags in Ma-hof.' });
  });

  it('年谱一年一年的题头：head 单写着年份的，对的是原话前面最近的那一行以年份开头的字', () => {
    const pages = { 'chronik.txt': ['Chronik eines Wanderlebens.', '1801', 'Mai 4. Abreise nach Chouborn.', 'August 20. Rückreise.', '1802', 'März 10. Nach Yindorf.', 'April 2. Rückkehr nach Zistadt.'].join('\n') };
    const one = (head: string) => findPassage({ text: 'April 2. Rückkehr nach Zistadt.', head, copy: 'chronik' }, [], pages);
    // 题头下面带着月日的别的条目（“März 10. …”）是同一年的，不算夹在中间
    expect(one('1802').head).toBe('nearest');
    expect(one('1801')).toMatchObject({ head: 'not-nearest', between: '1802' });
    expect(one('1803').head).toBe('not-found');
    // 不是单写着年份的 head（一行带着月日的字）还是照原来的办法：中间夹着一行日子的不算最近
    expect(one('Mai 4.')).toMatchObject({ head: 'not-nearest', between: 'März 10. Nach Yindorf.' });
  });

  it('copyReads：先把那一份认错的字换成印本的再比；写的认错的写法那一份里没有的，说出来', () => {
    const reads = [{ copy: 'Chonborn', print: 'Chouborn' }];
    expect(findPassage({ text: 'Um 7 Uhr von Chouborn ab.', head: '20.', copy: 'tb-1801-08' }, reads, PAGES, { diary: true })).toMatchObject({ found: 'reads', head: 'nearest', readsMissing: [] });
    expect(findPassage({ text: 'Um 7 Uhr von Chouborn ab.', copy: 'tb-1801-08' }, [], PAGES, { diary: true }).found).toBe('missing');
    // 那一份本来就对的，不算“换过以后才找到”
    expect(findPassage({ text: 'Früh von Zistadt abgefahren.', copy: 'tb-1801-05' }, reads, PAGES, { diary: true })).toMatchObject({ found: 'whole', readsMissing: ['Chonborn'] });
    const copy = copyOf();
    for (const moment of [copy.stretches[2].end, copy.stretches[3].start]) moment.copyReads = [{ copy: 'Chanborn', print: 'Chouborn' }];
    const failed = copiesFailed(checkCopies(copy, PAGES));
    expect(failed.map((item) => [item.where, item.outcome, item.note])).toEqual([['s03 end', 'not-found', 'copyReads 里的“Chanborn”那一份里没有']]);
  });

  it('一句话要两份拼起来才全的：前后两截各在一份里，在一个空格处接上', () => {
    const text = 'Den 15ten September 1804, Morgens um neun Uhr, ist er zu Zistadt verschieden.';
    expect(findPassage({ text, copy: ['nachruf-a', 'nachruf-b'] }, [], PAGES)).toMatchObject({ found: 'pieces', files: ['first/nachruf-a.txt', 'second/nachruf-b.txt'] });
    expect(findPassage({ text, copy: ['nachruf-b', 'nachruf-a'] }, [], PAGES).found).toBe('pieces');
    expect(findPassage({ text, copy: 'nachruf-a' }, [], PAGES).found).toBe('missing');
    expect(findPassage({ text: text.replace('neun', 'zehn'), copy: ['nachruf-a', 'nachruf-b'] }, [], PAGES).found).toBe('missing');
    // head 在哪一份里都行：前一截的那一份里没有，就看后一截的那一份
    const pages = { ...PAGES, 'second/nachruf-b.txt': `Zistadt, den 16ten September 1804.\n${PAGES['second/nachruf-b.txt']}` };
    expect(findPassage({ text, head: 'Zistadt, den 16ten September 1804.', copy: ['nachruf-a', 'nachruf-b'] }, [], pages).head).not.toBe('not-found');
    expect(findPassage({ text, head: 'Zistadt, den 17ten September 1804.', copy: ['nachruf-a', 'nachruf-b'] }, [], pages).head).toBe('not-found');
  });

  it('一份抄本照它的文件名找；同名的两份里用晚存的那一份，原话只在早先的一份里的说出来；给了索引的照索引', () => {
    // 样本里 1802 年 7 月的日记有两份：first/ 里的一份缺 12 日那一条，second/ 里的一份是全的
    expect(filesOf('tb-1802-07', PAGES)).toEqual(['second/tb-1802-07.txt', 'first/tb-1802-07.txt']);
    expect(filesOf('tb-1802-07', PAGES, {}, { 'first/tb-1802-07.txt': 200, 'second/tb-1802-07.txt': 100 })).toEqual(['first/tb-1802-07.txt', 'second/tb-1802-07.txt']);
    expect(filesOf('tb-1802-07', PAGES, {}, { 'first/tb-1802-07.txt': 100, 'second/tb-1802-07.txt': 200 })).toEqual(['second/tb-1802-07.txt', 'first/tb-1802-07.txt']);
    expect(filesOf('tb-1802-07', PAGES, { 'tb-1802-07': 'first/tb-1802-07.txt' }, { 'second/tb-1802-07.txt': 200 })).toEqual(['first/tb-1802-07.txt', 'second/tb-1802-07.txt']);
    expect(filesOf('tb-1802', PAGES)).toEqual([]);
    // 晚存的是全的那一份：找到，没有话说
    const later = checkCopies(GOOD, PAGES, {}, { 'first/tb-1802-07.txt': 100, 'second/tb-1802-07.txt': 200 });
    expect(later.filter((item) => item.note !== '' && item.outcome !== 'not-shown')).toEqual([]);
    // 晚存的是缺一条的那一份：原话是在早先的一份里找到的，单子里说出来；不算没有找到
    const earlier = checkCopies(GOOD, PAGES, {}, { 'first/tb-1802-07.txt': 200, 'second/tb-1802-07.txt': 100 });
    expect(earlier.filter((item) => item.note.includes('晚存')).map((item) => [item.where, item.outcome, item.files, item.note])).toEqual([
      ['s07 end', 'found', ['second/tb-1802-07.txt'], '同名的几份里，晚存的那一份（first/tb-1802-07.txt）里没有这句话，是在早先的一份里找到的'],
      ['s08 end', 'found', ['second/tb-1802-07.txt'], '同名的几份里，晚存的那一份（first/tb-1802-07.txt）里没有这句话，是在早先的一份里找到的'],
    ]);
    expect(copiesFailed(earlier)).toEqual([]);
    expect(copiesReport(earlier)).toContain('  s07 end（1802年7月12日）：找到，在 second/tb-1802-07.txt；同名的几份里，晚存的那一份（first/tb-1802-07.txt）里没有这句话，是在早先的一份里找到的');
    // 文件名不是抄本的 id 的：照名字找不到，给了索引就找得到
    const { 'first/br-1802.txt': letters, ...rest } = PAGES;
    const renamed = { ...rest, 'odd/letters-of-1802.html.txt': letters };
    const lost = checkCopies(GOOD, renamed);
    expect(copiesFailed(lost).map((item) => [item.where, item.outcome])).toEqual([['s06 end also 1', 'no-file'], ['s09 end', 'no-file'], ['s09 end also 1', 'no-file'], ['s10 end', 'no-file']]);
    expect(copiesReport(lost)).toContain('  s10 end（1802年7月26日已在）：没有抄本的文件');
    expect(copiesFailed(checkCopies(GOOD, renamed, { 'br-1802': 'odd/letters-of-1802.html.txt' }))).toEqual([]);
    // 索引里写着、文件夹里却没有的文件（写错了，或者指到文件夹外面去了）：不用它，说出来
    expect(indexNotUsed({ 'br-1802': 'odd/letters-of-1802.html.txt' }, renamed)).toEqual([]);
    expect(indexNotUsed({ 'br-1802': 'odd/letters-of-1802.html.txt', 'br-1801': '../outside/br-1801.txt' }, renamed)).toEqual(['索引里“br-1801”写的“../outside/br-1801.txt”不是这个文件夹里的 .txt 文件，没有用它（照文件名找）']);
    expect(filesOf('br-1801', renamed, { 'br-1801': '../outside/br-1801.txt' })).toEqual(['first/br-1801.txt']);
  });

  it('这个工具有它自己的命令（npm run itinerary:copies），不在 npm run check 里，发布的流程也不跑', () => {
    const scripts = (JSON.parse(Object.values(import.meta.glob<string>('/package.json', { query: '?raw', import: 'default', eager: true }))[0]) as { scripts: Record<string, string> }).scripts;
    expect(scripts['itinerary:copies']).toBe('vitest run tests/tools/itinerary-copies.test.ts --mode copies --reporter=verbose');
    for (const name of ['check', 'typecheck', 'validate', 'test', 'test:e2e', 'build', 'check:size', 'itinerary']) {
      expect(scripts[name], name).toBeTruthy();
      expect(scripts[name], name).not.toMatch(/itinerary-copies|itinerary:copies|tests\/tools(?!\/)/u);
    }
    // npm test 只点名跑四个工具的测试文件，没有把 tests/tools/ 整个文件夹交进去
    expect(scripts.test.match(/tests\/tools\/[\w-]+\.test\.ts/gu)).toEqual(['tests/tools/bake-ground.test.ts', 'tests/tools/make-fonts.test.ts', 'tests/tools/route-tools.test.ts', 'tests/tools/town-terrain.test.ts']);
    // 发布的流程（.github/ 下面的 .yml）里只有 npm run check 和 npm run test:e2e，没有这个工具
    const pipeline = Object.values(import.meta.glob<string>('/.github/**/*.yml', { query: '?raw', import: 'default', eager: true }));
    expect(pipeline.length).toBeGreaterThan(0);
    expect(pipeline.join('\n')).toMatch(/npm run check/u);
    for (const text of pipeline) expect(text).not.toMatch(/itinerary:copies|itinerary-copies|ITINERARY_COPIES/u);
  });

  it('一句原话改了一个字：没有找到，算核对不过', () => {
    const copy = copyOf();
    for (const moment of [copy.stretches[4].end, copy.stretches[5].start]) moment.text = 'Nach Yindorff.';
    const findings = checkCopies(copy, PAGES);
    expect(copiesFailed(findings).map((item) => [item.where, item.outcome])).toEqual([['s05 end', 'not-found']]);
    expect(copiesReport(findings)[0]).toContain('找到 9，照 copyReads 换过以后找到 1，分两截在两份里找到 1，没有找到 1');
    expect(copiesReport(findings)).toContain('  s05 end（1802年3月10日）：没有找到');
  });
});
