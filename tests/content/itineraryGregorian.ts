// 公历纪日的行迹（itinerary.json 里写了 dating: "gregorian" 的）：格式，和规则 22 里换成公历查法的几句。
// docs/data-spec.md“行迹·第二种纪日”和校验规则 22 末尾“公历纪日的行迹”一段。itineraryRules.ts 的十个函数照 dating 分到这里：
//   格式（checkGregorianShape）          一 链里排位置的那一半（gregorianPlacingProblems）
//   三 精度（gregorianPrecision）        四 出处添的（gregorianSources）        五 路添的那张网（gregorianJourneyNet）
//   六 第一行说的是真话（gregorianHonesty）  八 两行字里的日子（gregorianSaid、gregorianStray）  九 年月的表（gregorianYears）
// 不写 dating 的行迹不走这里的任何一行。全是纯函数：不读磁盘，不依赖测试框架。
// 原话是德文、法文的日记和书信：认月份、星期几、节日、钟点的几张单子是照这两种文字的旧写法列的（“May”“Merz”“7br”“Sonnabends”“Aoust”）。
// 认数的几张（年、月、日，“昨天”“几天以来”这样算日子的词）单子上没有的写法认不出来，只会多报——多报了的，往单子里添。
// 它们还是漏得过去的：一个数是不是日子只看它前后的几个字；月份的名字单独用作别的意思的会当成月份；写在 head、also 里的日子算有着落，
// 哪怕 text 自己说的是另一天；一句话开头的“Morgen”说的是早晨的会当成“明天”。
// 星期几、节日的两张是网：单子上没有的写法查不到，那一处就没有对过星期几、节日。

import type { Itinerary, ItineraryCopy, ItineraryMoment, ItineraryStretch } from '../../src/domain/itinerary';
import type { RouteScene } from '../../src/domain/scene';
import { BAR_NOTE_TEXT } from '../../src/timebar/barNoteText';
import { birthdayIn, easterOf, gregorianDate, gregorianDay, gregorianDayOfIso, gregorianIso, gregorianPeriods, gregorianWindow, instantName, placeInstants, weekdayOf } from '../support/itineraryTool';
import type { GregorianInstant } from '../support/itineraryTool';
import { anything, bool, checkShape, list, lngLat, number, numberIn, oneOf, optional, strict, tagged, text, violation } from './shape';
import type { Shape, Violation } from './shape';

const RULE = 22;
const bad = (file: string, field: string, problem: string): Violation => violation(RULE, file, field, problem);
const at = (i: number): string => `stretches[${i}]`;

/** 公历的行迹：第一行的“在哪”哪里都是最多几个字；第二行最多几个字宽；一个半宽的字（数字、拉丁字母）算多宽。 */
export const GREGORIAN_LABEL_MAX = 12;
export const GREGORIAN_SAYS_MAX = 32;
export const HALF_WIDTH = 0.55;
/** 最前一个位置的那一句最多多宽（两种纪日一样：只放图片的设备上它后面还要接半句）。 */
export const FIRST_SAYS_MAX = 22;
/** 沙盘上没有他的一段，句子的开头。 */
export const GREGORIAN_ABSENT = '沙盘上没有他：';
/** “之间”的范围，头尾最多差几天；“住了几个星期”和范围容得下的天数最多差几天；星期几单独定一个日子的，定它的那一行最远几天。 */
export const BETWEEN_MAX_DAYS = 4;
export const WEEKS_SLACK_DAYS = 6;
export const WEEKDAY_REACH_DAYS = 6;
/** 一条出处比一个日子晚写多少年以上，这个日子就要写 unsure（年谱、编者定的日子、他后来写的书）。 */
export const LATER_YEARS = 2;
/** 说的是哪一天的几种精度：这几种的日子要是算出来的，原话里要有算它的那个词。 */
const NAMES_A_DAY: readonly string[] = ['day', 'plan', 'about', 'either'];

/** 一句话有多宽：汉字、全角的标点算一个字宽，数字、拉丁字母这些半宽的算 0.55。 */
export const widthOf = (written: string): number => [...written].reduce((sum, sign) => sum + ((sign.codePointAt(0) ?? 0) < 0x2e80 ? HALF_WIDTH : 1), 0);

// ---------------------------------------------------------------- 格式

const whole = numberIn({ whole: true });
const CLASSES = ['text', 'schematic'];
const SOURCE_BASES = ['own-words', 'record', 'later'];
export const GREGORIAN_PRECISIONS = ['day', 'month', 'season', 'year', 'before', 'after', 'not-found', 'about', 'plan', 'between', 'either'] as const;
export const ATTESTS = ['leaves', 'arrives', 'there', 'plans'] as const;
export const LEGEND_KEYS = ['figure', 'scale', 'narrow', 'even', 'names', 'moves', 'ages', 'camera', 'discs'] as const;
/** “图例”里讲路上是匀着走的那一句：页面印的总是固定的这一句，legend 里写了 even 的要同它一字不差。 */
export const LEGEND_EVEN: string = BAR_NOTE_TEXT.even;

/** 同一个日子还靠着的别的记载。copy 是一份或者两份，另查。 */
const ALSO = strict({ text, head: optional(text), copy: anything, sourceId: text });
/** 公历的一个日子：字段先后不拘；不认 sharesWindow。copy 是一份或者两份，另查。 */
const MOMENT = strict({
  text,
  head: optional(text),
  copy: anything,
  copyReads: optional(list(strict({ copy: text, print: text }))),
  notShown: optional(text),
  sourceId: text,
  also: optional(list(ALSO)),
  zh: text,
  year: whole,
  precision: oneOf(GREGORIAN_PRECISIONS),
  month: optional(numberIn({ min: 1, max: 12, whole: true })),
  day: optional(numberIn({ min: 1, max: 31, whole: true })),
  earliest: optional(text),
  latest: optional(text),
  earliestIs: optional(text),
  latestIs: optional(text),
  attests: oneOf(ATTESTS),
  concluded: optional(list(strict({ says: text, from: text }))),
});
const WAYPOINT = strict({ name: text, at: optional(lngLat), date: optional(MOMENT), sourceIds: list(text), note: text, unsure: optional(text) });
const PART = strict({ name: text, ways: list(text), class: oneOf(CLASSES), partial: optional(bool) });
const TABLE_POINT = tagged('type', {
  'stop-point': strict({ type: text, place: text }),
  place: strict({ type: text, place: text }),
  'way-vertex': strict({ type: text, way: text, at: lngLat, name: text, modern: optional(text), note: optional(text) }),
  'edge-strip': strict({ type: text, strip: text, at: lngLat }),
  'on-ways': strict({ type: text, ways: list(text), note: text }),
  none: strict({ type: text }),
});
const STRETCH_BASE = {
  id: text,
  kind: text,
  stopYearsOf: anything,
  start: MOMENT,
  end: MOMENT,
  sourceIds: list(text),
  class: oneOf(CLASSES),
  unsure: text,
  note: optional(text),
  longRoad: optional(text),
  label: text,
  says: text,
  saysDates: list(strict({ of: text, text })),
};
/** 住下来的一段（stop）不认 waypoints；“别的”一段写不写得看它是不是在路上，另查。 */
const STRETCH = tagged('kind', {
  stop: strict({ ...STRETCH_BASE, stop: text, place: text }),
  road: strict({ ...STRETCH_BASE, waypoints: optional(list(WAYPOINT)), journey: text, from: text, to: text, parts: list(PART) }),
  elsewhere: strict({ ...STRETCH_BASE, waypoints: optional(list(WAYPOINT)), where: text, moving: bool, tablePoint: TABLE_POINT }),
});
const WORDS = strict({ label: text, says: text, saysDates: list(strict({ of: text, text })) });

/** 公历的行迹的样子。不认识的字段通不过；about 里面写什么不管。 */
const ITINERARY: Shape = strict({
  about: anything,
  dating: oneOf(['gregorian']),
  sizes: optional(strict({ units: list(number), runMin: number, pace: number, steps: bool, band: bool })),
  legend: optional(strict(Object.fromEntries(LEGEND_KEYS.map((key) => [key, optional(text)])))),
  sources: list(strict({ id: text, basis: oneOf(SOURCE_BASES), cite: text, read: text, written: text, lang: text })),
  copies: list(strict({ id: text, sourceId: text, page: text, year: optional(whole), month: optional(numberIn({ min: 1, max: 12, whole: true })) })),
  years: list(anything),
  stretches: list(STRETCH),
  first: WORDS,
  last: WORDS,
});

/** copy 写得对不对：一份抄本的 id，或者正好两份（一句话要两份拼起来才全）。 */
const copyProblem = (value: unknown): string | null => {
  const one = (item: unknown): boolean => typeof item === 'string' && item.trim() !== '';
  if (one(value) || (Array.isArray(value) && value.length === 2 && value.every(one))) return null;
  return '应该是一份抄本的 id（写在双引号里），一句话要两份拼起来才全的写两个：["甲", "乙"]';
};
/** 一份或者两份抄本的 id。 */
export const copyIds = (copy: ItineraryMoment['copy']): string[] => (copy === undefined ? [] : Array.isArray(copy) ? [...copy] : [copy]);

/** sizes：最窄的一段照写的速度播放，走完至少要这么多秒。 */
export const SIZES_BLOCK_MIN_S = 0.1;

/** 公历的行迹的格式：字段齐全、类型对、没有不认识的字段；另查几处样子表里写不出来的。 */
export function checkGregorianShape(data: unknown, file: string): Violation[] {
  const out = checkShape(data, ITINERARY, file);
  if (out.length > 0) return out;
  const zero = (field: string, problem: string): void => void out.push(violation(0, file, field, problem));
  const itinerary = data as Itinerary;
  if (itinerary.sizes) {
    const { units, runMin, pace } = itinerary.sizes;
    if (units.length !== 5 || units.some((value) => !(value > 0))) zero('sizes.units', '应该是五个大于 0 的数：路上的一段多宽；住在一站的一段最窄多宽、每“年数的平方根”多宽；别的一段最窄多宽、每“年数的平方根”多宽');
    if (!(runMin >= 0)) zero('sizes.runMin', '应该是一个不小于 0 的数（一截连着的年月最窄多宽）');
    if (!(pace > 0)) zero('sizes.pace', '应该是一个大于 0 的数（播放时每秒走几个单位）');
    // 播放的时候一帧最多走最窄的一段那么远（src/timebar/barState.ts 的 gapMaxMs）：最窄的一段走完要的时间比一帧还短的话，圆钮几乎走不动，
    // 短到不足一毫秒就停在原地了。三个“最窄”里最小的那个除以速度，不到 SIZES_BLOCK_MIN_S 秒的不许
    const narrowest = Math.min(units[0], units[1], units[3]);
    if (out.length === 0 && narrowest / pace < SIZES_BLOCK_MIN_S) zero('sizes.pace', `最窄的一段（${narrowest} 个单位）照每秒 ${pace} 个单位播放，走完不到 ${SIZES_BLOCK_MIN_S} 秒：播放时一帧最多走最窄的一段那么远，这么短圆钮走不动。把 sizes.units 里的三个“最窄”放宽，或者把 sizes.pace 改小`);
  }
  for (const [key, written] of Object.entries(itinerary.legend ?? {})) if ((written ?? '').trim() === '') zero(`legend.${key}`, '写了就不能是空的');
  // even：页面印的总是固定的那一句（src/timebar/barNoteText.ts），文件里写了它就要同那一句一字不差——写得不一样，读文件的人会以为印的是文件里的
  const even = itinerary.legend?.even;
  if (even !== undefined && even.trim() !== '' && even !== LEGEND_EVEN) zero('legend.even', `写了就要同固定的那一句一字不差（页面印的总是固定的这一句）：“${LEGEND_EVEN}”；别的话写在 legend 的别的几句里，或者不写 even`);
  const moment = (value: ItineraryMoment, field: string): void => {
    const problem = copyProblem(value.copy);
    if (problem) zero(`${field}.copy`, problem);
    value.also?.forEach((also, k) => {
      const more = copyProblem(also.copy);
      if (more) zero(`${field}.also[${k}].copy`, more);
    });
  };
  itinerary.stretches.forEach((stretch, i) => {
    const group: unknown = stretch.stopYearsOf;
    if (group !== null && typeof group !== 'string') zero(`${at(i)}.stopYearsOf`, '应该是一站的 id（写在双引号里），不在哪一站讲的年月里写 null');
    moment(stretch.start, `${at(i)}.start`);
    moment(stretch.end, `${at(i)}.end`);
    if (stretch.kind === 'elsewhere' && !stretch.moving && stretch.waypoints !== undefined) zero(`${at(i)}.waypoints`, '不认识这个字段：公历的行迹里，住下来的一段不写 waypoints（路上的各处只写在路上的一段里）');
    stretch.waypoints?.forEach((point, j) => point.date && moment(point.date, `${at(i)}.waypoints[${j}].date`));
  });
  return out;
}

// ---------------------------------------------------------------- 行迹里所有的日子

/** 行迹里的一个日子：在文件的哪里，是哪一个，在哪一段；路上一处的另有它是第几处；链上的另有它是第几个（0 是头一段的 start）。 */
export interface FoundMoment {
  field: string;
  moment: ItineraryMoment;
  stretch: number;
  waypoint: number | null;
  boundary: number | null;
}

/** 行迹里所有的日子：链上的在前（头一段的 start，各段的 end），路上各处的在后。 */
export function gregorianMoments(itinerary: Pick<Itinerary, 'stretches'>): FoundMoment[] {
  const out: FoundMoment[] = [];
  itinerary.stretches.forEach((stretch, i) => {
    if (i === 0) out.push({ field: `${at(i)}.start`, moment: stretch.start, stretch: i, waypoint: null, boundary: 0 });
    out.push({ field: `${at(i)}.end`, moment: stretch.end, stretch: i, waypoint: null, boundary: i + 1 });
  });
  itinerary.stretches.forEach((stretch, i) => stretch.waypoints?.forEach((point, j) => point.date && out.push({ field: `${at(i)}.waypoints[${j}].date`, moment: point.date, stretch: i, waypoint: j, boundary: null })));
  return out;
}

// ---------------------------------------------------------------- 中文的日子（zh）

/** 钟点的数：一点到十二点。 */
const HAN_HOUR = '(?:十[一二]?|[一二三四五六七八九])';
export const PARTS_OF_DAY = ['夜里', '早上', '上午', '中午', '下午', '傍晚', '晚上'] as const;
/** 一天里的时候和钟点：“晚上十点”“十点半”“七点三刻”“三点到四点之间”“四点以后”“十点半左右”。 */
const TIME = `(?:${PARTS_OF_DAY.join('|')})?(?:${HAN_HOUR}点(?:半|[一三]刻)?(?:到${HAN_HOUR}点(?:半|[一三]刻)?之间)?(?:左右|以后|以前)?)?`;
const TIME_ONLY = new RegExp(`^${TIME}$`, 'u');
export const MONTH_PARTS = ['初', '底', '上旬', '中旬', '下旬', '上半月', '下半月'] as const;
export const SEASONS = ['春天', '夏天', '秋天', '冬天'] as const;
/** 中文的日子里不许删的词。 */
export const GREGORIAN_KEPT_WORDS = ['以前', '以后', '之间', '或', '前后', '已在', '打算', '左右', '当天'] as const;

const lastDayOf = (year: number, month: number): number => gregorianDate(gregorianDay(month === 12 ? year + 1 : year, month === 12 ? 1 : month + 1, 1) - 1)[2];
const dayText = (n: number): string => {
  const [year, month, day] = gregorianDate(n);
  return `${year}年${month}月${day}日`;
};
/** “6日到8日之间”“30日到9月2日之间”这样的后一头：同月的只写日，跨月的写月日，跨年的写全。 */
const secondDay = (first: number, second: number): string => {
  const [y1, m1] = gregorianDate(first);
  const [y2, m2, d2] = gregorianDate(second);
  return y1 !== y2 ? `${y2}年${m2}月${d2}日` : m1 !== m2 ? `${m2}月${d2}日` : `${d2}日`;
};

/** zh 末尾带着的一天里的时候、钟点（没有带是空的）；zh 不是 day、plan 的那种写法给 null。 */
export function timeOfZh(moment: ItineraryMoment): string | null {
  const { named } = gregorianWindow(moment);
  if (named === null || moment.zh === undefined) return null;
  const head = moment.precision === 'day' ? dayText(named) : moment.precision === 'plan' ? `打算${dayText(named)}` : null;
  if (head === null || !moment.zh.startsWith(head)) return null;
  const rest = moment.zh.slice(head.length);
  return TIME_ONLY.test(rest) ? rest : null;
}

/**
 * 一个日子的字段齐不齐、zh 是不是照它的精度和范围写出来的那一个写法（docs/data-spec.md“行迹·第二种纪日”的那张表）。
 * 不合的各写一句；都合是空的。
 */
export function formProblems(moment: ItineraryMoment): string[] {
  const out: string[] = [];
  const zh = moment.zh ?? '';
  const { precision } = moment;
  const named = precision === 'day' || precision === 'about' || precision === 'plan';
  const [lo, hi] = [gregorianDayOfIso(moment.earliest), gregorianDayOfIso(moment.latest)];
  for (const key of ['earliest', 'latest'] as const) if (moment[key] !== undefined && gregorianDayOfIso(moment[key]) === null) out.push(`${key} 写的“${moment[key]}”不是一个日子（写成“1801-05-04”这样，公历）`);
  const need = (keys: readonly ('month' | 'day' | 'earliest' | 'latest' | 'earliestIs' | 'latestIs')[]): void => {
    for (const key of keys) if (moment[key] === undefined || moment[key] === '') out.push(`精度是 ${precision}，要写 ${key}`);
  };
  const none = (keys: readonly ('month' | 'day' | 'earliest' | 'latest' | 'earliestIs' | 'latestIs')[], why: string): void => {
    for (const key of keys) if (moment[key] !== undefined) out.push(`精度是 ${precision}，不写 ${key}：${why}`);
  };
  const want = (form: string): void => {
    if (zh !== form) out.push(`zh 写的是“${zh}”，照它的精度和范围该是“${form}”`);
  };
  if (named) {
    need(['month', 'day']);
    const day = gregorianWindow(moment).named;
    if (moment.month !== undefined && moment.day !== undefined && day === null) out.push(`写的 ${moment.year} 年 ${moment.month} 月 ${moment.day} 日，公历上没有这一天`);
    if (day === null) return out;
    if (precision === 'day') {
      none(['earliest', 'latest', 'earliestIs', 'latestIs'], '精确到日的不写范围');
      if (timeOfZh(moment) === null) out.push(`zh 写的是“${zh}”，精确到日的该是“${dayText(day)}”，后面只可以带一天里的时候和钟点（“晚上十点”“十点半左右”）`);
    } else if (precision === 'about') {
      need(['earliest', 'latest', 'earliestIs', 'latestIs']);
      want(`${dayText(day)}前后`);
      if (lo !== null && hi !== null && !(lo <= hi && lo >= day - 1 && hi <= day + 1 && lo <= day && hi >= day)) out.push(`“前后”的范围（${moment.earliest} 到 ${moment.latest}）要在这一天的前一天到后一天之间，包着这一天`);
      else if (lo !== null && lo === hi) out.push('“前后”的范围只有一天：知道是哪一天，精度就写 day');
    } else {
      need(['latest', 'latestIs']);
      none(['earliest', 'earliestIs'], '打算的日子只写最晚到哪一天（latest）');
      if (timeOfZh(moment) === null) out.push(`zh 写的是“${zh}”，打算的日子该是“打算${dayText(day)}”，后面只可以带一天里的时候和钟点`);
      if (hi !== null && hi < day) out.push(`latest（${moment.latest}）比他打算的那一天还早`);
      if (moment.attests !== 'plans') out.push(`精度是 plan，attests 要是 plans（现在是 ${moment.attests}）：打算的日子只能出自一句说打算的话`);
    }
    return out;
  }
  none(['month', 'day'], '没有查到是哪一天，不编日子，只写范围（earliest、latest）');
  need(['earliest', 'latest', 'earliestIs', 'latestIs']);
  if (lo === null || hi === null) return out;
  if (lo > hi) {
    out.push(`最早的一天（${moment.earliest}）比最晚的一天（${moment.latest}）还晚`);
    return out;
  }
  if (lo === hi) out.push('范围只有一天：知道是哪一天，精度就写 day');
  const within = (a: number, b: number, what: string): void => {
    if (lo < a || hi > b) out.push(`范围（${moment.earliest} 到 ${moment.latest}）不在“${what}”里面（${gregorianIso(a)} 到 ${gregorianIso(b)}）`);
  };
  switch (precision) {
    case 'before':
      want(`${dayText(hi)}已在`);
      break;
    case 'after':
      want(`${dayText(lo)}以后`);
      break;
    case 'between':
      want(`${dayText(lo)}到${secondDay(lo, hi)}之间`);
      if (hi - lo > BETWEEN_MAX_DAYS) out.push(`“之间”的范围头尾差 ${hi - lo} 天，不能超过 ${BETWEEN_MAX_DAYS} 天：再宽的写成月份、上旬、下半月这样`);
      break;
    case 'either':
      want(`${dayText(lo)}或${secondDay(lo, hi)}`);
      if (hi - lo !== 1) out.push('“或”只用在挨着的两天上');
      break;
    case 'month': {
      const match = new RegExp(`^(\\d{4})年(\\d{1,2})月(${MONTH_PARTS.join('|')})?$`, 'u').exec(zh);
      if (!match) out.push(`zh 写的是“${zh}”，精度是 month 的该是“1802年7月”，后面可以带“${MONTH_PARTS.join('、')}”里的一个`);
      else {
        const [year, month] = [Number(match[1]), Number(match[2])];
        const last = lastDayOf(year, month);
        const ranges: Record<string, [number, number]> = { 初: [1, 5], 底: [last - 4, last], 上旬: [1, 10], 中旬: [11, 20], 下旬: [21, last], 上半月: [1, 15], 下半月: [16, last] };
        const [a, b] = match[3] ? ranges[match[3]] : [1, last];
        if (month < 1 || month > 12) out.push(`zh 写的“${zh}”里没有这个月份`);
        else within(gregorianDay(year, month, a), gregorianDay(year, month, b), zh);
      }
      break;
    }
    case 'season': {
      const match = new RegExp(`^(\\d{4})年(${SEASONS.join('|')})$`, 'u').exec(zh);
      if (!match) out.push(`zh 写的是“${zh}”，精度是 season 的该是“1802年夏天”这样`);
      else {
        const year = Number(match[1]);
        const [a, b] = { 春天: [gregorianDay(year, 3, 1), gregorianDay(year, 6, 1) - 1], 夏天: [gregorianDay(year, 6, 1), gregorianDay(year, 9, 1) - 1], 秋天: [gregorianDay(year, 9, 1), gregorianDay(year, 12, 1) - 1], 冬天: [gregorianDay(year, 12, 1), gregorianDay(year + 1, 3, 1) - 1] }[match[2]] ?? [NaN, NaN];
        within(a, b, zh);
      }
      break;
    }
    case 'year':
      want(`${moment.year}年`);
      within(gregorianDay(moment.year, 1, 1), gregorianDay(moment.year, 12, 31), zh);
      break;
    default:
      if (!zh.startsWith(`${moment.year}年`) || !zh.includes('没有查到')) out.push(`精度是“没有查到”的，zh 写那一年，后面明说“没有查到”（现在是“${zh}”）`);
  }
  const year = /^(?:打算)?(\d{4})年/u.exec(zh)?.[1];
  if (year !== undefined && Number(year) !== moment.year) out.push(`year 写的是 ${moment.year}，zh 开头的是 ${year} 年`);
  return out;
}

// ---------------------------------------------------------------- 原话里的年、月、日，星期几，节日，钟点

/** 旧印本里的长 s、叠在元音上的小 e，换成今天的写法再认字（只为认字，原话本身不动）。 */
const plain = (written: string): string =>
  written
    .replace(/ſ/gu, 's')
    .replace(/([aouAOU])ͤ/gu, (_, vowel: string) => ({ a: 'ä', o: 'ö', u: 'ü', A: 'Ä', O: 'Ö', U: 'Ü' })[vowel] ?? vowel);

const MONTH_WORD = '(?:Jan|Jän|Febr?|Mär|Mar|Merz|Apr|Mai|May|Jun|Jul|Aug|Sept?|Oct|Okt|Nov|De[cz]|Dcbr|Xbr|7br|8br|9br|Janvier|Février|Mars|Avril|Juin|Juillet|Août|Aoust|Aout|Septembre|Octobre|Novembre|Décembre)';
const MONTH_NAMES: readonly (readonly string[])[] = [
  [],
  ['Jan', 'Jän', 'Janvier'],
  ['Feb', 'Février', 'Hornung'],
  ['Mär', 'Mar', 'Merz', 'Mart'],
  ['Apr', 'Avril'],
  ['Mai', 'May'],
  ['Jun', 'Juin'],
  ['Jul', 'Juillet'],
  ['Aug', 'Août', 'Aoust', 'Aout'],
  ['Sep', '7br', 'Septembre'],
  ['Oct', 'Okt', '8br'],
  ['Nov', '9br'],
  ['Dec', 'Dez', 'Dcbr', 'Xbr', 'Décembre'],
];

/**
 * 一段原话里有没有这一年：四位数，或者月份后面、一行末尾的两位数（“Aug. 01.”“d. 5. April 02”）。
 * 一行末尾的两位数前面是“den、d.、am”的是日子（“den 25.”），不是年份。
 */
export function hasYear(written: string, year: number): boolean {
  const t = plain(written);
  if (t.includes(String(year))) return true;
  const short = String(year).slice(2);
  return new RegExp(`${MONTH_WORD}[a-zäé']*\\.?,?\\s*${short}(?!\\d)`, 'u').test(t) || new RegExp(`(^|[^\\d])(?<!(?:den|Den|d\\.|D\\.|am|Am|der|le|ce)\\s*)${short}\\.?$`, 'u').test(t.trim());
}

/** 各个月份写全了的名字（德文、拉丁文的变格、法文，连旧写法）；写到一半的缩写（“Sept.”“Novemb.”“Jän.”）是它们从头起的一截，至少三个字母。 */
const MONTH_FULL: readonly (readonly string[])[] = [
  [],
  ['Januar', 'Januarius', 'Januarii', 'Jänner', 'Jäner', 'Jenner', 'Janvier'],
  ['Februar', 'Februarius', 'Februarii', 'Février', 'Hornung'],
  ['März', 'Märzes', 'Martius', 'Martii', 'Merz', 'Merzes', 'Mars'],
  ['April', 'Aprill', 'Aprilis', 'Aprils', 'Avril'],
  ['Mai', 'May', 'Maji', 'Majus', 'Maii', 'Mais', 'Mays', 'Mayes'],
  ['Juni', 'Junius', 'Junii', 'Juny', 'Juin'],
  ['Juli', 'Julius', 'Julii', 'July', 'Juillet'],
  ['August', 'Augustus', 'Augusti', 'Augusts', 'Augst', 'Août', 'Aoust', 'Aout'],
  ['September', 'Septembris', 'Septembre', 'Septbr', 'Sptbr', '7br', '7ber'],
  ['October', 'Oktober', 'Octobris', 'Octobre', 'Octbr', 'Oktbr', '8br', '8ber'],
  ['November', 'Novembris', 'Novembre', 'Novbr', '9br', '9ber'],
  ['December', 'Dezember', 'Decembris', 'Décembre', 'Decbr', 'Dezbr', 'Dcbr', 'Xbr', '10br', '10ber'],
];
const MONTH_FORMS: readonly RegExp[] = MONTH_FULL.map((names) => {
  const forms = new Set<string>();
  for (const name of names) for (let length = Math.min(3, name.length); length <= name.length; length++) forms.add(name.slice(0, length));
  const longestFirst = [...forms].sort((a, b) => b.length - a.length);
  // 前后都不挨着字母：“Mainz”“Markt”“Augsburg”“Junge”“Julie”“Novelle”“Decken”不是月份；“Carl August”“Karl August”是人名
  return new RegExp(`(?<![\\p{L}\\d])(?<!(?:Carl|Karl)\\s)(?:${longestFirst.join('|')})(?!\\p{L})`, 'u');
});

/** 一段原话里有没有这个月份的名字（德文、法文，连旧写法和缩写）：要是单独的一个词，或者一个词从头起的缩写，不是别的词里的一截。 */
export function hasMonth(written: string, month: number): boolean {
  const form = MONTH_FORMS[month];
  return form !== undefined && month >= 1 && form.test(plain(written));
}

const DAY_WORDS: Record<string, number> = {
  ersten: 1, zweiten: 2, zweyten: 2, dritten: 3, vierten: 4, fünften: 5, sechsten: 6, siebenten: 7, siebten: 7, achten: 8, neunten: 9, zehnten: 10,
  eilften: 11, elften: 11, zwölften: 12, dreizehnten: 13, vierzehnten: 14, fünfzehnten: 15, sechzehnten: 16, siebzehnten: 17, achtzehnten: 18, neunzehnten: 19, zwanzigsten: 20,
  dreißigsten: 30, dreysigsten: 30,
};
const UNITS: Record<string, number> = { ein: 1, zwei: 2, zwey: 2, drei: 3, drey: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9 };

/** 数的是别的东西、不是日子的数：后面跟着“天、星期、钟头、年、英里、驿站、马、人、塔勒”，前面是“第几号、第几页、第几卷”。 */
const COUNTED_AFTER = /^\s*(?:\d\/\d\s*)?(?:Tagen?|Wochen?|Stunden?|Jahren?|Monaten?|Meilen?|Posten|Pferden?|Personen|Mann|Thlr|Thaler|Rthlr|jours|semaines|ans|lieues)(?!\p{L})/u;
const NUMBERED_BEFORE = /(?:Nro?\.|Nr\.|No\.|S\.|Bd\.|Bl\.|pag\.)\s*$/u;

/**
 * 一段原话里写着的日子的数（days），和只当钟点用的数（hours）：分数、年份、三位以上的数都不算日子；
 * 紧跟在一个分数后面的（“gegen 1/2 4 eingetroffen”）、“zwischen 3 und 4”里的两个是钟点；数别的东西的数（“seit 10 Tagen”“Nro. 14”）两样都不算。
 */
export function dayNumbers(written: string): { days: Set<number>; hours: Set<number> } {
  const t = plain(written);
  const days = new Set<number>();
  const hours = new Set<number>();
  for (const match of t.matchAll(/(\d+)(?:\/(\d+))?/gu)) {
    const n = Number(match[1]);
    const from = match.index ?? 0;
    const after = t.slice(from + match[0].length, from + match[0].length + 12);
    const before = t.slice(Math.max(0, from - 8), from);
    const farBefore = t.slice(Math.max(0, from - 24), from);
    if (match[2] !== undefined || /\d\/$/u.test(before) || n < 1 || n > 31 || match[1].length > 2) continue;
    if (COUNTED_AFTER.test(after) || NUMBERED_BEFORE.test(before)) continue;
    const ordinal = /^\s*(?:ten|sten|\.)/u.test(after);
    const hour =
      /^\s*(?:\d\/\d\s*)?(?:Uhr|uhr|Min|U\.|heures?)/u.test(after) ||
      (/(?:halb|Halb|viertel|Viertel|auf|um|Um|gegen|Gegen|Nachts|Abends|Nachm|früh|Früh|vor|nach)\s*$/u.test(before) && !ordinal) ||
      (/\d\/\d\s+$/u.test(before) && !ordinal) ||
      (/(?:zwischen|Zwischen)\s+(?:\d{1,2}\s+und\s+)?$/u.test(farBefore) && !ordinal && (/^\s+und\s+\d{1,2}(?!\s*(?:ten|sten|\.))/u.test(after) || /und\s+$/u.test(before)));
    (hour ? hours : days).add(n);
  }
  const low = t.toLowerCase();
  for (const [word, n] of Object.entries(DAY_WORDS)) if (low.includes(word)) days.add(n);
  const joined = /(ein|zwei|zwey|drei|drey|vier|fünf|sechs|sieben|acht|neun)\s*und\s*(zwanzig|dreißig|dreysig)ste/u.exec(low);
  if (joined) days.add(UNITS[joined[1]] + (joined[2] === 'zwanzig' ? 20 : 30));
  return { days, hours };
}

/** zh 里的数：哪几年、几月、几日。 */
export function zhNumbers(zh: string): { years: number[]; months: number[]; days: number[] } {
  const all = (pattern: RegExp): number[] => [...zh.matchAll(pattern)].map((match) => Number(match[1]));
  return { years: all(/(\d{4})年/gu), months: all(/(\d{1,2})月/gu), days: all(/(\d{1,2})日/gu) };
}

/** 星期几的词（德文、法文，连旧写法和缩写）：0 是星期一。 */
const WEEKDAY_WORDS: readonly [RegExp, number][] = [
  [/Montag|Lundi/iu, 0],
  [/Dienstag|Dienst\.|Mardi/iu, 1],
  [/Mittwoch|Mittw\.|Mitwoch|Mercredi/iu, 2],
  [/Donnerstag|Donnerst\.|Donst\.|Jeudi/iu, 3],
  [/Freitag|Freytag|Freit:|Vendredi/iu, 4],
  [/Sonnabend|Sonabend|Samstag|Samedi/iu, 5],
  [/Sonntag|Dimanche/iu, 6],
];
const WEEKDAY_WORD = '(?:Sonntags?|Montags?|Dienstags?|Dienst\\.|Mittwochs?|Mittw\\.|Mitwochs?|Donnerstags?|Donnerst\\.|Donst\\.|Freitags?|Freytags?|Freit:|Sonnabends?|Sonabends?|Samstags?|Lundi|Mardi|Mercredi|Jeudi|Vendredi|Samedi|Dimanche)';
export const WEEKDAY_NAMES = ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'] as const;
const weekdayOfWord = (word: string): number | null => WEEKDAY_WORDS.find(([pattern]) => pattern.test(word))?.[1] ?? null;

/** 一段原话里星期几挨着一个日子写的地方（“Sonnabends d. 23. Aug. 1801.”）：哪个词，星期几，几日，旁边写了月份、年份的是哪月、哪年。 */
export function weekdayDates(written: string): { said: string; weekday: number; day: number; month: number | null; year: number | null }[] {
  const t = plain(written);
  const out: { said: string; weekday: number; day: number; month: number | null; year: number | null }[] = [];
  const pattern = new RegExp(`(${WEEKDAY_WORD})[ ,.]{1,3}(?:d\\.|den|der|am|le|ce)?\\s*(\\d{1,2})(?:ten|sten|te|\\.)?(?!\\d|\\s*(?:Uhr|uhr|U\\.|\\/|heures?))`, 'gu');
  for (const match of t.matchAll(pattern)) {
    const day = Number(match[2]);
    const weekday = weekdayOfWord(match[1]);
    if (weekday === null || day < 1 || day > 31) continue;
    const rest = t.slice((match.index ?? 0) + match[0].length, (match.index ?? 0) + match[0].length + 30);
    const month = MONTH_NAMES.findIndex((names, k) => k > 0 && names.some((name) => new RegExp(`^\\s*${name}`, 'u').test(rest)));
    const year = /(1[5-9]\d\d)/u.exec(rest)?.[1];
    out.push({ said: match[0].trim(), weekday, day, month: month > 0 ? month : null, year: year === undefined ? null : Number(year) });
  }
  return out;
}

/** 一段原话里单写着的星期几（不挨着日子）。 */
export function weekdaysAlone(written: string): number[] {
  const t = plain(written);
  const beside = weekdayDates(written).map((item) => item.said);
  const rest = beside.reduce((left, said) => left.split(said).join(' '), t);
  return WEEKDAY_WORDS.filter(([pattern]) => pattern.test(rest)).map(([, n]) => n);
}

/** 说的就是哪一天的节日：复活节算出来的几个（离复活节几天），和几个固定的（几月几日）。 */
const FEASTS: readonly [RegExp, { easter: number } | { month: number; day: number }][] = [
  [/Palmsonntag/iu, { easter: -7 }],
  [/Char\s?-?fre[iy]tag|Karfreitag/iu, { easter: -2 }],
  [/Oster\s?-?sonntag|Ostertag/iu, { easter: 0 }],
  [/Oster\s?-?montag/iu, { easter: 1 }],
  [/Himmelfahrt/iu, { easter: 39 }],
  [/Pfingst\s?-?sonntag|Pfingsttag/iu, { easter: 49 }],
  [/Pfingst\s?-?montag/iu, { easter: 50 }],
  [/Froh?nleichnam/iu, { easter: 60 }],
  [/Neujahrstag/iu, { month: 1, day: 1 }],
  [/Johannistag/iu, { month: 6, day: 24 }],
  [/Gr[üu]n\s?-?donnerstag/iu, { easter: -3 }],
  [/Johannis?\b/u, { month: 6, day: 24 }],
  [/Michaelistag|Michaelis\b|Michaeli\b|(?:^|[.;:!?]\s+|\b(?:zu|auf|um|an|nach|vor|bis|seit)\s+)Michael\b/u, { month: 9, day: 29 }],
  [/Allerheiligen/iu, { month: 11, day: 1 }],
  [/Martinstag|Martini\b/iu, { month: 11, day: 11 }],
  [/Christtag|Weihnachtstag/iu, { month: 12, day: 25 }],
];

/**
 * 说相对日子的词，各离写这句话的那一天几天：“前天”“昨天”“今天”“明天”“后天”（德文，连形容词的写法；法文的三个）。
 * “Morgen”又是“早晨”：小写的（“wir wollen morgen abfahren”）算“明天”，前面是“今天、昨天”的不算（“heute morgen”是今天早上）；
 * 大写的只在一句话的开头才算（“Morgen früh gehe ich ab.”）——“Schöner Morgen.”“am Morgen”“einen guten Morgen”是早晨。
 */
const RELATIVE_WORDS: readonly [RegExp, number][] = [
  [/vorgestern|vorgestrig|avant-hier/iu, -2],
  [/(?<!vor)gestern|(?<!vor)gestrig/iu, -1],
  [/heute|heutig|aujourd'hui/iu, 0],
  [/übermorgen|après-demain/iu, 2],
  [/(?<!heute\s|gestern\s)\bmorgen\b/u, 1],
  [/(?:^|[.;:!?–—]\s+)["„»]?Morgen\b/u, 1],
  [/(?<!après-)\bdemain\b/iu, 1],
];
/** 数出来的几天、几个星期（“seit zehn Tagen”“zehntägig”“drei Wochen”），数出来的几个钟头（“in zwanzig Stunden”）。 */
const COUNT_OF_DAYS = /\bTagen?\b|tägig|\bWochen?\b|wöchentlich|wöchig|\bjours\b|\bsemaines?\b/iu;
const COUNT_OF_HOURS = /\bStunden?\b/iu;
/** 数出来的钟头数最多、最少折成几天（“in 31 Stunden”：一天到两天）；数是用字写的认不出来，当成不到一天。 */
function daysOfHours(written: string): [number, number] {
  const hours = /(\d+)\s*(?:\d\/\d\s*)?Stunden?\b/iu.exec(plain(written))?.[1];
  return hours === undefined ? [0, 1] : [Math.floor(Number(hours) / 24), Math.ceil(Number(hours) / 24)];
}

/** 一段原话里说相对日子的词，各离写这句话的那一天几天。 */
export function relativeDays(written: string): number[] {
  const t = plain(written);
  return [...new Set(RELATIVE_WORDS.filter(([pattern]) => pattern.test(t)).map(([, shift]) => shift))];
}

/**
 * 一段原话里的节日，在这一年各是哪一天（第几天）。shift 是这个节日前面、同一个半句里说相对日子的词离写这句话的那一天几天
 *（“gestern war Ostertag”是 -1：节日不是这句话说的那件事的日子，是写信的前一天）；没有那样的词是 null。
 */
export function feastDays(written: string, year: number): { said: string; day: number; shift: number | null }[] {
  const t = plain(written);
  const [month, day] = easterOf(year);
  const easter = gregorianDay(year, month, day);
  const out: { said: string; day: number; shift: number | null }[] = [];
  for (const [pattern, when] of FEASTS) {
    const match = pattern.exec(t);
    if (!match) continue;
    const clause = t.slice(0, match.index).split(/[,;.:!?]/u).pop() ?? '';
    const shifts = relativeDays(clause);
    out.push({ said: match[0], day: 'easter' in when ? easter + when.easter : gregorianDay(year, when.month, when.day), shift: shifts.length === 1 ? shifts[0] : null });
  }
  return out;
}

/** 原话里有没有说一天里的时候、钟点的字眼。 */
const TIME_WORD = /Uhr|uhr|Morgens?|morgens|Abends?|abends|Mittags?|mittags|Nachts?|nachts|Vormittags?|Nachmittags?|früh|Früh|halb|Halb|Glockenschlag|Tische|heures?|matin|soir|midi|minuit/u;

/** 一天里的时候，原话里是哪些词（照“中文的日子”那张表）。 */
const PART_WORDS: Record<(typeof PARTS_OF_DAY)[number], RegExp> = {
  夜里: /Nachts?\b|nachts\b|Mitternacht|\bnuit\b|minuit/u,
  早上: /\bfrüh|\bFrüh|Morgens?\b|morgens\b|\bmatin\b/u,
  上午: /Vormittags?\b|vormittags\b|Morgens?\b|morgens\b|\bmatin\b/u,
  中午: /\bMittags?\b|(?<![\p{L}])mittags\b|\bmidi\b/u,
  下午: /Nachmittags?\b|nachmittags\b|[Nn]ach\s+Tische?\b|après-midi/u,
  傍晚: /Abends?\b|abends\b|\bsoir\b/u,
  晚上: /Abends?\b|abends\b|\bsoir\b/u,
};
/** 钟点的数，原话里用字写的（德文连旧写法，法文）。 */
const HOUR_WORDS: readonly string[] = ['', 'ein|eins|une', 'zwei|zwey|deux', 'drei|drey|trois', 'vier|quatre', 'fünf|cinq', 'sechs|six', 'sieben|sept', 'acht|huit', 'neun|neuf', 'zehn|zehen|dix', 'elf|eilf|onze', 'zwölf|douze'];
const hourForm = (n: number): string => `(?:${n}|${HOUR_WORDS[n]})`;
/** “halb zwölf”“1/2 11”“3/4 auf 8”“ein Viertel auf 8”这样带着半点、几刻的写法（后面那个数是下一个钟点）。 */
const PART_OF_HOUR = /(?:halb|1\/2|3\/4|1\/4|(?:ein|drei)?\s*viertel)\s*(?:auf\s*)?(?:\d{1,2}|[a-zäöü]+)/giu;

/**
 * zh 带着的时候、钟点（“晚上十点”“上午十一点半”“七点三刻”“三点到四点之间”）是不是原话说的那一个：
 * 一天里的时候要有原话里对着它的词（“Abends”是晚上，“früh、Morgens”是早上……；十点、十一点多写着“Mittags”的中文说上午；
 * 十二点到四点的“夜里”可以没有词）；钟点的数要是原话的数——“N Uhr”是 N 点，“halb N”“1/2 N”是 N−1 点半，“3/4 auf N”是 N−1 点三刻，
 * “1/4 auf N”是 N−1 点一刻。不合的写一句；合的是 null。
 */
export function timeProblem(time: string, written: string): string | null {
  const t = plain(written);
  const pieces = [...time.matchAll(new RegExp(`(${HAN_HOUR})点(半|[一三]刻)?`, 'gu'))].map((match) => ({ said: match[0], n: hanNumber(match[1]) ?? 0, part: match[2] ?? '' }));
  const bare = t.replace(PART_OF_HOUR, ' ');
  const hours = dayNumbers(bare).hours;
  for (const { said, n, part } of pieces) {
    const next = (n % 12) + 1;
    const found =
      part === ''
        ? hours.has(n) || new RegExp(`(?<![\\d/])${hourForm(n)}\\s*(?:Uhr|U\\.|heures?)|\\b(?:um|gegen|nach|vor|Glockenschlag|Schlag|à|vers)\\s+(?:${HOUR_WORDS[n]})\\b`, 'iu').test(bare)
        : part === '半'
          ? new RegExp(`(?:halb|1\\/2)\\s*${hourForm(next)}(?![\\d/])|(?<![\\d/])${n}\\s*1\\/2\\s*Uhr`, 'iu').test(t)
          : part === '三刻'
            ? new RegExp(`(?:3\\/4|drei\\s*viertel)\\s*(?:auf\\s*)?${hourForm(next)}(?![\\d/])`, 'iu').test(t)
            : new RegExp(`(?:1\\/4|viertel)\\s*(?:auf\\s*)?${hourForm(next)}(?![\\d/])|viertel\\s*nach\\s*${hourForm(n)}(?![\\d/])`, 'iu').test(t);
    if (!found) return `原话里没有“${said}”这个钟点（“N Uhr”是 N 点，“halb N”“1/2 N”是 N−1 点半，“3/4 auf N”是 N−1 点三刻）`;
  }
  const partOfDay = PARTS_OF_DAY.find((part) => time.startsWith(part));
  if (partOfDay !== undefined && !PART_WORDS[partOfDay].test(t)) {
    const first = pieces[0]?.n;
    const small = partOfDay === '夜里' && first !== undefined && (first === 12 || first <= 4);
    const beforeNoon = partOfDay === '上午' && (first === 10 || first === 11) && PART_WORDS.中午.test(t);
    if (!small && !beforeNoon) return `原话里没有说“${partOfDay}”的词（原话没有说一天里的时候的，钟点前面不添）`;
  }
  return null;
}

// ---------------------------------------------------------------- 一 链：排位置

const twoPlaces = (n: number): number => Math.round(n * 100) / 100;
const instantField = (item: GregorianInstant): string => (item.waypoint !== null ? `${at(item.stretch)}.waypoints[${item.waypoint}].date` : `${at(item.stretch)}.${item.start ? 'start' : 'end'}`);

/**
 * 规则 22 一 链（公历的那一半）：链上的日子和路上精确到日、又有位置的各处，照 placeInstants 排到时间轴上；排不下的各报一句
 *（一个日子排不到前后两个日子中间；一个范围里有两个年月的起头；共用的一截里有年月的起头）；排出来的位置取到小数点后两位以后，
 * 还要一个比一个靠后（做出来的那一份里写的就是这两位小数）。
 */
export function gregorianPlacingProblems(itinerary: Itinerary, file: string): Violation[] {
  const out: Violation[] = [];
  const placing = placeInstants(itinerary);
  const name = (item: GregorianInstant): string => `${instantName(itinerary, item)}（${item.moment.zh ?? ''}）`;
  for (const { instant, problem } of placing.problems) out.push(bad(file, instantField(placing.instants[instant]), `${name(placing.instants[instant])}：${problem}`));
  let previous: GregorianInstant | null = null;
  for (const item of placing.instants) {
    if (Number.isNaN(item.at)) continue;
    if (previous && !(twoPlaces(item.at - placing.zero) > twoPlaces(previous.at - placing.zero))) {
      out.push(bad(file, instantField(item), `${name(item)} 在时间轴上不比 ${name(previous)} 靠后（都落在 ${gregorianIso(item.at)} 这一天里，取到小数点后两位是同一个位置）：这一段在时间轴上没有地方`));
    }
    previous = item;
  }
  return out;
}

// ---------------------------------------------------------------- 三 精度

/**
 * 链上的一个日子说的是哪一件事：到（前一段是路、后一段不是），动身（前一段不是路、后一段是），
 * 两样都行（either：从一处直接挪到另一处，或者两段路相接）；头一段的 start、最后一段的 end 不是这两样（null）。
 */
function actAt(itinerary: Pick<Itinerary, 'stretches'>, boundary: number): 'arriving' | 'leaving' | 'either' | null {
  const [before, after] = [itinerary.stretches[boundary - 1], itinerary.stretches[boundary]];
  if (!before || !after) return null;
  if (before.kind === 'road' && after.kind !== 'road') return 'arriving';
  if (before.kind !== 'road' && after.kind === 'road') return 'leaving';
  return 'either';
}

/** 一个日子的时候、钟点（rest）有没有哪一句话说给读者：这一段的、相邻一段的，或者最前、最后一个位置的。 */
function timeShown(itinerary: Itinerary, found: FoundMoment, rest: string): boolean {
  const shows = (dates: { of: string; text: string }[], says: string, of: string): boolean => dates.some((entry) => entry.of === of && entry.text.endsWith(rest) && says.includes(entry.text));
  const { stretches } = itinerary;
  if (found.waypoint !== null) {
    const stretch = stretches[found.stretch];
    return shows(stretch.saysDates, stretch.says, `wp:${stretch.waypoints?.[found.waypoint]?.name ?? ''}`);
  }
  const b = found.boundary ?? 0;
  const [before, after] = [stretches[b - 1], stretches[b]];
  return (
    (before !== undefined && shows(before.saysDates, before.says, 'end')) ||
    (after !== undefined && shows(after.saysDates, after.says, 'start')) ||
    (b === 0 && shows(itinerary.first.saysDates, itinerary.first.says, 'start')) ||
    (b === stretches.length && shows(itinerary.last.saysDates, itinerary.last.says, 'end'))
  );
}

/**
 * 规则 22 三 精度（公历）。一个日子一个日子地查（链上的和路上各处的）：
 *   写法：字段齐不齐，zh 是不是照精度和范围写出来的那一个（formProblems）；
 *   原话：只有写了 notShown 的才空着，写了它就一定空着；head、copyReads 写了的不是空的；
 *   抄本：copy 写的每一份（also 的也算）在 copies 里有一行；copies 的 id 不重复，每一行都有日子用到；
 *   数：zh 里的每一个年、月、日都有着落——在 text、head、哪一条 also 里，或者是它那一份抄本那一行的 year、month；
 *       日子的数原话里没有的（从“昨天”“几天以前”、一个钟点数、一个节日、一个星期几、“一封有日期的信的前一天”算出来的），
 *       head 或者一条 also 里要有带着日子的那一行把它定下来；说的是哪一天的（day、plan、about、either），算它的那个词要在
 *       text 自己里面，而且算得出这一天：“昨天、前天、明天”从那一行照它挪过去正好是这一天（“今天”不算），数出来的几个钟头
 *       从那一行起差不出钟头数折成的天数，数出来的几天、单写着的星期几、节日（后两样另有一条对日子），“或”的两天是信头的数字
 *       和星期几对不上的那两种读法；信头上星期几挨着日子、两样对得上的不算算日子的词
 *       （日记里空着没写的一天、两条有日子的记载中间的一天不能当成哪一天；“或”的两天也是每一天都要有着落）；
 *       照他自己数的天数倒推出来的差得出一天，只能是 about；
 *   钟点：zh 带着一天里的时候、钟点的，text 里要有说时候的字眼，而且就是原话说的那一个（timeProblem：钟点的数、一天里的时候），
 *       还要有一句话把它说给读者；
 *   问号：编者加了问号的日子（“[2. April?]”）不当成哪一天；
 *   星期几：text、head 里星期几挨着一个日子写的，那一天要正是星期几；对不上的，精度只能是 either（两天正好是照数字读、照星期几读的
 *       那两天；原话说的是“明天”“昨天”的，从那两天再算过去），或者是一个范围；text 里单写着一个星期几、日子又是算出来的，
 *       那一天要正是星期几，定它的那一行离它不超过六天；also 里的不查；
 *   节日：text 里写着说的就是哪一天的节日，精确到日的那一天要对得上；节日前面同一个半句里带着“昨天、前天、明天”的，
 *       它对的是写这句话的那一天（照 head、also 里带着日子的那一行算）；
 *   说不准的：不精确到日的、notShown 的、精确到日而那条出处是两年以后才写的、精确到日而那个数只在编者加的方括号里的，
 *       要写 unsure（这一段的；路上一处的也可以写在那一处）；
 *   后来的人定的一天：精确到日、出处的 basis 是 later（年谱、编者）又是两年以后才写的，要有一条当时的记载（also）把它夹住；
 *   到和动身：链上精确到日的一个日子说的是“到”，attests 却不是 arrives，说的是“动身”却不是 leaves 的，要有一条 concluded；
 *       路上叫“离开某地”的一处精确到日、attests 不是 leaves 的也要有；路上别的一处精确到日、attests 是 plans 的也要有。
 */
export function gregorianPrecision(itinerary: Itinerary, file: string): Violation[] {
  const out: Violation[] = [];
  const copies = itinerary.copies ?? [];
  const rows = new Map<string, ItineraryCopy>(copies.map((row) => [row.id, row]));
  const used = new Set<string>();
  const sources = new Map(itinerary.sources.map((source) => [source.id, source]));
  copies.forEach((row, i) => {
    if (copies.findIndex((other) => other.id === row.id) < i) out.push(bad(file, `copies[${i}].id`, `抄本的 id“${row.id}”重复了`));
    if (row.page.trim() === '') out.push(bad(file, `copies[${i}].page`, `抄本“${row.id}”没有写它自己印着的出处（哪个版本、哪一卷、哪几页）`));
    if (row.month !== undefined && row.year === undefined) out.push(bad(file, `copies[${i}].month`, `抄本“${row.id}”写了 month 没有写 year：是哪一年的那个月`));
  });

  for (const found of gregorianMoments(itinerary)) {
    const { field, moment } = found;
    const stretch = itinerary.stretches[found.stretch];
    const point = found.waypoint === null ? undefined : stretch.waypoints?.[found.waypoint];
    const zh = moment.zh ?? '';
    // 每一句话先说是哪一段的哪一个日子（“t149”的 end、“t022”路上的“某地”），再说 zh
    const whose = `“${stretch.id}”${point ? `路上的“${point.name}”` : found.boundary === 0 ? '的 start' : '的 end'}`;
    const what = `${whose}：“${zh}”`;
    for (const problem of formProblems(moment)) out.push(bad(file, field, `${what}：${problem}`));

    // 原话
    const shown = moment.notShown === undefined;
    if (shown && moment.text.trim() === '') out.push(bad(file, `${field}.text`, `${what}没有写史料的原话：只有写了 notShown（为什么不引）的才空着`));
    if (!shown && moment.text !== '') out.push(bad(file, `${field}.text`, `${what}写了 notShown（原话不引），text 就空着`));
    if (!shown && moment.notShown?.trim() === '') out.push(bad(file, `${field}.notShown`, `${what}的 notShown 要写出为什么不引`));
    if (moment.head !== undefined && moment.head.trim() === '') out.push(bad(file, `${field}.head`, `${what}的 head 写了就不能是空的`));
    moment.copyReads?.forEach((read, k) => {
      if (read.copy === '' || read.print === '' || read.copy === read.print) out.push(bad(file, `${field}.copyReads[${k}]`, `${what}的 copyReads 要写两样不一样的字：那一份里认错的写法（copy），印本的写法（print）`));
    });
    moment.also?.forEach((also, k) => {
      if (also.text.trim() === '') out.push(bad(file, `${field}.also[${k}].text`, `${what}的这一条 also 没有写原话`));
    });

    // 抄本
    let editorsDay = false;
    const ids = [...copyIds(moment.copy), ...(moment.also ?? []).flatMap((also) => copyIds(also.copy))];
    ids.forEach((id) => {
      used.add(id);
      if (!rows.has(id)) out.push(bad(file, `${field}.copy`, `${what}写的抄本“${id}”在 copies 里没有一行`));
    });

    if (shown) {
      // zh 里的每一个数都有着落
      const passages = [moment.text, moment.head ?? '', ...(moment.also ?? []).flatMap((also) => [also.text, also.head ?? ''])];
      const fixing = [moment.head ?? '', ...(moment.also ?? []).flatMap((also) => [also.text, also.head ?? ''])];
      const held = ids.flatMap((id) => rows.get(id) ?? []);
      const numbers = zhNumbers(zh);
      for (const year of numbers.years) {
        if (!passages.some((passage) => hasYear(passage, year)) && !held.some((row) => row.year === year)) out.push(bad(file, `${field}.zh`, `${what}里的“${year}年”没有着落：text、head、also 里都没有这一年，它那一份抄本的那一行也没有写这一年`));
      }
      for (const month of numbers.months) {
        if (!passages.some((passage) => hasMonth(passage, month)) && !held.some((row) => row.month === month && (row.year === undefined || numbers.years.includes(row.year)))) {
          out.push(bad(file, `${field}.zh`, `${what}里的“${month}月”没有着落：text、head、also 里都没有这个月份，它那一份抄本的那一行也不是这个月`));
        }
      }
      const written = passages.map((passage) => dayNumbers(passage));
      const reckoned = numbers.days.filter((day) => !written.some((item) => item.days.has(day)));
      const fixed = fixing.some((passage) => dayNumbers(passage).days.size > 0);
      for (const day of reckoned) {
        if (!fixed) out.push(bad(file, `${field}.zh`, `${what}里的“${day}日”没有着落：原话里没有这个数${written.some((item) => item.hours.has(day)) ? '（那个数是钟点）' : ''}，head、also 里也没有带着日子的一行把它定下来。日子是从“昨天、明天、几天以前”、一个星期几、一个节日算出来的，把定它的那一行（信上的日期、日记那一条的日子）写进 head 或者一条 also`));
      }
      // 算出来的一天是照什么算的：说的是哪一天（day、plan、about、either）的，算它的那个词要在 text 自己里面，而且算得出这一天
      const { named, lo, hi } = gregorianWindow(moment);
      const [ownYear, ownMonth] = named !== null ? gregorianDate(named) : lo !== null ? gregorianDate(lo) : [moment.year, 1];
      // head、also 里带着日子的各行说的是哪一天、zh 里算出来的各个数说的是哪一天：月份照这个日子自己的月份，连前后各一个月都试
      const around = (day: number): number[] => [-1, 0, 1].map((shift) => gregorianDay(ownYear, ownMonth + shift, day));
      const lines = fixing.flatMap((passage) => [...dayNumbers(passage).days]).flatMap(around);
      const reach = (ok: (line: number, day: number) => boolean): boolean => reckoned.every((day) => around(day).some((n) => lines.some((line) => ok(line, n))));
      // 星期几挨着一个日子写、两样又对不上的地方（“或”的两天就是照数字读、照星期几读的那两天）
      const clashes = [...weekdayDates(moment.text), ...weekdayDates(moment.head ?? '')].flatMap((said) => {
        const byNumber = gregorianDayOfIso(`${String(said.year ?? ownYear).padStart(4, '0')}-${String(said.month ?? ownMonth).padStart(2, '0')}-${String(said.day).padStart(2, '0')}`);
        return byNumber === null || weekdayOf(byNumber) === said.weekday ? [] : [{ said, byNumber }];
      });
      const own = plain(moment.text);
      const shifts = relativeDays(moment.text).filter((shift) => shift !== 0); // “今天”不算：今天的事，日子就是那一行的日子
      const [fewest, most] = daysOfHours(moment.text);
      const byWord =
        (moment.precision === 'either' && clashes.length > 0) ||
        (shifts.length > 0 && reach((line, day) => shifts.some((shift) => line + shift === day))) ||
        (COUNT_OF_HOURS.test(own) && reach((line, day) => Math.abs(day - line) >= fewest && Math.abs(day - line) <= most)) ||
        COUNT_OF_DAYS.test(own) ||
        weekdaysAlone(moment.text).length > 0 ||
        // 节日前面带着“昨天、前天”的（“gestern war Ostertag”）说的是写这句话前后的一天，不是这个日子：不算算它的词
        feastDays(moment.text, moment.year).some((feast) => feast.shift === null);
      if (reckoned.length > 0 && fixed && NAMES_A_DAY.includes(moment.precision) && !byWord) {
        out.push(bad(file, `${field}.zh`, `${what}里的“${reckoned.join('日、')}日”原话里没有这个数，也看不出是照什么算出来的：算出来的一天，原话（text 自己，不是 head、also）里要有那个词——“昨天、前天、明天”（从 head、also 里带着日子的那一行照它挪过去，要正好是这一天；“今天”不算），数出来的几个钟头（从那一行起，差不出钟头数折成的天数），数出来的几天，一个单写着的星期几，一个节日。日记里空着没写的一天、两个有日子的记载中间的一天不能当成哪一天（“或”的两天也是每一天都要有着落）：写成“以后”“已在”“之间”`));
      }
      // 照他自己数的天数倒推出来的，差得出一天：只能是“前后”
      if (reckoned.length > 0 && (moment.precision === 'day' || moment.precision === 'plan') && COUNT_OF_DAYS.test(own) && !COUNT_OF_HOURS.test(own) && relativeDays(moment.text).length === 0 && weekdaysAlone(moment.text).length === 0 && feastDays(moment.text, moment.year).length === 0) {
        out.push(bad(file, `${field}.precision`, `${what}里的“${reckoned.join('日、')}日”是照原话里数的天数（“${COUNT_OF_DAYS.exec(own)?.[0] ?? ''}”）倒推出来的：数出来的日子差得出一天，精度写 about（“前后”），不写 ${moment.precision}`));
      }
      // 编者定的一天：那个数只在方括号里
      const bare = passages.map((passage) => dayNumbers(passage.replace(/\[[^\]]*\]/gu, ' ')));
      editorsDay = moment.precision === 'day' && numbers.days.some((day) => written.some((item) => item.days.has(day)) && !bare.some((item) => item.days.has(day)));

      // 一天里的时候、钟点
      const time = timeOfZh(moment);
      if (time !== null && time !== '') {
        const spoken = `${moment.text} ${moment.head ?? ''}`;
        const wrong = TIME_WORD.test(plain(spoken)) ? timeProblem(time, spoken) : null;
        if (!TIME_WORD.test(plain(spoken))) out.push(bad(file, `${field}.zh`, `${what}带着“${time}”，原话里却没有说一天里的时候、钟点`));
        else if (wrong !== null) out.push(bad(file, `${field}.zh`, `${what}带着“${time}”，可${wrong}`));
        if (!timeShown(itinerary, found, time)) out.push(bad(file, `${field}.zh`, `${what}带着“${time}”，却没有哪一句话把它说给读者：一天里的时候、钟点只在句子里说到的时候写进 zh，别的日子只写到日`));
      }

      // 编者加了问号的日子
      if (moment.precision === 'day' && /\[[^\]]*\?\s*\]/u.test(`${moment.text} ${moment.head ?? ''}`)) out.push(bad(file, `${field}.precision`, `${what}的原话里，编者在日子后面加了问号：这样的日子不当成哪一天，精度不写 day`));

      // 星期几挨着一个日子
      for (const { said, byNumber } of clashes) {
        const is = `“${said.said}”写的是${WEEKDAY_NAMES[said.weekday]}，可 ${gregorianIso(byNumber)} 是${WEEKDAY_NAMES[weekdayOf(byNumber)]}`;
        if (moment.precision === 'day' || moment.precision === 'plan') {
          out.push(bad(file, `${field}.precision`, `${what}：${is}。星期几和日子对不上的，不能当成哪一天：精度写 either（挨着的两天，把两种读法都包进去），或者写成一个范围`));
        } else if (moment.precision === 'either' && lo !== null && hi !== null) {
          // 照星期几读是哪一天：离照数字读的那一天最近的那个星期几
          const byWeekday = [-3, -2, -1, 1, 2, 3].map((k) => byNumber + k).find((n) => weekdayOf(n) === said.weekday) ?? byNumber;
          // 原话说的是“明天”“昨天”的，那两种读法各往后、往前挪一样多的天
          const moved = relativeDays(moment.text);
          const covered = (moved.length > 0 ? moved : [0]).some((shift) => lo === Math.min(byNumber, byWeekday) + shift);
          if (!(Math.abs(byNumber - byWeekday) === 1 && hi - lo === 1 && covered)) {
            out.push(bad(file, `${field}.precision`, `${what}：${is}。“或”的两天要把两种读法都包进去（照数字读、照星期几读差一天，这两天也只差一天；原话说的是“明天”“昨天”的，从那两天再算过去）`));
          }
        }
      }

      // 单写着的星期几：日子是算出来的才查
      if (named !== null && (moment.precision === 'day' || moment.precision === 'plan') && reckoned.length > 0) {
        const alone = weekdaysAlone(moment.text);
        if (alone.length === 1 && weekdayOf(named) !== alone[0]) out.push(bad(file, `${field}.zh`, `${what}的原话里写着${WEEKDAY_NAMES[alone[0]]}，可 ${gregorianIso(named)} 是${WEEKDAY_NAMES[weekdayOf(named)]}：日子是照星期几算出来的，要对得上`));
        if (alone.length === 1 && fixed) {
          const near = fixing.flatMap((passage) => [...dayNumbers(passage).days]).flatMap((day) => [-1, 0, 1].map((shift) => gregorianDay(ownYear, ownMonth + shift, day)));
          if (!near.some((n) => Math.abs(n - named) <= WEEKDAY_REACH_DAYS)) out.push(bad(file, `${field}.zh`, `${what}是照原话里的${WEEKDAY_NAMES[alone[0]]}算出来的，可定它的那一行（head、also 里带着日子的）离它超过 ${WEEKDAY_REACH_DAYS} 天：定不了是哪一个星期`));
        }
      }

      // 说的就是哪一天的节日。节日前面带着“昨天、前天、明天”的（“gestern war Ostertag”），它对的是写这句话的那一天：
      // 照 head、also 里带着日子的那一行算
      if (named !== null && moment.precision === 'day') {
        const writing = fixing.flatMap((passage) => [...dayNumbers(passage).days]).flatMap((day) => [-1, 0, 1].map((shift) => gregorianDay(ownYear, ownMonth + shift, day)));
        for (const feast of feastDays(moment.text, moment.year)) {
          const { shift } = feast;
          if (shift === null ? feast.day !== named : !writing.some((n) => n + shift === feast.day)) {
            out.push(bad(file, `${field}.zh`, `${what}的原话里写着“${feast.said}”，${moment.year} 年的这个节日是 ${gregorianIso(feast.day)}，${shift === null ? '同这里写的日子对不上' : '照它前面说相对日子的词、从 head、also 里带着日子的那一行算，也对不上'}`));
          }
        }
      }
    }

    // 说不准的要说出来
    const source = sources.get(moment.sourceId ?? '');
    const writtenIn = source?.written === undefined ? null : Number(/^\d{4}/u.exec(source.written)?.[0] ?? NaN);
    const later = moment.precision === 'day' && writtenIn !== null && !Number.isNaN(writtenIn) && writtenIn > moment.year + LATER_YEARS;
    const why = !shown ? '原话没有引（notShown）' : moment.precision !== 'day' ? '不精确到日' : later ? `出自“${moment.sourceId}”，那是 ${source?.written} 年写的，比这一天晚两年以上` : editorsDay ? '是编者定的一天（原话里那个数只在方括号里）' : null;
    // 年谱、编者这样后来的人定的一天：要有一条当时的记载把它夹住
    if (later && source?.basis === 'later') {
      const ofTheTime = (moment.also ?? []).some((also) => {
        const year = Number(/^\d{4}/u.exec(sources.get(also.sourceId)?.written ?? '')?.[0] ?? NaN);
        return !Number.isNaN(year) && year <= moment.year + LATER_YEARS;
      });
      if (!ofTheTime) out.push(bad(file, `${field}.also`, `${what}是“${moment.sourceId}”定的一天（${source.written} 年写的，不是当时的记载）：要有一条当时的记载（also）把这一天夹住；没有的，只能照它说到月份（精度写 month）`));
    }
    if (why !== null) {
      const said = found.waypoint !== null ? [stretch.unsure, point?.unsure ?? ''] : [stretch.unsure];
      if (said.every((unsure) => unsure.trim() === '')) {
        out.push(bad(file, found.waypoint !== null ? `${at(found.stretch)}.waypoints[${found.waypoint}].unsure` : `${at(found.stretch)}.unsure`, `“${stretch.id}”${point ? `路上的“${point.name}”` : found.boundary === 0 ? '的 start' : '的 end'}（${zh}）${why}，unsure 却空着：哪里说不准、是谁定的日子要写出来（读者点开“图例”看得见）`));
      }
      // 链上的日子同时是下一段的 start：下一段也要写
      const next = found.boundary !== null && found.boundary > 0 ? itinerary.stretches[found.boundary] : undefined;
      if (next && next.unsure.trim() === '') out.push(bad(file, `${at(found.boundary ?? 0)}.unsure`, `“${next.id}”的 start（${zh}）${why}，unsure 却空着：哪里说不准、是谁定的日子要写出来（读者点开“图例”看得见）`));
    }

    // 到和动身
    const concluded = (moment.concluded ?? []).some((item) => item.says.trim() !== '' && item.from.trim() !== '');
    moment.concluded?.forEach((item, k) => {
      if (item.says.trim() === '' || item.from.trim() === '') out.push(bad(file, `${field}.concluded[${k}]`, `${what}的 concluded 两样都要写：推出了什么（says），从哪里推的（from）`));
    });
    if (moment.precision === 'day' && !concluded) {
      if (found.boundary !== null) {
        const act = actAt(itinerary, found.boundary);
        if (act === 'arriving' && moment.attests !== 'arrives') out.push(bad(file, `${field}.attests`, `${what}在链上说的是“到”，原话说的却是 ${moment.attests}：从“在那里”“打算”不能说成哪一天到的，除非写一条 concluded，说是从哪里推出来的`));
        if (act === 'leaving' && moment.attests !== 'leaves') out.push(bad(file, `${field}.attests`, `${what}在链上说的是“动身”，原话说的却是 ${moment.attests}：从“在那里”“打算”不能说成哪一天动身的，除非写一条 concluded，说是从哪里推出来的`));
        if (act === 'either' && moment.attests !== 'leaves' && moment.attests !== 'arrives') out.push(bad(file, `${field}.attests`, `${what}在链上说的是从一处到了另一处，原话说的却是 ${moment.attests}：从“在那里”“打算”不能说成哪一天动身、哪一天到的，除非写一条 concluded，说是从哪里推出来的`));
      } else if (point) {
        if (point.name.startsWith('离开') && moment.attests !== 'leaves') out.push(bad(file, `${field}.attests`, `“${stretch.id}”路上的“${point.name}”说的是动身，原话说的却是 ${moment.attests}：要写一条 concluded，说是从哪里推出来的`));
        else if (!point.name.startsWith('离开') && moment.attests === 'plans') out.push(bad(file, `${field}.attests`, `“${stretch.id}”路上的“${point.name}”精确到日，原话却只说了打算：要写一条 concluded，说是从哪里知道他那一天在那里的（不然精度写 plan）`));
      }
    }
  }

  copies.forEach((row, i) => {
    if (!used.has(row.id)) out.push(bad(file, `copies[${i}]`, `抄本“${row.id}”没有哪一个日子用到：用不到的一行删掉`));
  });
  return out;
}

// ---------------------------------------------------------------- 四 出处（添的）

/** 规则 22 四 出处（公历添的）：每条出处写了 written（“1804”“1801–1802”）和 lang（两个小写字母）；copies 每一行、每个日子、每条 also 的 sourceId 都在 sources 里。 */
export function gregorianSources(itinerary: Itinerary, file: string): Violation[] {
  const out: Violation[] = [];
  const ids = itinerary.sources.map((source) => source.id);
  itinerary.sources.forEach((source, i) => {
    const years = /^(\d{4})(?:–(\d{4}))?$/u.exec(source.written ?? '');
    if (!years || (years[2] !== undefined && Number(years[2]) <= Number(years[1]))) out.push(bad(file, `sources[${i}].written`, `出处“${source.id}”的 written 写的是“${source.written ?? ''}”：写它是哪一年写的（“1804”），或者从哪一年到哪一年（“1801–1802”，中间是一道短横“–”）`));
    if (!/^[a-z]{2}$/u.test(source.lang ?? '')) out.push(bad(file, `sources[${i}].lang`, `出处“${source.id}”的 lang 写的是“${source.lang ?? ''}”：写原话的语言，两个小写字母（de、fr）；一条出处一种语言`));
  });
  (itinerary.copies ?? []).forEach((row, i) => {
    if (!ids.includes(row.sourceId)) out.push(bad(file, `copies[${i}].sourceId`, `抄本“${row.id}”的出处“${row.sourceId}”在 sources 里找不到`));
  });
  for (const { field, moment } of gregorianMoments(itinerary)) {
    if (!ids.includes(moment.sourceId ?? '')) out.push(bad(file, `${field}.sourceId`, `“${moment.zh ?? ''}”的出处“${moment.sourceId ?? ''}”在 sources 里找不到`));
    moment.also?.forEach((also, k) => {
      if (!ids.includes(also.sourceId)) out.push(bad(file, `${field}.also[${k}].sourceId`, `“${moment.zh ?? ''}”的这一条 also 的出处“${also.sourceId}”在 sources 里找不到`));
    });
  }
  return out;
}

/**
 * 规则 22 二（公历添的）：一个日子的 sourceId 在这一段（路上一处的日子：这一处）的 sourceIds 里。
 * 链上的日子写在两段里（前一段的 end、后一段的 start）：两段的 sourceIds 里都要有它。
 */
export function gregorianSourceIds(itinerary: Itinerary, file: string): Violation[] {
  const out: Violation[] = [];
  for (const found of gregorianMoments(itinerary)) {
    const id = found.moment.sourceId ?? '';
    const stretch = itinerary.stretches[found.stretch];
    if (found.waypoint !== null) {
      const point = stretch.waypoints?.[found.waypoint];
      if (point && !point.sourceIds.includes(id)) out.push(bad(file, `${found.field}.sourceId`, `“${stretch.id}”路上的“${point.name}”的日子出自“${id}”，这一处的 sourceIds 里却没有它`));
      continue;
    }
    const b = found.boundary ?? 0;
    const beside: [ItineraryStretch | undefined, string, string][] = [
      [itinerary.stretches[b - 1], `${at(b - 1)}.end.sourceId`, 'end'],
      [itinerary.stretches[b], `${at(b)}.start.sourceId`, 'start'],
    ];
    for (const [item, field, which] of beside) {
      if (item && !item.sourceIds.includes(id)) out.push(bad(file, field, `“${item.id}”的 ${which}（${found.moment.zh ?? ''}）出自“${id}”，这一段的 sourceIds 里却没有它`));
    }
  }
  return out;
}

// ---------------------------------------------------------------- 五 路（添的那张网）

/**
 * 规则 22 五 路（公历添的）：全程沙盘里每一趟路的 date 那一行里的每一个数，都在走这一趟的各段的 start、end、路上各处的 zh 里找得到。
 * 一张网，不是证明：沙盘上那一行说的日子和行迹对不上，多半在这里露出来。
 */
export function gregorianJourneyNet(itinerary: Itinerary, file: string, route: Pick<RouteScene, 'roads'>): Violation[] {
  const out: Violation[] = [];
  const numbers = (written: string): number[] => (written.match(/\d+/gu) ?? []).map(Number);
  for (const journey of route.roads.journeys) {
    const walking = itinerary.stretches.filter((stretch) => stretch.kind === 'road' && stretch.journey === journey.id);
    if (walking.length === 0) continue; // 没有人走的一趟，第五句另有一条说
    const have = new Set(walking.flatMap((stretch) => [stretch.start.zh ?? '', stretch.end.zh ?? '', ...(stretch.waypoints ?? []).map((point) => point.date?.zh ?? '')]).flatMap(numbers));
    const missing = numbers(journey.date).filter((n) => !have.has(n));
    if (missing.length > 0) {
      out.push(bad(file, 'stretches', `全程沙盘上“${journey.id}”（${journey.name}）这一趟的日子写的是“${journey.date}”，里面的 ${missing.join('、')} 在走这一趟的各段（${walking.map((stretch) => stretch.id).join('、')}）的 start、end、路上各处的 zh 里都找不到：沙盘上说的日子和行迹对不上，有一头要改`));
    }
  }
  return out;
}

// ---------------------------------------------------------------- 六 第一行说的是真话

/**
 * 规则 22 六 第一行说的是真话（公历）：时间轴第一行印的是“哪一年、几岁、在哪”。每一段在时间轴上碰到的每一截年月里
 *（从一个 1 月 1 日或者一个生日起，到下一个起头以前），这一段一定已经开始了，也一定还没有结束——照收紧以后的范围算。
 */
export function gregorianHonesty(itinerary: Itinerary, file: string): Violation[] {
  const out: Violation[] = [];
  const placing = placeInstants(itinerary);
  const periods = gregorianPeriods(itinerary);
  const chain = placing.instants.filter((item) => item.waypoint === null);
  itinerary.stretches.forEach((stretch, i) => {
    const [start, end] = [chain[i], chain[i + 1]];
    if (!start || !end || Number.isNaN(start.at) || Number.isNaN(end.at)) return;
    periods.forEach((period, k) => {
      const next = periods[k + 1]?.first ?? Infinity;
      if (!(start.at < next && end.at > period.first)) return;
      const line = `${period.year}年　${period.age}岁　${stretch.label}`;
      if (start.hi > next) out.push(bad(file, at(i), `“${stretch.id}”：时间轴第一行会说“${line}”，可这一段也许那一截年月过完了才开始（最晚的开始是 ${gregorianIso(start.hi - 1)}，那一截到 ${gregorianIso(next - 1)} 为止）：史料担保不了`));
      if (end.lo < period.first) out.push(bad(file, at(i), `“${stretch.id}”：时间轴第一行会说“${line}”，可这一段也许那一截年月以前就结束了（最早的结束是 ${gregorianIso(end.lo)}，那一截从 ${gregorianIso(period.first)} 起）：史料担保不了`));
    });
  });
  return out;
}

// ---------------------------------------------------------------- 八 两行字里的日子

const HAN_COUNT: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
/** “三”“十”“十二”“二十”“二十三”是几（到九十九）；不是这样的写法给 null。 */
export function hanNumber(written: string): number | null {
  if (written === '十') return 10;
  const tens = /^([一二两三四五六七八九])?十([一二三四五六七八九])?$/u.exec(written);
  if (tens) return (tens[1] ? HAN_COUNT[tens[1]] : 1) * 10 + (tens[2] ? HAN_COUNT[tens[2]] : 0);
  return HAN_COUNT[written] ?? null;
}

/**
 * 句子里像日子的字眼（公历的那张网）：saysDates 里列过的去掉以后，不能再有。阿拉伯数字；汉字写的年、月、日、天、夜、钟点、星期；
 * “旬、月初、月底、年初、年底”；四季；一天里的时候；“以前、以后、之间、前后、左右、已在、打算、当天”；“星期、周、礼拜、世纪、年代”；
 * 靠着别的日子说的（“昨天、明天、次日、隔天、同年、次年、去年、上个月”这一类）；约数的多久（“不久、很久、很快、一阵、半年、半天、几天、多年、好些日子”）；
 * 节日和生日（“圣诞、复活节、新年、元旦、生日”）；岁数。
 * 这张单子是一张网，不是证明：网眼里漏得过去的说法总还有。
 */
const GREGORIAN_STRAY =
  /[0-9０-９]|(?<!哪)[一二三四五六七八九十百千零两半几数多]+(?:个多月|个月|个星期|年多|年|月|日|天|夜|宿|点|刻|小时)|旬|月初|月中|月底|月末|年初|年中|年底|年末|年终|年前|年后|上个月|下个月|这个月|上月|下月|本月|[初仲晚暮入开深][春夏秋冬]|[春夏秋冬][天季初末日]|夜里|夜间|夜晚|入夜|连夜|深夜|午夜|早上|早晨|清晨|拂晓|黎明|天亮|天黑|一早|上午|午前|中午|正午|下午|午后|傍晚|黄昏|晚上|凌晨|半夜|点钟|以前|以后|之间|前后|左右|已在|打算|当天|当晚|当夜|当日|星期|周|礼拜|世纪|年代|昨天|今天|明天|后天|前天|昨|翌|次日|隔天|隔日|转天|改天|同年|同月|次年|明年|去年|今年|来年|不久|很久|很快|一阵|一会|些日子|好几|圣诞|复活节|降临节|圣灵|新年|元旦|除夕|节前|节后|生日|岁/gu;

/** 一句话里像日子的字眼（见 GREGORIAN_STRAY）。 */
export function gregorianStray(written: string): string[] {
  return written.match(GREGORIAN_STRAY) ?? [];
}

/** 一个日子的 zh 可以在句子里缩短成哪几种写法：整个；删掉年份；删掉年份和月份（“打算”留在最前面）；只留月份后面的那一截；季节。 */
export function shortenings(zh: string): string[] {
  const plan = zh.startsWith('打算');
  const core = plan ? zh.slice(2) : zh;
  const keep = (rest: string): string => `${plan ? '打算' : ''}${rest}`;
  const out = new Set([zh]);
  const noYear = core.replace(/^\d{4}年/u, '');
  out.add(keep(noYear));
  out.add(keep(noYear.replace(/^\d{1,2}月(?=\d)/u, '')));
  const part = new RegExp(`^\\d{1,2}月(${MONTH_PARTS.join('|')})$`, 'u').exec(noYear);
  if (part) out.add(part[1]);
  return [...out].filter((form) => form !== '' && form !== '打算');
}

/** 把一个日子加上几个月（日子不动；那个月没有这一天的取月底）。 */
function addMonths(n: number, months: number): number {
  const [year, month, day] = gregorianDate(n);
  const total = year * 12 + (month - 1) + months;
  const [y, m] = [Math.floor(total / 12), (total % 12) + 1];
  return gregorianDay(y, m, Math.min(day, lastDayOf(y, m)));
}

/** “住了多久”是不是四种写法里的一种，对着这一段的头尾是不是真的；不合的写一句，合的是 null。 */
export function spanProblem(written: string, stretch: ItineraryStretch): string | null {
  const [a, b] = [gregorianWindow(stretch.start), gregorianWindow(stretch.end)];
  if (a.lo === null || a.hi === null || b.lo === null || b.hi === null) return null; // 范围没有写对：第三句会说
  const range = `这一段从 ${gregorianIso(a.lo)}${a.hi === a.lo ? '' : `（最晚 ${gregorianIso(a.hi)}）`}到 ${gregorianIso(b.lo)}${b.hi === b.lo ? '' : `（最晚 ${gregorianIso(b.hi)}）`}`;
  const form = /^([一二两三四五六七八九十]+)(天|个多月|年多|个星期)$/u.exec(written);
  const n = form ? hanNumber(form[1]) : null;
  if (!form || n === null) return `“${written}”不是“住了多久”的四种写法里的一种：只许“N天”“N个多月”“N年多”“N个星期”，数字用汉字；“几天”“半年”“不久”都不写${/^[一二两三四五六七八九十百零]*百[一二两三四五六七八九十百零]*天$/u.test(written) ? '（“N天”的 N 最多九十九：一百天以上的写“N个多月”）' : ''}`;
  if (form[2] === '天') {
    if (stretch.start.precision !== 'day' || stretch.end.precision !== 'day') return `“${written}”：头尾有一个不精确到日，说不出正好几天`;
    return b.lo - a.lo === n ? null : `“${written}”不对：${range}，差 ${b.lo - a.lo} 天`;
  }
  if (form[2] === '个多月') {
    const holds = addMonths(a.hi, n) < b.lo && b.hi < addMonths(a.lo, n + 1);
    return holds ? null : `“${written}”不是怎么取都成立：${range}，最短、最长都要多于 ${n} 个月、不到 ${n + 1} 个月`;
  }
  if (form[2] === '年多') {
    const holds = addMonths(a.hi, 12 * n) < b.lo && b.hi < addMonths(a.lo, 12 * (n + 1));
    return holds ? null : `“${written}”不是怎么取都成立：${range}，最短、最长都要多于 ${n} 年、不到 ${n + 1} 年`;
  }
  const counted = (stretch.end.also ?? []).flatMap((also) => weeksCounted(also.text));
  if (counted.length === 0) return `“${written}”只在他自己这么数过的时候用：这一段 end 的 also 里要引着他数星期的那句话`;
  const [least, most] = [b.lo - a.hi, b.hi - a.lo];
  if (7 * n < least - WEEKS_SLACK_DAYS || 7 * n > most + WEEKS_SLACK_DAYS) return `“${written}”是 ${7 * n} 天，这一段的范围容得下的是 ${least} 到 ${most} 天，差出了 ${WEEKS_SLACK_DAYS} 天`;
  return counted.includes(n) ? null : `“${written}”只在他自己这么数过的时候用：这一段 end 的 also 里他数的是 ${counted.join('、')} 个星期，不是 ${n} 个`;
}

const WEEK_COUNT: Record<string, number> = { ein: 1, eine: 1, einer: 1, zwei: 2, zwey: 2, drei: 3, drey: 3, vier: 4, fünf: 5, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, eilf: 11, zwölf: 12, dreizehn: 13, dreyzehn: 13, vierzehn: 14, fünfzehn: 15, funfzehn: 15, sechzehn: 16, sechszehn: 16, siebzehn: 17, siebenzehn: 17, achtzehn: 18, neunzehn: 19, zwanzig: 20, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10 };
/** 一段原话里数出来的星期数（“siebenwöchentlich”“7 Wochen”“drei Wochen”“six semaines”）：认得出数的才算。 */
export function weeksCounted(written: string): number[] {
  const out: number[] = [];
  for (const match of plain(written).toLowerCase().matchAll(/(\d+|[a-zäöüß]+?)[\s-]*(?:wöchentlich|wöchig|wochen|semaines)/gu)) {
    const n = /^\d+$/u.test(match[1]) ? Number(match[1]) : WEEK_COUNT[match[1]];
    if (n !== undefined) out.push(n);
  }
  return out;
}

/** 句子里用到的一个日子：saysDates 的一项，连同它指的那个日子（span 没有）和它在这一段里排第几。 */
export interface GregorianSaid {
  of: string;
  text: string;
  moment: ItineraryMoment | null;
  rank: number;
}

/**
 * 规则 22 八 两行字里的日子（公历）。一句话（一段的 says，或者 first、last 的 says）：saysDates 的每一项都在句子里，先后和列的一样；
 * 指着日子的各项照日子的先后列（先 start，再路上各处，最后 end），同一个日子不列两次；每一项是它指的那个日子的 zh 从前头删来的
 *（shortenings），或者是“当天”（紧跟着同一天的另一个日子）；删掉了年份的要和前一个日子同一年，头一个日子的要和这一段开始摆出来的那一年一样、
 * 而且这一段在时间轴上不跨着 1 月 1 日；删掉了月份的要和前一个日子同年同月；“住了多久”（span）是四种写法里的一种，而且是真的；
 * 列过的去掉以后，句子里不能再有像日子的字眼（最后一个位置的“N岁”另查，先放过）。
 */
export function gregorianSaid(
  says: string,
  dates: GregorianSaid[],
  file: string,
  field: string,
  what: string,
  options: { beginYear?: number; crossesNewYear?: boolean; stretch?: ItineraryStretch; allowAge?: boolean } = {},
): Violation[] {
  const out: Violation[] = [];
  let rest = says;
  let cursor = 0;
  let lastRank = -1;
  let carried: { year: number | undefined; month: number | undefined; first: boolean; day: number | null } = { year: options.beginYear, month: undefined, first: true, day: null };
  dates.forEach((entry, j) => {
    const where = `${field}.saysDates[${j}]`;
    const found = rest.indexOf(entry.text, cursor);
    if (entry.text === '' || found < 0) out.push(bad(file, `${where}.text`, `${what}的第二行里没有“${entry.text}”（先后要和句子里一样：先说的在前，同一个不能列两次）`));
    else {
      rest = `${rest.slice(0, found)}${'□'.repeat(entry.text.length)}${rest.slice(found + entry.text.length)}`;
      cursor = found + entry.text.length;
    }
    if (entry.of === 'span') {
      const problem = options.stretch ? spanProblem(entry.text, options.stretch) : `“${entry.text}”：最前、最后一个位置的句子里不说“住了多久”`;
      if (problem) out.push(bad(file, `${where}.text`, `${what}的第二行里，${problem}`));
      return;
    }
    const { moment } = entry;
    if (moment === null) return; // 规则 22 二 会说
    if (entry.rank <= lastRank) out.push(bad(file, `${where}.of`, `${what}的 saysDates 要照日子的先后列（先 start，再路上各处，最后 end），同一个日子不列两次：“${entry.of}”排在了后面`));
    lastRank = Math.max(lastRank, entry.rank);
    const zh = moment.zh ?? '';
    const window = gregorianWindow(moment);
    const day = moment.precision === 'day' ? window.named : null;
    const numbers = zhNumbers(zh);
    const [year, month] = [numbers.years[0], numbers.months[0]];
    if (entry.text === '当天') {
      if (day === null || carried.day !== day) out.push(bad(file, `${where}.text`, `${what}的第二行里，“当天”要紧跟着同一天的另一个日子（它指的是“${zh}”）`));
    } else if (!shortenings(zh).includes(entry.text)) {
      out.push(bad(file, `${where}.text`, `“${entry.text}”不是它指的那个日子“${zh}”缩短来的：只许从前头删掉年份，或者删掉年份和月份（“打算”留在最前面），或者只留月份后面的那一截（“下旬”），后面的字一个不删、不添、不换`));
    } else {
      const said = zhNumbers(entry.text);
      const from = carried.first ? '第一行印着的' : '句子里前一个日子的';
      if (year !== undefined && said.years.length === 0) {
        if (carried.year !== undefined && carried.year !== year) out.push(bad(file, `${where}.text`, `${what}的第二行里，“${entry.text}”没有带年份，读的人会当成${from} ${carried.year} 年；它指的是“${zh}”。把年份写上`));
        else if (carried.first && options.crossesNewYear) out.push(bad(file, `${where}.text`, `${what}的第二行里，头一个日子“${entry.text}”没有带年份，可这一段在时间轴上跨着 1 月 1 日：读的人拖到后一年，会当成后一年的。把年份写上（它指的是“${zh}”）`));
      }
      if (month !== undefined && said.months.length === 0 && (carried.month !== month || (year !== undefined && carried.year !== year) || carried.first)) {
        out.push(bad(file, `${where}.text`, `${what}的第二行里，“${entry.text}”没有带月份，${carried.month === undefined || carried.first ? '它前面又没有哪个日子说过月份' : `读的人会当成${from} ${carried.month} 月`}；它指的是“${zh}”。把月份写上`));
      }
    }
    carried = { year: year ?? carried.year, month: numbers.months[numbers.months.length - 1] ?? month, first: false, day };
  });
  const left = options.allowAge ? rest.replace(/\d+岁/gu, (age) => '□'.repeat(age.length)) : rest;
  const stray = gregorianStray(left);
  if (stray.length > 0) out.push(bad(file, `${field}.says`, `${what}的第二行里有 saysDates 没有列的日子：${stray.join('、')}。句子里的每一个日子都要列出来，说明是哪一个日子的 zh 缩短来的；“住了多久”列成 span；岁数、“前后”“左右”“以后”这样的字只跟着它的日子一起列，别的说法不写`));
  return out;
}

// ---------------------------------------------------------------- 九 年月的表

/**
 * 规则 22 九 年月的表（公历）：years 是空的（公历的行迹不手写年表）；工具做出来的表另数一遍——头一行是第 0 天、0 岁，
 * 后面每一个 1 月 1 日、每一个生日一行，一行不多、一行不少，天数一个比一个大，公元年就是那一天的年份，
 * 周岁只在生日那一行加一，最后一行不晚于去世的那一天、周岁就是他去世时的周岁。
 */
export function gregorianYears(itinerary: Itinerary, file: string): Violation[] {
  const out: Violation[] = [];
  if (itinerary.years.length > 0) out.push(bad(file, 'years', '公历的行迹不手写年表：years 写 []（每一截年月是工具照生日算的）'));
  const { stretches } = itinerary;
  const born = stretches.length > 0 ? gregorianWindow(stretches[0].start).named : null;
  const died = stretches.length > 0 ? gregorianWindow(stretches[stretches.length - 1].end).named : null;
  if (born === null || died === null) return out; // 头尾还没有写对：第一句会说
  const [bornYear, month, day] = gregorianDate(born);
  const [diedYear] = gregorianDate(died);
  const birthdays = Array.from({ length: diedYear - bornYear }, (_, k) => birthdayIn(born, bornYear + k + 1)).filter((n) => n <= died);
  const newYears = month === 1 && day === 1 ? [] : Array.from({ length: diedYear - bornYear }, (_, k) => gregorianDay(bornYear + k + 1, 1, 1));
  const rows = gregorianPeriods(itinerary);
  const problem = (text: string): void => void out.push(bad(file, 'years', `工具算出来的年月的表不对：${text}`));
  if (rows.length !== 1 + birthdays.length + newYears.length) problem(`有 ${rows.length} 行，从 ${gregorianIso(born)} 到 ${gregorianIso(died)} 该是 ${1 + birthdays.length + newYears.length} 行（头一行，${newYears.length} 个 1 月 1 日，${birthdays.length} 个生日）`);
  rows.forEach((row, i) => {
    if (i === 0) {
      if (row.first !== born || row.age !== 0 || row.year !== bornYear) problem('头一行要从出生那一天起，0 岁');
      return;
    }
    const previous = rows[i - 1];
    const isBirthday = birthdays.includes(row.first);
    if (!(row.first > previous.first)) problem(`第 ${i + 1} 行不比上一行晚`);
    if (!isBirthday && !newYears.includes(row.first)) problem(`第 ${i + 1} 行（${gregorianIso(row.first)}）不是 1 月 1 日，也不是生日`);
    if (row.year !== gregorianDate(row.first)[0]) problem(`第 ${i + 1} 行的公元年是 ${row.year}，那一天在 ${gregorianDate(row.first)[0]} 年`);
    if (row.age !== previous.age + (isBirthday ? 1 : 0)) problem(`第 ${i + 1} 行（${gregorianIso(row.first)}）周岁是 ${row.age}，上一行是 ${previous.age}：只在生日那一行加一`);
  });
  const last = rows[rows.length - 1];
  if (last && last.age !== birthdays.length) problem(`最后一行是 ${last.age} 岁，他去世时是 ${birthdays.length} 周岁`);
  return out;
}

/** 他去世那一天的周岁（最后一个位置的句子里说的“N岁”对着它查）；头尾还没有写对的是 null。 */
export function ageAtDeath(itinerary: Pick<Itinerary, 'stretches'>): number | null {
  const rows = gregorianPeriods(itinerary);
  return rows.length === 0 ? null : rows[rows.length - 1].age;
}
