// 行迹：一位人物从出生到去世，哪一段年月在哪里。两样东西的样子都写在这里：
//   Itinerary     手写的那一份（content/figures/<人物>/itinerary.json）：每个日子的出处、范围、说不准的都在里面；
//   ItineraryBar  工具照它做出来的那一份（content/figures/<人物>/itinerary.bar.json）：时间轴用的，只留时间轴要的几样。
// 说明见 docs/data-spec.md“行迹”。这个文件里只有类型，不写给人看的字。

import type { LngLat } from './types';

/**
 * 行迹用哪一种纪日。不写的是头一种：史料用年号纪年，日子换算成儒略历，一年从正月初一起。
 * gregorian 是公历（格里历）：史料本来就是公历的日记和书信（docs/data-spec.md“行迹·第二种纪日”）。
 */
export type ItineraryDating = 'gregorian';

/**
 * 一个日子知道到哪一步：日、月、季、年、某一天以前、某一天以后、没有查到。
 * 公历的行迹另有四种：about 某一天前后、plan 他打算的一天、between 两天之间、either 挨着的两天里的一天。
 */
export type ItineraryPrecision = 'day' | 'month' | 'season' | 'year' | 'before' | 'after' | 'not-found' | 'about' | 'plan' | 'between' | 'either';

/** 原话说的是什么（公历的行迹）：动身、到、在那里、打算。 */
export type ItineraryAttests = 'leaves' | 'arrives' | 'there' | 'plans';

/** 同一个日子还靠着的别的记载（公历的行迹）。 */
export interface ItineraryAlso {
  text: string;
  head?: string;
  copy: string | [string, string];
  sourceId: string;
}

/**
 * 一个日子。text 是照史料的写法，不改字。year 是公元年。
 * 精确到日的（precision 是 day）写 month、day，不写 earliest、latest；
 * 别的都不写 month、day，只写一个范围：earliest、latest（“1084-05-08”这样的日子），两头都要写。
 * earliestIs、latestIs 说这一头是怎么定的。
 * 头一种纪日：text 是年号纪年，日子是儒略历；前后两个日子的范围一模一样的，各写 sharesWindow：第几个、一共几个。
 * 公历的行迹（后面这几样只有它有，也都要有；sharesWindow 它不写）：text 是原话（照印本，一字不差；写了 notShown 的是空的），
 * head 是原话上面最近的那一行日子，copy 是原话在哪一份存下来的抄本里（两份拼起来的写两个），copyReads 是那一份认错了的字，
 * also 是同一个日子还靠着的别的记载，zh 是中文的日子，attests 是原话说的是什么，concluded 是原话没有说、推出来的；
 * about、plan 也写 month、day（about 另写范围的两头，plan 只写 latest 和 latestIs）。
 */
export interface ItineraryMoment {
  text: string;
  year: number;
  precision: ItineraryPrecision;
  month?: number;
  day?: number;
  earliest?: string;
  latest?: string;
  earliestIs?: string;
  latestIs?: string;
  sharesWindow?: { order: number; of: number };
  head?: string;
  copy?: string | [string, string];
  copyReads?: { copy: string; print: string }[];
  notShown?: string;
  sourceId?: string;
  also?: ItineraryAlso[];
  zh?: string;
  attests?: ItineraryAttests;
  concluded?: { says: string; from: string }[];
}

/**
 * 出处：和一站的 sources 一样的三样，另加一句“读了什么”（读了全文、只读了引文、没有读到原文）。
 * 公历的行迹另写两样：written 是这份记载哪一年、哪几年写的（“1804”“1801–1802”），lang 是原话的语言（de、fr）。
 */
export interface ItinerarySource {
  id: string;
  basis: 'own-words' | 'record' | 'later';
  cite: string;
  read: string;
  written?: string;
  lang?: string;
}

/** 存下来的一份抄本（公历的行迹）：原话是在它里面核对的。page 是这一份自己印着的出处；是某一年、某一个月的另写 year、month。 */
export interface ItineraryCopy {
  id: string;
  sourceId: string;
  page: string;
  year?: number;
  month?: number;
}

/**
 * 时间轴给一位人物用的几个数（公历的行迹，可以不写）：units 是路上的一段多宽，住在一站的一段最窄多宽、每“年数的平方根”多宽，
 * 别的一段最窄多宽、每“年数的平方根”多宽；runMin 是一截连着的年月最窄多宽；pace 是播放时每秒走几个单位；
 * steps 是“上一段”“下一段”是不是一直在；band 是两次住在站里之间的各段是不是连成浅色的一条。
 */
export interface ItinerarySizes {
  units: number[];
  runMin: number;
  pace: number;
  steps: boolean;
  band: boolean;
}

/** 一位人物自己的“图例”里的句子（公历的行迹，可以不写）：一个名字一句。 */
export type ItineraryLegend = Partial<Record<'figure' | 'scale' | 'narrow' | 'even' | 'names' | 'moves' | 'ages' | 'camera' | 'discs', string>>;

/** 农历年的一行：公元年（这个农历年大半落在的那一年）、年名、正月初一是公元哪一天（出生的那一年写 null）、这一年虚岁几岁。 */
export interface ItineraryYear {
  year: number;
  name: string;
  newYear: string | null;
  age: number;
}

/** 路上的一处：有 date 的，那一天他在这里；没有的只知道先后。at 是经纬度（没有查到位置的不写）。 */
export interface ItineraryWaypoint {
  name: string;
  at?: LngLat;
  date?: ItineraryMoment;
  sourceIds: string[];
  note: string;
  unsure?: string;
}

/** 一趟路里的一截：name、class 照 scenes/route.json 的那一截原样；ways 按他走的先后；partial 是只走了这一截里的一部分。 */
export interface ItineraryPart {
  name: string;
  ways: string[];
  class: 'text' | 'schematic';
  partial?: boolean;
}

/**
 * “别的”一段里，这个地方在全程沙盘上有没有：
 *   stop-point  是某一站的那个地名点，只是年份不在这一站里：小像站在那里；
 *   place       沙盘上立了名字、不是站的地名点：小像站在那里；
 *   way-vertex  在画出来的一条线上，沙盘上平时没有立它的名字：小像站在线上的这个位置，他站到那里的时候旁边立出这一处的名字
 *               （name：当时的名字，就是 where 开头的地名；modern：今名，where 里写了“今某地”的才有）；
 *   edge-strip  在沙盘的框外，框上立着它的题签：小像不出现；
 *   on-ways     路上的一趟，经过的地方大半在画出来的线上，这一趟本身没有画：小像不出现；
 *   none        沙盘上没有：小像不出现。
 */
export type ItineraryTablePoint =
  | { type: 'stop-point' | 'place'; place: string }
  | { type: 'way-vertex'; way: string; at: LngLat; name: string; modern?: string; note?: string }
  | { type: 'edge-strip'; strip: string; at: LngLat }
  | { type: 'on-ways'; ways: string[]; note: string }
  | { type: 'none' };

/** 每一段都有的几样。start 就是上一段的 end，一字不差。 */
interface ItineraryStretchBase {
  id: string;
  /** 落在哪一站讲的年月里（来路，加上住下来的年月）；不在哪一站里是 null。 */
  stopYearsOf: string | null;
  start: ItineraryMoment;
  end: ItineraryMoment;
  sourceIds: string[];
  class: 'text' | 'schematic';
  /** 这一段里说不准的。 */
  unsure: string;
  note?: string;
  /** 在路上超过三个月、到的日子又不精确到日的一段：为什么这么长（史料怎么说的）。 */
  longRoad?: string;
  /** 时间轴第一行的“在哪”，手写，最多十个字。 */
  label: string;
  /** 时间轴第二行的一句话，手写，最多三十二个字。 */
  says: string;
  /**
   * says 里用到的每一个日子：是哪一个日子（start、end，或者“wp:”加路上一处的名字）的写法缩短来的。照句子里的先后列，也就是照日子的先后。
   * 公历的行迹里 of 还可以是 span：句子里说的“住了多久”。
   */
  saysDates: { of: string; text: string }[];
  /** 路上的各处（路，和“别的”里在路上的一段）。公历的行迹里住下来的一段不写。 */
  waypoints?: ItineraryWaypoint[];
}

export type ItineraryStretch =
  | (ItineraryStretchBase & { kind: 'stop'; stop: string; place: string })
  | (ItineraryStretchBase & { kind: 'road'; journey: string; from: string; to: string; parts: ItineraryPart[] })
  | (ItineraryStretchBase & { kind: 'elsewhere'; where: string; moving: boolean; tablePoint: ItineraryTablePoint });

/**
 * 时间轴最前、最后一个位置上的两行字。saysDates 和一段里的一样：says 里用到的每一个日子，
 * 最前的只能指头一段的 start，最后的只能指最后一段的 end。
 */
export interface ItineraryEndWords {
  label: string;
  says: string;
  saysDates: { of: string; text: string }[];
}

export interface Itinerary {
  /** 给写数据的人看的说明，程序不读。 */
  about: Record<string, unknown>;
  /** 哪一种纪日；不写是头一种（年号纪年、儒略历）。下面三样只有公历的行迹有。 */
  dating?: ItineraryDating;
  sizes?: ItinerarySizes;
  legend?: ItineraryLegend;
  /** 存下来的抄本，一份一行（公历的行迹）。 */
  copies?: ItineraryCopy[];
  sources: ItinerarySource[];
  /** 农历年的表。公历的行迹写 []：它的年月的表是工具算的。 */
  years: ItineraryYear[];
  stretches: ItineraryStretch[];
  /** 时间轴最前、最后一个位置上的两行字。 */
  first: ItineraryEndWords;
  last: ItineraryEndWords;
}

// ---------------------------------------------------------------- 时间轴用的那一份（工具做的）

/**
 * 时间轴上一段画成什么：stop 在一站讲的年月里、住在那里；road 在画出来的一趟路上；
 * quiet 沙盘上有这个地方、不在哪一站住下来的年月里（小像站在那里）；off 沙盘上没有（小像不出现）。
 */
export type ItineraryLook = 'stop' | 'road' | 'quiet' | 'off';

export interface ItineraryBarStretch {
  id: string;
  look: ItineraryLook;
  label: string;
  says: string;
  /** 这一段里说不准的（点开“图例”才看得见）；没有就不写。路上各处的说不准接在后面，各带着那一处的名字。 */
  unsure?: string;
  /**
   * 第一行括号里只写年份的公历月份：[年, 月]。一个农历年的最后几十天落在公历的下一年里，那些天括号里平常写那一天公历的年和月；
   * 这一段在那个月里是不是已经开始、是不是还没结束，史料担保不了的，列在这里，那些天照平常只写这个农历年的那个公元年。没有就不写。
   */
  plainMonths?: [number, number][];
  /** 落在哪一站讲的年月里。 */
  group?: string;
  /** 小像站在全程沙盘的哪个地名点上（stop，和站在有名字的地方的 quiet）。 */
  place?: string;
  /**
   * 那个地名点的名字。只有全程沙盘写了 roads.stopShows: "stop-years"、这个地名点又不是这一段所在那一截年月的那一站的才写：
   * 眼前的画面里没有它的题签的时候，立在小像旁边。
   */
  name?: string;
  /** 小像站在一条线上、沙盘平时没有立名字的一处（另一种 quiet）：那条线的 id，这个地方的经纬度，它的名字，有今名的再加今名。 */
  spot?: [string, LngLat, string, string?];
  /** 这一段走的路，照走的先后，倒着走的前面一个减号（road）。 */
  ways?: string[];
  /** 这一段的各截是不是示意的（画虚线），照先后（road）。 */
  dashed?: boolean[];
  /** 路上精确到日、又有位置的各处：经纬度，和那一天是第几天。 */
  legs?: [LngLat, number][];
  /**
   * 这一段所在那一截年月的那一站的那一节装不下他：时间轴停在这一段的时候看全程。
   * 这一样和下面的 playIn 是工具照镜头和地面算的（tests/support/itineraryTool.ts 的第五段），
   * 只有全程沙盘写了 roads.stopShows: "stop-years" 的才有。
   */
  wide?: boolean;
  /**
   * 写在播放起来不满五秒的一截的头一段上：一站的 id（播放到这一截的时候，摆着的正是那一站的那一节就不换），
   * 或者 "whole"（换到全程）。
   */
  playIn?: string;
  /** 这一段到第几天为止（从 day0 数起；可以带小数，从不显示成日子）。 */
  until: number;
}

export interface ItineraryBar {
  /** 第 0 天：他出生的那一天，公元（头一种纪日是儒略历，公历的行迹是公历）。 */
  day0: string;
  /** 这位人物的名字（figure.json 的 name）。 */
  name: string;
  /** 手写的那一份写了的才有，原样抄来：哪一种纪日，时间轴给这位人物用的几个数，他自己的“图例”里的句子。 */
  dating?: ItineraryDating;
  sizes?: ItinerarySizes;
  legend?: ItineraryLegend;
  /**
   * 农历年：公元年、年名、正月初一是第几天、虚岁；头一行是出生的那一年，第三个数是 null。
   * 公历的行迹：一行是从一个 1 月 1 日或者一个生日起的一截年月——公元年、""、这一截从第几天起、周岁；头一行从第 0 天起。
   */
  years: [number, string, number | null, number][];
  first: { label: string; says: string };
  last: { label: string; says: string };
  stretches: ItineraryBarStretch[];
}
