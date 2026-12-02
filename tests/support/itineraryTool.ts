// 行迹的工具：手写的那一份（content/figures/<人物>/itinerary.json）怎么变成时间轴用的那一份（itinerary.bar.json）。
// 说明见 docs/data-spec.md“行迹”。
// 三个地方用它：做文件的工具（tests/tools/make-itinerary.test.ts，npm run itinerary）、内容校验（tests/content/itineraryRules.ts：
// 仓库里的那一份要和这里做出来的一字不差）、它们自己的测试。全是纯函数：不读磁盘，不依赖测试框架；只在 Node 里跑，src/ 里的程序不要用。
//
// 分三段：
//   一、日子      儒略历的一天是第几天；一个日子最早、最晚是哪一天；农历年的表。
//   二、位置      每一段的头尾放在时间轴的哪一天（只用来摆位置，从不显示成日子）。
//   三、做文件    时间轴用的那一份长什么样，写成文件是什么字。
// 上面三段是头一种纪日（年号纪年、儒略历）的。公历的行迹（dating 写 gregorian）另有一段，在文件的最后：
//   四、公历      公历的一天是第几天、星期几、复活节；一个日子占哪几天；年月的表；头尾和路上各处排在哪；它的那一份怎么做。
// 两种纪日各走各的：不写 dating 的行迹，这里对它做的每一步都和添上第四段以前一样。
// 最后还有一段，两种纪日都走到，可只有全程沙盘写了 roads.stopShows: "stop-years" 的才做事：
//   五、照镜头  哪几段那一站的那一节装不下他（wide），播放起来不满五秒的一截留不留在眼前的画面里（playIn）。
//               镜头和地面不在这里：谁来问、怎么摆，在 ./itineraryViews.ts；这里只管问（BarViews）、照时间轴自己的算法排一截一截。

import type {
  Itinerary,
  ItineraryBar,
  ItineraryBarStretch,
  ItineraryLook,
  ItineraryMoment,
  ItineraryStretch,
  ItineraryWaypoint,
} from '../../src/domain/itinerary';
import type { RouteScene } from '../../src/domain/scene';
import type { Figure } from '../../src/domain/types';
import type { PiecePlace } from '../../src/stage/types';
import { barScale } from '../../src/timebar/barScale';
import { PLAY_RUN_MIN_S, PLAY_UNITS_A_SECOND } from '../../src/timebar/barState';
import { whereInStretch } from '../../src/timebar/barWhere';
// 只取一个类型：要问的那一件事长什么样（BarViews）。镜头那一边的程序这里不引，这个文件还是不读磁盘的纯函数
import type { BarViews } from './itineraryViews';

// ================================================================ 一、日子

/** 儒略历（1582 年以前通行的历法）的某年某月某日是第几天（儒略日数）。 */
export function julianDay(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
}

/** julianDay 倒过来：第几天是儒略历的哪年哪月哪日，写成“1084-05-08”。 */
export function isoOfDay(n: number): string {
  const c = Math.floor(n) + 32082;
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = d - 4800 + Math.floor(m / 10);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** “1084-05-08”是第几天；写法不对、没有这一天（2 月 30 日）给 null。 */
export function dayOfIso(written: unknown): number | null {
  if (typeof written !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(written);
  if (!match) return null;
  const n = julianDay(Number(match[1]), Number(match[2]), Number(match[3]));
  return isoOfDay(n) === written ? n : null;
}

const twoDigits = (n: number): string => String(n).padStart(2, '0');

/** 一个日子最早是哪一天：精确到日的就是那一天；别的是 earliest。没有写、写得不对、历法上没有这一天给 null。 */
export function earliestOf(moment: ItineraryMoment): number | null {
  if (moment.precision !== 'day') return dayOfIso(moment.earliest);
  if (moment.month === undefined || moment.day === undefined) return null;
  return dayOfIso(`${String(moment.year).padStart(4, '0')}-${twoDigits(moment.month)}-${twoDigits(moment.day)}`);
}

/** 一个日子最晚是哪一天。 */
export function latestOf(moment: ItineraryMoment): number | null {
  if (moment.precision === 'day') return earliestOf(moment);
  return dayOfIso(moment.latest);
}

/** 一个农历年：从哪一天到哪一天（头尾都算）。出生的那一年没有写正月初一，first 是负无穷；最后一年的 last 是正无穷。 */
export interface LunarYear {
  year: number;
  name: string;
  age: number;
  first: number;
  last: number;
}

/** 照行迹自己的 years 表排出每个农历年的头尾。正月初一写得不对的那一年不在结果里（校验会说）。 */
export function lunarYears(itinerary: Pick<Itinerary, 'years'>): LunarYear[] {
  const rows = itinerary.years
    .map((row, i) => ({ row, first: row.newYear === null && i === 0 ? -Infinity : dayOfIso(row.newYear) }))
    .filter((item): item is { row: Itinerary['years'][number]; first: number } => item.first !== null);
  return rows.map(({ row, first }, i) => ({ year: row.year, name: row.name, age: row.age, first, last: i + 1 < rows.length ? rows[i + 1].first - 1 : Infinity }));
}

/** 第几天落在哪个农历年里。 */
export function lunarYearOf(years: readonly LunarYear[], day: number): LunarYear | null {
  const n = Math.floor(day);
  return years.find((year) => n >= year.first && n <= year.last) ?? null;
}

// ================================================================ 二、位置

/** 链上的各个日子：头一段的 start，后面是每一段的 end。 */
export function boundaries(itinerary: Pick<Itinerary, 'stretches'>): ItineraryMoment[] {
  const { stretches } = itinerary;
  return stretches.length === 0 ? [] : [stretches[0].start, ...stretches.map((stretch) => stretch.end)];
}

/** 第几个日子叫什么（给报错的话用）：“t31.end”；头一个是“<头一段>.start”。 */
export function boundaryName(itinerary: Pick<Itinerary, 'stretches'>, index: number): string {
  return index === 0 ? `${itinerary.stretches[0].id}.start` : `${itinerary.stretches[index - 1].id}.end`;
}

export interface BoundaryNumbers {
  /** 每个日子放在哪一天（可以带小数）；这个日子自己就不对的是 NaN。 */
  numbers: number[];
  /** 放不了的：第几个日子，哪里不对。 */
  problems: { index: number; problem: string }[];
}

/**
 * 每一段的头尾放在时间轴的哪一天。只用来摆位置，从不显示成日子：
 *   一、精确到日的，就是那一天；
 *   二、前后两个日子范围一模一样的（先动身、后到），照 sharesWindow 匀着排在范围里（两个的话，三分之一处、三分之二处）；
 *   三、范围里有一个正月初一的，放在那个正月初一上——这样时间轴第一行说的“某年、在某地”，一定是史料担保得了的；
 *   四、别的放在范围的正中间。
 * 范围只写了一头的、范围里有两个正月初一的、共用的范围里有正月初一的，都放不了。
 */
export function boundaryNumbers(itinerary: Pick<Itinerary, 'stretches' | 'years'>): BoundaryNumbers {
  const years = lunarYears(itinerary);
  const problems: BoundaryNumbers['problems'] = [];
  const numbers = boundaries(itinerary).map((moment, index) => {
    const lo = earliestOf(moment);
    const hi = latestOf(moment);
    if (lo === null || hi === null) {
      problems.push({ index, problem: '范围没有写全：最早、最晚哪一天两头都要写（精确到日的写 month、day）' });
      return NaN;
    }
    if (lo === hi) return lo;
    const newYears = years.filter((year) => year.first > lo && year.first <= hi);
    if (moment.sharesWindow) {
      if (newYears.length > 0) problems.push({ index, problem: `和前后的日子共用的范围里有一个正月初一（${newYears[0].name}）：排不出哪一年` });
      return lo + ((hi - lo) * moment.sharesWindow.order) / (moment.sharesWindow.of + 1);
    }
    if (newYears.length > 1) {
      problems.push({ index, problem: `范围（${isoOfDay(lo)} 到 ${isoOfDay(hi)}）里有两个正月初一：时间轴说不出这是哪一年的事，把范围收窄，或者拆成两段` });
      return (lo + hi) / 2;
    }
    return newYears.length === 1 ? newYears[0].first : (lo + hi) / 2;
  });
  return { numbers, problems };
}

// ================================================================ 三、做文件

/** 时间轴上这一段画成什么（见 src/domain/itinerary.ts 的 ItineraryLook）。 */
export function lookOf(stretch: ItineraryStretch): ItineraryLook {
  if (stretch.kind === 'stop') return 'stop';
  if (stretch.kind === 'road') return 'road';
  const type = stretch.tablePoint.type;
  return type === 'stop-point' || type === 'place' || type === 'way-vertex' ? 'quiet' : 'off';
}

/** 一段路上切开“一程一程”的各处：精确到日、又有位置的。月份、季节的不切（他照匀着走的步子经过那里）。 */
export function legPoints(stretch: ItineraryStretch): (ItineraryWaypoint & { at: [number, number]; date: ItineraryMoment })[] {
  if (stretch.kind !== 'road') return [];
  return (stretch.waypoints ?? []).filter((point): point is ItineraryWaypoint & { at: [number, number]; date: ItineraryMoment } => point.at !== undefined && point.date?.precision === 'day');
}

/**
 * 路上的一处，它的说不准（unsure）要不要带给读者：句子里说到了它（saysDates 里列着），或者小像照它走（它把路切成一程一程）。
 * 别的各处只是给写数据的人看的。
 */
export function doubtCarrier(stretch: ItineraryStretch, point: ItineraryWaypoint): boolean {
  return stretch.saysDates.some((entry) => entry.of === `wp:${point.name}`) || legPoints(stretch).some((leg) => leg === point);
}

/**
 * 时间轴用的那一份里，一段的“说不准的”：这一段自己的 unsure，后面接上那几处（doubtCarrier）的 unsure，一条一条用分号隔开。
 * 每一条都是手写的，原样抄；接上去的每一条前面带着那一处的名字和一个冒号（“江陵：查注引作十八日”），不然读的人不知道说的是哪一处的日子。
 * 前一条自己已经用句号收了尾的，后面不再添分号（不然读出来是“……。；某地：……”）。都没有写的是空的。
 */
export function unsureOf(stretch: ItineraryStretch): string {
  const fromPoints = (stretch.waypoints ?? []).filter((point) => doubtCarrier(stretch, point) && (point.unsure ?? '').trim() !== '').map((point) => `${point.name}：${point.unsure}`);
  return [stretch.unsure, ...fromPoints].filter((written) => written.trim() !== '').reduce((joined, written) => (joined === '' ? written : `${joined}${joined.endsWith('。') ? '' : '；'}${written}`), '');
}

/** 第一行括号里也许要写的一个公历月份，史料担保不担保得了。 */
export interface WesternMonth {
  /** 第几段（从 0 数）。 */
  stretch: number;
  /** 公历的年、月（儒略历）。 */
  year: number;
  month: number;
  /** 担保得了：这一段在这个月落在农历年尾巴里的那一截结束以前一定已经开始，到那一截开始的时候一定还没有结束。 */
  held: boolean;
}

/**
 * 时间轴第一行的括号：一个农历年的最后几十天落在公历的下一年里（腊月常常已经是下一年的一月），那些天括号里写的是那一天公历的年和月
 *（“景祐三年（1037年1月）”）。写了月份，“某年某月、在某地”也要是史料担保得了的。这里把每一段在时间轴上碰到的每一个这样的月份列出来，
 * 各做农历年的那两样比较：这一段最晚的开始不晚于这个月落在这个农历年里的那一截的最后一天，最早的结束不早于那一截的头一天。
 * 两样都成立的（held）括号里写年和月；有一样不成立的，时间轴在那些天照平常只写这个农历年的那个公元年（见 projectItinerary 的 plainMonths）。
 * “这一段在时间轴上碰到哪些天”照做出来的那一份算（头尾取到小数点后两位，同 projectItinerary 一样）。
 */
export function westernMonths(itinerary: Pick<Itinerary, 'stretches' | 'years'>): WesternMonth[] {
  const zero = dayZero(itinerary);
  const { numbers } = boundaryNumbers(itinerary);
  const years = lunarYears(itinerary);
  const out: WesternMonth[] = [];
  if (zero === null) return out;
  itinerary.stretches.forEach((stretch, i) => {
    const [a, b] = [twoPlaces(numbers[i] - zero), twoPlaces(numbers[i + 1] - zero)];
    const [latestStart, earliestEnd] = [latestOf(stretch.start), earliestOf(stretch.end)];
    if (Number.isNaN(a) || Number.isNaN(b) || latestStart === null || earliestEnd === null) return;
    // 圆钮停在这一段里的时候，那一天是哪几天（最后一段连最后一天也算：圆钮停得到那里）
    const firstDay = zero + Math.floor(a);
    const lastDay = zero + (i === itinerary.stretches.length - 1 ? Math.floor(b) : Math.ceil(b) - 1);
    for (const year of years) {
      // 这个农历年的尾巴：公历已经是下一年的那些天
      const tailFirst = Math.max(year.first, julianDay(year.year + 1, 1, 1));
      let day = Math.max(firstDay, tailFirst);
      const until = Math.min(lastDay, year.last);
      while (day <= until) {
        const [y, m] = isoOfDay(day).split('-').map(Number);
        const nextMonth = m === 12 ? julianDay(y + 1, 1, 1) : julianDay(y, m + 1, 1);
        const partFirst = Math.max(julianDay(y, m, 1), tailFirst);
        const partLast = Math.min(nextMonth - 1, year.last);
        out.push({ stretch: i, year: y, month: m, held: latestStart <= partLast && earliestEnd >= partFirst });
        day = nextMonth;
      }
    }
  });
  return out;
}

/** 第 0 天：链的头一天（他出生的那一天）。 */
export function dayZero(itinerary: Pick<Itinerary, 'stretches'>): number | null {
  return itinerary.stretches.length === 0 ? null : earliestOf(itinerary.stretches[0].start);
}

const twoPlaces = (n: number): number => Math.round(n * 100) / 100;

/**
 * 时间轴用的那一份。手写的那一份要先过了校验（规则 22 的前九句）才做得对；头尾放不了的，这里照 NaN 写出来的东西不能用。
 * 句子（label、says、unsure、first、last）原样抄，一个字不动；程序不拼句子——“说不准的”只是把这一段的和路上那几处的
 * 一条一条接起来（unsureOf）。人物的名字照 figure.json 的 name 抄（时间轴给读屏念的名字、首页第一行开头的名字用它）。
 * 第一行括号里担保不了的公历月份（westernMonths 里 held 是 false 的）一段一段记在 plainMonths 里：时间轴在那些天只写年份。
 * route 是这位人物的全程沙盘（可以不给）：它写了 roads.stopShows: "stop-years" 的时候，站在不是这一截年月那一站的地名点上的一段多写一个 name
 *（placeNameOf）；没有写的沙盘、没有给沙盘的，做出来的和以前一个字节不差。公历的行迹（dating 写 gregorian）照第四段的办法做。
 * views 是这座沙盘各节的镜头（可以不给；./itineraryViews.ts 照场景、地形文件和样式摆的）：沙盘写了 stop-years、又给了它的，
 * 照第五段再写 wide、playIn。别的沙盘给不给都一样。
 */
export function projectItinerary(itinerary: Itinerary, figure: Pick<Figure, 'name'>, route?: Pick<RouteScene, 'places' | 'roads'>, views?: BarViews): ItineraryBar {
  return withViews(projectByDating(itinerary, figure, route), route, views);
}

/** 照纪日做出时间轴用的那一份（还没有照镜头算的那两样）。 */
function projectByDating(itinerary: Itinerary, figure: Pick<Figure, 'name'>, route?: Pick<RouteScene, 'places' | 'roads'>): ItineraryBar {
  if (itinerary.dating === 'gregorian') return projectGregorian(itinerary, figure, route);
  const zero = dayZero(itinerary) ?? 0;
  const { numbers } = boundaryNumbers(itinerary);
  const unheld = westernMonths(itinerary).filter((pair) => !pair.held);
  const stretches = itinerary.stretches.map((stretch, i): ItineraryBarStretch => {
    const look = lookOf(stretch);
    const out: ItineraryBarStretch = { id: stretch.id, look, label: stretch.label, says: stretch.says, until: twoPlaces(numbers[i + 1] - zero) };
    const unsure = unsureOf(stretch);
    if (unsure !== '') out.unsure = unsure;
    const plain = unheld.filter((pair) => pair.stretch === i).map((pair): [number, number] => [pair.year, pair.month]);
    if (plain.length > 0) out.plainMonths = plain;
    if (stretch.stopYearsOf !== null) out.group = stretch.stopYearsOf;
    if (stretch.kind === 'stop') out.place = stretch.place;
    if (stretch.kind === 'elsewhere') {
      const point = stretch.tablePoint;
      if (point.type === 'stop-point' || point.type === 'place') {
        out.place = point.place;
        const name = placeNameOf(stretch, route);
        if (name !== undefined) out.name = name;
      }
      if (point.type === 'way-vertex') out.spot = point.modern ? [point.way, point.at, point.name, point.modern] : [point.way, point.at, point.name];
    }
    if (stretch.kind === 'road') {
      out.ways = stretch.parts.flatMap((part) => part.ways);
      out.dashed = stretch.parts.map((part) => part.class === 'schematic');
      const legs = legPoints(stretch);
      if (legs.length > 0) out.legs = legs.map((point) => [point.at, (earliestOf(point.date) ?? NaN) - zero]);
    }
    return out;
  });
  return {
    day0: isoOfDay(zero),
    name: figure.name,
    years: itinerary.years.map((row) => [row.year, row.name, row.newYear === null ? null : (dayOfIso(row.newYear) ?? NaN) - zero, row.age]),
    first: { label: itinerary.first.label, says: itinerary.first.says },
    last: { label: itinerary.last.label, says: itinerary.last.says },
    stretches,
  };
}

/** 时间轴用的那一份写成文件里的字：不缩进，一行，最后有一个换行。（工具做的，不手改；页面的程序把它整个带进时间轴的那一块。） */
export function barText(bar: ItineraryBar): string {
  return `${JSON.stringify(bar)}\n`;
}

/**
 * 站在一个地名点上的一段，做出来的那一份里要不要多写那个地名点的名字（name），写什么。
 * 只有全程沙盘写了 roads.stopShows: "stop-years" 的才写：那样的沙盘上一站讲的是它那几年走的路，停下来以后摆的是这一截年月那一站的画面，
 * 画面里不一定有这个地名点的题签；这个地名点不是这一截年月的那一站的（stop-point、place），名字就带上，没有题签的时候立在小像旁边。
 */
export function placeNameOf(stretch: ItineraryStretch, route?: Pick<RouteScene, 'places' | 'roads'>): string | undefined {
  if (!route || route.roads.stopShows !== 'stop-years' || stretch.kind !== 'elsewhere') return undefined;
  const point = stretch.tablePoint;
  if (point.type !== 'stop-point' && point.type !== 'place') return undefined;
  const place = route.places.find((item) => item.id === point.place);
  if (!place) return undefined;
  return stretch.stopYearsOf !== null && (place.stops ?? []).includes(stretch.stopYearsOf) ? undefined : place.name;
}

// ================================================================ 四、公历

/** 公历（格里历）的某年某月某日是第几天（儒略日数）。 */
export function gregorianDay(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
}

/** gregorianDay 倒过来：第几天是公历的哪年、哪月、哪日。 */
export function gregorianDate(n: number): [number, number, number] {
  const a = Math.floor(n) + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  return [100 * b + d - 4800 + Math.floor(m / 10), m + 3 - 12 * Math.floor(m / 10), e - Math.floor((153 * m + 2) / 5) + 1];
}

const isoText = (year: number, month: number, day: number): string => `${String(year).padStart(4, '0')}-${twoDigits(month)}-${twoDigits(day)}`;

/** 第几天写成“1801-05-04”（公历）。 */
export function gregorianIso(n: number): string {
  return isoText(...gregorianDate(n));
}

/** “1801-05-04”是第几天（公历）；写法不对、没有这一天（1800 年 2 月 29 日）给 null。 */
export function gregorianDayOfIso(written: unknown): number | null {
  if (typeof written !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(written);
  if (!match) return null;
  const n = gregorianDay(Number(match[1]), Number(match[2]), Number(match[3]));
  return gregorianIso(n) === written ? n : null;
}

/** 第几天是星期几：0 是星期一，6 是星期日。 */
export const weekdayOf = (n: number): number => ((Math.floor(n) % 7) + 7) % 7;

/** 公历某一年的复活节（星期日）是几月几日。 */
export function easterOf(year: number): [number, number] {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  return [Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1];
}

/** 公历的一个日子占哪几天：named 是它说的那一天（day、about、plan 才有），lo、hi 是范围的头一天、最后一天。没有写、写得不对的是 null。 */
export interface GregorianWindow {
  named: number | null;
  lo: number | null;
  hi: number | null;
}

/**
 * 公历的一个日子占哪几天。day：就是那一天。about：说的是那一天，范围是 earliest 到 latest。
 * plan：说的是他打算的那一天，最晚到 latest（没有写就是那一天）。别的：earliest 到 latest。
 */
export function gregorianWindow(moment: ItineraryMoment): GregorianWindow {
  if (moment.precision === 'day' || moment.precision === 'about' || moment.precision === 'plan') {
    const named = moment.month === undefined || moment.day === undefined ? null : gregorianDayOfIso(isoText(moment.year, moment.month, moment.day));
    if (moment.precision === 'day') return { named, lo: named, hi: named };
    if (moment.precision === 'about') return { named, lo: moment.earliest === undefined ? named : gregorianDayOfIso(moment.earliest), hi: moment.latest === undefined ? named : gregorianDayOfIso(moment.latest) };
    return { named, lo: named, hi: moment.latest === undefined ? named : gregorianDayOfIso(moment.latest) };
  }
  return { named: null, lo: gregorianDayOfIso(moment.earliest), hi: gregorianDayOfIso(moment.latest) };
}

/** 生在 born 那一天（第几天）的人，year 这一年的生日是第几天。2 月 29 日生的，平年算 3 月 1 日。 */
export function birthdayIn(born: number, year: number): number {
  const [, month, day] = gregorianDate(born);
  return gregorianDayOfIso(isoText(year, month, day)) ?? gregorianDay(year, 3, 1);
}

/** 一截年月：从一个 1 月 1 日或者一个生日起（头一截从出生那天起），到下一截起头的前一天。first 是它起头的那一天（第几天），age 是周岁。 */
export interface GregorianPeriod {
  year: number;
  first: number;
  age: number;
}

/**
 * 公历的行迹的年月的表：头一行从出生那一天起（0 岁），后面在每一个 1 月 1 日、每一个生日各起一行，一直到去世的那一天；
 * 周岁在每一个生日加一。2 月 29 日生的，平年的生日算 3 月 1 日。头尾两天还没有写对的时候是空的。
 */
export function gregorianPeriods(itinerary: Pick<Itinerary, 'stretches'>): GregorianPeriod[] {
  const { stretches } = itinerary;
  if (stretches.length === 0) return [];
  const born = gregorianWindow(stretches[0].start).named;
  const died = gregorianWindow(stretches[stretches.length - 1].end).named;
  if (born === null || died === null) return [];
  const [bornYear] = gregorianDate(born);
  const [diedYear] = gregorianDate(died);
  const birthday = (year: number): number => birthdayIn(born, year);
  const out: GregorianPeriod[] = [{ year: bornYear, first: born, age: 0 }];
  for (let year = bornYear; year <= diedYear; year++) {
    const starts = [...new Set([gregorianDay(year, 1, 1), birthday(year)])].sort((a, b) => a - b);
    for (const first of starts) if (first > born && first <= died) out.push({ year, first, age: year - bornYear - (first < birthday(year) ? 1 : 0) });
  }
  return out;
}

/** 要排到时间轴上的一个日子（公历的行迹）：链上的（头一段的 start、各段的 end），或者一段路上精确到日、又有位置的一处。 */
export interface GregorianInstant {
  /** 第几段（从 0 数）。 */
  stretch: number;
  /** 路上的第几处（这一段 waypoints 里的第几个）；链上的日子是 null。 */
  waypoint: number | null;
  /** 是不是头一段的 start。 */
  start: boolean;
  moment: ItineraryMoment;
  /** 收紧以后它占的一截：从 lo 起，到 hi 以前（都是第几天；一天是从零点到下一天的零点）。 */
  lo: number;
  hi: number;
  /** 放在哪（第几天，带小数）；放不了的是 NaN。 */
  at: number;
}

export interface GregorianPlacing {
  /** 第 0 天（头一段的 start 那一天）；还没有写对的是 NaN。 */
  zero: number;
  instants: GregorianInstant[];
  /** 链上的每个日子放在哪一天（头一段的 start，后面是每一段的 end）；放不了的是 NaN。 */
  numbers: number[];
  /** 放不了的：第几个要排的日子，哪里不对。 */
  problems: { instant: number; problem: string }[];
}

/** 排不下的三种话（规则 22 一 照这几句报，测试也照它们认）。 */
export const PLACING_SQUEEZED = '这一个日子排不到前后两个日子中间';
export const PLACING_TWO_PERIODS = '范围里有两个年月的起头（1 月 1 日或者生日）：时间轴说不出这是哪一年的事，把范围收窄，或者拆成两段';
export const PLACING_SHARED_PERIOD = '和前后的日子共用的一截里有一个年月的起头（1 月 1 日或者生日）：排不出哪一年';

/**
 * 公历的行迹：链上的日子和路上精确到日、又有位置的各处，各放在时间轴的哪一天。只用来摆位置，从不显示成日子：
 *   一、要排的：头一段的 start；然后每一段里，它路上精确到日又有位置的各处，再是它的 end；
 *   二、每个日子占的一截：day、about、plan 是它说的那一天（零点到下一天的零点），别的是范围的头一天零点到最后一天的下一天零点；
 *   三、收紧：从前往后，每一截的头不早于前一截的头；从后往前，每一截的尾不晚于后一截的尾。收紧以后头不早于尾的排不下；
 *   四、从前往后放：收紧以后一模一样的连着几个算一组，可用的是从“这一截的头、前一个放的地方”里晚的那一个到这一截的尾。
 *       一组只有一个、是链上的日子、可用的这一截里正好有一个年月的起头的，放在那个起头上（这样第一行说的“哪一年、几岁、在哪”担保得了）；
 *       有两个的排不下；别的把这一组匀着排在可用的这一截里；一组不止一个、里面又有年月的起头的排不下。
 * 一天里走完的一趟路，头在这一天的三分之一处、尾在三分之二处；路上的一处从不排到这一段开始以前。
 */
export function placeInstants(itinerary: Pick<Itinerary, 'stretches'>): GregorianPlacing {
  const instants: GregorianInstant[] = [];
  const problems: GregorianPlacing['problems'] = [];
  itinerary.stretches.forEach((stretch, i) => {
    const add = (moment: ItineraryMoment, waypoint: number | null, start: boolean): void => {
      const { named, lo, hi } = gregorianWindow(moment);
      const [a, b] = named !== null ? [named, named + 1] : lo !== null && hi !== null && moment.precision !== 'day' && moment.precision !== 'about' && moment.precision !== 'plan' ? [lo, hi + 1] : [NaN, NaN];
      instants.push({ stretch: i, waypoint, start, moment, lo: a, hi: b, at: NaN });
    };
    if (i === 0) add(stretch.start, null, true);
    if (stretch.kind === 'road') {
      (stretch.waypoints ?? []).forEach((point, j) => {
        if (point.at !== undefined && point.date?.precision === 'day') add(point.date, j, false);
      });
    }
    add(stretch.end, null, false);
  });
  const zero = instants.length > 0 && !Number.isNaN(instants[0].lo) && instants[0].moment.precision === 'day' ? instants[0].lo : NaN;

  // 自己就不对的（范围没有写全、头比尾晚）先拿出去，剩下的收紧
  const live = instants.filter((item, index) => {
    if (!Number.isNaN(item.lo) && !Number.isNaN(item.hi) && item.lo < item.hi) return true;
    problems.push({ instant: index, problem: '范围没有写全，或者最早的一天比最晚的一天还晚：最早、最晚哪一天两头都要写对（day、about、plan 写 month、day）' });
    return false;
  });
  for (let i = 1; i < live.length; i++) live[i].lo = Math.max(live[i].lo, live[i - 1].lo);
  for (let i = live.length - 2; i >= 0; i--) live[i].hi = Math.min(live[i].hi, live[i + 1].hi);
  const placed = live.filter((item) => {
    if (item.lo < item.hi) return true;
    problems.push({ instant: instants.indexOf(item), problem: PLACING_SQUEEZED });
    return false;
  });

  const starts = gregorianPeriods(itinerary).map((period) => period.first);
  let previous = -Infinity;
  for (let i = 0; i < placed.length; ) {
    let j = i;
    while (j + 1 < placed.length && placed[j + 1].lo === placed[i].lo && placed[j + 1].hi === placed[i].hi) j += 1;
    const many = j - i + 1;
    const from = Math.max(placed[i].lo, previous);
    const until = placed[i].hi;
    const inside = starts.filter((first) => first > from && first < until);
    if (many === 1 && placed[i].waypoint === null && inside.length === 1) placed[i].at = inside[0];
    else {
      if (many === 1 && placed[i].waypoint === null && inside.length > 1) problems.push({ instant: instants.indexOf(placed[i]), problem: PLACING_TWO_PERIODS });
      if (many > 1 && inside.length > 0) problems.push({ instant: instants.indexOf(placed[i]), problem: PLACING_SHARED_PERIOD });
      for (let k = 0; k < many; k++) placed[i + k].at = from + ((k + 1) * (until - from)) / (many + 1);
    }
    previous = placed[j].at;
    i = j + 1;
  }
  problems.sort((a, b) => a.instant - b.instant);
  return { zero, instants, numbers: instants.filter((item) => item.waypoint === null).map((item) => item.at), problems };
}

/** 要排的第几个日子叫什么（给报错的话用）：“t31.end”“t31 路上的某地”；头一个是“<头一段>.start”。 */
export function instantName(itinerary: Pick<Itinerary, 'stretches'>, instant: GregorianInstant): string {
  const stretch = itinerary.stretches[instant.stretch];
  if (instant.waypoint !== null) return `${stretch.id} 路上的“${stretch.waypoints?.[instant.waypoint]?.name ?? ''}”`;
  return `${stretch.id}.${instant.start ? 'start' : 'end'}`;
}

/**
 * 公历的行迹的时间轴用的那一份。句子原样抄；dating、sizes、legend 手写的那一份有才写；years 是年月的表（公元年、""、从第几天起、周岁）；
 * until 和 legs 里的“第几天”是 placeInstants 排出来的位置，取到小数点后两位；没有 plainMonths。
 */
function projectGregorian(itinerary: Itinerary, figure: Pick<Figure, 'name'>, route?: Pick<RouteScene, 'places' | 'roads'>): ItineraryBar {
  const placing = placeInstants(itinerary);
  const zero = Number.isNaN(placing.zero) ? 0 : placing.zero;
  const stretches = itinerary.stretches.map((stretch, i): ItineraryBarStretch => {
    const out: ItineraryBarStretch = { id: stretch.id, look: lookOf(stretch), label: stretch.label, says: stretch.says, until: twoPlaces(placing.numbers[i + 1] - zero) };
    const unsure = unsureOf(stretch);
    if (unsure !== '') out.unsure = unsure;
    if (stretch.stopYearsOf !== null) out.group = stretch.stopYearsOf;
    if (stretch.kind === 'stop') out.place = stretch.place;
    if (stretch.kind === 'elsewhere') {
      const point = stretch.tablePoint;
      if (point.type === 'stop-point' || point.type === 'place') {
        out.place = point.place;
        const name = placeNameOf(stretch, route);
        if (name !== undefined) out.name = name;
      }
      if (point.type === 'way-vertex') out.spot = point.modern ? [point.way, point.at, point.name, point.modern] : [point.way, point.at, point.name];
    }
    if (stretch.kind === 'road') {
      out.ways = stretch.parts.flatMap((part) => part.ways);
      out.dashed = stretch.parts.map((part) => part.class === 'schematic');
      const legs = placing.instants.filter((item) => item.stretch === i && item.waypoint !== null);
      if (legs.length > 0) out.legs = legs.map((item) => [(stretch.waypoints ?? [])[item.waypoint ?? 0].at ?? [NaN, NaN], twoPlaces(item.at - zero)]);
    }
    return out;
  });
  return {
    day0: gregorianIso(zero),
    name: figure.name,
    ...(itinerary.dating !== undefined ? { dating: itinerary.dating } : {}),
    ...(itinerary.sizes !== undefined ? { sizes: itinerary.sizes } : {}),
    ...(itinerary.legend !== undefined ? { legend: itinerary.legend } : {}),
    years: gregorianPeriods(itinerary).map((period) => [period.year, '', period.first - zero, period.age]),
    first: { label: itinerary.first.label, says: itinerary.first.says },
    last: { label: itinerary.last.label, says: itinerary.last.says },
    stretches,
  };
}

// ================================================================ 五、照镜头

/** 一段路沿着走的先后取多少处来问：每六十四分之一取一处，连两头一共六十五处。 */
export const VIEW_ROAD_STEPS = 64;

/**
 * 做出来的那一份里，第 index 段的小像都站过哪里：站着的一段是他的那一处；路上的一段是沿着走的六十五处
 *（照日子匀着取，同页面那一边摆他用的是一个函数：src/timebar/barWhere.ts 的 whereInStretch）；沙盘上没有他的一段一处也没有。
 */
export function stretchPlaces(bar: Pick<ItineraryBar, 'stretches'>, index: number): PiecePlace[] {
  const stretch = bar.stretches[index];
  const from = index > 0 ? bar.stretches[index - 1].until : 0;
  const days = stretch.ways ? Array.from({ length: VIEW_ROAD_STEPS + 1 }, (_, k) => from + ((stretch.until - from) * k) / VIEW_ROAD_STEPS) : [from];
  return days.map((day) => whereInStretch(stretch, from, day)).filter((where): where is PiecePlace => where !== null);
}

/**
 * 照镜头算的两样（做出来的那一份里的 wide、playIn），一段一个：
 *   wide    这一段落在一站讲的年月里，而那一站的那一节装不下他（他站过的各处里有一处装不下）：时间轴停在这一段的时候看全程。
 *   playIn  写在播放起来不满 PLAY_RUN_MIN_S 秒的一截的头一段上。从头播起，照时间轴换镜头的规矩一截一截走（src/timebar/barState.ts）：
 *           播得满的一截换到它那一站的那一节；不满的一截，眼前摆着的要是某一站的那一节、这一截的每一段它又都装得下，写那一站的 id（不换），
 *           不然写 "whole"（换到全程）；走出各站的年月，眼前是全程。一截多少个单位、每秒走几个，用的是时间轴自己的算法。
 */
export function viewFields(bar: ItineraryBar, views: BarViews): { wide: boolean[]; playIn: (string | undefined)[] } {
  const list = bar.stretches;
  const held = new Map<string, boolean>();
  const holds = (index: number, stop: string): boolean => {
    const key = `${index}|${stop}`;
    let answer = held.get(key);
    if (answer === undefined) {
      answer = stretchPlaces(bar, index).every((where) => views.holds(stop, where));
      held.set(key, answer);
    }
    return answer;
  };
  const wide = list.map((stretch, i) => stretch.group !== undefined && !holds(i, stretch.group));
  const playIn: (string | undefined)[] = list.map(() => undefined);
  const { blocks } = barScale(bar);
  const pace = bar.sizes?.pace ?? PLAY_UNITS_A_SECOND;
  /** 播到这里的时候眼前摆着的是哪一站的那一节；全程是 undefined。 */
  let shown: string | undefined;
  for (let i = 0; i < list.length; ) {
    const stop = list[i].group;
    let j = i + 1;
    while (j < list.length && list[j].group === stop) j++;
    if (stop === undefined) shown = undefined;
    else if ((blocks[j - 1].u1 - blocks[i].u0) / pace >= PLAY_RUN_MIN_S) shown = stop;
    else {
      const stay = shown;
      const keep = stay !== undefined && Array.from({ length: j - i }, (_, k) => i + k).every((index) => holds(index, stay));
      playIn[i] = keep ? stay : 'whole';
      if (!keep) shown = undefined;
    }
    i = j;
  }
  return { wide, playIn };
}

/** 全程沙盘写了 roads.stopShows: "stop-years"、又给了它各节的镜头的：把照镜头算的两样写进做出来的那一份（写在每一段的最后）。别的原样交回。 */
function withViews(bar: ItineraryBar, route: Pick<RouteScene, 'roads'> | undefined, views: BarViews | undefined): ItineraryBar {
  if (!views || route?.roads.stopShows !== 'stop-years') return bar;
  const { wide, playIn } = viewFields(bar, views);
  bar.stretches.forEach((stretch, i) => {
    if (wide[i]) stretch.wide = true;
    const keep = playIn[i];
    if (keep !== undefined) stretch.playIn = keep;
  });
  return bar;
}
