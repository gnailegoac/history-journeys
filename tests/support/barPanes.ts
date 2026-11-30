// 量过的六种摆全程沙盘、带着时间轴的栏（人物页的四种，首页另外的两种：tests/stage/support/standardPanes.ts），和每一种上时间轴的几个宽：
//   inner  时间轴那一条里面多宽（.stage-bar 的 clientWidth：栏宽，左右排的版面上少栏左边那一像素的边线）——程序照它定摆哪几样；
//   pad    那一条左右各垫多少（栏够 584 像素宽的 12，不到的 10）；
//   axis   轴画出来的那一截多宽（能按的那一条往两边各探出去一点，画出来的那一截两头各让出半个圆钮）。
// 数从样式表里读（src/styles/timebar.css），算法同 tests/unit/bar-scale.test.ts 的那一句是一个（那里查着最窄的是 526）。
// 行迹写了 sizes.steps 的，系统设了“减少动态效果”的时候轴也是这么宽（两头不另摆按钮）。

import { HOME_PANES, STANDARD_PANES } from '../stage/support/standardPanes';
import { STRIP_NARROW_BELOW_PX } from '../stage/support/stripSizes';
import { readBytes } from './readBytes';

/** 时间轴的样式表，去掉注释。 */
export const BAR_SHEET = new TextDecoder().decode(readBytes('src/styles/timebar.css')).replace(/\/\*[\s\S]*?\*\//g, '');

/** 样式表里一条规则的那几行（选择器要一字不差）。sheet 不写是时间轴的样式表。 */
export function ruleOf(selector: string, sheet: string = BAR_SHEET): string {
  const at = sheet.split('}').find((rule) => rule.split('{')[0].trim() === selector);
  if (at === undefined) throw new Error(`样式表里没有 ${selector} 这一条`);
  return at.split('{')[1];
}

/** 一条规则里一样东西写的是几像素（rem 照 16 像素算，em 照 em 像素算）。 */
export function pxOf(selector: string, property: string, sheet: string = BAR_SHEET, em = 16): number[] {
  const written = new RegExp(`(?:^|;|\\s)${property}:\\s*([^;]+);`).exec(ruleOf(selector, sheet))?.[1];
  if (written === undefined) throw new Error(`${selector} 里没有写 ${property}`);
  return written
    .trim()
    .split(/\s+/)
    .map((part) => (part.endsWith('rem') ? parseFloat(part) * 16 : part.endsWith('em') ? parseFloat(part) * em : parseFloat(part)));
}

export interface BarPane {
  /** 沙盘栏的大小（标准画面的名字）。 */
  name: string;
  /** 是不是首页的栏（首页上栏够宽的时候第一行最前面是人物的名字）。 */
  home: boolean;
  window: { width: number; height: number };
  /** 沙盘栏多宽（连边线）。 */
  pane: number;
  inner: number;
  pad: number;
  axis: number;
}

const TRACK_OUT_PX = -pxOf('.bar-track', 'margin')[1];
const AXIS_IN_PX = pxOf('.bar-axis', 'left')[0];

function barPane(pane: { name: string; window: { width: number; height: number }; size: { width: number } }, home: boolean): BarPane {
  const inner = pane.size.width - (pane.window.width >= 960 && pane.window.width > pane.window.height ? 1 : 0);
  // 宽的栏左右垫的是 --gap-3（12 像素，样式表里写的是这个名字）；窄的栏另写着 0.625rem
  const pad = pane.size.width >= STRIP_NARROW_BELOW_PX ? 12 : pxOf('.stage-pane:not(.is-wide) .bar', 'padding-left')[0];
  return { name: pane.name, home, window: pane.window, pane: pane.size.width, inner, pad, axis: inner - 2 * pad + 2 * TRACK_OUT_PX - 2 * AXIS_IN_PX };
}

/** 六种栏：人物页的四种，首页另外的两种（沙盘在上的两种窗口上首页和人物页是同一种栏）。 */
export const BAR_PANES: readonly BarPane[] = [...STANDARD_PANES.map((pane) => barPane(pane, false)), ...HOME_PANES.filter((pane) => !STANDARD_PANES.includes(pane)).map((pane) => barPane(pane, true))];
