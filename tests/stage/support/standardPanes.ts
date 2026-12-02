// 四种标准的画面：电脑、横着拿的平板、竖着拿的平板、竖着拿的大平板（docs/data-spec.md“题签摆在哪”）。
// 竖着拿的大平板（1024 × 1366，12.9 英寸的 iPad）有 960 像素以上宽，可它是竖着的，版面照竖着拿的平板排：沙盘在上，占屏幕高度的 56%。
// 每一种写四样：浏览器的窗口多大；这时沙盘栏多大；页面让沙盘上、下各留出多少（上面是一排按钮，下面是题记）。
// 后三个数是在浏览器里量出来的，只在这里写一次，两头都从这里取：
//   tests/stage/scene-strips.test.ts   在 Node 里照这几个数摆题签，一条也不能少；
//   tests/e2e/pane-boxes.spec.ts       到真的页面上再量一遍，量到的要和这里一样。
// 页面的样式动了这几个数（按钮高了、题记高了、栏宽变了），后一项就通不过：那时先想清楚是不是有意的，
// 有意的才改这里，然后题签的测试、定格图（STILLS_OUT=content/figures npm run stills）都要跟着重来。

import type { StageInsets } from '../../../src/stage/types';

export interface StandardPane {
  /** 名字就是沙盘栏的大小，印在测试的标题里。 */
  name: string;
  /** 浏览器的窗口（CSS 像素）。 */
  window: { width: number; height: number };
  /** 这时的沙盘栏（.stage-pane，连它的一像素边线）。 */
  size: { width: number; height: number };
  /** 页面让沙盘四边各留出多少。 */
  insets: StageInsets;
}

const leave = (top: number, bottom: number): StageInsets => ({ top, right: 0, bottom, left: 0 });

/**
 * 沙盘程序（和放定格图的那一个）拿到的画面有多大。它们量的是放画面的那一块里面（clientWidth × clientHeight），比沙盘栏少栏自己的那一条一像素的边线：
 *   左右排的版面（窗口有 960 像素以上宽，而且横着）边线在栏的左边，少的是宽：940 × 900 的栏里是 939 × 900；
 *   沙盘在上的版面边线在栏的下边，少的是高：768 × 573 的栏里是 768 × 572。
 * 题签的测试摆镜头、算题签指着的点、摆题签，用的都是这个数（2026-11-27 起；这以前用的是栏自己的大小，差的这一像素有时正好决定一条题签摆不摆得下）。
 * 四边留的空不变（那是从栏的上边、下边量的）。题签用大的还是小的不看它，看的还是栏自己的宽（页面量的是 offsetWidth）。
 * tests/e2e/pane-boxes.spec.ts 到真的页面上量放画面的那一块，量到的要和这里算的一样。
 */
export function engineSize(pane: Pick<StandardPane, 'window' | 'size'>): { width: number; height: number } {
  const sideBySide = pane.window.width >= 960 && pane.window.width > pane.window.height;
  return sideBySide ? { width: pane.size.width - 1, height: pane.size.height } : { width: pane.size.width, height: pane.size.height - 1 };
}

/**
 * 按钮下面多一行话的时候（放的是图片的那一档；写好了正文、还没有自己的沙盘的一站），上面要多留出那一行：
 * 沙盘栏的名字 → 上面留多少。四种标准的沙盘栏和下面 UPRIGHT_PANES 的几种都有。
 * tests/e2e/pane-boxes.spec.ts 到页面上量的也要是这几个数。
 */
export const NOTICE_ROW_TOP: Readonly<Record<string, number>> = {
  '940 × 900': 96,
  '584 × 768': 96,
  '768 × 573': 84,
  '1024 × 765': 84,
  '744 × 634': 84,
  '800 × 717': 84,
  '810 × 605': 84,
  '820 × 661': 84,
  '834 × 669': 84,
};

export const STANDARD_PANES: readonly StandardPane[] = [
  { name: '940 × 900', window: { width: 1440, height: 900 }, size: { width: 940, height: 900 }, insets: leave(62, 130) },
  { name: '584 × 768', window: { width: 1024, height: 768 }, size: { width: 584, height: 768 }, insets: leave(62, 130) },
  { name: '768 × 573', window: { width: 768, height: 1024 }, size: { width: 768, height: 573 }, insets: leave(54, 131) },
  { name: '1024 × 765', window: { width: 1024, height: 1366 }, size: { width: 1024, height: 765 }, insets: leave(54, 131) },
];

/**
 * 首页的沙盘栏，同样四种窗口上。首页摆的是人物页的那一栏、那一座全程沙盘，看的是头一节（全程）。
 * 宽屏上首页的文字栏比人物页的宽（窗口的 46%，最窄 464、最宽 640 像素），沙盘栏就窄一些：电脑上 800 × 900，
 * 横着拿的平板上 553 × 768（栏不到 584 像素宽，题记是窄的那一种，下面留的空就少；题签也是小的那一种）。沙盘在上的两种窗口上和人物页一模一样。
 * 这几个数也是在浏览器里量出来的：tests/e2e/pane-boxes.spec.ts 到首页上再量一遍；
 * tests/stage/route-views.test.ts 照它们查“全程”那一节的题签在首页上也都摆得下。
 */
export const HOME_PANES: readonly StandardPane[] = [
  { name: '800 × 900', window: { width: 1440, height: 900 }, size: { width: 800, height: 900 }, insets: leave(62, 130) },
  { name: '553 × 768', window: { width: 1024, height: 768 }, size: { width: 553, height: 768 }, insets: leave(62, 94) },
  STANDARD_PANES[2],
  STANDARD_PANES[3],
];

/**
 * 别的竖着拿的平板（不到 960 像素宽的几种常见的：7.9、10、10.2、10.9、11 英寸）。沙盘在上，占屏幕高度的 56%，上下留的空和 768 × 573 那一种一样；
 * 屏幕越扁，留给沙盘的那一块越矮，“全程”那一节的沙盘就越小，题签最挤——768 × 573 不是最挤的一种（最挤的是 810 × 605 上面多一行话的时候）。
 * tests/stage/route-views.test.ts 照它们查“全程”那一节的题签：一条不少，引线不超过 48 像素，站名不站到别的站那一边去；
 * tests/e2e/pane-boxes.spec.ts 到人物页上再量一遍这几个数。
 */
export const UPRIGHT_PANES: readonly StandardPane[] = [
  { name: '744 × 634', window: { width: 744, height: 1133 }, size: { width: 744, height: 634 }, insets: leave(54, 131) },
  { name: '800 × 717', window: { width: 800, height: 1280 }, size: { width: 800, height: 717 }, insets: leave(54, 131) },
  { name: '810 × 605', window: { width: 810, height: 1080 }, size: { width: 810, height: 605 }, insets: leave(54, 131) },
  { name: '820 × 661', window: { width: 820, height: 1180 }, size: { width: 820, height: 661 }, insets: leave(54, 131) },
  { name: '834 × 669', window: { width: 834, height: 1194 }, size: { width: 834, height: 669 }, insets: leave(54, 131) },
];

// ---------------------------------------------------------------- 带着时间轴的栏（人物页、首页）
//
// 人物页和首页的沙盘栏摆的是全程沙盘，题记上面多一条时间轴（96 像素，tokens.css 的 --stage-bar-h）。量到的样子：
//   左右排的版面（电脑、横着拿的平板）：栏还是那么大，下面多留 96 像素——沙盘的那一块矮了 96 像素；
//   沙盘在上的版面（竖着拿的平板）：栏高出 96 像素（屏幕的 56% 再加一条时间轴），下面也多留 96 像素——沙盘的那一块和没有时间轴时一样大。
// 所以下面的几组就是上面各组加上这一条。上面的各组一个数不动：一站自己的沙盘、还没有自己的沙盘的一站的页面（摆的是全程沙盘，没有时间轴）照它们查。
// tests/e2e/pane-boxes.spec.ts 到人物页、首页上量的要和这里一样；全程沙盘的定格图也是照这几种栏拍的（tests/e2e/still-layout.spec.ts）。

/** 时间轴那一条的高（像素）。 */
export const BAR_BAND_PX = 96;

/**
 * 读者在只放图片的时候点了“试试立体的沙盘”，按钮下面那一行话留着（“设备慢的话，可以换回图片”）。带着时间轴的栏上，这时候上面再多留这么多像素：
 * 小像（三十来像素高）站在最北边的那一处，整个都在这一行话的下面（stage.css 的 --notice-head）。
 */
export const NOTICE_HEAD_PX = 36;

/** 一种栏带上时间轴以后的样子。名字后面加“，带时间轴”（沙盘在上的那几种，名字里的高也是加高以后的）。 */
function withBar(pane: StandardPane): StandardPane {
  const wide = pane.window.width >= 960 && pane.window.width > pane.window.height;
  const size = wide ? pane.size : { width: pane.size.width, height: pane.size.height + BAR_BAND_PX };
  return { name: `${size.width} × ${size.height}，带时间轴`, window: pane.window, size, insets: leave(pane.insets.top, pane.insets.bottom + BAR_BAND_PX) };
}

/** 人物页的沙盘栏，四种标准的窗口上。 */
export const ROUTE_PANES: readonly StandardPane[] = STANDARD_PANES.map(withBar);
/** 首页的沙盘栏，同样四种窗口上（沙盘在上的两种和人物页的一模一样）。 */
export const ROUTE_HOME_PANES: readonly StandardPane[] = [withBar(HOME_PANES[0]), withBar(HOME_PANES[1]), ROUTE_PANES[2], ROUTE_PANES[3]];
/** 别的竖着拿的平板上人物页的沙盘栏。 */
export const ROUTE_UPRIGHT_PANES: readonly StandardPane[] = UPRIGHT_PANES.map(withBar);

// ---------------------------------------------------------------- 栏上边的那一排按钮
//
// 沙盘栏上边浮着一排按钮（src/ui/StagePane.tsx 的 .stage-controls）：左边是“古名／今名”的开关，挨着它一个按钮（摆着立体的沙盘时是
// “回到全程”；时间轴把全程沙盘带到一站的那一节以后是“回到这一段”，五个字，最宽），沙盘在上的版面上右边还有“收起沙盘”。
// 小像站到它们后面就看不见了：行迹的工具算“这一节装不装得下他”的时候要躲开它们（tests/support/itineraryViews.ts 的 holds）。
// 各占哪一块是在页面上量出来的，只在这里写一次：tests/e2e/pane-boxes.spec.ts 到带着时间轴的每一种栏上再量一遍，量到的每一条边同这里的差不出
// CONTROL_MARGIN_PX；照它算的时候每一块四边再各多算这么多（量到的数带着小数；发布流程的浏览器每个字取整像素摆，按钮可以宽出一点）。

/** 按钮那一排上的一样东西占的方块（像素，从放画面的那一块的左上角量——沙盘程序拿到的画面、小像在画面上的位置，都是从这个角量的）。 */
export interface ControlBox {
  /** 哪一样：names 是“古名／今名”的开关，reset 是它旁边的那个按钮，fold 是“收起沙盘”。 */
  name: 'names' | 'reset' | 'fold';
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 照这几块算小像是不是站在按钮后面的时候，每一块四边各多算这么多像素；页面上量到的每一条边同写下来的也差不出这么多。 */
export const CONTROL_MARGIN_PX = 2;

/** 那一排离画面的左边、上边（“收起沙盘”离右边）多远：左右排的版面，沙盘在上的版面。每一样都这么高。 */
const CONTROLS_EDGE_PX = { wide: 16, stacked: 8 } as const;
const CONTROL_HIGH_PX = 46;
/** 量到的宽：“古名／今名”的开关；它旁边的按钮写着“回到这一段”的时候（写“回到全程”的时候是 88.4）；“收起沙盘”。开关和按钮之间隔 8 像素。 */
const NAMES_WIDE_PX = 139.91;
const RESET_WIDE_PX = 104;
const FOLD_WIDE_PX = 88.41;
const CONTROLS_GAP_PX = 8;

/**
 * 这种栏上那一排按钮各占哪一块（量到的原数，没有多算）。左右排的版面（窗口有 960 像素以上宽，而且横着）上没有“收起沙盘”；
 * 沙盘在上的版面上它贴着右边。中间那个按钮照它在小像停着的时候会写的最宽的字算。
 */
export function topRowBoxes(pane: Pick<StandardPane, 'window' | 'size'>): ControlBox[] {
  const sideBySide = pane.window.width >= 960 && pane.window.width > pane.window.height;
  const edge = sideBySide ? CONTROLS_EDGE_PX.wide : CONTROLS_EDGE_PX.stacked;
  const row = { y0: edge, y1: edge + CONTROL_HIGH_PX };
  const boxes: ControlBox[] = [
    { name: 'names', x0: edge, x1: edge + NAMES_WIDE_PX, ...row },
    { name: 'reset', x0: edge + NAMES_WIDE_PX + CONTROLS_GAP_PX, x1: edge + NAMES_WIDE_PX + CONTROLS_GAP_PX + RESET_WIDE_PX, ...row },
  ];
  if (!sideBySide) boxes.push({ name: 'fold', x0: engineSize(pane).width - edge - FOLD_WIDE_PX, x1: engineSize(pane).width - edge, ...row });
  return boxes;
}

/** 带着时间轴的栏，按钮下面多一行话的时候上面留多少：和不带时间轴的那一种一样（栏的名字 → 上面留多少）。 */
export const ROUTE_NOTICE_ROW_TOP: Readonly<Record<string, number>> = Object.fromEntries(
  [...STANDARD_PANES, ...UPRIGHT_PANES].map((pane) => [withBar(pane).name, NOTICE_ROW_TOP[pane.name]] as const),
);
