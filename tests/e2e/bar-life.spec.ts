// 时间轴学的第二种人生，到真的页面上看一遍：段数多、一站分几截、公历纪日、带着 sizes 的行迹。仓库里还没有哪一位人物的行迹是这样的，
// 所以这里把苏轼的人物页（和首页）取他那一份行迹的那一个请求拦下来，换成编出来的长行迹（tests/support/madeUpLife.ts 现做的，
// 八站用的是他的八站的 id，这样圆点、入口都对得上他的全程沙盘）。页面、时间轴的那一段程序、样式表、字体都是真的；
// 只放图片（?tier=still）：不靠 WebGL，慢的机器上也一样。
// 查三件事：
//   一、在 Node 里算的“两行字放不放得下”（tests/support/barFit.ts）同浏览器里量的对得上：六种栏上各抽十几段，
//       第一行、第二行各有多少地方、各多宽，同算出来的差不到一个像素；
//   二、另一种画法：浅色的带子、实心的格子，没有路的线；圆点是那个函数给的那几个；
//   三、“上一段”“下一段”在第一行，平常和设了“减少动态效果”的时候都在，不压着旁边的东西，轴一样宽。
// 等的都是结果（expect.poll），不数画了几帧，不限定多少毫秒以内。

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Figure } from '../../src/domain/types';
import { awayBands, barDiscs, barScale, groupSpans } from '../../src/timebar/barScale';
import { wordsAt } from '../../src/timebar/barWords';
import { entryAt, fontsFor, roomsOf, textWidth } from '../support/barFit';
import { BAR_PANES } from '../support/barPanes';
import type { BarPane } from '../support/barPanes';
import { madeUpBar } from '../support/madeUpLife';
import { readBytes } from '../support/readBytes';
import { fontsReady, stagePane } from './helpers';

const FIGURE_ID = 'su-shi';
const figure = JSON.parse(new TextDecoder().decode(readBytes(`content/figures/${FIGURE_ID}/figure.json`))) as Figure;
/** 编出来的长行迹，八站是他的八站。 */
const bar = madeUpBar({ stops: figure.stops.map((stop) => stop.id) });
const scale = barScale(bar);
const fonts = fontsFor(FIGURE_ID);
const startOf = (i: number): number => (i === 0 ? 0 : bar.stretches[i - 1].until);
/** 抽出来量的各段（第几段）：每隔二十三段一段，再加“在哪”最长的两段。 */
const SAMPLE = (() => {
  const picked = new Set<number>();
  for (let i = 1; i < bar.stretches.length; i += 23) picked.add(i);
  [...bar.stretches.keys()].sort((a, b) => bar.stretches[b].label.length - bar.stretches[a].label.length).slice(0, 2).forEach((i) => picked.add(i));
  return [...picked].sort((a, b) => a - b);
})();

// 取他那一份行迹的请求换成编出来的那一份（每一条测试的页面上都换）
test.beforeEach(async ({ page }) => {
  await page.route(/\/assets\/itinerary\.bar-[^/]*\.js$/, (route) => route.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify(bar)};` }));
});

/** 打开页面（这种栏的窗口，系统设没设“减少动态效果”），等时间轴画出来。 */
async function open(page: Page, pane: BarPane, options: { calm?: boolean } = {}): Promise<void> {
  // 先离开上一回的页面：同一个地址只差“#”后面的话不算重新打开，时间轴记着的日子、设没设“减少动态效果”都还是上一回的
  await page.goto('about:blank');
  await page.setViewportSize(pane.window);
  await page.emulateMedia({ reducedMotion: options.calm ? 'reduce' : 'no-preference' });
  await page.goto(`/?tier=still#/${pane.home ? '' : FIGURE_ID}`);
  await expect(stagePane(page)).toHaveAttribute('data-stage-picture', 'still', { timeout: 60_000 });
  await expect(page.locator('.bar-axis svg')).toHaveCount(1);
  await fontsReady(page);
}

/** 第一行、第二行现在各有多少地方、里面的字各多宽（连着两次量到一样才算数）。 */
async function measure(page: Page): Promise<{ label: string; says: string; whenRoom: number; whenWide: number; knownRoom: number; knownWide: number; cut: boolean }> {
  const read = () =>
    page.evaluate(() => {
      const when = document.querySelector('.bar-when') as HTMLElement;
      const known = document.querySelector('.bar-known') as HTMLElement;
      const spans = [...when.querySelectorAll('span')];
      const first = spans[0].getBoundingClientRect();
      const label = when.querySelector('.bar-label') as HTMLElement;
      // “在哪”那一块里的字多宽：照字量（那一块自己可能被截短）
      const range = document.createRange();
      range.selectNodeContents(label);
      const says = document.createRange();
      says.selectNodeContents(known);
      return {
        label: label.textContent ?? '',
        says: known.textContent ?? '',
        whenRoom: when.getBoundingClientRect().width,
        whenWide: label.getBoundingClientRect().left + range.getBoundingClientRect().width - first.left,
        knownRoom: known.getBoundingClientRect().width,
        knownWide: says.getBoundingClientRect().width,
        cut: label.scrollWidth > label.clientWidth || known.scrollWidth > known.clientWidth,
      };
    });
  let last = await read();
  for (let tries = 0; tries < 40; tries++) {
    await page.waitForTimeout(80);
    const now = await read();
    if (JSON.stringify(now) === JSON.stringify(last)) return now;
    last = now;
  }
  throw new Error('两行字的大小一直在变，量不准');
}

/** 在 Node 里算的：停在第 index 段起头的时候，这种栏上两行各有多少地方、各多宽。 */
function reckoned(pane: BarPane, index: number, calm: boolean): { whenRoom: number; whenWide: number; knownRoom: number; knownWide: number } {
  const room = roomsOf(pane, { steps: true, calm, entry: entryAt(bar, index, false) }, fonts);
  const words = wordsAt(bar, startOf(index) + 0.01);
  const pieces = [...(room.roomy && pane.home ? [bar.name] : []), words.year, ...(room.age && words.age ? [words.age] : []), words.label];
  // 最后一个字后面的字距不算在“字多宽”里（量的时候照字量，那一截空在字的外面）
  const whenWide = pieces.reduce((sum, piece) => sum + textWidth(piece, fonts.sans, room.size, room.spacing).width, 0) + (pieces.length - 1) * room.between * room.size - room.spacing * room.size;
  return { whenRoom: room.when, whenWide, knownRoom: room.known, knownWide: textWidth(words.says, fonts.serif, 14).width };
}

test('编出来的长行迹摆在真的页面上，六种栏：抽出来的各段，第一行、第二行各有多少地方、各多宽，同在 Node 里照字体文件和样式表算的差不到一个像素；设了“减少动态效果”的也一样', async ({ page }) => {
  test.setTimeout(600_000);
  /** 量到的同算出来的最多差多少（像素）：第一行的地方、第一行的字、第二行的地方、第二行的字。 */
  const worst = [0, 0, 0, 0];
  let measuredSpots = 0;
  for (const calm of [false, true]) {
    for (const pane of BAR_PANES) {
      await open(page, pane, { calm });
      await page.locator('.bar-track').focus();
      let at = 0;
      for (const index of SAMPLE) {
        // 翻页键一下到下一段的起头
        for (; at < index; at++) await page.keyboard.press('PageUp');
        await expect.poll(async () => (await measure(page)).label, { message: `${pane.name} 第 ${index} 段` }).toBe(bar.stretches[index].label);
        const got = await measure(page);
        const want = reckoned(pane, index, calm);
        const where = `${pane.name}${pane.home ? '（首页）' : ''}${calm ? '，减少动态效果' : ''}，${bar.stretches[index].id}`;
        expect(got.says, where).toBe(bar.stretches[index].says);
        expect(Math.abs(got.whenRoom - want.whenRoom), `${where}：第一行的地方量到 ${got.whenRoom}，算的是 ${want.whenRoom}`).toBeLessThan(1);
        expect(Math.abs(got.whenWide - want.whenWide), `${where}：第一行的字量到 ${got.whenWide}，算的是 ${want.whenWide}`).toBeLessThan(1);
        expect(Math.abs(got.knownRoom - want.knownRoom), `${where}：第二行的地方量到 ${got.knownRoom}，算的是 ${want.knownRoom}`).toBeLessThan(1);
        expect(Math.abs(got.knownWide - want.knownWide), `${where}：第二行的字量到 ${got.knownWide}，算的是 ${want.knownWide}`).toBeLessThan(1);
        // 算出来放得下的，页面上也没有截
        if (want.whenWide <= want.whenRoom && want.knownWide <= want.knownRoom) expect(got.cut, where).toBe(false);
        [got.whenRoom - want.whenRoom, got.whenWide - want.whenWide, got.knownRoom - want.knownRoom, got.knownWide - want.knownWide].forEach((off, k) => (worst[k] = Math.max(worst[k], Math.abs(off))));
        measuredSpots += 1;
      }
    }
  }
  console.log(`  量了 ${measuredSpots} 处（六种栏，平常和减少动态效果，各 ${SAMPLE.length} 段）；量到的同算出来的最多差：第一行的地方 ${worst[0].toFixed(2)}，第一行的字 ${worst[1].toFixed(2)}，第二行的地方 ${worst[2].toFixed(2)}，第二行的字 ${worst[3].toFixed(2)} 像素`);
});

test('另一种画法和圆点：六种栏上只有实心的格子和浅色的带子，没有路的线、白底的格子、空着的虚线格子；一截一道线；圆点是那个函数给的那几个，在它说的地方', async ({ page }) => {
  test.setTimeout(240_000);
  const runs = groupSpans(scale);
  for (const pane of BAR_PANES) {
    await open(page, pane);
    await expect.poll(() => page.locator('.bar-axis').evaluate((el) => el.clientWidth), { message: pane.name }).toBe(pane.axis);
    const drawn = await page.evaluate(() => ({
      stays: document.querySelectorAll('.bar-axis rect.bar-stay').length,
      aways: [...document.querySelectorAll('.bar-axis rect.bar-away')].map((rect) => [Number(rect.getAttribute('y')), Number(rect.getAttribute('height')), getComputedStyle(rect).fill]),
      others: document.querySelectorAll('.bar-axis .bar-road, .bar-axis .bar-quiet, .bar-axis .bar-off').length,
      spans: document.querySelectorAll('.bar-axis .bar-span').length,
      stayFill: getComputedStyle(document.querySelector('.bar-axis rect.bar-stay') as Element).fill,
      discs: [...document.querySelectorAll('.bar-track .bar-disc')].map((disc) => [disc.textContent, (disc as HTMLElement).style.left]),
    }));
    expect(drawn.stays, pane.name).toBe(scale.blocks.filter((block) => block.look === 'stop').length);
    expect(drawn.aways.length, pane.name).toBe(awayBands(scale).length);
    expect(drawn.others, pane.name).toBe(0);
    expect(drawn.spans, pane.name).toBe(11);
    // 带子只有格子一半高，颜色同实心的格子不一样
    for (const [y, height, fill] of drawn.aways) {
      expect([y, height], pane.name).toEqual([25.75, 5.5]);
      expect(fill, pane.name).not.toBe(drawn.stayFill);
    }
    const discs = barDiscs(runs, pane.axis / scale.total, pane.axis);
    const marks = Object.fromEntries(figure.stops.map((stop, i) => [stop.id, '一二三四五六七八'[i]]));
    expect(drawn.discs, pane.name).toEqual(discs.map((disc) => [marks[disc.stop], `${Math.round(disc.x * 10) / 10}px`]));
  }
});

test('“上一段”“下一段”在第一行：平常和设了“减少动态效果”的时候都在，同“图例”一排，一样高，不压着第一行的字、不压着“图例”，能点的地方 44 像素高；轴的两头没有按钮，轴一样宽；按一下走一段', async ({ page }) => {
  test.setTimeout(240_000);
  for (const calm of [false, true]) {
    for (const pane of [BAR_PANES[0], BAR_PANES[5]]) {
      await open(page, pane, { calm });
      const where = `${pane.name}${calm ? '，减少动态效果' : ''}`;
      await expect(page.locator('.bar-hop')).toHaveText(['上一段', '下一段']);
      await expect(page.locator('.bar-step')).toHaveCount(0);
      await expect(page.locator('.bar-play')).toHaveCount(calm ? 0 : 1);
      await expect.poll(() => page.locator('.bar-axis').evaluate((el) => el.clientWidth), { message: where }).toBe(pane.axis);
      const boxes = await page.evaluate(() => {
        const box = (selector: string, n = 0) => {
          const el = document.querySelectorAll(selector)[n];
          const b = el.getBoundingClientRect();
          return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
        };
        const hop = document.querySelector('.bar-hop') as Element;
        const tap = getComputedStyle(hop, '::after');
        return { when: box('.bar-when'), prev: box('.bar-hop', 0), next: box('.bar-hop', 1), note: box('.bar-note'), tapHeight: parseFloat(tap.height), track: box('.bar-track') };
      });
      // 一排：上下同“图例”一样；从左到右是第一行的字、上一段、下一段、图例，一样不压着一样
      expect([boxes.prev.top, boxes.prev.bottom, boxes.next.top, boxes.next.bottom], where).toEqual([boxes.note.top, boxes.note.bottom, boxes.note.top, boxes.note.bottom]);
      expect(boxes.prev.left, where).toBeGreaterThanOrEqual(boxes.when.right);
      expect(boxes.next.left, where).toBeGreaterThanOrEqual(boxes.prev.right);
      expect(boxes.note.left, where).toBeGreaterThanOrEqual(boxes.next.right);
      expect(boxes.tapHeight, where).toBe(44);
      // 在轴的上面，不在轴的两头
      expect(boxes.prev.bottom, where).toBeLessThanOrEqual(boxes.track.top);
      // 按“下一段”：到第二段；再按“上一段”：回到头一段的起头
      await page.locator('.bar-hop').nth(1).click();
      await expect(page.locator('.bar-label')).toHaveText(bar.stretches[1].label);
      await page.locator('.bar-hop').nth(0).click();
      await expect(page.locator('.bar-label')).toHaveText(bar.first.label);
    }
  }
});

test('入口有时有、有时没有，“上一段”“下一段”和“图例”不跟着左右挪：鼠标停在“下一段”原来的地方一下一下按，每一下走一段（入口排在它们左边；排在右边的话，它一没有，这两块就往右跳，第二下按到的是“上一段”）', async ({ page }) => {
  test.setTimeout(240_000);
  // 第二、三段不算在哪一站讲的年月里：停在它们上面的时候没有入口，前后各段都有（这一页的全程沙盘上，落在一站年月里的每一段都有入口）
  const mixed: typeof bar = { ...bar, stretches: bar.stretches.map((stretch, i) => (i === 1 || i === 2 ? (({ group: _gone, ...rest }) => rest)(stretch) : stretch)) };
  expect(mixed.stretches.slice(0, 6).map((stretch) => stretch.group !== undefined)).toEqual([true, false, false, true, true, true]);
  // 后注册的先接：这一条的页面上换成这一份
  await page.route(/\/assets\/itinerary\.bar-[^/]*\.js$/, (route) => route.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify(mixed)};` }));
  /** “上一段”“下一段”“图例”三块各在哪（连着两次量到一样才算数）。 */
  const read = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.bar-hop, .bar-note')].map((el) => {
        const b = el.getBoundingClientRect();
        return [b.left, b.right, b.top, b.bottom].map((v) => Math.round(v * 100) / 100);
      }),
    );
  const settled = async (): Promise<number[][]> => {
    let last = await read();
    for (let tries = 0; tries < 40; tries++) {
      await page.waitForTimeout(80);
      const now = await read();
      if (JSON.stringify(now) === JSON.stringify(last)) return now;
      last = now;
    }
    throw new Error('那三块的位置一直在变，量不准');
  };
  for (const pane of [BAR_PANES[0], BAR_PANES[5]]) {
    await open(page, pane);
    await expect(page.locator('.bar-label')).toHaveText(mixed.first.label);
    await expect(page.locator('.bar-enter')).toHaveCount(1);
    const before = await settled();
    expect(before.length, pane.name).toBe(3);
    // 入口在这三块的左边
    const enter = await page.locator('.bar-enter').evaluate((el) => el.getBoundingClientRect().right);
    expect(enter, pane.name).toBeLessThanOrEqual(before[0][0]);
    // “下一段”的正中：以后每一下都按在这同一个地方
    const [x, y] = [(before[1][0] + before[1][1]) / 2, (before[1][2] + before[1][3]) / 2];
    for (let k = 1; k <= 5; k++) {
      await page.mouse.click(x, y);
      const where = `${pane.name}，第 ${k} 下`;
      await expect(page.locator('.bar-known'), where).toHaveText(mixed.stretches[k].says);
      await expect(page.locator('.bar-label'), where).toHaveText(mixed.stretches[k].label);
      await expect(page.locator('.bar-enter'), where).toHaveCount(mixed.stretches[k].group === undefined ? 0 : 1);
      // 入口来了、走了，这三块都在原地
      await expect.poll(read, { message: where }).toEqual(before);
    }
  }
});
