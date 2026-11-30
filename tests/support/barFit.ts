// 时间轴的两行字放不放得下，在 Node 里算（不要浏览器）：照随站的字体文件里每个字往前走多少，算出一行字多宽；
// 照样式表里的数，算出一种栏上这一行有多少地方。段数多的行迹在浏览器里一段一段量要很久，这样算几秒钟；
// 浏览器里只抽几段对一遍算得对不对（tests/e2e/bar-life.spec.ts）。苏轼的行迹仍在浏览器里一段一段量（tests/e2e/time-bar.spec.ts），
// 这里拿他的那一份算一遍，同那一条的结论对得上（tests/unit/bar-life.test.ts）。
//
// 一行字多宽：每个字的宽是字体文件里那个字形往前走的距离（hmtx）乘上字号，再加字距（letter-spacing，每个字后面都有）。
// 黑体、宋体各在两个文件里找：框架的那一个，和这一页自己那个范围的那一个（同页面上的名单一个先后）；两个里都没有的字，
// 页面上是设备的字体画的，这里说不出它多宽——汉字和全角的标点照一个字宽算（随站的两套字体里它们都正好一个字宽），记在 missing 里交回去，
// 别的字（数字、字母）找不到就算不了，抛出来。挨着的两个字之间的那一点挪动（kern）不算：随站的字体里汉字、数字之间没有。
//
// 浏览器把字一个一个摆上去，有两种办法，两种这里都会算：
//   留着小数（'fractional'）：一个字往前走多少就是字体文件里的数乘字号，带着小数——17 像素的字号上一个数字走 9.69 像素；
//   取整像素（'whole'）：有的浏览器（Linux 上的 Chromium，在它不把字摆在小数像素上的时候）把每个字往前走的距离先四舍五入成整像素，
//       再加字距。汉字不变（字号是整数，汉字正好一个字宽）；一个数字就宽了或者窄了零点几个像素——17 像素上走 10（宽 0.31），
//       16 像素上走 9（窄 0.12），15 像素上走 9（宽 0.45）。一行里有六个数字，两种办法最多差出不到三个像素（16 像素上不到一个像素，是窄了）。
// 要哪一种，叫的时候说：textWidth、roomsOf 的最后一个参数，fitProblems 的 placing。不说就是留着小数的那一种（原来只会这一种，
// 算出来的数同原来一个不差）。眼前的浏览器是哪一种，浏览器里对的那一遍先在页面上探出来再算（tests/e2e/bar-life.spec.ts），
// 不照系统的名字猜。
//
// 一行有多少地方：照 src/styles/timebar.css 排第一行的那张格子算——左边是“播放”，右边是“上一段”“下一段”（行迹写了 sizes.steps 的才有）、
// “图例”、进一站的入口各一列，列和列之间隔 8 像素（入口不在的时候那一列空着，隔的空照样在）；第二行从“播放”的右边排到右头。
// 数从样式表里读，读不到的就停下。算出来的同发布出去的页面上量到的是一个数（tests/unit/bar-life.test.ts 写着量到的那几个数）。

import type { ItineraryBar } from '../../src/domain/itinerary';
import { BAR_TEXT } from '../../src/timebar/barText';
import { stretchStart } from '../../src/timebar/barWhere';
import { AGE_PX, ROOMY_PX, wordsAt } from '../../src/timebar/barWords';
import type { BarPane } from './barPanes';
import { pxOf, ruleOf } from './barPanes';
import { readBytes } from './readBytes';
import { cmapOf, readWoff2 } from './sfnt';

/** 一个字体文件里每个字往前走多少：编码 → 几个字宽（em）。 */
export type Advances = Map<number, number>;

/** 读一个随站的字体文件（.woff2）里每个字往前走多少。 */
export function advancesOf(woff2: Uint8Array): Advances {
  const { tables, info } = readWoff2(woff2);
  if (info.entries.find((entry) => entry.tag === 'hmtx')?.transformLength !== undefined) throw new Error('这个文件的 hmtx 是变换过的，这里不读这一种');
  const head = tables.get('head');
  const hhea = tables.get('hhea');
  const hmtx = tables.get('hmtx');
  if (!head || !hhea || !hmtx) throw new Error('字体里少了 head、hhea、hmtx 里的一张表');
  const u16 = (bytes: Uint8Array, at: number): number => (bytes[at] << 8) | bytes[at + 1];
  const em = u16(head, 18);
  const counted = u16(hhea, 34);
  const out: Advances = new Map();
  for (const [code, glyph] of cmapOf(tables)) out.set(code, u16(hmtx, 4 * Math.min(glyph, counted - 1)) / em);
  return out;
}

/** 仓库里随站的字体文件夹里的一个文件。 */
export const shippedAdvances = (file: string): Advances => advancesOf(new Uint8Array(readBytes(`src/fonts/${file}`)));

/** 一页上黑体、宋体各在哪几个文件里找字（照先后）。 */
export interface FitFonts {
  sans: readonly Advances[];
  serif: readonly Advances[];
}

/** 框架的两个文件，加上一位人物自己那个范围的黑体、宋体（人物页、首页不用点开就要的那两个）。figure 不写就只有框架的。 */
export function fontsFor(figure?: string): FitFonts {
  return {
    sans: [shippedAdvances('yanlu-sans.woff2'), ...(figure ? [shippedAdvances(`scopes/yanlu-sans-${figure}.woff2`)] : [])],
    serif: [shippedAdvances('yanlu-song.woff2'), ...(figure ? [shippedAdvances(`scopes/yanlu-song-${figure}.woff2`)] : [])],
  };
}

/** 汉字和全角的标点（随站的字体里都正好一个字宽）。 */
const FULL_WIDTH = /[⺀-鿿豈-﫿＀-｠　-〿—‘’“”…]/;

/** 浏览器摆字的两种办法（见这个文件开头）：留着小数，或者每个字往前走的距离先取成整像素。 */
export type GlyphPlacing = 'fractional' | 'whole';

/**
 * 一串字多宽（像素）：size 是字号，spacing 是字距（几个字宽）。missing 是字体文件里没有、照一个字宽算的字。
 * placing 是照哪一种摆字的办法算，不写是留着小数的那一种；'whole' 是每个字往前走的像素数先四舍五入成整数，再加字距（字距不取整）。
 */
export function textWidth(text: string, fonts: readonly Advances[], size: number, spacing = 0, placing: GlyphPlacing = 'fractional'): { width: number; missing: string[] } {
  let width = 0;
  const missing: string[] = [];
  for (const ch of text) {
    const code = ch.codePointAt(0) as number;
    let advance: number | undefined;
    for (const font of fonts) if (advance === undefined) advance = font.get(code);
    if (advance === undefined) {
      if (!FULL_WIDTH.test(ch)) throw new Error(`“${ch}”不在这几个字体文件里，又不是汉字、全角的标点：算不出它多宽`);
      advance = 1;
      missing.push(ch);
    }
    width += placing === 'whole' ? Math.round(advance * size) + spacing * size : (advance + spacing) * size;
  }
  return { width, missing };
}

/** 样式表里的几个数（读不到就抛出来：样式表改了写法，这里要跟着改）。 */
function sheetNumbers() {
  const gap = 8; // --gap-2：第一行各列之间的空
  const small = 14; // --size-small
  const plate = pxOf('.bar-note,\n.bar-enter', 'padding')[1] * 2 + 2; // 小板左右垫的空，加一圈 1 像素的边
  const plateSpacing = 0.04; // stage.css“小按钮”那一条的字距
  if (!/letter-spacing:\s*0\.04em;/.test(new TextDecoder().decode(readBytes('src/styles/stage.css')))) throw new Error('stage.css 里小按钮的字距不是 0.04em 了');
  return {
    gap,
    small,
    plate,
    plateSpacing,
    play: pxOf('.bar-play', 'min-width')[0],
    hopGap: 4, // --gap-1：“上一段”“下一段”两块之间
    hopPlate: pxOf('.bar-hop', 'padding')[1] * 2 + 2,
    hopPlateNarrow: pxOf('.bar:not(.is-roomy) .bar-hop', 'padding')[1] * 2 + 2, // 栏不够宽的时候这两块板垫得窄一点
    disc: pxOf('.bar-disc', 'width')[0],
    enterGap: pxOf('.bar-enter', 'gap')[0],
    arrow: pxOf('.bar-enter::before', 'width')[0],
    sealPad: pxOf('.bar-enter.is-seal', 'padding')[1] + 2,
    roomySize: pxOf('.bar.is-roomy .bar-when', 'font-size')[0],
    roomySpacing: parseFloat(/letter-spacing:\s*([\d.]+)em/.exec(ruleOf('.bar.is-roomy .bar-when'))?.[1] ?? 'NaN'),
    narrowSize: pxOf('.stage-pane:not(.is-wide) .bar-when', 'font-size')[0],
    plainSize: 16, // --size-ui
    between: parseFloat(/margin-left:\s*([\d.]+)em/.exec(ruleOf('.bar-when span + span'))?.[1] ?? 'NaN'),
    narrowBetween: parseFloat(/margin-left:\s*([\d.]+)em/.exec(ruleOf('.stage-pane:not(.is-wide) .bar-when span + span'))?.[1] ?? 'NaN'),
  };
}

/** 一种栏上时间轴是什么样子的。 */
export interface FitLook {
  /** 行迹写了 sizes.steps：第一行有“上一段”“下一段”。 */
  steps: boolean;
  /** 系统设了“减少动态效果”（没有“播放”）。 */
  calm: boolean;
  /** 第一行右头有没有进一站的入口。 */
  entry: boolean;
}

/**
 * 这种栏上，第一行的字、第二行的字各有多少地方（像素），和第一行的字号、字距、几样之间的空。
 * placing 是照哪一种摆字的办法算那几块小板上的字（不写是留着小数的那一种；板上现在都是汉字，两种算出来一样）。
 */
export function roomsOf(pane: BarPane, look: FitLook, fonts: FitFonts, placing: GlyphPlacing = 'fractional'): { when: number; known: number; size: number; spacing: number; between: number; roomy: boolean; age: boolean; narrow: boolean } {
  const n = sheetNumbers();
  const roomy = pane.inner >= ROOMY_PX;
  const narrow = pane.pad < 12;
  const plateText = (text: string): number => textWidth(text, fonts.sans, n.small, n.plateSpacing, placing).width;
  const box = pane.inner - 2 * pane.pad;
  const play = look.calm ? 0 : n.play + n.gap;
  const note = plateText(BAR_TEXT.note) + n.plate;
  const hops = look.steps ? plateText(BAR_TEXT.prev) + plateText(BAR_TEXT.next) + 2 * (roomy ? n.hopPlate : n.hopPlateNarrow) + n.hopGap : 0;
  const entry = !look.entry ? 0 : roomy ? plateText(BAR_TEXT.enter('一')) + n.plate + n.enterGap + n.arrow : n.disc + n.enterGap + n.arrow + n.sealPad;
  // 第一行那一格右边还有几列（“上一段”“下一段”、“图例”、入口——入口不在的时候那一列是空的，列和列之间的空照样在）
  const columnsAfter = look.steps ? 3 : 2;
  return {
    when: box - play - columnsAfter * n.gap - hops - note - entry,
    known: box - play,
    size: roomy ? n.roomySize : narrow ? n.narrowSize : n.plainSize,
    spacing: roomy ? n.roomySpacing : 0,
    between: narrow ? n.narrowBetween : n.between,
    roomy,
    age: pane.inner >= AGE_PX,
    narrow,
  };
}

/** 一处放不下的。 */
export interface FitProblem {
  pane: string;
  calm: boolean;
  /** 哪一段（最前、最后两个位置是 first、last），哪一行。 */
  id: string;
  line: 'first' | 'second';
  text: string;
  width: number;
  room: number;
}

export interface FitOptions {
  fonts: FitFonts;
  /** 全程沙盘写没写 roads.stopShows: "stop-years"（入口只在住在站里的一段上有）。 */
  stopYears: boolean;
  /** 只放图片的栏（最前一个位置的第二行多半句）。 */
  pictures?: boolean;
  /** 设了“减少动态效果”的也算一遍（默认只算平常的）。 */
  calm?: boolean;
  /** 照哪一种摆字的办法算（不写是留着小数的那一种）。 */
  placing?: GlyphPlacing;
}

/**
 * 一份行迹在这几种栏上，每一段碰到的每一截年月（连最前、最后两个位置）的两行字，哪几处放不下；checked 是一共算了多少处，
 * missing 是字体文件里没有、照一个字宽算了的字，widest 是每一种栏上第一行、第二行最挤的一处还剩多少地方。
 */
export function fitProblems(bar: ItineraryBar, panes: readonly BarPane[], options: FitOptions): { problems: FitProblem[]; checked: number; missing: string[]; tightest: { pane: string; calm: boolean; first: number; second: number }[] } {
  const steps = bar.sizes?.steps === true;
  const lastDay = bar.stretches[bar.stretches.length - 1].until;
  // 要算的每一处：最前一个位置，每一段碰到的每一截年月里的一天，最后一个位置
  const spots: { id: string; day: number; entry: boolean }[] = [{ id: 'first', day: 0, entry: entryAt(bar, 0, options.stopYears) }];
  bar.stretches.forEach((stretch, i) => {
    const from = stretchStart(bar, i);
    const starts = [from, ...bar.years.flatMap((row) => (row[2] !== null && row[2] > from && row[2] < stretch.until ? [row[2]] : []))];
    starts.forEach((start, k) => {
      const end = k + 1 < starts.length ? starts[k + 1] : stretch.until;
      // 这一截里的一天：起头后面一点（不取正好在起头上的，那一刻算不算这一段要看小数的零头）
      const day = Math.min(start + Math.min(0.5, (end - start) / 2), lastDay - 1e-6);
      if (day > 0) spots.push({ id: stretch.id, day, entry: entryAt(bar, i, options.stopYears) });
    });
  });
  spots.push({ id: 'last', day: lastDay, entry: entryAt(bar, bar.stretches.length - 1, options.stopYears) });
  const problems: FitProblem[] = [];
  const missing = new Set<string>();
  const tightest: { pane: string; calm: boolean; first: number; second: number }[] = [];
  let checked = 0;
  const home = (pane: BarPane): boolean => pane.home;
  const placing = options.placing ?? 'fractional';
  // 同一串字、同一个字号只量一回；每一处印什么字只算一回（哪一种栏上都是那几样）
  const measured = new Map<string, { width: number; missing: string[] }>();
  const widthOf = (text: string, face: 'sans' | 'serif', size: number, spacing: number): number => {
    const key = `${face}|${size}|${spacing}|${text}`;
    let got = measured.get(key);
    if (!got) measured.set(key, (got = textWidth(text, options.fonts[face], size, spacing, placing)));
    got.missing.forEach((ch) => missing.add(ch));
    return got.width;
  };
  const said = spots.map((spot) => wordsAt(bar, spot.day, options.pictures === true));
  for (const calm of options.calm ? [false, true] : [false]) {
    for (const pane of panes) {
      const worst = { pane: pane.name, calm, first: Infinity, second: Infinity };
      const rooms = [false, true].map((entry) => roomsOf(pane, { steps, calm, entry }, options.fonts, placing));
      for (const [at, spot] of spots.entries()) {
        const room = rooms[spot.entry ? 1 : 0];
        const words = said[at];
        const pieces = [...(room.roomy && home(pane) ? [bar.name] : []), words.year, ...(room.age && words.age ? [words.age] : []), words.label];
        let first = (pieces.length - 1) * room.between * room.size;
        for (const piece of pieces) first += widthOf(piece, 'sans', room.size, room.spacing);
        const second = { width: widthOf(words.says, 'serif', 14, 0) };
        checked += 2;
        worst.first = Math.min(worst.first, room.when - first);
        worst.second = Math.min(worst.second, room.known - second.width);
        if (first > room.when + 0.01) problems.push({ pane: pane.name, calm, id: spot.id, line: 'first', text: pieces.join('　'), width: first, room: room.when });
        if (second.width > room.known + 0.01) problems.push({ pane: pane.name, calm, id: spot.id, line: 'second', text: words.says, width: second.width, room: room.known });
      }
      tightest.push(worst);
    }
  }
  return { problems, checked, missing: [...missing].sort(), tightest };
}

/** 停在第 index 段的时候第一行右头有没有进一站的入口（同 src/timebar/TimeBar.tsx 的那一句一个意思；每一站都有印的时候）。 */
export function entryAt(bar: ItineraryBar, index: number, stopYears: boolean): boolean {
  const stretch = bar.stretches[index];
  return stretch.group !== undefined && (!stopYears || stretch.look === 'stop');
}
