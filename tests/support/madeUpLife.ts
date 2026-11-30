// 一份编出来的长行迹（时间轴用的那一份的样子）：二百七十来段，八站，十一截——第一、五、八站各分成前后两截——公历纪日，
// 带着 sizes、legend、wide、playIn、name。人名、地名、句子都是编的，不是哪一位真人物的；日子是照天数算出来的，谁的史料也不对着。
// 用处：时间轴的程序学的“第二种人生”（段数多、一站分几截、公历）没有哪一位进了仓库的人物有，测试拿它查
//（tests/unit/bar-life.test.ts、tests/unit/page/bar-life.test.tsx、tests/e2e/bar-life.spec.ts）。每一回照同样的办法现做，做出来的一模一样。
// 地名用的字都在框架的黑体、宋体里（浏览器里抽几段量宽的时候，量到的是随站的字体，不是设备上的）：tests/unit/bar-life.test.ts 守着。
//
// 样子（照先后）：一 二 一 三 四 五 六 五 八 七 八。每一截先是到这一站的路（头一截没有），然后“住在站里”和“出一趟门”
//（去的路、在外面住、回来的路）轮着来；短的几截（二、四、五、六、七）加起来不到 sizes.runMin 个单位。

import type { ItineraryBar, ItineraryBarStretch } from '../../src/domain/itinerary';
import { birthdayIn, gregorianDate, gregorianDay } from './itineraryTool';

/** 这一份用的几个数：同第二位人物要用的是一组（路 1.25；住在站里 max(1.5, 3·√年数)；别的 max(1, 1.25·√年数)；一截至少 11；每秒 2.5）。 */
export const MADE_UP_SIZES = { units: [1.25, 1.5, 3, 1, 1.25], runMin: 11, pace: 2.5, steps: true, band: true };

/** 八站的名字（编的）。 */
export const MADE_UP_STOP_NAMES = ['东明', '西白', '北新', '古沙', '天原', '水东', '沙西', '白北'] as const;
/** 出门去的地方的名字（编的），轮着用。 */
const ELSEWHERE = ['新水', '明沙', '原北', '东古', '西天', '北白', '沙明', '水新', '白原', '古东'];
/** 十一截各是第几站（从 0 数）。 */
export const MADE_UP_RUNS = [0, 1, 0, 2, 3, 4, 5, 4, 7, 6, 7] as const;
/** 每一截：出几趟门；这一截一共多少天；末尾要不要多一段在外面住的（没有回来的路：下一截的头一段就是从那里去下一站的路）。 */
const PLAN: readonly { outings: number; days: number; tail?: 'quiet' | 'road' }[] = [
  { outings: 3, days: 7600 },
  { outings: 1, days: 480 },
  { outings: 4, days: 1500 },
  { outings: 9, days: 3800 },
  { outings: 0, days: 40 },
  { outings: 0, days: 120, tail: 'quiet' },
  { outings: 1, days: 300, tail: 'quiet' },
  { outings: 0, days: 330, tail: 'quiet' },
  { outings: 4, days: 1500 },
  { outings: 0, days: 120, tail: 'road' },
  { outings: 39, days: 14560 },
];

export interface MadeUpOptions {
  /** 八站的 id，照先后；不写是 m1 到 m8。要摆到哪一座真的全程沙盘上试，就写那一座的八站。 */
  stops?: readonly string[];
}

/** 一个不靠运气的“随机数”：同样的种子总是同样的一串（0 到 1 之间）。 */
function dice(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 做出这一份。 */
export function madeUpBar(options: MadeUpOptions = {}): ItineraryBar {
  const stops = options.stops ?? MADE_UP_STOP_NAMES.map((_, i) => `m${i + 1}`);
  const next = dice(20261130);
  const born = gregorianDay(1751, 3, 4);
  /** 从出生那天数起的第 day 天写成“3月4日”；year 是 true 的前面带年份。 */
  const dateOf = (day: number, year = false): string => {
    const [y, m, d] = gregorianDate(born + Math.floor(day));
    return `${year ? `${y}年` : ''}${m}月${d}日`;
  };
  const stretches: ItineraryBarStretch[] = [];
  let day = 0;
  let outing = 0;
  const two = (value: number): number => Math.round(value * 100) / 100;
  const push = (stretch: Omit<ItineraryBarStretch, 'id' | 'until'>, days: number): void => {
    day = two(day + days);
    stretches.push({ id: `u${String(stretches.length + 1).padStart(3, '0')}`, ...stretch, until: day } as ItineraryBarStretch);
  };
  MADE_UP_RUNS.forEach((stop, run) => {
    const plan = PLAN[run];
    const group = stops[stop];
    const name = MADE_UP_STOP_NAMES[stop];
    const place = `p-${group}`;
    const end = day + plan.days;
    // 这一截里各段多少天：路 2 到 9 天，在外面住 5 到 60 天，住在站里的把剩下的照轻重分掉
    const roads = (run > 0 ? 1 : 0) + plan.outings * 2 + (plan.tail ? 1 : 0);
    const quiets = plan.outings + (plan.tail === 'quiet' ? 1 : 0);
    const stays = plan.outings + 1;
    const roadDays = Array.from({ length: roads }, () => 2 + Math.floor(next() * 8));
    const quietDays = Array.from({ length: quiets }, () => 5 + Math.floor(next() * 56));
    const left = plan.days - roadDays.reduce((a, b) => a + b, 0) - quietDays.reduce((a, b) => a + b, 0);
    const shares = Array.from({ length: stays }, (_, i) => (run === 0 && i === 0 ? 40 : 0.2 + next() ** 3 * 9));
    const all = shares.reduce((a, b) => a + b, 0);
    const stayDays = shares.map((share) => Math.max(3, two((left * share) / all)));
    let r = 0;
    let q = 0;
    const from = run > 0 ? MADE_UP_STOP_NAMES[MADE_UP_RUNS[run - 1]] : '';
    const short = [1, 4, 5, 6, 7, 9].includes(run);
    const stay = (index: number): void => {
      const began = day;
      const more: Partial<ItineraryBarStretch> = index % 7 === 3 ? { unsure: `到${name}的日子只知道是这个月里，哪一天说不准。` } : {};
      push({ look: 'stop', label: `在${name}`, says: `${dateOf(began, true)}到，${dateOf(began + stayDays[index])}离开`, group, place, ...more }, stayDays[index]);
    };
    if (run > 0) {
      const began = day;
      const first: Partial<ItineraryBarStretch> = short ? { playIn: run === 1 ? stops[0] : run === 4 ? stops[2] : 'whole' } : {};
      const tailBefore = PLAN[run - 1].tail === 'quiet' ? ELSEWHERE[(outing - 1) % ELSEWHERE.length] : from;
      push({ look: 'road', label: `到${name}的路上`, says: `匀着走的：${dateOf(began)}离开${tailBefore}，${dateOf(began + roadDays[r])}到${name}`, group, ways: [`w-${stops[MADE_UP_RUNS[run - 1]]}-${group}-${run}`], dashed: [run % 4 === 0], ...first }, roadDays[r++]);
    }
    stay(0);
    for (let k = 0; k < plan.outings; k++) {
      const away = ELSEWHERE[outing % ELSEWHERE.length];
      const wide: Partial<ItineraryBarStretch> = (run === 3 && k === 4) || (run === 10 && k === 20) ? { wide: true } : {};
      let began = day;
      push({ look: 'road', label: `到${away}的路上`, says: `匀着走的：${dateOf(began)}离开${name}，${dateOf(began + roadDays[r])}到${away}`, group, ways: [`w-${group}-x${outing}`], dashed: [false], ...wide }, roadDays[r++]);
      began = day;
      const where: Partial<ItineraryBarStretch> = outing % 5 === 4 ? { spot: [`w-${group}-x${outing}`, [100 + (outing % 9), 30 + (outing % 7)], away] } : { place: `p-x${outing % ELSEWHERE.length}`, name: away };
      push({ look: 'quiet', label: `在${away}`, says: `${dateOf(began)}到，${dateOf(began + quietDays[q])}回${name}`, group, ...where, ...wide }, quietDays[q++]);
      began = day;
      push({ look: 'road', label: `从${away}回${name}的路上`, says: `匀着走的：${dateOf(began)}离开${away}，${dateOf(began + roadDays[r])}回到${name}`, group, ways: [`-w-${group}-x${outing}`], dashed: [outing % 6 === 5], ...wide }, roadDays[r++]);
      outing += 1;
      stay(k + 1);
    }
    if (plan.tail) {
      const away = ELSEWHERE[outing % ELSEWHERE.length];
      const began = day;
      push({ look: 'road', label: `到${away}的路上`, says: `匀着走的：${dateOf(began)}离开${name}，${dateOf(began + roadDays[r])}到${away}`, group, ways: [`w-${group}-x${outing}`], dashed: [false] }, roadDays[r++]);
      if (plan.tail === 'quiet') {
        const there = day;
        push({ look: 'quiet', label: `在${away}`, says: `${dateOf(there)}到，${dateOf(there + quietDays[q])}离开`, group, place: `p-x${outing % ELSEWHERE.length}`, name: away }, quietDays[q++]);
      }
      outing += 1;
    }
    // 这一截正好到 end 为止：最后一段的 until 取齐（各段的天数取过整）
    day = two(end);
    stretches[stretches.length - 1].until = day;
  });
  const died = born + Math.floor(day);
  const [bornYear] = gregorianDate(born);
  const [diedYear] = gregorianDate(died);
  const years: ItineraryBar['years'] = [[bornYear, '', 0, 0]];
  for (let year = bornYear; year <= diedYear; year++) {
    for (const first of [...new Set([gregorianDay(year, 1, 1), birthdayIn(born, year)])].sort((a, b) => a - b)) {
      if (first > born && first <= died) years.push([year, '', first - born, year - bornYear - (first < birthdayIn(born, year) ? 1 : 0)]);
    }
  }
  const last = MADE_UP_STOP_NAMES[MADE_UP_RUNS[MADE_UP_RUNS.length - 1]];
  return {
    day0: '1751-03-04',
    name: '编出来的人',
    dating: 'gregorian',
    sizes: { ...MADE_UP_SIZES, units: [...MADE_UP_SIZES.units] },
    legend: {
      figure: '沙盘上的小像是编出来的人。它比真人大得多，只用来标出这一天他在哪里。',
      scale: '这条时间轴不是匀的：路上的几天画得宽，住下来的几年画得窄。下面的刻度是每十年一道。',
      narrow: '他出门的次数多，轴上的格子很窄。深色的小块是他住在这一站的日子；浅色的一条是出门。按“上一段”“下一段”，一段一段地看。',
      names: '他站的地方，眼前的画面里没有立它的名字的时候，旁边才立出那一处的名字。',
      moves: '东明和新水离得很近，两地之间的来回沙盘上没有画路。',
      ages: '岁数是周岁，每年3月4日长一岁。',
      camera: '拖着圆点的时候，一出眼前这一站讲的年份，沙盘就退回全程；播放的时候，只有几秒钟的一站不换镜头。',
      discs: '轴上圆圈里的数字是他的八站。同一个数字出现两回的，是这一站讲的年月分成了前后两段。',
    },
    years,
    first: { label: `从${MADE_UP_STOP_NAMES[0]}起`, says: '拖动时间轴，看他这一生哪一年在哪里' },
    last: { label: `走到${last}`, says: `时间轴到这里就完了：${dateOf(day)}，他走到${last}` },
    stretches,
  };
}

/** 一座编出来的全程沙盘的各节：头一节全程，后面一站一节（时间轴只用得着标题和这一节看的是哪一站）。 */
export function madeUpSections(options: MadeUpOptions = {}): { heading: string; stop?: string }[] {
  const stops = options.stops ?? MADE_UP_STOP_NAMES.map((_, i) => `m${i + 1}`);
  return [{ heading: '全程' }, ...stops.map((stop, i) => ({ heading: `${MADE_UP_STOP_NAMES[i]}的几年`, stop }))];
}
