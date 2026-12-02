// 公历纪日的行迹：格式和规则 22 的公历查法自己的测试（itineraryGregorian.ts，和 itineraryRules.ts 里两种纪日共用的几句添的几样）。
// 合格的样本是一份编出来的行迹（fixtures/gregorian/figures/walker/：人名、地名、日记、书信、年谱都是编的，不是史实），
// 连同它的人物资料、全程沙盘和工具照它做出来的那一份：一处问题也没有。再在它的抄本上一次只改坏一处，看是不是正好查出那一处、话对不对。
// 样本里有：一站的年月分成前后两截；一个来回（两趟路、三段）；没有画路的一次挪动；一天里走完的一趟路；一个打算；一个年谱定的日子；
// 一个“或”；一句不引的原话；一句要两份抄本拼起来才全的话；一个“住了多久”。
// 工具的公历那一段（日子、年月的表、排位置、做出来的那一份）和核对原话的工具，测试在 itineraryGregorianTool.test.ts。

import { describe, expect, it } from 'vitest';
import type { Itinerary, ItineraryMoment, ItineraryStretch } from '../../src/domain/itinerary';
import type { RouteScene } from '../../src/domain/scene';
import type { Figure } from '../../src/domain/types';
import { madeUpRouteOf } from '../stage/support/madeUpRoute';
import { style as madeUpStyle } from '../stage/support/madeUpStyle';
import { ROUTE_SPOT_CLEAR_DEFAULT_KM, ROUTE_SPOT_CLEAR_KM, routeSpotClearKm } from '../stage/support/routeFacts';
import { PLACING_SHARED_PERIOD, PLACING_SQUEEZED, PLACING_TWO_PERIODS, barText, gregorianIso, projectItinerary } from '../support/itineraryTool';
import { tableViews } from '../support/itineraryViews';
import { BAR_NOTE_TEXT } from '../../src/timebar/barNoteText';
import { FIRST_SAYS_MAX, GREGORIAN_LABEL_MAX, GREGORIAN_SAYS_MAX, LEGEND_EVEN, SIZES_BLOCK_MIN_S, dayNumbers, feastDays, formProblems, hasMonth, hasYear, shortenings, timeProblem, widthOf } from './itineraryGregorian';
import {
  DATINGS,
  BAR_RUNS_MAX,
  LABEL_IN_GROUP_MAX,
  LABEL_MAX,
  SAYS_MAX,
  checkItineraryChain,
  checkItineraryHonesty,
  checkItineraryIds,
  checkItineraryPrecision,
  checkItineraryRoads,
  checkItineraryShape,
  checkItinerarySources,
  checkItineraryStops,
  checkItineraryWords,
  checkItineraryYears,
  datingOf,
  kmText,
  routeFactsOf,
  validateItinerary,
} from './itineraryRules';
import type { ContentFiles, Violation } from './shape';

const texts = import.meta.glob<string>('./fixtures/gregorian/figures/walker/**/*.json', { query: '?raw', import: 'default', eager: true });
const firstFigure = import.meta.glob<string>('/content/figures/su-shi/{figure.json,itinerary.json,scenes/route.json}', { query: '?raw', import: 'default', eager: true });
const DIR = 'figures/walker';
const FILE = `${DIR}/itinerary.json`;
const BAR = `${DIR}/itinerary.bar.json`;
const read = (name: string): string => texts[`./fixtures/gregorian/${DIR}/${name}`];
const FIGURE = JSON.parse(read('figure.json')) as Figure;
const ROUTE = JSON.parse(read('scenes/route.json')) as RouteScene;
const GOOD = JSON.parse(read('itinerary.json')) as Itinerary;
/**
 * 样本的全程沙盘各节的镜头（工具照它算 wide、playIn）。样本自己没有带地形文件：地面借编出来的那一座沙盘的
 *（tests/content/fixtures/made-up/，同一个范围、同一张高程网格），样式是编出来的那一种。样本不在 content/ 里，校验取不到它的镜头，这里交进去。
 */
const VIEWS = tableViews(madeUpRouteOf(ROUTE), madeUpStyle);

/** 样本的一个抄本。 */
const copyOf = (): Itinerary => JSON.parse(read('itinerary.json')) as Itinerary;
/** 全程沙盘的一个抄本。 */
const routeCopy = (): RouteScene => JSON.parse(read('scenes/route.json')) as RouteScene;
/** 抄本里的一段。 */
function stretch(copy: Itinerary, id: string): ItineraryStretch {
  const found = copy.stretches.find((item) => item.id === id);
  if (!found) throw new Error(`没有 ${id} 这一段`);
  return found;
}
/** 改一段的 end：同一个日子在文件里写了两处（这一段的 end、下一段的 start），两处一起改，链还是连着的。 */
function boundary(copy: Itinerary, id: string, change: (moment: ItineraryMoment) => void): void {
  const i = copy.stretches.findIndex((item) => item.id === id);
  change(copy.stretches[i].end);
  if (i + 1 < copy.stretches.length) change(copy.stretches[i + 1].start);
}
/** 把一个日子换成另一个（字段整个换掉）。 */
const put = (moment: ItineraryMoment, fields: ItineraryMoment): void => {
  for (const key of Object.keys(moment)) delete (moment as unknown as Record<string, unknown>)[key];
  Object.assign(moment, JSON.parse(JSON.stringify(fields)));
};
/** 从寅镇回来的那一天不再照年谱写的时候，年谱的那一份抄本就没有日子用了：把它那一行拿掉。 */
const withoutChronicle = (copy: Itinerary): void => {
  copy.copies = (copy.copies ?? []).filter((row) => row.id !== 'chronik-1870');
};
/** 换一段的第二行和它列的日子。 */
const resay = (copy: Itinerary, id: string, says: string, dates: [string, string][]): void => {
  const item = stretch(copy, id);
  item.says = says;
  item.saysDates = dates.map(([of, text]) => ({ of, text }));
};

/** 校验一个抄本（格式、前九句、第十句）。工具做的那一份照这个抄本重做；keepBar 是留着样本原来的那一份。 */
function check(copy: Itinerary, options: { keepBar?: boolean; route?: RouteScene } = {}): Violation[] {
  const route = options.route ?? ROUTE;
  const files: ContentFiles = {
    [`${DIR}/figure.json`]: read('figure.json'),
    [`${DIR}/scenes/route.json`]: JSON.stringify(route),
    [FILE]: JSON.stringify(copy),
    [BAR]: options.keepBar ? read('itinerary.bar.json') : barText(projectItinerary(copy, FIGURE, route, VIEWS)),
  };
  return validateItinerary(files, DIR, FIGURE, VIEWS);
}
type Change = (copy: Itinerary) => void;
const changed = (change: Change): Itinerary => {
  const copy = copyOf();
  change(copy);
  return copy;
};
/** 改坏一处以后，整套查出来的话。 */
const problems = (change: Change, options: { keepBar?: boolean; route?: RouteScene } = {}): string[] => check(changed(change), options).map((v) => v.problem);
/** 改坏一处以后，只看规则 22 的某一句查出来的话（别的句子连带报的不看）。 */
const chain = (change: Change): string[] => checkItineraryChain(changed(change), FILE, FIGURE).map((v) => v.problem);
const ids = (change: Change, clearKm?: number): string[] => checkItineraryIds(changed(change), FILE, FIGURE, ROUTE, clearKm).map((v) => v.problem);
const precision = (change: Change): string[] => checkItineraryPrecision(changed(change), FILE).map((v) => v.problem);
const sources = (change: Change): string[] => checkItinerarySources(changed(change), FILE).map((v) => v.problem);
const roads = (change: Change, route: RouteScene = ROUTE): string[] => checkItineraryRoads(changed(change), FILE, route).map((v) => v.problem);
const honesty = (change: Change): string[] => checkItineraryHonesty(changed(change), FILE).map((v) => v.problem);
const stops = (change: Change, figure: Figure = FIGURE): string[] => checkItineraryStops(changed(change), FILE, figure).map((v) => v.problem);
const words = (change: Change): string[] => checkItineraryWords(changed(change), FILE, ROUTE).map((v) => v.problem);
const years = (change: Change): string[] => checkItineraryYears(changed(change), FILE).map((v) => v.problem);
/** 格式查出来的：在哪、什么话。 */
const shape = (change: (data: Record<string, unknown>) => void, from: string = read('itinerary.json')): string[] => {
  const data = JSON.parse(from) as Record<string, unknown>;
  change(data);
  return checkItineraryShape(data, FILE).map((v) => `${v.field}：${v.problem}`);
};
const item = (data: Record<string, unknown>, i: number): Record<string, unknown> => (data.stretches as Record<string, unknown>[])[i];
const said = (words: string) => expect.stringContaining(words);

// ---------------------------------------------------------------- 样本

describe('编出来的那一份公历行迹', () => {
  it('格式和规则 22 的十句都通过（工具做的那一份就是仓库里样本旁边的那一份）', () => {
    expect(datingOf(GOOD)).toBe('gregorian');
    const found = check(copyOf(), { keepBar: true });
    expect(found.map((v) => `${v.file} › ${v.field}：${v.problem}`)).toEqual([]);
    expect(checkItineraryShape(GOOD, FILE)).toEqual([]);
  });

  it('样本里有要查的每一种：两截年月的一站、一个来回、没有画路的挪动、一天走完的路、打算、年谱定的日子、或、不引的原话、两份拼起来的话、住了多久', () => {
    const groups = GOOD.stretches.map((s) => s.stopYearsOf);
    // 子城的各段分成前后两截，中间是丑泉的两段
    expect(groups).toEqual(['zi', 'chou', 'chou', 'zi', 'zi', 'zi', 'zi', 'zi', 'zi', 'zi', 'zi']);
    // 一个来回：去、住下、回，是两趟路、三段
    expect(GOOD.stretches.slice(1, 4).map((s) => (s.kind === 'road' ? s.journey : s.kind))).toEqual(['j-chou-out', 'stop', 'j-chou-back']);
    // 没有画路的一次挪动：住在子城的一段后面直接是住在寅镇的一段
    expect([stretch(copyOf(), 's05').kind, stretch(copyOf(), 's06').kind, stretch(copyOf(), 's07').kind]).toEqual(['stop', 'elsewhere', 'stop']);
    // 一天里走完的一趟路
    const day = stretch(copyOf(), 's08');
    expect([day.kind, day.start.zh, day.end.zh]).toEqual(['road', '1802年7月12日', '1802年7月12日']);
    const precisions = GOOD.stretches.map((s) => s.end.precision);
    expect(precisions).toContain('plan');
    expect(precisions).toContain('either');
    expect(precisions).toContain('before');
    // 年谱定的日子带着 unsure；不引的原话；两份拼起来的话；住了多久
    expect(stretch(copyOf(), 's06').end.sourceId).toBe('chronik');
    expect(stretch(copyOf(), 's06').unsure).not.toBe('');
    expect(stretch(copyOf(), 's02').waypoints?.[0].date?.notShown).toBeTruthy();
    expect(stretch(copyOf(), 's11').end.copy).toEqual(['nachruf-a', 'nachruf-b']);
    expect(stretch(copyOf(), 's03').saysDates).toContainEqual({ of: 'span', text: '三个多月' });
  });

  it('两种纪日各用各的一组数：头一种的还是原来的那几个数，公历的是 12 个字、32 个字宽；最前一句两种都是 22', () => {
    expect([DATINGS.lunar.labelMax, DATINGS.lunar.labelInGroupMax, DATINGS.lunar.saysMax, DATINGS.lunar.firstSaysMax]).toEqual([LABEL_MAX, LABEL_IN_GROUP_MAX, SAYS_MAX, FIRST_SAYS_MAX]);
    expect([LABEL_MAX, LABEL_IN_GROUP_MAX, SAYS_MAX, FIRST_SAYS_MAX]).toEqual([10, 7, 32, 22]);
    expect([DATINGS.gregorian.labelMax, DATINGS.gregorian.labelInGroupMax, DATINGS.gregorian.saysMax, DATINGS.gregorian.firstSaysMax]).toEqual([GREGORIAN_LABEL_MAX, GREGORIAN_LABEL_MAX, GREGORIAN_SAYS_MAX, FIRST_SAYS_MAX]);
    expect([GREGORIAN_LABEL_MAX, GREGORIAN_SAYS_MAX]).toEqual([12, 32]);
    expect(DATINGS.lunar.width('5月4日')).toBe(4);
    expect(DATINGS.gregorian.width('5月4日')).toBeCloseTo(3.1, 9);
    expect(DATINGS.lunar.absent('这一段沙盘上没有他')).toBe(true);
    expect(DATINGS.gregorian.absent('这一段沙盘上没有他')).toBe(false);
    expect(DATINGS.gregorian.absent('沙盘上没有他：在海上')).toBe(true);
  });
});

// ---------------------------------------------------------------- 格式

describe('格式：新添的字段只有写了 dating: "gregorian" 的文件才认', () => {
  const lunar = firstFigure['/content/figures/su-shi/itinerary.json'];

  it('不写 dating 的文件（苏轼的那一份）里添上哪一样都通不过：还是原来那张样子表', () => {
    expect(shape(() => {}, lunar)).toEqual([]);
    const moment = (data: Record<string, unknown>): Record<string, unknown> => item(data, 0).end as Record<string, unknown>;
    const source = (data: Record<string, unknown>): Record<string, unknown> => (data.sources as Record<string, unknown>[])[0];
    for (const key of ['sizes', 'legend', 'copies']) expect(shape((data) => (data[key] = GOOD[key as 'sizes' | 'legend' | 'copies']), lunar), key).toEqual([said(`${key}：不认识这个字段`)]);
    for (const key of ['written', 'lang']) expect(shape((data) => (source(data)[key] = 'de'), lunar), key).toEqual([said(`sources[0].${key}：不认识这个字段`)]);
    for (const key of ['head', 'copy', 'copyReads', 'notShown', 'sourceId', 'also', 'zh', 'attests', 'concluded']) {
      expect(shape((data) => (moment(data)[key] = 'x'), lunar), key).toEqual([said(`stretches[0].end.${key}：不认识这个字段`)]);
    }
    for (const value of ['about', 'plan', 'between', 'either']) expect(shape((data) => (moment(data).precision = value), lunar), value).toEqual([said('stretches[0].end.precision：只能是 day 或')]);
  });

  it('dating 只能是 gregorian', () => {
    expect(shape((data) => (data.dating = 'julian'))).toEqual([said('dating：只能是 gregorian')]);
    // 苏轼的那一份添上 dating，就要照公历的样子查：它的日子缺公历要的那几样
    expect(shape((data) => (data.dating = 'gregorian'), lunar).length).toBeGreaterThan(0);
  });

  it('公历的日子：不认 sharesWindow、page、supplied、dropped；该有的缺了通不过；字段先后不拘', () => {
    const end = (data: Record<string, unknown>): Record<string, unknown> => item(data, 0).end as Record<string, unknown>;
    expect(shape((data) => (end(data).sharesWindow = { order: 1, of: 2 }))).toEqual([said('stretches[0].end.sharesWindow：不认识这个字段')]);
    for (const key of ['page', 'supplied', 'dropped']) expect(shape((data) => (end(data)[key] = [])), key).toEqual([said(`stretches[0].end.${key}：不认识这个字段`)]);
    for (const key of ['text', 'copy', 'sourceId', 'zh', 'attests', 'year', 'precision']) {
      expect(shape((data) => delete end(data)[key]), key).toEqual([said(`stretches[0].end.${key}`)]);
    }
    expect(shape((data) => (end(data).attests = 'returns'))).toEqual([said('stretches[0].end.attests：只能是 leaves 或 arrives 或 there 或 plans')]);
    expect(shape((data) => (end(data).copy = ['a', 'b', 'c']))).toEqual([said('stretches[0].end.copy：应该是一份抄本的 id')]);
    expect(shape((data) => ((item(data, 5).end as { also: Record<string, unknown>[] }).also[0].copy = 7))).toEqual([said('stretches[5].end.also[0].copy：应该是一份抄本的 id')]);
    // 字段先后不拘：把一个日子的字段倒过来写，照样通过
    expect(
      shape((data) => {
        const moment = end(data);
        const reversed = Object.fromEntries(Object.entries(moment).reverse());
        for (const key of Object.keys(moment)) delete moment[key];
        Object.assign(moment, reversed);
      }),
    ).toEqual([]);
  });

  it('文件开头的几样：copies 要有；出处要写 written、lang；sizes、legend 写了要写对', () => {
    const source = (data: Record<string, unknown>): Record<string, unknown> => (data.sources as Record<string, unknown>[])[0];
    expect(shape((data) => delete data.copies)).toEqual([said('copies：缺少这个字段')]);
    expect(shape((data) => delete source(data).written)).toEqual([said('sources[0].written：缺少这个字段')]);
    expect(shape((data) => delete source(data).lang)).toEqual([said('sources[0].lang：缺少这个字段')]);
    expect(shape((data) => ((data.copies as Record<string, unknown>[])[0].folder = 'x'))).toEqual([said('copies[0].folder：不认识这个字段')]);
    expect(shape((data) => delete data.sizes)).toEqual([]);
    expect(shape((data) => delete data.legend)).toEqual([]);
    expect(shape((data) => ((data.sizes as Record<string, unknown>).units = [1, 2, 3]))).toEqual([said('sizes.units：应该是五个大于 0 的数')]);
    expect(shape((data) => ((data.sizes as Record<string, unknown>).pace = 0))).toEqual([said('sizes.pace：应该是一个大于 0 的数')]);
    // 最窄的一段照写的速度播放，走完不到十分之一秒的不许（样本最窄的一段是 1 个单位：每秒 10 个单位正好十分之一秒，许；11 个不许）
    expect(SIZES_BLOCK_MIN_S).toBe(0.1);
    expect(Math.min(...[0, 1, 3].map((k) => GOOD.sizes!.units[k]))).toBe(1);
    expect(shape((data) => ((data.sizes as Record<string, unknown>).pace = 10))).toEqual([]);
    expect(shape((data) => ((data.sizes as Record<string, unknown>).pace = 11))).toEqual([said('sizes.pace：最窄的一段（1 个单位）照每秒 11 个单位播放，走完不到 0.1 秒')]);
    expect(shape((data) => ((data.sizes as Record<string, unknown>).units = [1.25, 0.002, 3, 1, 1.25]))).toEqual([said('sizes.pace：最窄的一段（0.002 个单位）照每秒 2.5 个单位播放，走完不到 0.1 秒')]);
    expect(shape((data) => delete (data.sizes as Record<string, unknown>).band)).toEqual([said('sizes.band：缺少这个字段')]);
    expect(shape((data) => ((data.legend as Record<string, unknown>).weather = '晴'))).toEqual([said('legend.weather：不认识这个字段')]);
    expect(shape((data) => ((data.legend as Record<string, unknown>).ages = ' '))).toEqual([said('legend.ages：写了就不能是空的')]);
    expect(shape((data) => ((data.legend as Record<string, unknown>).discs = '圆圈里的数字是他的两站。'))).toEqual([]);
    // about 里面写什么不管
    expect(shape((data) => (data.about = { anything: [1, 2, { deep: true }] }))).toEqual([]);
  });

  it('legend.even 写了就要同固定的那一句一字不差（页面印的总是固定的那一句）：一字不差的许，不写的许；改了一个字、多一个句号、只写一半、前面多一个空格的都不许；空的只说“不能是空的”', () => {
    const even = (written: unknown) => (data: Record<string, unknown>) => void ((data.legend as Record<string, unknown>).even = written);
    expect(LEGEND_EVEN).toBe('两个有日子的地方之间，小像在路上是匀着走的；哪一天到了哪里没有记载。');
    expect(LEGEND_EVEN).toBe(BAR_NOTE_TEXT.even);
    expect(shape(even(LEGEND_EVEN))).toEqual([]);
    expect(shape((data) => delete (data.legend as Record<string, unknown>).even)).toEqual([]);
    for (const other of [LEGEND_EVEN.replace('匀着', '慢慢'), `${LEGEND_EVEN}。`, LEGEND_EVEN.slice(0, 20), ` ${LEGEND_EVEN}`, '他在路上走得很快。']) {
      expect(shape(even(other)), other).toEqual([said(`legend.even：写了就要同固定的那一句一字不差（页面印的总是固定的这一句）：“${LEGEND_EVEN}”`)]);
    }
    expect(shape(even(' '))).toEqual([said('legend.even：写了就不能是空的')]);
    // 别的几句照旧随便写
    expect(shape((data) => ((data.legend as Record<string, unknown>).scale = LEGEND_EVEN.replace('匀着', '慢慢')))).toEqual([]);
  });

  it('住下来的一段不写 waypoints（住在一站的、住在别处的都一样）；路上的一处可以没有 date、可以写 unsure、可以叫“离开某地”“还在某地”', () => {
    const point = { name: '卯村', at: [159.8, 20.25], sourceIds: ['diary'], note: '' };
    expect(shape((data) => (item(data, 2).waypoints = [point]))).toEqual([said('stretches[2].waypoints：不认识这个字段')]);
    expect(shape((data) => (item(data, 5).waypoints = [point]))).toEqual([said('stretches[5].waypoints：不认识这个字段：公历的行迹里，住下来的一段不写 waypoints')]);
    expect(
      shape((data) => {
        (item(data, 1).waypoints as Record<string, unknown>[]).push({ ...point, name: '离开卯村', unsure: '这一处的日子是推出来的。' }, { ...point, name: '还在卯村' });
      }),
    ).toEqual([]);
  });

  it('格式不对的时候别的先不查，记在规则 0 上', () => {
    const copy = copyOf();
    (copy.stretches[0].end as unknown as Record<string, unknown>).page = '第 3 页';
    expect(check(copy).map((v) => v.rule)).toEqual([0]);
  });
});

// ---------------------------------------------------------------- 一 链

describe('规则 22 一 链（公历）：照工具的办法排位置，排不下的通不过', () => {
  it('一个日子排不到前后两个日子中间', () => {
    // 到辰关的那一天写成动身的前一天
    const found = chain((copy) => boundary(copy, 's08', (m) => (m.day = 11)));
    expect(found).toContainEqual(said(`s08.end（1802年7月12日）：${PLACING_SQUEEZED}`));
    expect(found.every((problem) => problem.includes(PLACING_SQUEEZED))).toBe(true);
  });

  it('一个范围里有两个年月的起头（1 月 1 日、生日）；共用的一截里有一个年月的起头', () => {
    // 回到子城“已在”的范围拉到第二年的 6 月 10 日：里面有 1803 年 1 月 1 日，也有 6 月 1 日的生日
    const two = chain((copy) => boundary(copy, 's10', (m) => (m.latest = '1803-06-10')));
    expect(two).toEqual([said(PLACING_TWO_PERIODS)]);
    // 打算动身、已在子城两个日子都写成 1802 年 12 月 28 日到 1803 年 1 月 3 日：共用一截，里面有 1 月 1 日
    const window = { earliest: '1802-12-28', latest: '1803-01-03', earliestIs: '编的', latestIs: '编的' };
    const shared = chain((copy) => {
      boundary(copy, 's09', (m) => put(m, { ...m, precision: 'after', zh: '1802年12月28日以后', ...window, month: undefined, day: undefined }));
      boundary(copy, 's10', (m) => put(m, { ...m, precision: 'before', zh: '1803年1月3日已在', year: 1803, ...window }));
    });
    expect(shared).toEqual([said(PLACING_SHARED_PERIOD)]);
  });

  it('头一段从出生那天起、最后一段到去世那天止，都精确到日，公元年和 figure.json 的 years 一样（同头一种纪日一样的两句）', () => {
    expect(chain((copy) => (stretch(copy, 's01').start.year = 1798))).toContainEqual(said('figure.json 的 years 写的是 1799 年，这里是 1798 年'));
    expect(chain((copy) => (stretch(copy, 's05').start.zh = '1801年8月22日'))).toContainEqual(said('不是同一个日子'));
  });
});

// ---------------------------------------------------------------- 二 对得上

describe('规则 22 二 对得上（添的几样）', () => {
  it('saysDates 的 of 可以是 span；别的指不到日子的通不过，话里说还可以写 span', () => {
    expect(ids(() => {})).toEqual([]);
    expect(ids((copy) => (stretch(copy, 's03').saysDates[1].of = 'wp:哪里'))).toEqual([said('只能是 start、end，或者这一段路上有日子的一处（wp:名字），或者 span（住了多久）')]);
  });

  it('不写 dating 的行迹不认 span', () => {
    const lunar = JSON.parse(firstFigure['/content/figures/su-shi/itinerary.json']) as Itinerary;
    const figure = JSON.parse(firstFigure['/content/figures/su-shi/figure.json']) as Figure;
    const route = JSON.parse(firstFigure['/content/figures/su-shi/scenes/route.json']) as RouteScene;
    lunar.stretches[0].saysDates.push({ of: 'span', text: '三个多月' });
    const found = checkItineraryIds(lunar, FILE, figure, route).map((v) => v.problem);
    expect(found).toEqual([said('只能是 start、end，或者这一段路上有日子的一处（wp:名字）')]);
    expect(found[0]).not.toContain('或者 span');
  });

  it('一个日子的 sourceId 要在这一段（路上一处的日子：这一处）的 sourceIds 里；不必是它那一份抄本的那条出处', () => {
    // 链上的日子写在两段里：两段的 sourceIds 里都要有它
    expect(ids((copy) => boundary(copy, 's01', (m) => (m.sourceId = 'letters')))).toEqual([
      '“s01”的 end（1801年5月4日）出自“letters”，这一段的 sourceIds 里却没有它',
      '“s02”的 start（1801年5月4日）出自“letters”，这一段的 sourceIds 里却没有它',
    ]);
    expect(ids((copy) => (stretch(copy, 's05').sourceIds = ['diary']))).toEqual(['“s05”的 start（1801年8月22日或23日）出自“letters”，这一段的 sourceIds 里却没有它']);
    expect(ids((copy) => ((stretch(copy, 's02').waypoints ?? [])[0].sourceIds = ['letters']))).toEqual([said('“s02”路上的“卯村”的日子出自“diary”，这一处的 sourceIds 里却没有它')]);
    // 抄本那一行的出处是日记，这个日子的出处写成书信（两段的 sourceIds 里都有书信）：不报
    expect(
      ids((copy) => {
        stretch(copy, 's01').sourceIds.push('letters');
        stretch(copy, 's02').sourceIds.push('letters');
        boundary(copy, 's01', (m) => (m.sourceId = 'letters'));
      }),
    ).toEqual([]);
  });

  it('小像站在线上的一处，离立了题签的地名点要超过这座沙盘自己的那个数：没有另写的是 15 公里，歌德的那一座是 3 公里', () => {
    expect(ROUTE_SPOT_CLEAR_DEFAULT_KM).toBe(15);
    expect(ROUTE_SPOT_CLEAR_KM['goethe/route']).toBe(3);
    expect(routeSpotClearKm('goethe/route')).toBe(3);
    expect(routeSpotClearKm('su-shi/route')).toBe(15);
    expect(routeSpotClearKm('walker/route', { 'walker/route': 80 })).toBe(80);
    expect(routeFactsOf({ id: 'goethe' })).toEqual({ spotClearKm: 3 });
    expect(routeFactsOf(FIGURE)).toEqual({ spotClearKm: 15 });
    // 辰关离最近的一条题签（寅镇）六十多公里：照 15、照 3 都站得上去；这座沙盘的数要是 80，就算在寅镇旁边
    expect(ids(() => {}, 15)).toEqual([]);
    expect(ids(() => {}, 3)).toEqual([]);
    expect(ids(() => {}, 80)).toEqual([said('公里（不超过 80 公里的都算在它旁边）')]);
    // 把辰关挪到线上离子城七公里的地方：照 15 通不过，照 3 通得过
    const near: Change = (copy) => {
      const spot = stretch(copy, 's09');
      if (spot.kind === 'elsewhere' && spot.tablePoint.type === 'way-vertex') spot.tablePoint.at = [159.02, 20.56];
    };
    expect(ids(near, 15)).toEqual([said('离立了题签的地名点“子城”只有 7 公里（不超过 15 公里的都算在它旁边）')]);
    expect(ids(near, 3)).toEqual([]);
  });
});

// ---------------------------------------------------------------- 三 精度

describe('规则 22 三 精度（公历）：zh 照它的精度和范围只有一个写法', () => {
  it('样本一处不报', () => {
    expect(precision(() => {})).toEqual([]);
  });

  it('精确到日的：zh 是“某年某月某日”，后面只可以带时候和钟点；不写范围；公历上要有这一天', () => {
    expect(precision((copy) => boundary(copy, 's01', (m) => (m.zh = '1801年5月4号')))).toEqual([said('精确到日的该是“1801年5月4日”')]);
    expect(precision((copy) => boundary(copy, 's01', (m) => (m.zh = '1801年5月初')))).toEqual([said('精确到日的该是“1801年5月4日”')]);
    expect(precision((copy) => boundary(copy, 's01', (m) => (m.earliest = '1801-05-03')))).toContainEqual(said('精度是 day，不写 earliest：精确到日的不写范围'));
    expect(precision((copy) => boundary(copy, 's01', (m) => ((m.month = 2), (m.day = 30))))).toContainEqual(said('写的 1801 年 2 月 30 日，公历上没有这一天'));
    expect(precision((copy) => boundary(copy, 's01', (m) => delete m.day))).toContainEqual(said('精度是 day，要写 day'));
  });

  it('打算的一天：zh 以“打算”开头，只写 latest，attests 是 plans', () => {
    expect(precision((copy) => boundary(copy, 's09', (m) => (m.zh = '1802年7月23日')))).toContainEqual(said('打算的日子该是“打算1802年7月23日”'));
    expect(precision((copy) => boundary(copy, 's09', (m) => ((m.earliest = '1802-07-23'), (m.earliestIs = '编的'))))).toEqual([said('精度是 plan，不写 earliest'), said('精度是 plan，不写 earliestIs')]);
    expect(precision((copy) => boundary(copy, 's09', (m) => delete m.latestIs))).toEqual([said('精度是 plan，要写 latestIs')]);
    expect(precision((copy) => boundary(copy, 's09', (m) => (m.latest = '1802-07-20')))).toEqual([said('latest（1802-07-20）比他打算的那一天还早')]);
    expect(precision((copy) => boundary(copy, 's09', (m) => (m.attests = 'leaves')))).toEqual([said('精度是 plan，attests 要是 plans（现在是 leaves）')]);
  });

  /** 一个带范围的日子照它的精度和范围查出来的话（只看写法，不看原话）。 */
  const form = (precisionName: ItineraryMoment['precision'], zh: string, earliest: string, latest: string, more: Partial<ItineraryMoment> = {}): string[] =>
    formProblems({ text: 'x', copy: 'c', sourceId: 's', attests: 'there', year: Number(/\d{4}/u.exec(zh)?.[0]), precision: precisionName, zh, earliest, latest, earliestIs: '编的', latestIs: '编的', ...more });

  it('“已在”“以后”“之间”“或”“前后”：zh 说的是范围的哪一头，范围多宽', () => {
    expect(precision((copy) => boundary(copy, 's10', (m) => (m.zh = '1802年7月25日已在')))).toContainEqual(said('照它的精度和范围该是“1802年7月26日已在”'));
    expect(form('before', '1802年7月26日已在', '1802-07-23', '1802-07-26')).toEqual([]);
    expect(form('after', '1802年7月23日以后', '1802-07-23', '1802-07-26')).toEqual([]);
    expect(form('after', '1802年7月24日以后', '1802-07-23', '1802-07-26')).toEqual([said('该是“1802年7月23日以后”')]);
    expect(form('between', '1802年7月23日到26日之间', '1802-07-23', '1802-07-26')).toEqual([]);
    expect(form('between', '1802年7月30日到8月2日之间', '1802-07-30', '1802-08-02')).toEqual([]);
    expect(form('between', '1802年12月30日到1803年1月2日之间', '1802-12-30', '1803-01-02')).toEqual([]);
    expect(form('between', '1802年7月23日到28日之间', '1802-07-23', '1802-07-28')).toEqual([said('“之间”的范围头尾差 5 天，不能超过 4 天')]);
    expect(form('either', '1802年7月25日或26日', '1802-07-25', '1802-07-26')).toEqual([]);
    expect(form('either', '1802年7月31日或8月1日', '1802-07-31', '1802-08-01')).toEqual([]);
    expect(form('either', '1802年7月24日或26日', '1802-07-24', '1802-07-26')).toEqual([said('“或”只用在挨着的两天上')]);
    expect(form('before', '1802年7月26日已在', '1802-07-26', '1802-07-26')).toEqual([said('范围只有一天：知道是哪一天，精度就写 day')]);
    expect(form('before', '1802年7月26日已在', '1802-07-27', '1802-07-26')).toEqual([said('最早的一天（1802-07-27）比最晚的一天（1802-07-26）还晚')]);
    expect(form('before', '1802年7月26日已在', '1802-07-23', '1802-07-26', { earliestIs: undefined })).toEqual([said('精度是 before，要写 earliestIs')]);
    expect(form('before', '1802年7月26日已在', '1802-07-23', '1802-7-26')).toEqual([said('latest 写的“1802-7-26”不是一个日子')]);
    expect(form('before', '1802年7月26日已在', '1802-07-23', '1802-07-26', { month: 7, day: 26 })).toEqual([said('精度是 before，不写 month'), said('精度是 before，不写 day')]);
    // 前后：说的那一天，范围在它的前一天到后一天之间
    expect(form('about', '1802年7月26日前后', '1802-07-25', '1802-07-27', { month: 7, day: 26 })).toEqual([]);
    expect(form('about', '1802年7月26日前后', '1802-07-23', '1802-07-27', { month: 7, day: 26 })).toEqual([said('“前后”的范围（1802-07-23 到 1802-07-27）要在这一天的前一天到后一天之间')]);
    expect(form('about', '1802年7月26日左右', '1802-07-25', '1802-07-27', { month: 7, day: 26 })).toEqual([said('照它的精度和范围该是“1802年7月26日前后”')]);
  });

  it('月份、季节、哪一年、没有查到：范围要在 zh 说的那一截里面', () => {
    expect(form('month', '1802年7月', '1802-07-23', '1802-07-31')).toEqual([]);
    expect(form('month', '1802年7月下旬', '1802-07-23', '1802-07-31')).toEqual([]);
    expect(form('month', '1802年7月底', '1802-07-27', '1802-07-31')).toEqual([]);
    expect(form('month', '1802年7月初', '1802-07-01', '1802-07-05')).toEqual([]);
    expect(form('month', '1802年7月底', '1802-07-23', '1802-07-31')).toEqual([said('不在“1802年7月底”里面（1802-07-27 到 1802-07-31）')]);
    expect(form('month', '1802年7月下半月', '1802-07-23', '1802-08-02')).toEqual([said('不在“1802年7月下半月”里面（1802-07-16 到 1802-07-31）')]);
    expect(form('month', '1802年7月上旬', '1802-07-02', '1802-07-11')).toEqual([said('不在“1802年7月上旬”里面（1802-07-01 到 1802-07-10）')]);
    expect(form('month', '1802年7月末', '1802-07-27', '1802-07-31')).toEqual([said('精度是 month 的该是“1802年7月”，后面可以带')]);
    expect(form('season', '1802年夏天', '1802-06-10', '1802-08-31')).toEqual([]);
    expect(form('season', '1802年夏天', '1802-07-23', '1802-09-05')).toEqual([said('不在“1802年夏天”里面（1802-06-01 到 1802-08-31）')]);
    expect(form('season', '1802年冬天', '1802-12-05', '1803-02-20')).toEqual([]);
    expect(form('year', '1802年', '1802-07-23', '1802-12-31')).toEqual([]);
    expect(form('year', '1802年', '1802-07-23', '1803-01-02')).toEqual([said('不在“1802年”里面')]);
    expect(form('not-found', '1802年，没有查到', '1802-01-01', '1802-12-31')).toEqual([]);
    expect(form('not-found', '1802年', '1802-01-01', '1802-12-31')).toEqual([said('精度是“没有查到”的，zh 写那一年，后面明说“没有查到”')]);
    // year 是 zh 开头的那一年
    expect(form('month', '1802年7月', '1802-07-23', '1802-07-31', { year: 1803 })).toEqual([said('year 写的是 1803，zh 开头的是 1802 年')]);
  });
});

describe('规则 22 三 精度（公历）：原话、抄本、zh 里的每一个数', () => {
  it('原话只有写了 notShown 的才空着，写了它就一定空着', () => {
    expect(precision((copy) => boundary(copy, 's01', (m) => (m.text = '')))).toContainEqual(said('没有写史料的原话：只有写了 notShown（为什么不引）的才空着'));
    const village = (copy: Itinerary): ItineraryMoment => (stretch(copy, 's02').waypoints ?? [])[0].date ?? stretch(copy, 's02').end;
    expect(precision((copy) => (village(copy).text = 'Mittags in Ma-hof.'))).toEqual([said('写了 notShown（原话不引），text 就空着')]);
    expect(precision((copy) => (village(copy).notShown = ' '))).toEqual([said('notShown 要写出为什么不引')]);
  });

  it('copy 写的每一份在 copies 里有一行；copies 的每一行都有日子用到，id 不重复', () => {
    expect(precision((copy) => boundary(copy, 's01', (m) => (m.copy = 'tb-1801-06')))).toContainEqual(said('写的抄本“tb-1801-06”在 copies 里没有一行'));
    expect(precision((copy) => copy.copies?.push({ id: 'tb-1803-01', sourceId: 'diary', page: 'Bd. 1, S. 99.', year: 1803, month: 1 }))).toEqual([said('抄本“tb-1803-01”没有哪一个日子用到')]);
    expect(precision((copy) => copy.copies?.push({ ...(copy.copies ?? [])[0] }))).toEqual([said('抄本的 id“kirchenbuch-zistadt”重复了')]);
    expect(precision((copy) => ((copy.copies ?? [])[1].page = ''))).toEqual([said('抄本“tb-1801-05”没有写它自己印着的出处')]);
    expect(precision((copy) => delete (copy.copies ?? [])[1].year)).toContainEqual(said('抄本“tb-1801-05”写了 month 没有写 year'));
  });

  it('zh 里的年、月、日都要有着落：在 text、head、一条 also 里，或者是那一份抄本那一行的 year、month', () => {
    // 这个日子的年、月是抄本那一行的（1801 年 5 月的日记），日是 head 的“4.”
    expect(precision((copy) => delete (copy.copies ?? [])[1].month)).toEqual([said('“1801年5月4日”里的“5月”没有着落'), said('“1801年5月6日”里的“5月”没有着落')]);
    expect(
      precision((copy) => {
        delete (copy.copies ?? [])[1].month;
        delete (copy.copies ?? [])[1].year;
      }),
    ).toContainEqual(said('“1801年5月4日”里的“1801年”没有着落'));
    expect(precision((copy) => boundary(copy, 's01', (m) => delete m.head))).toEqual([said('“1801年5月4日”里的“4日”没有着落：原话里没有这个数，head、also 里也没有带着日子的一行把它定下来')]);
    // 原话里的那个数是钟点：不算日子
    expect(precision((copy) => boundary(copy, 's03', (m) => ((m.day = 7), (m.zh = '1801年8月7日'), delete m.head)))).toEqual([said('“1801年8月7日”里的“7日”没有着落：原话里没有这个数（那个数是钟点）')]);
    // 年份写在信头上（“d. 26. Jul. 1802.”），月份是德文的旧写法，都认
    expect(precision((copy) => boundary(copy, 's10', (m) => (m.text = 'Zistadt d. 26. Julius 1802.')))).toEqual([]);
  });

  it('算出来的一天（原话里没有那个数）：head 或者一条 also 里要有带着日子的那一行，原话里要有算它的那个词', () => {
    // 样本里：信头是 22 日，原话说“明天一早动身”，打算的是 23 日
    expect(stretch(copyOf(), 's09').end.head).toBe('Chenpass d. 22. Jul. 1802.');
    // 定它的那一行写在一条 also 里也行（信头的 22 日从 head 挪到 also 里）
    const inAlso: Change = (copy) => boundary(copy, 's09', (m) => ((m.also = [{ text: m.head ?? '', copy: 'br-1802', sourceId: 'letters' }, ...(m.also ?? [])]), delete m.head));
    expect(precision(inAlso)).toEqual([]);
    // 没有了 22 日那一行：also 里剩下的一行是 26 日，“明天”从它算过去是 27 日，不是 23 日——有一行带着日子的还不够，要算得出这一天
    expect(precision((copy) => boundary(copy, 's09', (m) => delete m.head))).toEqual([said('“s09”的 end：“打算1802年7月23日”里的“23日”原话里没有这个数，也看不出是照什么算出来的')]);
    expect(precision((copy) => boundary(copy, 's09', (m) => (delete m.head, delete m.also)))).toContainEqual(said('“打算1802年7月23日”里的“23日”没有着落'));
    // 原话里没有“明天”这样的词：看不出 23 日是照什么算出来的
    expect(precision((copy) => boundary(copy, 's09', (m) => (m.text = 'Die Luft hier oben ist gut.')))).toEqual([said('“打算1802年7月23日”里的“23日”原话里没有这个数，也看不出是照什么算出来的')]);
    // “或”的两天也是每一天都要有着落：日记里空着没写的一天不算
    const skipped: Change = (copy) =>
      boundary(copy, 's03', (m) => put(m, { ...m, precision: 'either', zh: '1801年8月20日或21日', earliest: '1801-08-20', latest: '1801-08-21', earliestIs: '20日的日记写他动身', latestIs: '21日的日记是空的', month: undefined, day: undefined }));
    expect(precision(skipped)).toContainEqual(said('“1801年8月20日或21日”里的“21日”原话里没有这个数，也看不出是照什么算出来的'));
    // 两头有日子的记载中间的那一段，“之间”的后一头可以是“一封有日期的信的前一天”：只要那一行在 also 里
    const between: Change = (copy) =>
      boundary(copy, 's10', (m) => put(m, { ...m, precision: 'between', zh: '1802年7月23日到25日之间', earliest: '1802-07-23', latest: '1802-07-25', text: 'Morgen früh gehe ich von hier ab.', head: 'Chenpass d. 22. Jul. 1802.', also: [{ text: 'Zistadt d. 26. Jul. 1802.', copy: 'br-1802', sourceId: 'letters' }] }));
    expect(precision(between)).toEqual([]);
  });

  /** 从寅镇回来的那一天，换成他自己信里的一句话：信是 4 月 5 日（星期一）写的，说是 4 月 day 日到的。 */
  const letterOf = (text: string, day: number, head = 'Zistadt d. 5. April 1802.'): Change => (copy) => {
    withoutChronicle(copy);
    boundary(copy, 's06', (m) => put(m, { text, head, copy: 'br-1802', sourceId: 'letters', zh: `1802年4月${day}日`, year: 1802, precision: 'day', month: 4, day, attests: 'arrives' }));
  };
  const unreckoned = (day: number) => [said(`“s06”的 end：“1802年4月${day}日”里的“${day}日”原话里没有这个数，也看不出是照什么算出来的`)];

  it('算出来的一天要算得出来：“昨天”“前天”从信头的日子挪过去正好是那一天；“今天”、早晨的“Morgen”、挨着日子的星期几都不算', () => {
    expect(precision(letterOf('Gestern bin ich wieder in Zistadt angekommen.', 4))).toEqual([]);
    expect(precision(letterOf('Gestern bin ich wieder in Zistadt angekommen.', 3))).toEqual(unreckoned(3));
    expect(precision(letterOf('Gestern bin ich wieder in Zistadt angekommen.', 1))).toEqual(unreckoned(1));
    expect(precision(letterOf('Vorgestern bin ich wieder in Zistadt angekommen.', 3))).toEqual([]);
    expect(precision(letterOf('Vorgestern bin ich wieder in Zistadt angekommen.', 4))).toEqual(unreckoned(4));
    // “今天”：今天的事，日子就是信头的那一天
    expect(precision(letterOf('Heute bin ich wieder in Zistadt angekommen.', 4))).toEqual(unreckoned(4));
    expect(precision(letterOf('Heute bin ich wieder in Zistadt angekommen.', 5))).toEqual([]);
    // “Morgen”是早晨的地方不算“明天”；一句话开头的、小写的才算
    expect(precision(letterOf('An einem schönen Morgen bin ich wieder in Zistadt angekommen.', 4))).toEqual(unreckoned(4));
    expect(precision(letterOf('Briefe. Schöner Morgen. Um 11 Uhr wieder in Zistadt angekommen.', 6))).toEqual(unreckoned(6));
    // 信头上星期几挨着日子、两样对得上的（4 月 5 日是星期一）：那是信头平常的写法，不是算日子的词
    expect(precision(letterOf('Ich bin wieder in Zistadt angekommen.', 4, 'Zistadt Montag d. 5. April 1802.'))).toEqual(unreckoned(4));
    // 算它的那个词要在 text 自己里面：只在一条 also 里说“昨天”的不算
    const elsewhere: Change = (copy) => {
      letterOf('Ich bin wieder in Zistadt angekommen.', 4)(copy);
      boundary(copy, 's06', (m) => (m.also = [{ text: 'Gestern war ein schöner Tag.', head: 'Zistadt d. 6. April 1802.', copy: 'br-1802', sourceId: 'letters' }]));
    };
    expect(precision(elsewhere)).toEqual(unreckoned(4));
  });

  it('数出来的几个钟头：从带着日子的那一行起，差不出钟头数折成的天数', () => {
    expect(precision(letterOf('Nach einer Fahrt von zwanzig Stunden bin ich wieder in Zistadt angekommen.', 4))).toEqual([]);
    expect(precision(letterOf('Nach einer Fahrt von zwanzig Stunden bin ich wieder in Zistadt angekommen.', 1))).toEqual(unreckoned(1));
    // 写成数字的钟头数折成天：31 个钟头是一天到两天
    expect(precision(letterOf('In 31 Stunden war ich wieder in Zistadt.', 3))).toEqual([]);
    expect(precision(letterOf('In 31 Stunden war ich wieder in Zistadt.', 2))).toEqual(unreckoned(2));
  });

  it('照他自己数的天数倒推出来的日子只能是“前后”，不能是哪一天', () => {
    const counted = (precisionName: 'about' | 'day'): Change => (copy) => {
      withoutChronicle(copy);
      boundary(copy, 's06', (m) =>
        put(m, {
          text: 'Seit zwölf Tagen sind wir wieder zu Hause.',
          head: 'Zistadt d. 14. April 1802.',
          copy: 'br-1802',
          sourceId: 'letters',
          year: 1802,
          month: 4,
          day: 2,
          attests: 'there',
          concluded: [{ says: '4月2日前后回到子城', from: '信里只说回来已经十二天，是从信头的日期往回数的' }],
          ...(precisionName === 'about' ? { precision: 'about', zh: '1802年4月2日前后', earliest: '1802-04-01', latest: '1802-04-03', earliestIs: '数出来的日子差得出一天', latestIs: '数出来的日子差得出一天' } : { precision: 'day', zh: '1802年4月2日' }),
        }),
      );
    };
    expect(precision(counted('about'))).toEqual([]);
    expect(precision(counted('day'))).toEqual([said('“1802年4月2日”里的“2日”是照原话里数的天数（“Tagen”）倒推出来的：数出来的日子差得出一天，精度写 about（“前后”），不写 day')]);
  });

  it('一天里的时候、钟点：原话里有、又有一句话说给读者，才写进 zh', () => {
    // 样本里去世的那一天带着“早上九点”：原话里有（“Morgens um neun Uhr”），最后两句话都说了
    expect(stretch(copyOf(), 's11').end.zh).toBe('1804年9月15日早上九点');
    expect(precision((copy) => boundary(copy, 's01', (m) => (m.zh = '1801年5月4日早上')))).toEqual([said('“1801年5月4日早上”带着“早上”，却没有哪一句话把它说给读者')]);
    expect(precision((copy) => boundary(copy, 's05', (m) => (m.zh = '1802年3月10日晚上八点')))).toEqual([said('带着“晚上八点”，原话里却没有说一天里的时候、钟点'), said('带着“晚上八点”，却没有哪一句话把它说给读者')]);
    expect(precision((copy) => boundary(copy, 's01', (m) => (m.zh = '1801年5月4日大清早')))).toEqual([said('后面只可以带一天里的时候和钟点')]);
  });

  it('编者加了问号的日子不当成哪一天', () => {
    expect(precision((copy) => boundary(copy, 's06', (m) => (m.also = [{ text: 'Seit einigen Tagen bin ich wieder hier.', head: 'Zistadt d. 5. April 1802.', copy: 'br-1802', sourceId: 'letters' }], (m.head = '[2. April?]'))))).toEqual([said('编者在日子后面加了问号：这样的日子不当成哪一天，精度不写 day')]);
  });
});

describe('规则 22 三 精度（公历）：星期几、节日', () => {
  it('信头的星期几和日子对不上：样本写的是“或”，两天把两种读法都包进去；写成哪一天通不过；“或”没有包住也通不过', () => {
    expect(stretch(copyOf(), 's04').end.head).toBe('Sonnabends d. 23. Aug. 1801.');
    const day: Change = (copy) => boundary(copy, 's04', (m) => put(m, { ...m, precision: 'day', zh: '1801年8月23日', month: 8, day: 23, earliest: undefined, latest: undefined, earliestIs: undefined, latestIs: undefined }));
    expect(precision(day)).toEqual([said('写的是星期六，可 1801-08-23 是星期日。星期几和日子对不上的，不能当成哪一天：精度写 either')]);
    const off: Change = (copy) => boundary(copy, 's04', (m) => put(m, { ...m, zh: '1801年8月23日或24日', earliest: '1801-08-23', latest: '1801-08-24' }));
    expect(precision(off)).toContainEqual(said('“或”的两天要把两种读法都包进去'));
    // 写成一个范围（已在）是许的
    const before: Change = (copy) => boundary(copy, 's04', (m) => put(m, { ...m, precision: 'before', zh: '1801年8月23日已在', earliest: '1801-08-21', latest: '1801-08-23', attests: 'there' }));
    expect(precision(before)).toEqual([]);
  });

  it('also 里的星期几不查', () => {
    // 1801 年 5 月 4 日是星期一；一条 also 里写着“星期五，4 日”：不报
    const also: Change = (copy) => boundary(copy, 's01', (m) => (m.also = [{ text: 'Freytag d. 4. Mai 1801.', copy: 'br-1801', sourceId: 'letters' }]));
    expect(precision(also)).toEqual([]);
    // 同一句写在 head 里：报
    expect(precision((copy) => boundary(copy, 's01', (m) => (m.head = 'Freytag d. 4. Mai 1801.')))).toEqual([said('写的是星期五，可 1801-05-04 是星期一')]);
  });

  /** 从寅镇回来的那一天，换成他自己信里单写着的一个星期几：信是 4 月 5 日（星期一）写的。 */
  const weekday = (word: string, head = 'Zistadt d. 5. April 1802.'): Change => (copy) => {
    withoutChronicle(copy);
    boundary(copy, 's06', (m) => put(m, { text: `${word} bin ich wieder hier angekommen.`, head, copy: 'br-1802', sourceId: 'letters', zh: '1802年4月2日', year: 1802, precision: 'day', month: 4, day: 2, attests: 'arrives' }));
  };

  it('原话里单写着一个星期几、日子是照它算出来的：那一天要正是星期几，定它的那一行离它不超过六天', () => {
    expect(precision(weekday('Freitag'))).toEqual([]);
    expect(precision(weekday('Donnerstag'))).toEqual([said('原话里写着星期四，可 1802-04-02 是星期五：日子是照星期几算出来的，要对得上')]);
    expect(precision(weekday('Freitag', 'Zistadt d. 20. April 1802.'))).toEqual([said('是照原话里的星期五算出来的，可定它的那一行（head、also 里带着日子的）离它超过 6 天')]);
  });

  /** 同一天换成一个节日：1802 年的复活节是 4 月 18 日。 */
  const feast = (text: string, head: string, day: number): Change => (copy) => {
    withoutChronicle(copy);
    boundary(copy, 's06', (m) => put(m, { text, head, copy: 'br-1802', sourceId: 'letters', zh: `1802年4月${day}日`, year: 1802, precision: 'day', month: 4, day, attests: 'arrives' }));
    resay(copy, 's06', `3月10日从子城过来，4月${day}日回子城`, [['start', '3月10日'], ['end', `4月${day}日`]]);
    resay(copy, 's07', `4月${day}日从寅镇回来，7月12日去辰关`, [['start', `4月${day}日`], ['end', '7月12日']]);
  };

  it('原话里说的就是哪一天的节日：精确到日的那一天要对得上', () => {
    expect(precision(feast('Am Ostertag bin ich wieder hier angekommen.', 'Zistadt d. 19. April 1802.', 18))).toEqual([]);
    expect(precision(feast('Am Ostertag bin ich wieder hier angekommen.', 'Zistadt d. 19. April 1802.', 17))).toEqual([said('原话里写着“Ostertag”，1802 年的这个节日是 1802-04-18，同这里写的日子对不上')]);
    expect(precision(feast('Am Pfingstmontag bin ich wieder hier angekommen.', 'Zistadt d. 9. Juni 1802.', 18))).toContainEqual(said('原话里写着“Pfingstmontag”，1802 年的这个节日是 1802-06-07'));
  });

  it('节日前面带着“昨天”的（“前天到的，昨天是复活节”）：它对的是写信的前一天，不是到的那一天', () => {
    const letter = 'Vorgestern Abend sind wir glücklich eingetroffen; gestern war Ostertag, und alle Glocken läuteten.';
    expect(precision(feast(letter, 'Zistadt d. 19. April 1802.', 17))).toEqual([]);
    expect(check(changed(feast(letter, 'Zistadt d. 19. April 1802.', 17))).map((v) => v.problem)).toEqual([]);
    // 信头是 20 日：“昨天”是 19 日，不是复活节
    expect(precision(feast(letter, 'Zistadt d. 20. April 1802.', 18))).toEqual([said('原话里写着“Ostertag”，1802 年的这个节日是 1802-04-18，照它前面说相对日子的词、从 head、also 里带着日子的那一行算，也对不上')]);
    // 这样的节日说的不是到的那一天：它不算“算这一天的词”。到的日子写成 16 日（前天是 17 日，昨天是 18 日，都不是）通不过
    expect(precision(feast(letter, 'Zistadt d. 19. April 1802.', 16))).toEqual([said('“s06”的 end：“1802年4月16日”里的“16日”原话里没有这个数，也看不出是照什么算出来的')]);
  });
});

describe('规则 22 三 精度（公历）：说不准的要说出来；到和动身不从“在那里”“打算”里来', () => {
  it('不精确到日的、原话不引的、出处是两年以后才写的：unsure 不能空着', () => {
    expect(precision((copy) => (stretch(copy, 's04').unsure = ''))).toEqual([said('“s04”的 end（1801年8月22日或23日）不精确到日，unsure 却空着')]);
    expect(precision((copy) => (stretch(copy, 's05').unsure = ''))).toEqual([said('“s05”的 start（1801年8月22日或23日）不精确到日，unsure 却空着')]);
    expect(precision((copy) => (stretch(copy, 's02').unsure = ''))).toEqual([said('“s02”路上的“卯村”（1801年5月5日）原话没有引（notShown），unsure 却空着')]);
    // 写在那一处自己的 unsure 里也行
    expect(precision((copy) => ((stretch(copy, 's02').unsure = ''), ((stretch(copy, 's02').waypoints ?? [])[0].unsure = '这一条认不清，原话没有引。')))).toEqual([]);
    expect(precision((copy) => (stretch(copy, 's06').unsure = ''))).toEqual([said('“s06”的 end（1802年4月2日）出自“chronik”，那是 1870 年写的，比这一天晚两年以上，unsure 却空着')]);
    // 头尾都是当时的记载、精确到日的一段可以空着
    expect(stretch(copyOf(), 's01').unsure).toBe('');
    expect(stretch(copyOf(), 's03').unsure).toBe('');
  });

  it('年谱这样后来的人定的一天：要有一条当时的记载（also）把它夹住', () => {
    expect(precision((copy) => boundary(copy, 's06', (m) => delete m.also))).toEqual([said('“1802年4月2日”是“chronik”定的一天（1870 年写的，不是当时的记载）：要有一条当时的记载（also）把这一天夹住')]);
    // 夹住它的那一条也出自年谱：不算
    expect(precision((copy) => boundary(copy, 's06', (m) => (m.also = [{ text: '1802 März 10. Nach Yindorf.', copy: 'chronik-1870', sourceId: 'chronik' }])))).toEqual([said('要有一条当时的记载（also）把这一天夹住')]);
  });

  it('编者定的一天（原话里那个数只在方括号里）：unsure 不能空着', () => {
    /** 离开子城的那一天换成一封没有日期的信，日期是编者加在方括号里的；路上那一处的说不准挪到它自己那里。 */
    const editors = (unsure: string): Change => (copy) => {
      boundary(copy, 's01', (m) => put(m, { text: 'Heute früh fahre ich ab.', head: '[Zistadt, 4. Mai 1801.]', copy: 'br-1801', sourceId: 'letters', zh: '1801年5月4日', year: 1801, precision: 'day', month: 5, day: 4, attests: 'leaves' }));
      const road = stretch(copy, 's02');
      (road.waypoints ?? [])[0].unsure = road.unsure;
      road.unsure = unsure;
      stretch(copy, 's01').unsure = unsure;
    };
    expect(precision(editors('动身的 5 月 4 日是编书信的人定的：信上没有写日期。'))).toEqual([]);
    expect(precision(editors(''))).toEqual([said('“s01”的 end（1801年5月4日）是编者定的一天（原话里那个数只在方括号里），unsure 却空着'), said('“s02”的 start（1801年5月4日）是编者定的一天')]);
  });

  it('链上精确到日的“到”“动身”：原话说的不是这件事的，要有一条 concluded 说是从哪里推出来的', () => {
    expect(precision((copy) => boundary(copy, 's02', (m) => (m.attests = 'there')))).toEqual([said('“1801年5月6日”在链上说的是“到”，原话说的却是 there：从“在那里”“打算”不能说成哪一天到的，除非写一条 concluded')]);
    expect(precision((copy) => boundary(copy, 's02', (m) => ((m.attests = 'there'), (m.concluded = [{ says: '这一天到丑泉', from: '第二天的日记写他已经在喝泉水' }]))))).toEqual([]);
    expect(precision((copy) => boundary(copy, 's01', (m) => (m.attests = 'plans')))).toEqual([said('“1801年5月4日”在链上说的是“动身”，原话说的却是 plans')]);
    // 从一处直接挪到另一处（没有画路）：说动身、说到都行，“在那里”“打算”不行
    expect(precision((copy) => boundary(copy, 's05', (m) => (m.attests = 'arrives')))).toEqual([]);
    expect(precision((copy) => boundary(copy, 's05', (m) => (m.attests = 'there')))).toEqual([said('“1802年3月10日”在链上说的是从一处到了另一处，原话说的却是 there')]);
    // concluded 两样都要写
    expect(precision((copy) => boundary(copy, 's02', (m) => (m.concluded = [{ says: '到丑泉', from: '' }])))).toEqual([said('concluded 两样都要写')]);
  });

  it('路上叫“离开某地”的一处要是原话说的动身；路上的一处只说了打算的不算哪一天在那里', () => {
    const point = (name: string, attests: ItineraryMoment['attests']): Change => (copy) => {
      const road = stretch(copy, 's02');
      road.waypoints?.push({ name, at: [159.8, 20.25], sourceIds: ['diary'], note: '', date: { text: 'Mittags gerastet.', head: '4.', copy: 'tb-1801-05', sourceId: 'diary', zh: '1801年5月4日', year: 1801, precision: 'day', month: 5, day: 4, attests } });
    };
    expect(precision(point('离开卯村', 'leaves'))).toEqual([]);
    expect(precision(point('离开卯村', 'there'))).toEqual([said('路上的“离开卯村”说的是动身，原话说的却是 there：要写一条 concluded')]);
    expect(precision(point('还在卯村', 'there'))).toEqual([]);
    expect(precision(point('还在卯村', 'plans'))).toEqual([said('路上的“还在卯村”精确到日，原话却只说了打算')]);
  });
});

// ---------------------------------------------------------------- 四 出处

describe('规则 22 四 出处（添的）', () => {
  it('每条出处写了 written（哪一年、哪几年）和 lang（两个小写字母）', () => {
    expect(sources(() => {})).toEqual([]);
    expect(sources((copy) => (copy.sources[1].written = '1801-1802'))).toEqual([said('出处“diary”的 written 写的是“1801-1802”')]);
    expect(sources((copy) => (copy.sources[1].written = '1802–1801'))).toEqual([said('出处“diary”的 written 写的是“1802–1801”')]);
    expect(sources((copy) => (copy.sources[1].written = '十九世纪初'))).toEqual([said('出处“diary”的 written')]);
    expect(sources((copy) => (copy.sources[1].lang = 'DE'))).toEqual([said('出处“diary”的 lang 写的是“DE”：写原话的语言，两个小写字母（de、fr）；一条出处一种语言')]);
    expect(sources((copy) => (copy.sources[1].lang = 'de,fr'))).toEqual([said('一条出处一种语言')]);
  });

  it('copies 每一行、每个日子、每条 also 的 sourceId 都在 sources 里', () => {
    expect(sources((copy) => ((copy.copies ?? [])[0].sourceId = 'nobody'))).toEqual([said('抄本“kirchenbuch-zistadt”的出处“nobody”在 sources 里找不到')]);
    expect(sources((copy) => boundary(copy, 's01', (m) => (m.sourceId = 'nobody')))).toEqual([said('“1801年5月4日”的出处“nobody”在 sources 里找不到')]);
    expect(sources((copy) => boundary(copy, 's06', (m) => ((m.also ?? [])[0].sourceId = 'nobody')))).toEqual([said('“1802年4月2日”的这一条 also 的出处“nobody”在 sources 里找不到')]);
  });
});

// ---------------------------------------------------------------- 五 路

describe('规则 22 五 路（添的几样）', () => {
  it('样本一处不报；stopYearsOf 是这一趟算在名下的那一站', () => {
    expect(roads(() => {})).toEqual([]);
    expect(roads((copy) => (stretch(copy, 's02').stopYearsOf = 'zi'))).toEqual([said('走的是到“chou”这一站的路，stopYearsOf 要写这一站')]);
  });

  it('一段路里，同一截路不写两次（正着、倒着都算）', () => {
    const twice: Change = (copy) => {
      const road = stretch(copy, 's02');
      if (road.kind === 'road') road.parts[0].ways.push('-w-mao-chou');
    };
    expect(roads(twice)).toContainEqual(said('“s02”这一段里，“w-mao-chou”这一截路写了两次（正着、倒着都算）：走过去又走回来的一趟，在最远的地方拆成两段'));
  });

  it('前后挨着的两段都在沙盘上的：后一段起头的地方离前一段结束的地方不超过 25 公里', () => {
    // 样本里子城到寅镇没有画路，两处相隔十几公里：许的。把寅镇的那一段挪到丑泉去（一百多公里）：两头都报
    const far: Change = (copy) => {
      const stay = stretch(copy, 's06');
      if (stay.kind === 'elsewhere') stay.tablePoint = { type: 'stop-point', place: 'p-chou' };
    };
    const found = roads(far);
    expect(found).toHaveLength(2);
    expect(found[0]).toMatch(/^“s06”起头的地方离上一段“s05”结束的地方有 \d+ 公里，不能超过 25 公里：再远，中间要有一段路，或者一段“沙盘上没有他”/u);
    expect(found[1]).toMatch(/^“s07”起头的地方离上一段“s06”结束的地方有 \d+ 公里/u);
  });

  it('这三样两种纪日都查：苏轼的那一份照样通过，改坏了一样查得出来', () => {
    const lunar = (): Itinerary => JSON.parse(firstFigure['/content/figures/su-shi/itinerary.json']) as Itinerary;
    const route = JSON.parse(firstFigure['/content/figures/su-shi/scenes/route.json']) as RouteScene;
    const found = (change: Change): string[] => {
      const copy = lunar();
      change(copy);
      return checkItineraryRoads(copy, FILE, route).map((v) => v.problem);
    };
    expect(found(() => {})).toEqual([]);
    expect(
      found((copy) => {
        const way = copy.stretches.find((s) => s.kind === 'road');
        if (way?.kind === 'road') way.parts[0].ways.push(`-${way.parts[0].ways[0]}`);
      }),
    ).toContainEqual(said('这一截路写了两次（正着、倒着都算）'));
    expect(
      found((copy) => {
        const stays = copy.stretches.filter((s) => s.kind === 'stop');
        const [first, last] = [stays[0], stays[stays.length - 1]];
        if (first.kind === 'stop' && last.kind === 'stop') first.place = last.place;
      }),
    ).toContainEqual(said('不能超过 25 公里：再远，中间要有一段路，或者一段“沙盘上没有他”'));
  });

  it('全程沙盘上每一趟路的 date 那一行里的每一个数，都在走这一趟的各段的 zh 里找得到（一张网）', () => {
    const route = routeCopy();
    route.roads.journeys[0].date = '1801 年 5 月 4 日到 7 日';
    expect(roads(() => {}, route)).toEqual([said('全程沙盘上“j-chou-out”（去丑泉）这一趟的日子写的是“1801 年 5 月 4 日到 7 日”，里面的 7 在走这一趟的各段（s02）的 start、end、路上各处的 zh 里都找不到')]);
    // 行迹改了、沙盘上那一行没有跟着改，也在这里露出来
    expect(roads((copy) => boundary(copy, 's02', (m) => ((m.day = 7), (m.zh = '1801年5月7日'))))).toContainEqual(said('里面的 6 在走这一趟的各段（s02）'));
  });

  it('路上有位置的一处在这一段走的线上只找得到一回', () => {
    // 把卯村到丑泉的那一截画成先走出去、又折回卯村旁边、再走：卯村在线上找得到两回
    const route = routeCopy();
    const way = route.roads.ways.find((w) => w.id === 'w-mao-chou');
    if (way) way.line = [[159.8, 20.25], [160.2, 20.1], [159.803, 20.251], [160.6, 20]];
    expect(roads(() => {}, route)).toEqual([said('“s02”路上的“卯村”在这一段走的线上找得到两回')]);
  });
});

// ---------------------------------------------------------------- 六 第一行说的是真话

describe('规则 22 六 第一行说的是真话（公历）：对着年月的表查', () => {
  it('样本一处不报；一段也许在它碰到的那一截年月以前就结束了，通不过', () => {
    expect(honesty(() => {})).toEqual([]);
    // 去寅镇、回子城两个日子的范围里都有 1802 年 6 月 1 日的生日：前一个放在生日上，寅镇的那一段就摆在“3岁”底下，
    // 可他也许 5 月 31 日就回去了
    const found = honesty((copy) => {
      boundary(copy, 's05', (m) => put(m, { ...m, precision: 'after', zh: '1802年5月29日以后', earliest: '1802-05-29', latest: '1802-06-03', earliestIs: '编的', latestIs: '编的', month: undefined, day: undefined }));
      boundary(copy, 's06', (m) => put(m, { ...m, precision: 'before', zh: '1802年6月3日已在', earliest: '1802-05-31', latest: '1802-06-03', earliestIs: '编的', latestIs: '编的', month: undefined, day: undefined }));
    });
    expect(found).toEqual([said('时间轴第一行会说“1802年　3岁　在寅镇”，可这一段也许那一截年月以前就结束了（最早的结束是 1802-05-31，那一截从 1802-06-01 起）：史料担保不了')]);
    // 话里先说是哪一段
    expect(found[0].startsWith('“s06”：时间轴第一行会说')).toBe(true);
  });

  it('一段也许在它碰到的那一截年月过完了才开始，通不过', () => {
    // 回到子城“已在”的范围拉到第二年的 6 月 10 日（里面有两个年月的起头，排位置的那一句也报）：最后一段摆在 1803 年上半年底下，
    // 可他也许 6 月 1 日的生日过了才回到子城
    const found = honesty((copy) => boundary(copy, 's10', (m) => (m.latest = '1803-06-10')));
    expect(found).toContainEqual(said('可这一段也许那一截年月过完了才开始'));
  });
});

// ---------------------------------------------------------------- 七 站

describe('规则 22 七 站：照一截一截查', () => {
  it('样本里子城的各段分成两截，每一截里都有住在子城的一段：通过', () => {
    expect(stops(() => {})).toEqual([]);
  });

  it('有一截里没有住在这一站的一段：通不过', () => {
    expect(stops((copy) => (stretch(copy, 's06').stopYearsOf = 'chou'))).toEqual(['落在“chou”这一站讲的年月里的各段分成了 2 截，其中一截（s06）里没有住在这一站的一段：每一截连着的里面，至少一段是住在这一站的']);
  });

  it('各站的截数加起来有个上限（十六截）：样本是三截（子城两截、丑泉一截），上限是三通过，是二通不过', () => {
    expect(BAR_RUNS_MAX).toBe(16);
    expect(checkItineraryStops(changed(() => {}), FILE, FIGURE, 3)).toEqual([]);
    expect(checkItineraryStops(changed(() => {}), FILE, FIGURE, 2).map((v) => v.problem)).toEqual(['各站讲的年月一共分成了 3 截，最多 2 截：时间轴给每一截挑圆点摆在哪，是把取法一种一种试的，截数再多就算得慢了']);
  });

  it('住在这一站的各段碰到的公历年，都在这一站发布的年份里面', () => {
    const figure = JSON.parse(read('figure.json')) as Figure;
    figure.stops[1].years = '1802';
    expect(stops(() => {}, figure)).toEqual([said('“s03”住在“丑泉”是 1801 到 1801 年，这一站发布的年份是 1802')]);
  });
});

// ---------------------------------------------------------------- 八 两行字

describe('规则 22 八 两行字（公历）：长度、开头的半句', () => {
  it('样本一处不报；“在哪”哪里都是最多 12 个字（落在一站讲的年月里的也是）', () => {
    expect(words(() => {})).toEqual([]);
    expect(GOOD.stretches.every((s) => s.stopYearsOf !== null)).toBe(true);
    expect([...stretch(copyOf(), 's04').label].length).toBeGreaterThan(LABEL_IN_GROUP_MAX);
    expect(words((copy) => (stretch(copy, 's04').label = '从丑泉回到子城去的那条路上'))).toEqual([said('“从丑泉回到子城去的那条路上”有 13 个字，最多 12 个')]);
    expect(words((copy) => (stretch(copy, 's04').label = '从丑泉回子城去的那条路上'))).toEqual([]);
    expect(words((copy) => (stretch(copy, 's06').label = '在外面'))).toEqual([said('“在外面”里没有“寅镇”')]);
    expect(words((copy) => (stretch(copy, 's07').label = '在子城的春天'))).toEqual([said('“在哪”里有像日子的字眼（春天）')]);
  });

  it('第二行最多 32 个字宽：汉字算一个，数字这些半宽的算 0.55', () => {
    const long = '1801年8月22日或23日回到子城，1802年3月10日去寅镇，再没有回来过';
    expect([...long].length).toBe(39);
    expect(widthOf(long)).toBeCloseTo(31.8, 9);
    expect(words((copy) => (stretch(copy, 's05').says = long))).toEqual([]);
    const longer = `${long}了`;
    expect(words((copy) => (stretch(copy, 's05').says = longer))).toEqual([said('“s05”的第二行有 32.8 个字宽，最多 32 个字宽（汉字算一个，数字、拉丁字母这些半宽的算 0.55')]);
  });

  it('最前一个位置的那一句最多 22 个字宽——两种纪日都是', () => {
    const says = '拖动下面的时间轴，看看他这一生哪一年在哪里住着';
    expect(widthOf(says)).toBe(23);
    expect(words((copy) => (copy.first.says = says))).toEqual([said('最前一个位置的第二行有 23 个字宽，最多 22 个字宽')]);
    // 话里说的是这个数自己的缘故，不是 32 的那个缘故
    expect(words((copy) => (copy.first.says = says))).toEqual([said('只放图片的设备上，这一句后面还要接半句“；图片上没有他的小像”，连起来一行要放得下）')]);
    expect(words((copy) => (stretch(copy, 's01').says = `${stretch(copy, 's01').says}${'啊'.repeat(20)}`))).toContainEqual(said('最窄的沙盘栏上一行要放得下）'));
    const lunar = JSON.parse(firstFigure['/content/figures/su-shi/itinerary.json']) as Itinerary;
    const route = JSON.parse(firstFigure['/content/figures/su-shi/scenes/route.json']) as RouteScene;
    expect(checkItineraryWords(lunar, FILE, route)).toEqual([]);
    lunar.first.says = says;
    expect(checkItineraryWords(lunar, FILE, route).map((v) => v.problem)).toEqual([said('最前一个位置的第二行有 23 个字，最多 22 个')]);
  });

  it('路上的一句以“匀着走的：”开头；沙盘上没有他的一段，句子以“沙盘上没有他：”开头', () => {
    expect(words((copy) => (stretch(copy, 's02').says = '5月4日离开子城，5日到卯村，6日到丑泉'))).toEqual([said('“s02”是路上的一段，第二行要以“匀着走的：”开头')]);
    const off = (says: string): Change => (copy) => {
      const stay = stretch(copy, 's06');
      if (stay.kind === 'elsewhere') stay.tablePoint = { type: 'none' };
      stay.says = says;
    };
    expect(words(off('沙盘上没有他：3月10日去了寅镇，4月2日回子城'))).toEqual([]);
    expect(words(off('3月10日去了寅镇，沙盘上没有他，4月2日回子城'))).toEqual([said('“s06”这一段沙盘上没有他，第二行要以“沙盘上没有他：”开头')]);
    expect(words((copy) => (stretch(copy, 's06').says = '沙盘上没有他：3月10日去了寅镇，4月2日回子城'))).toEqual([said('这一段小像站在沙盘上，第二行不能说“没有他”“没有标出”')]);
  });
});

describe('规则 22 八 两行字（公历）：句子里的日子是 zh 从前头删来的', () => {
  it('一个日子可以缩短成哪几种写法', () => {
    expect(shortenings('1801年5月4日')).toEqual(['1801年5月4日', '5月4日', '4日']);
    expect(shortenings('打算1802年7月23日晚上')).toEqual(['打算1802年7月23日晚上', '打算7月23日晚上', '打算23日晚上']);
    expect(shortenings('1801年8月22日或23日')).toEqual(['1801年8月22日或23日', '8月22日或23日', '22日或23日']);
    expect(shortenings('1802年12月上旬')).toEqual(['1802年12月上旬', '12月上旬', '上旬']);
    expect(shortenings('1802年夏天')).toEqual(['1802年夏天', '夏天']);
    expect(shortenings('1802年7月26日已在')).toEqual(['1802年7月26日已在', '7月26日已在', '26日已在']);
  });

  it('不是从前头删来的（删了后面的字、换了字、添了字）：通不过', () => {
    expect(words((copy) => resay(copy, 's10', '匀着走的：打算7月23日离开辰关，26日已在子城', [['start', '打算7月23日'], ['end', '26日已在']]))).toEqual([]);
    expect(words((copy) => resay(copy, 's10', '匀着走的：打算7月23日离开辰关，26日回到子城', [['start', '打算7月23日'], ['end', '26日']]))).toContainEqual(said('“26日”不是它指的那个日子“1802年7月26日已在”缩短来的'));
    expect(words((copy) => resay(copy, 's10', '匀着走的：7月23日离开辰关，26日已在子城', [['start', '7月23日'], ['end', '26日已在']]))).toContainEqual(said('“7月23日”不是它指的那个日子“打算1802年7月23日”缩短来的'));
    expect(words((copy) => resay(copy, 's02', '匀着走的：5月初离开子城，5日到卯村，6日到丑泉', [['start', '5月初'], ['wp:卯村', '5日'], ['end', '6日']]))).toContainEqual(said('“5月初”不是它指的那个日子“1801年5月4日”缩短来的'));
  });

  it('删掉了年份的要和前一个日子同一年；头一个日子不带年份的一段不能跨着 1 月 1 日', () => {
    expect(words((copy) => resay(copy, 's05', '1801年8月22日或23日回到子城，3月10日去寅镇', [['start', '1801年8月22日或23日'], ['end', '3月10日']]))).toEqual([said('“3月10日”没有带年份，读的人会当成句子里前一个日子的 1801 年；它指的是“1802年3月10日”。把年份写上')]);
    expect(words((copy) => resay(copy, 's05', '8月22日或23日回到子城，1802年3月10日去寅镇', [['start', '8月22日或23日'], ['end', '1802年3月10日']]))).toEqual([said('头一个日子“8月22日或23日”没有带年份，可这一段在时间轴上跨着 1 月 1 日')]);
  });

  it('删掉了月份的要和前一个日子同年同月', () => {
    expect(words((copy) => resay(copy, 's03', '5月6日到，住了三个多月，20日离开', [['start', '5月6日'], ['span', '三个多月'], ['end', '20日']]))).toEqual([said('“20日”没有带月份，读的人会当成句子里前一个日子的 5 月；它指的是“1801年8月20日”。把月份写上')]);
    expect(words((copy) => resay(copy, 's02', '匀着走的：4日离开子城，5日到卯村，6日到丑泉', [['start', '4日'], ['wp:卯村', '5日'], ['end', '6日']]))).toContainEqual(said('“4日”没有带月份，它前面又没有哪个日子说过月份'));
  });

  it('“当天”要紧跟着同一天的另一个日子；saysDates 照日子的先后列，都要在句子里', () => {
    expect(stretch(copyOf(), 's08').saysDates[1]).toEqual({ of: 'end', text: '当天' });
    expect(words((copy) => resay(copy, 's02', '匀着走的：5月4日离开子城，5日到卯村，当天到丑泉', [['start', '5月4日'], ['wp:卯村', '5日'], ['end', '当天']]))).toEqual([said('“当天”要紧跟着同一天的另一个日子（它指的是“1801年5月6日”）')]);
    expect(words((copy) => stretch(copy, 's02').saysDates.reverse())).toContainEqual(said('saysDates 要照日子的先后列'));
    expect(words((copy) => (stretch(copy, 's02').saysDates[1].text = '5月5日'))).toContainEqual(said('第二行里没有“5月5日”'));
  });
});

describe('规则 22 八 两行字（公历）：“住了多久”只有四种写法，而且是真的', () => {
  const span = (id: string, text: string, says: string, dates: [string, string][]): Change => (copy) => resay(copy, id, says.replace('□', text), dates.map(([of, t]) => [of, t === '□' ? text : t]));

  it('N个多月、N年多：头尾各在自己的范围里怎么取都成立', () => {
    const months = (text: string): Change => span('s03', text, '5月6日到，住了□，8月20日离开', [['start', '5月6日'], ['span', '□'], ['end', '8月20日']]);
    expect(words(months('三个多月'))).toEqual([]);
    expect(words(months('四个多月'))).toEqual([said('“四个多月”不是怎么取都成立：这一段从 1801-05-06到 1801-08-20，最短、最长都要多于 4 个月、不到 5 个月')]);
    expect(words(months('两个多月'))).toEqual([said('“两个多月”不是怎么取都成立')]);
    const yearsLong = (text: string): Change => span('s11', text, '1802年7月26日已在子城，住了□，1804年9月15日早上九点去世', [['start', '1802年7月26日已在'], ['span', '□'], ['end', '1804年9月15日早上九点']]);
    expect(words(yearsLong('两年多'))).toEqual([]);
    expect(words(yearsLong('三年多'))).toEqual([said('“三年多”不是怎么取都成立')]);
  });

  it('N天：头尾都精确到日，正好差 N 天', () => {
    const days = (text: string): Change => span('s06', text, '3月10日从子城过来，住了□，4月2日回子城', [['start', '3月10日'], ['span', '□'], ['end', '4月2日']]);
    expect(words(days('二十三天'))).toEqual([]);
    expect(words(days('二十二天'))).toEqual([said('“二十二天”不对：这一段从 1802-03-10到 1802-04-02，差 23 天')]);
    expect(words(span('s09', '十一天', '7月12日到，住了□，打算23日离开', [['start', '7月12日'], ['span', '□'], ['end', '打算23日']]))).toEqual([said('“十一天”：头尾有一个不精确到日，说不出正好几天')]);
  });

  it('N个星期：只在他自己这么数过的时候用，end 的一条 also 里引着他的话，和范围容得下的天数差不出六天', () => {
    const weeks = (text: string, quoted: boolean): Change => (copy) => {
      span('s03', text, '5月6日到，住了□，8月20日离开', [['start', '5月6日'], ['span', '□'], ['end', '8月20日']])(copy);
      if (quoted) boundary(copy, 's03', (m) => (m.also = [{ text: 'Mein funfzehnwöchentlicher Aufenthalt in Chouborn ist zu Ende.', copy: 'br-1801', sourceId: 'letters' }]));
    };
    expect(words(weeks('十五个星期', true))).toEqual([]);
    expect(words(weeks('十五个星期', false))).toEqual([said('“十五个星期”只在他自己这么数过的时候用：这一段 end 的 also 里要引着他数星期的那句话')]);
    expect(words(weeks('二十个星期', true))).toEqual([said('“二十个星期”是 140 天，这一段的范围容得下的是 106 到 106 天，差出了 6 天')]);
    // N 要是他自己数的那个数：他数的是十五个星期，说成十六个（112 天，范围还容得下）通不过
    expect(words(weeks('十六个星期', true))).toEqual([said('“十六个星期”只在他自己这么数过的时候用：这一段 end 的 also 里他数的是 15 个星期，不是 16 个')]);
    // also 里的“Wochen”说的是别的事、认不出他数的数的：不算他数过
    const other: Change = (copy) => {
      weeks('十五个星期', false)(copy);
      boundary(copy, 's03', (m) => (m.also = [{ text: 'Vor einigen Wochen schrieb ich zuletzt.', copy: 'br-1801', sourceId: 'letters' }]));
    };
    expect(words(other)).toEqual([said('“十五个星期”只在他自己这么数过的时候用：这一段 end 的 also 里要引着他数星期的那句话')]);
  });

  it('别的写法都不许；没有列成 span 的“多久”也不许', () => {
    const other = (text: string): Change => span('s03', text, '5月6日到，住了□，8月20日离开', [['start', '5月6日'], ['span', '□'], ['end', '8月20日']]);
    for (const text of ['几个月', '半年', '3个多月', '一百零六天', '很久']) expect(words(other(text)), text).toContainEqual(said(`“${text}”不是“住了多久”的四种写法里的一种`));
    // 一百天以上的话里说怎么写
    expect(words(other('一百零六天'))).toContainEqual(said('（“N天”的 N 最多九十九：一百天以上的写“N个多月”）'));
    expect(words((copy) => stretch(copy, 's03').saysDates.splice(1, 1))).toEqual([said('有 saysDates 没有列的日子：三个多月')]);
    expect(words((copy) => copy.last.saysDates.push({ of: 'span', text: '5岁' }))).toContainEqual(said('最前、最后一个位置的句子里不说“住了多久”'));
  });
});

describe('规则 22 三 精度（公历）：认月份、认日子的数、认钟点的几张单子', () => {
  it('月份要是单独的一个词或者一个词从头起的缩写：地名、人名、别的词里的一截不算', () => {
    for (const [written, month] of [['d. 5. May 1802', 5], ['den 3ten Merz', 3], ['d. 3. Aug. 1801.', 8], ['Septbr. 01', 9], ['im Novemb.', 11], ['d. 2. 7br.', 9], ["le 3 d'Aoust", 8], ['Jänner', 1], ['Xbr.', 12], ['Juny', 6]] as const) expect(hasMonth(written, month), written).toBe(true);
    for (const [written, month] of [['über Mainz', 5], ['auf dem Markt', 3], ['nach Marienbad', 3], ['in Augsburg', 8], ['der Herzog Carl August', 8], ['der Junge', 6], ['mit Julie', 7], ['die Novelle', 11], ['unter Decken', 12]] as const) expect(hasMonth(written, month), written).toBe(false);
    // 月份只在一个地名里的：没有着落
    const mainz: Change = (copy) => {
      withoutChronicle(copy);
      boundary(copy, 's06', (m) => put(m, { text: 'Ich bin über Mainz wieder in Zistadt angekommen.', head: 'd. 5.', copy: 'br-1802', sourceId: 'letters', zh: '1802年5月5日', year: 1802, precision: 'day', month: 5, day: 5, attests: 'arrives' }));
    };
    expect(precision(mainz)).toEqual([said('“s06”的 end：“1802年5月5日”里的“5月”没有着落')]);
  });

  it('不是日子的数不当日子：分数后面的钟点、“zwischen 3 und 4”、数天数和号码的数；一行末尾“den 25.”不是年份', () => {
    expect([...dayNumbers('Gegen 1/2 4 wieder in Zistadt eingetroffen.').days]).toEqual([]);
    expect([...dayNumbers('Gegen 1/2 4 wieder in Zistadt eingetroffen.').hours]).toEqual([4]);
    expect([...dayNumbers('Zwischen 3 und 4 kam der Bote.').hours]).toEqual([3, 4]);
    expect([...dayNumbers('zwischen dem 3. und 4. Mai').days]).toEqual([3, 4]);
    expect([...dayNumbers('Seit 10 Tagen sind wir hier, Nro. 14, mit 3 Pferden.').days]).toEqual([]);
    expect([...dayNumbers('d. 13 nach Yindorf, den 15ten zurück, am 2. wieder fort').days]).toEqual([13, 15, 2]);
    expect(hasYear('Zistadt den 25.', 1825)).toBe(false);
    expect(hasYear('d. 5. April 02', 1802)).toBe(true);
    expect(hasYear('Zistadt 02.', 1802)).toBe(true);
    // 原话里的“4”是钟点：4 日没有着落
    const hour: Change = (copy) => {
      withoutChronicle(copy);
      boundary(copy, 's06', (m) => put(m, { text: 'Gegen 1/2 4 wieder in Zistadt eingetroffen.', copy: 'br-1802', sourceId: 'letters', zh: '1802年4月4日', year: 1802, precision: 'day', month: 4, day: 4, attests: 'arrives' }));
    };
    expect(precision(hour)).toContainEqual(said('“1802年4月4日”里的“4日”没有着落：原话里没有这个数（那个数是钟点）'));
  });

  it('zh 带着的时候、钟点要是原话说的那一个', () => {
    expect(timeProblem('早上九点', 'Den 15ten September 1804, Morgens um neun Uhr')).toBeNull();
    expect(timeProblem('九点', 'Um 9 fuhr der Wagen vor.')).toBeNull();
    expect(timeProblem('九点半左右', 'gegen 1/2 10 Uhr im Gasthof')).toBeNull();
    expect(timeProblem('上午十一点半', 'Mittags um halb zwölf Uhr fuhr der Wagen vor.')).toBeNull();
    expect(timeProblem('七点三刻', 'Um 3/4 auf 8 war alles gepackt.')).toBeNull();
    expect(timeProblem('三点到四点之间', 'Zwischen 3 und 4 kam der Bote.')).toBeNull();
    expect(timeProblem('夜里二点', 'Um 2 Uhr im Posthaus.')).toBeNull();
    expect(timeProblem('晚上八点', 'Morgens um 6 Uhr aus dem Thor.')).toContain('原话里没有“八点”这个钟点');
    expect(timeProblem('十二点', 'Mittags um halb zwölf Uhr fuhr der Wagen vor.')).toContain('原话里没有“十二点”这个钟点');
    expect(timeProblem('下午三点', 'Mittags um halb zwölf Uhr fuhr der Wagen vor.')).toContain('原话里没有“三点”这个钟点');
    expect(timeProblem('晚上九点', 'Um 9 Uhr aus dem Thor.')).toContain('原话里没有说“晚上”的词');
    expect(timeProblem('晚上九点', 'Morgens um neun Uhr')).toContain('原话里没有说“晚上”的词');
    // 样本里去世的那一天：原话是“Morgens um neun Uhr”，zh 改成“晚上八点”通不过（句子没有跟着改的那一句另报）
    expect(precision((copy) => (stretch(copy, 's11').end.zh = '1804年9月15日晚上八点'))).toContainEqual(said('“s11”的 end：“1804年9月15日晚上八点”带着“晚上八点”，可原话里没有“八点”这个钟点'));
    // 钟点只有一点到十二点
    expect(precision((copy) => (stretch(copy, 's11').end.zh = '1804年9月15日二十五点'))).toContainEqual(said('后面只可以带一天里的时候和钟点'));
  });

  it('“前后”的范围只有一天的：知道是哪一天，精度写 day', () => {
    const about = (earliest: string, latest: string): ItineraryMoment => ({ text: 'Seit zwölf Tagen sind wir wieder zu Hause.', copy: 'br-1802', sourceId: 'letters', year: 1802, month: 4, day: 2, attests: 'there', precision: 'about', zh: '1802年4月2日前后', earliest, latest, earliestIs: '数出来的', latestIs: '数出来的' });
    expect(formProblems(about('1802-04-01', '1802-04-03'))).toEqual([]);
    expect(formProblems(about('1802-04-02', '1802-04-03'))).toEqual([]);
    expect(formProblems(about('1802-04-02', '1802-04-02'))).toEqual(['“前后”的范围只有一天：知道是哪一天，精度就写 day']);
  });

  it('节日的单子添的几个：Gründonnerstag、Johanni、Michaeli', () => {
    const days = (written: string): string[] => feastDays(written, 1802).map((feast) => gregorianIso(feast.day));
    expect(days('Am Gründonnerstag kamen wir an.')).toEqual(['1802-04-15']);
    expect(days('Auf Johanni wieder hier.')).toEqual(['1802-06-24']);
    expect(days('Zu Michaeli wieder hier.')).toEqual(['1802-09-29']);
    expect(days('Michael kam heran, und wir fuhren ab.')).toEqual(['1802-09-29']);
    // 人名里的不算
    expect(days('Der Kutscher Michael fuhr uns.')).toEqual([]);
  });

  it('查出来的话先说是哪一段的哪一个日子', () => {
    expect(precision((copy) => boundary(copy, 's01', (m) => delete m.head))).toEqual([said('“s01”的 end：“1801年5月4日”里的“4日”没有着落')]);
    expect(precision((copy) => (stretch(copy, 's01').start.text = ''))).toContainEqual(said('“s01”的 start：“1799年6月1日”没有写史料的原话'));
    const village = (copy: Itinerary): ItineraryMoment => (stretch(copy, 's02').waypoints ?? [])[0].date ?? stretch(copy, 's02').end;
    expect(precision((copy) => (village(copy).notShown = ' '))).toEqual([said('“s02”路上的“卯村”：“1801年5月5日”的 notShown 要写出为什么不引')]);
  });

  it('话里的公里数：取整以后正好是限度的那个数的，多写一位小数', () => {
    expect(kmText(363.2, 25)).toBe('363');
    expect(kmText(7.2, 15)).toBe('7');
    expect(kmText(25.1, 25)).toBe('25.1');
    expect(kmText(24.6, 25)).toBe('24.6');
    expect(kmText(2.9, 3)).toBe('2.9');
    expect(kmText(25.004, 25)).toBe('25.004');
  });
});

describe('规则 22 八 两行字（公历）：没有列的日子不许有；最后一句的岁数', () => {
  it('那张网：星期、周、礼拜、世纪、年代，靠着别的日子说的话，约数的多久，一天里的时候，汉字写的日子，数字', () => {
    for (const stray of ['星期', '周', '礼拜', '世纪', '年代', '第二天', '次日', '不久', '很久', '半年', '几天', '晚上', '春天', '月底', '上旬', '以后', '前后', '左右', '三月', '十二日', '两点', '1802', '岁']) {
      const found = words((copy) => (stretch(copy, 's07').says = `4月2日从寅镇回来，7月12日去辰关，${stray}`));
      expect(found, stray).toEqual([said('有 saysDates 没有列的日子：')]);
    }
    // 网上添的：节日和生日，一天里别的时候，靠着别的日子说的，约数，上百的天数，季节的头尾
    for (const stray of ['圣诞节前回来过', '复活节到的', '他生日那天到的', '新年刚过就走', '元旦到的', '清晨到的', '深夜到的', '黄昏到的', '午后到的', '隔天就走', '转天就走', '住了一百天', '住了一阵', '上个月到的', '很快就走', '夏末到的', '初秋到的', '一早就走', '连夜赶路', '天亮动身', '夜间到的', '月中到的', '年前到的', '节后就走', '住了好几个月']) {
      const found = words((copy) => (stretch(copy, 's07').says = `4月2日从寅镇回来，7月12日去辰关，${stray}`));
      expect(found, stray).toEqual([said('有 saysDates 没有列的日子：')]);
    }
    // “日子”这个词、“哪一天”不算
    expect(words((copy) => (stretch(copy, 's07').says = '4月2日从寅镇回来，7月12日去辰关，哪一天都好'))).toEqual([]);
  });

  it('最后一个位置的句子里的“N岁”是他去世那一天的周岁', () => {
    expect(GOOD.last.says).toContain('5岁');
    expect(words((copy) => (copy.last.says = copy.last.says.replace('5岁', '6岁')))).toEqual([said('最后一个位置的第二行说“6岁”，他去世那一天是 5 周岁')]);
    expect(words((copy) => (copy.last.says = copy.last.says.replace('5岁', '虚岁六')))).toContainEqual(said('有 saysDates 没有列的日子'));
    // 别的句子里不许说岁数
    expect(words((copy) => (stretch(copy, 's11').says = '1802年7月26日已在子城，1804年9月15日早上九点去世，5岁'))).toEqual([said('有 saysDates 没有列的日子：5、岁')]);
  });

  it('unsure 写了字的至少两个汉字', () => {
    expect(words((copy) => (stretch(copy, 's01').unsure = '。'))).toEqual([said('“s01”的 unsure 写的是“。”：这不是一句话')]);
  });
});

// ---------------------------------------------------------------- 九、十

describe('规则 22 九 年月的表、十 时间轴用的那一份（公历）', () => {
  it('years 写 []：公历的行迹不手写年表', () => {
    expect(years(() => {})).toEqual([]);
    expect(years((copy) => copy.years.push({ year: 1799, name: '', newYear: null, age: 0 }))).toEqual([said('公历的行迹不手写年表：years 写 []')]);
  });

  it('手写的那一份改了、那一份没有重做：通不过；全程沙盘写了 stop-years 的时候多出来的 name 也在比的里面', () => {
    expect(problems((copy) => (stretch(copy, 's06').label = '住在寅镇'), { keepBar: true })).toEqual([said('运行 npm run itinerary 重做')]);
    // 仓库里的那一份要是没有照全程沙盘做（少了寅镇那一段的 name），也通不过
    const files: ContentFiles = {
      [`${DIR}/figure.json`]: read('figure.json'),
      [`${DIR}/scenes/route.json`]: read('scenes/route.json'),
      [FILE]: read('itinerary.json'),
      [BAR]: barText(projectItinerary(GOOD, FIGURE)),
    };
    expect(read('itinerary.bar.json')).not.toBe(files[BAR]);
    expect(validateItinerary(files, DIR, FIGURE, VIEWS).map((v) => [v.file, v.problem])).toEqual([[BAR, said('运行 npm run itinerary 重做')]]);
  });

  it('全程沙盘写了 stop-years 的时候，工具照镜头算的 wide、playIn 也在比的里面：那一份要是没有照镜头做（少了这两样），交了镜头就通不过；没有交镜头、content/ 里又没有这位人物的沙盘的，这两样不比', () => {
    const files: ContentFiles = {
      [`${DIR}/figure.json`]: read('figure.json'),
      [`${DIR}/scenes/route.json`]: read('scenes/route.json'),
      [FILE]: read('itinerary.json'),
      [BAR]: barText(projectItinerary(GOOD, FIGURE, ROUTE)),
    };
    // 样本旁边的那一份是照镜头做的：里面有 wide，也有 playIn
    expect(read('itinerary.bar.json')).toContain('"wide":true');
    expect(read('itinerary.bar.json')).toContain('"playIn":"whole"');
    expect(files[BAR]).not.toContain('"wide"');
    expect(files[BAR]).not.toContain('"playIn"');
    expect(validateItinerary(files, DIR, FIGURE, VIEWS).map((v) => [v.file, v.problem])).toEqual([[BAR, said('运行 npm run itinerary 重做')]]);
    expect(validateItinerary(files, DIR, FIGURE)).toEqual([]);
    // 反过来：样本旁边的那一份，不交镜头去比（比的是没有这两样的），通不过
    expect(validateItinerary({ ...files, [BAR]: read('itinerary.bar.json') }, DIR, FIGURE).map((v) => v.file)).toEqual([BAR]);
    expect(validateItinerary({ ...files, [BAR]: read('itinerary.bar.json') }, DIR, FIGURE, VIEWS)).toEqual([]);
  });
});
