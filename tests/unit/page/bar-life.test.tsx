// 时间轴真的那一段程序（src/timebar/TimeBar）照“第二种人生”的行迹画出来的东西：用假 DOM（miniDom.ts）在 Node 里把它直接摆上
//（不经人物页：这两份行迹不是哪一位进了仓库的人物的）。行迹是编出来的两份——短的一份（tests/content/fixtures/gregorian/ 里工具做的，
// 十一段）和长的一份（tests/support/madeUpLife.ts 现做的，二百七十二段）——再加苏轼的那一份作对照：新添的字段他一样也没有，
// 画出来的要是原来的样子。沙盘栏在这里只是一个带着那几个属性的空壳；假的页面不排版，时间轴的那一条和轴多宽由这里说。
// 这个文件自己一个进程。
import { describe, expect, it } from 'vitest';
import type { ItineraryBar } from '../../../src/domain/itinerary';
import type { BarProps } from '../../../src/stage/types';
import { noteLines } from '../../../src/timebar/BarNote';
import { awayBands, barDiscs, barScale, groupSpans } from '../../../src/timebar/barScale';
import { BAR_PANES, BAR_SHEET, pxOf, ruleOf } from '../../support/barPanes';
import { madeUpBar, madeUpSections } from '../../support/madeUpLife';
import { readBytes } from '../../support/readBytes';
import { installMiniDom, MiniElement } from './miniDom';

const doc = installMiniDom('?bar=0');
const win = (globalThis as any).window;
const g = globalThis as any;

/** 时间轴的那一条里面多宽、轴画出来的那一截多宽（假的页面不排版：这里说多少就是多少）。 */
g.__barBox = { inner: 939, axis: 909 };
const plainWidth = Object.getOwnPropertyDescriptor(MiniElement.prototype, 'clientWidth')!.get!;
Object.defineProperty(MiniElement.prototype, 'clientWidth', {
  configurable: true,
  get(this: MiniElement) {
    const names = this.className.split(' ');
    return names.includes('stage-bar') ? g.__barBox.inner : names.includes('bar-axis') ? g.__barBox.axis : plainWidth.call(this);
  },
});
/** 系统设没设“减少动态效果”。 */
g.__calm = false;
win.matchMedia = (query: string) => ({ matches: g.__calm && query.includes('prefers-reduced-motion'), addEventListener: () => {}, removeEventListener: () => {} });

const { act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { TimeBar } = await import('../../../src/timebar/TimeBar');

const readJson = <T,>(path: string): T => JSON.parse(new TextDecoder().decode(readBytes(path))) as T;
const su = readJson<ItineraryBar>('content/figures/su-shi/itinerary.bar.json');
const suRoute = readJson<{ sections: { heading: string; stop?: string }[] }>('content/figures/su-shi/scenes/route.json');
const walker = readJson<ItineraryBar>('tests/content/fixtures/gregorian/figures/walker/itinerary.bar.json');
const walkerRoute = readJson<{ sections: { heading: string; stop?: string }[] }>('tests/content/fixtures/gregorian/figures/walker/scenes/route.json');
const long = madeUpBar();
const longSections = madeUpSections();

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const settle = (ms = 30) => act(async () => void (await sleep(ms)));
const NUM = '一二三四五六七八九十';

let mounted = 0;
interface Mounted {
  band: MiniElement;
  pane: MiniElement;
  goals: string[];
  q: (selector: string) => MiniElement | null;
  all: (selector: string) => MiniElement[];
  unmount: () => Promise<void>;
}
/**
 * 把时间轴摆上：bar 是行迹，sections 是全程沙盘的各节；stopYears 是这座沙盘写没写 roads.stopShows: "stop-years"；
 * day 是从第几天起（地址里的 ?bar=）；pictures 是这一栏放着的是不是图片。每一回是一座新的“沙盘”（日子不带到下一回）。
 */
async function mount(bar: ItineraryBar, sections: readonly { heading: string; stop?: string }[], options: { stopYears?: boolean; day?: number; pictures?: boolean; home?: boolean } = {}): Promise<Mounted> {
  win.location.search = `?bar=${options.day ?? 0}`;
  win.location.hash = options.home ? '#/' : '#/someone';
  const pane = doc.createElement('div');
  pane.className = 'stage-pane';
  pane.setAttribute('data-stage-state', 'ready');
  pane.setAttribute('data-stage-picture', options.pictures ? 'still' : 'table');
  pane.setAttribute('data-stage-section', sections[0].heading);
  const band = doc.createElement('div');
  band.className = 'stage-bar';
  pane.appendChild(band);
  doc.body.appendChild(pane);
  const stops = [...new Set(bar.stretches.flatMap((stretch) => (stretch.group ? [stretch.group] : [])))];
  // 印：照各站在各节里的先后编号；头两站算写好了的
  const order = sections.flatMap((section) => (section.stop ? [section.stop] : []));
  const marks: NonNullable<BarProps['marks']> = Object.fromEntries(stops.map((stop) => [stop, { label: NUM[order.indexOf(stop)], href: `#/someone/${stop}`, written: order.indexOf(stop) < 2, title: `第${NUM[order.indexOf(stop)]}站，${stop}` }]));
  const table = { kind: 'route', key: `编的/${++mounted}`, scene: { sections, roads: options.stopYears ? { stopShows: 'stop-years' } : {} } } as unknown as BarProps['table'];
  const goals: string[] = [];
  const root = createRoot(band as any);
  await act(async () => root.render(<TimeBar bar={bar} table={table} marks={marks} slot={{ current: { view: null } }} onGoal={(heading) => void goals.push(heading)} />));
  await settle();
  return {
    band,
    pane,
    goals,
    q: (selector) => band.querySelector(selector),
    all: (selector) => band.querySelectorAll(selector),
    unmount: async () => {
      await act(async () => root.unmount());
      pane.remove?.();
    },
  };
}
/** 一个 SVG 的东西身上的一个数。 */
const num = (el: MiniElement, name: string): number => Number(el.getAttribute(name));

describe('轴的另一种画法（sizes.band）：两次住在站里之间的各段连成浅色的一条', () => {
  it('编出来的长行迹，六种栏上：住在站里的各段是实心的格子（再窄也有 1 像素），别的连成浅色的带子，只有格子一半高、上下居中；路的线、白底的格子、空着的虚线格子一样也不画；两道斜线只在够 10 像素宽的实心格子上', async () => {
    const scale = barScale(long);
    const stays = scale.blocks.filter((block) => block.look === 'stop');
    const aways = awayBands(scale);
    // 浅色的一条一条：头尾相接地把不是“住在站里”的各段正好盖住，一条里面没有住在站里的一段，两条之间正好是住在站里的各段
    expect(aways.length).toBeGreaterThan(50);
    for (const away of aways) {
      const inside = scale.blocks.filter((block) => block.u0 >= away.u0 - 1e-9 && block.u1 <= away.u1 + 1e-9);
      expect(inside.length, String(away.first)).toBeGreaterThan(0);
      expect(inside.every((block) => block.look !== 'stop'), String(away.first)).toBe(true);
      expect(inside[0].index, String(away.first)).toBe(away.first);
      expect([inside[0].u0, inside[inside.length - 1].u1]).toEqual([away.u0, away.u1]);
    }
    expect(aways.reduce((sum, away) => sum + scale.blocks.filter((block) => block.u0 >= away.u0 - 1e-9 && block.u1 <= away.u1 + 1e-9).length, 0) + stays.length).toBe(scale.blocks.length);
    for (const pane of BAR_PANES) {
      g.__barBox = { inner: pane.inner, axis: pane.axis };
      const page = await mount(long, longSections, { stopYears: true });
      try {
        const px = pane.axis / scale.total;
        const drawnStays = page.all('rect.bar-stay');
        const drawnAways = page.all('rect.bar-away');
        expect(drawnStays.length, pane.name).toBe(stays.length);
        expect(drawnAways.length, pane.name).toBe(aways.length);
        for (const name of ['.bar-road', '.bar-quiet', '.bar-off']) expect(page.all(name).length, `${pane.name} ${name}`).toBe(0);
        // 实心的格子：从 23 到 34（11 像素高），至少 1 像素宽，在它那一格里面
        drawnStays.forEach((rect, i) => {
          expect([num(rect, 'y'), num(rect, 'height')], pane.name).toEqual([23, 11]);
          expect(num(rect, 'width'), `${pane.name} ${stays[i].id}`).toBeGreaterThanOrEqual(1);
          expect(num(rect, 'x'), `${pane.name} ${stays[i].id}`).toBeCloseTo(Math.round(stays[i].u0 * px * 10) / 10 + 0.5, 6);
        });
        // 浅色的带子：5.5 像素高，上下居中（25.75 到 31.25），至少 1 像素宽，从那一条的左头到右头、两头各留半个像素
        drawnAways.forEach((rect, i) => {
          expect([num(rect, 'y'), num(rect, 'height')], pane.name).toEqual([25.75, 5.5]);
          const x0 = Math.round(aways[i].u0 * px * 10) / 10;
          const x1 = Math.round(aways[i].u1 * px * 10) / 10;
          expect(num(rect, 'x'), `${pane.name} 第 ${i} 条`).toBeCloseTo(x0 + 0.5, 6);
          expect(num(rect, 'width'), `${pane.name} 第 ${i} 条`).toBeCloseTo(Math.max(1, x1 - x0 - 1), 6);
        });
        // 两道斜线：正是够 10 像素宽的那几个实心格子，每一种栏上至少有一个
        const wide = stays.filter((block) => (block.u1 - block.u0) * px >= 10);
        expect(page.all('.bar-squeeze').length, pane.name).toBe(wide.length);
        expect(wide.length, pane.name).toBeGreaterThan(0);
        expect(page.all('.bar-squeeze.is-quiet').length, pane.name).toBe(0);
        // 一截一道线，十一道；圆点照那个函数摆
        expect(page.all('.bar-span').length, pane.name).toBe(11);
        const discs = barDiscs(groupSpans(scale), px, pane.axis);
        expect(page.all('.bar-track .bar-disc').map((disc) => [disc.textContent, disc.style.left]), pane.name).toEqual(
          discs.map((disc) => [NUM[Number(disc.stop.slice(1)) - 1], `${Math.round(disc.x * 10) / 10}px`]),
        );
      } finally {
        await page.unmount();
      }
    }
  });

  it('一格比它两边留的缝还窄的时候，住在站里的一段也画 1 像素宽（哪一种画法都是）', async () => {
    // 一份很短的行迹，摆在很窄的轴上：住在站里的一格只有 0.6 像素宽
    const tiny: ItineraryBar = {
      day0: '1800-01-01',
      name: '编出来的人',
      years: [[1800, '', 0, 0]],
      first: { label: '生在东明', says: '从这里起' },
      last: { label: '在东明去世', says: '到这里完' },
      stretches: [
        { id: 'a', look: 'road', label: '到东明的路上', says: '匀着走的', until: 10, group: 'm1', ways: ['w'], dashed: [false] },
        { id: 'b', look: 'stop', label: '在东明', says: '住下来', until: 40, group: 'm1', place: 'p-m1' },
        { id: 'c', look: 'road', label: '到西白的路上', says: '匀着走的', until: 50, ways: ['w2'], dashed: [false] },
        { id: 'd', look: 'road', label: '到北新的路上', says: '匀着走的', until: 60, ways: ['w3'], dashed: [false] },
      ],
    };
    g.__barBox = { inner: 20, axis: 3.6 };
    const page = await mount(tiny, [{ heading: '全程' }, { heading: '东明', stop: 'm1' }]);
    try {
      // 一共 18 个单位，轴 3.6 像素：住在站里的那一格 3 个单位，0.6 像素
      const stay = page.all('rect.bar-stay');
      expect(stay.length).toBe(1);
      expect(num(stay[0], 'width')).toBe(1);
    } finally {
      await page.unmount();
    }
  });

  it('没有写 sizes.band 的（苏轼的那一份）照原来的画法：每一段一样东西——路是线，住在站里是实心的格子，别的是白底的格子、空着的虚线格子——没有浅色的带子', async () => {
    g.__barBox = { inner: 939, axis: 909 };
    const page = await mount(su, suRoute.sections);
    try {
      const count = (look: string): number => su.stretches.filter((stretch) => stretch.look === look).length;
      expect(page.all('.bar-away').length).toBe(0);
      expect(page.all('.bar-road').length).toBe(count('road'));
      expect(page.all('rect.bar-stay').length).toBe(count('stop'));
      expect(page.all('.bar-quiet').length).toBe(count('quiet'));
      expect(page.all('.bar-off').length).toBe(count('off'));
      expect(page.all('.bar-span').length).toBe(8);
      expect(page.all('.bar-track .bar-disc').length).toBe(8);
    } finally {
      await page.unmount();
    }
  });
});

describe('公历的行迹画出来的第一行和刻度', () => {
  it('第一行是年份、周岁、在哪三样；过第一个生日以前岁数那一样是“不满1岁”；轴下面的年份是整十的公元年，没有哪两样东西用了同一个 key', async () => {
    const complaints: string[] = [];
    const error = console.error;
    console.error = (...args: unknown[]) => void complaints.push(args.map(String).join(' '));
    g.__barBox = { inner: 939, axis: 909 };
    try {
      const born = await mount(walker, walkerRoute.sections, { stopYears: true, day: 0 });
      expect(born.all('.bar-when span').map((span) => span.textContent)).toEqual(['1799年', '不满1岁', walker.first.label]);
      expect(born.q('.bar-track')!.getAttribute('aria-valuetext')).toBe(`1799年，不满1岁，${walker.first.label}。${walker.first.says}。`);
      // 点开“图例”，最前面的那一行也是这三样
      await act(async () => born.q('.bar-note')!.click());
      expect(born.all('.bar-now-when span').map((span) => span.textContent)).toEqual(['1799年', '不满1岁', walker.first.label]);
      await born.unmount();
      const later = await mount(walker, walkerRoute.sections, { stopYears: true, day: 800 });
      expect(later.all('.bar-when span').map((span) => span.textContent)).toEqual(['1801年', '2岁', '在丑泉']);
      expect(later.q('.bar-track')!.getAttribute('aria-valuetext')).toBe('1801年，2岁，在丑泉。5月6日到，住了三个多月，8月20日离开。');
      await later.unmount();
      // 首页上栏够宽的时候最前面是人物的名字
      const home = await mount(long, longSections, { stopYears: true, day: 9000, home: true });
      expect(home.all('.bar-when span')[0].textContent).toBe(long.name);
      expect(home.all('.bar-when span').length).toBe(4);
      // 刻度九道（1751，1760 到 1830），写出来的年份两个之间不少于 40 像素
      expect(home.all('.bar-tick').length).toBe(9);
      const shown = home.all('.bar-year');
      expect(shown[0].textContent).toBe('1751');
      expect(shown.map((year) => year.textContent).every((text) => text === '1751' || Number(text) % 10 === 0)).toBe(true);
      for (let i = 1; i < shown.length; i++) expect(parseFloat(shown[i].style.left) - parseFloat(shown[i - 1].style.left)).toBeGreaterThanOrEqual(40);
      await home.unmount();
    } finally {
      console.error = error;
    }
    expect(complaints.filter((line) => line.includes('same key'))).toEqual([]);
  });
});

describe('进一站的入口什么时候有', () => {
  /** 第 i 段中间的一天。 */
  const mid = (bar: ItineraryBar, i: number): number => Math.floor(((i === 0 ? 0 : bar.stretches[i - 1].until) + bar.stretches[i].until) / 2);

  it('全程沙盘写了 roads.stopShows: "stop-years" 的：只在他住在这一站的一段上有（“进第N站”，通到那一站）；在路上、在别的地方的时候没有，虽然还在这一站讲的年月里', async () => {
    g.__barBox = { inner: 939, axis: 909 };
    // 编出来的短的一份：s01 住在子城，s02 去丑泉的路上（丑泉讲的年月），s03 住在丑泉，s06 在寅镇（子城讲的年月里，不在子城）
    const cases: [number, string | null][] = [
      [0, 'zi'],
      [1, null],
      [2, 'chou'],
      [5, null],
      [8, null],
      [9, null],
      [10, 'zi'],
    ];
    for (const [index, stop] of cases) {
      const page = await mount(walker, walkerRoute.sections, { stopYears: true, day: mid(walker, index) });
      try {
        expect(page.q('.bar')!.getAttribute('data-bar-stop'), walker.stretches[index].id).toBe(walker.stretches[index].group ?? null);
        const enter = page.q('.bar-enter');
        if (stop === null) expect(enter, walker.stretches[index].id).toBeNull();
        else {
          expect(enter?.getAttribute('href'), walker.stretches[index].id).toBe(`#/someone/${stop}`);
          expect(enter?.textContent).toBe(`进第${stop === 'zi' ? '一' : '二'}站`);
          expect(enter?.getAttribute('aria-label')).toBe(`进这一站：第${stop === 'zi' ? '一' : '二'}站，${stop}`);
        }
      } finally {
        await page.unmount();
      }
    }
    // 长的那一份：有入口的正是住在站里的各段
    for (const index of [0, 1, 2, 3, 4, 13, 14, 15]) {
      const page = await mount(long, longSections, { stopYears: true, day: mid(long, index) });
      try {
        expect(page.q('.bar-enter') !== null, long.stretches[index].id).toBe(long.stretches[index].look === 'stop');
      } finally {
        await page.unmount();
      }
    }
  });

  it('没有写的（同一份行迹摆在没有写 stop-years 的沙盘上；苏轼的沙盘就没有写）：落在这一站讲的年月里的每一段都有，同原来一样', async () => {
    g.__barBox = { inner: 939, axis: 909 };
    for (const index of [0, 1, 2, 5, 8, 9, 10]) {
      const page = await mount(walker, walkerRoute.sections, { stopYears: false, day: mid(walker, index) });
      try {
        expect(page.q('.bar-enter')?.getAttribute('href'), walker.stretches[index].id).toBe(`#/someone/${walker.stretches[index].group}`);
      } finally {
        await page.unmount();
      }
    }
    // 苏轼的：落在一站年月里的路上的一段有入口，不在哪一站年月里的没有
    const road = su.stretches.findIndex((stretch) => stretch.look === 'road' && stretch.group !== undefined);
    const outside = su.stretches.findIndex((stretch, i) => i > 0 && stretch.group === undefined);
    const onRoad = await mount(su, suRoute.sections, { day: mid(su, road) });
    expect(onRoad.q('.bar-enter')?.getAttribute('href')).toBe(`#/someone/${su.stretches[road].group}`);
    await onRoad.unmount();
    const away = await mount(su, suRoute.sections, { day: mid(su, outside) });
    expect(away.q('.bar-enter')).toBeNull();
    await away.unmount();
  });
});

describe('点开“图例”：行迹自己的句子', () => {
  it('编出来的长行迹：点开是九句，头一句是它自己说小像的那一句，没有讲农历年和括号的那一句；最前面是这一段的年份、周岁、在哪和那一句话；放着图片的时候头一句是固定的说图片的那一句', async () => {
    g.__barBox = { inner: 939, axis: 909 };
    const page = await mount(long, longSections, { stopYears: true, day: 9000 });
    try {
      await act(async () => page.q('.bar-note')!.click());
      const told = page.all('.bar-panel .stage-note-lines p').map((p) => p.textContent);
      expect(told).toEqual(noteLines(long, false));
      expect(told.length).toBe(9);
      expect(told[0]).toBe(long.legend!.figure);
      expect(told.join('')).not.toContain('农历');
      const stretch = long.stretches.find((item) => item.until > 9000)!;
      expect(page.all('.bar-now-when span').map((span) => span.textContent)).toEqual(['1775年', '24岁', stretch.label]);
    } finally {
      await page.unmount();
    }
    const stills = await mount(long, longSections, { stopYears: true, day: 9000, pictures: true });
    try {
      await act(async () => stills.q('.bar-note')!.click());
      const told = stills.all('.bar-panel .stage-note-lines p').map((p) => p.textContent);
      expect(told).toEqual(noteLines(long, true));
      expect(told[0]).toBe('这台设备上放的是沙盘的图片，图片上没有小像；时间轴上的字照样说他在哪里。');
    } finally {
      await stills.unmount();
    }
  });
});

describe('“上一段”“下一段”（sizes.steps）：什么时候都有，在第一行', () => {
  const startOf = (bar: ItineraryBar, i: number): number => (i === 0 ? 0 : bar.stretches[i - 1].until);
  /** 圆钮停在第几段：照第一行的“在哪”和第二行认。 */
  const lines = (page: Mounted): [string, string] => [page.q('.bar-label')!.textContent, page.q('.bar-known')!.textContent];

  it('写了 sizes.steps 的：平常和设了“减少动态效果”的时候都有这两个按钮，写着“上一段”“下一段”，排在第一行那几样里、“图例”的前面；平常“播放”照样在；轴的两头不另摆按钮。按一下到下一段的起头；往前先到这一段的起头，再按到上一段的起头；每按一下都报停下的那一节', async () => {
    g.__barBox = { inner: 552, axis: 526 };
    for (const calm of [false, true]) {
      g.__calm = calm;
      // 从第三段的中间起
      const day = Math.floor((startOf(long, 2) + long.stretches[2].until) / 2);
      const page = await mount(long, longSections, { stopYears: true, day });
      try {
        const bar = page.q('.bar')!;
        expect(bar.className.split(' '), String(calm)).toContain('has-steps');
        expect(bar.className.split(' ').includes('is-calm')).toBe(calm);
        const hops = page.all('.bar-hops .bar-hop');
        expect(hops.map((hop) => hop.textContent)).toEqual(['上一段', '下一段']);
        expect(hops.every((hop) => hop.getAttribute('type') === 'button')).toBe(true);
        // 轴的两头没有按钮；平常有“播放”，设了“减少动态效果”没有
        expect(page.all('.bar-step').length).toBe(0);
        expect(page.all('.bar-slide button').length).toBe(0);
        expect(page.all('.bar-play').length).toBe(calm ? 0 : 1);
        // 先后：第一行的字，（这一段有入口的话：入口，）这两个按钮，“图例”——“图例”紧跟着这两个按钮，后面再没有第一行的东西
        const order = bar.childNodes.flatMap((child) => (child instanceof MiniElement ? [child.className.split(' ')[0]] : []));
        const entry = page.q('.bar-enter') !== null;
        expect(entry).toBe(long.stretches[2].look === 'stop');
        expect(order.slice(order.indexOf('bar-when') + 1, order.indexOf('bar-known'))).toEqual(entry ? ['bar-enter', 'bar-hops', 'bar-note'] : ['bar-hops', 'bar-note']);
        expect(lines(page)).toEqual([long.stretches[2].label, long.stretches[2].says]);
        // 下一段：到第四段的起头
        await act(async () => hops[1].click());
        expect(lines(page)).toEqual([long.stretches[3].label, long.stretches[3].says]);
        expect(page.goals.length).toBe(1);
        // 上一段：已经在第四段的起头上，到第三段的起头
        await act(async () => hops[0].click());
        expect(lines(page)).toEqual([long.stretches[2].label, long.stretches[2].says]);
        // 再往后两下、往前一下：从第五段的起头回到第四段的起头
        await act(async () => hops[1].click());
        await act(async () => hops[1].click());
        expect(lines(page)).toEqual([long.stretches[4].label, long.stretches[4].says]);
        await act(async () => hops[0].click());
        expect(lines(page)).toEqual([long.stretches[3].label, long.stretches[3].says]);
        expect(page.goals.length).toBe(5);
      } finally {
        await page.unmount();
        g.__calm = false;
      }
    }
  });

  it('写了 sizes.steps 的：“进第N站”排在这两个按钮的前面——它只在有的段上有，有它没它，这两个按钮和“图例”的先后不变、还是那一行的最后三样（手指按着“下一段”往下走，按的那一块不从手指底下挪开）；没有写的（苏轼的那一份）入口还在“图例”后面', async () => {
    g.__barBox = { inner: 552, axis: 526 };
    const mid = (i: number): number => Math.floor((startOf(long, i) + long.stretches[i].until) / 2);
    const firstRow = (page: Mounted): string[] => {
      const order = page.q('.bar')!.childNodes.flatMap((child) => (child instanceof MiniElement ? [child.className.split(' ')[0]] : []));
      return order.slice(order.indexOf('bar-when') + 1, order.indexOf('bar-known'));
    };
    // 一段住在站里的（有入口）、紧跟着的一段不是住在站里的（没有入口）
    const stay = long.stretches.findIndex((stretch, i) => stretch.look === 'stop' && long.stretches[i + 1]?.look !== 'stop');
    expect(stay).toBeGreaterThanOrEqual(0);
    const withEntry = await mount(long, longSections, { stopYears: true, day: mid(stay) });
    try {
      expect(firstRow(withEntry)).toEqual(['bar-enter', 'bar-hops', 'bar-note']);
      // 按“下一段”：入口没有了，剩下的两样先后不变
      await act(async () => withEntry.all('.bar-hops .bar-hop')[1].click());
      expect(withEntry.q('.bar-label')!.textContent).toBe(long.stretches[stay + 1].label);
      expect(firstRow(withEntry)).toEqual(['bar-hops', 'bar-note']);
      // 按“上一段”回来：入口又在最前面
      await act(async () => withEntry.all('.bar-hops .bar-hop')[0].click());
      expect(firstRow(withEntry)).toEqual(['bar-enter', 'bar-hops', 'bar-note']);
    } finally {
      await withEntry.unmount();
    }
    // 样式表里的列：入口第 3 列，这两个按钮第 4 列，“图例”第 5 列（最右）；入口那一列空着的时候不占宽，右边两列不动
    expect(ruleOf('.bar.has-steps .bar-enter')).toMatch(/grid-column:\s*3;/);
    expect(ruleOf('.bar-hops')).toMatch(/grid-column:\s*4;/);
    expect(ruleOf('.bar.has-steps .bar-note')).toMatch(/grid-column:\s*5;/);
    // 没有写 sizes.steps 的：“图例”第 3 列、入口第 4 列，入口在“图例”后面，同原来一样
    expect(ruleOf('.bar-note')).toMatch(/grid-column:\s*3;/);
    expect(ruleOf('.bar-enter')).toMatch(/grid-column:\s*4;/);
    g.__barBox = { inner: 939, axis: 909 };
    const road = su.stretches.findIndex((stretch) => stretch.look === 'road' && stretch.group !== undefined);
    const plain = await mount(su, suRoute.sections, { day: Math.floor((su.stretches[road - 1].until + su.stretches[road].until) / 2) });
    try {
      expect(firstRow(plain)).toEqual(['bar-note', 'bar-enter']);
    } finally {
      await plain.unmount();
    }
  });

  it('没有写 sizes.steps 的（苏轼的那一份）同原来一样：平常没有这两个按钮；设了“减少动态效果”才有，在轴的两头，没有“播放”', async () => {
    g.__barBox = { inner: 939, axis: 909 };
    const plain = await mount(su, suRoute.sections);
    try {
      expect(plain.q('.bar')!.className).toBe('bar is-roomy');
      for (const name of ['.bar-hops', '.bar-hop', '.bar-step']) expect(plain.all(name).length, name).toBe(0);
      expect(plain.all('.bar-play').length).toBe(1);
    } finally {
      await plain.unmount();
    }
    g.__calm = true;
    const calm = await mount(su, suRoute.sections);
    try {
      expect(calm.q('.bar')!.className).toBe('bar is-roomy is-calm');
      for (const name of ['.bar-hops', '.bar-hop']) expect(calm.all(name).length, name).toBe(0);
      expect(calm.all('.bar-slide .bar-step').map((step) => step.textContent)).toEqual(['上一段', '下一段']);
      expect(calm.all('.bar-play').length).toBe(0);
    } finally {
      await calm.unmount();
      g.__calm = false;
    }
  });

  it('样式表里：写了 sizes.steps 的那一条第一行多一列，这两个按钮在第一行；轴在设了“减少动态效果”的时候也同平常一样往外探、一样宽；两块小板同“图例”一样高，能点的地方一样', () => {
    expect(ruleOf('.bar.has-steps')).toMatch(/grid-template-columns:\s*auto minmax\(0, 1fr\) auto auto auto;/);
    expect(ruleOf('.bar-hops')).toMatch(/grid-row:\s*1;/);
    expect(pxOf('.bar.has-steps .bar-track', 'margin')).toEqual(pxOf('.bar-track', 'margin'));
    expect(BAR_SHEET.indexOf('.bar.has-steps .bar-track')).toBeGreaterThan(BAR_SHEET.indexOf('.bar.is-calm .bar-track'));
    expect(pxOf('.bar-hop', 'height')).toEqual([20]);
    expect(pxOf('.bar-hop::after', 'top')).toEqual(pxOf('.bar-note::after,\n.bar-enter::after', 'top'));
    expect(pxOf('.bar-hop::after', 'bottom')).toEqual(pxOf('.bar-note::after,\n.bar-enter::after', 'bottom'));
    // 20 像素高的板，上下各撑出去 13 像素（从那一圈 1 像素的边里面量）：能点的地方 44 像素高
    expect(20 - 2 + 2 * -pxOf('.bar-hop::after', 'top')[0]).toBe(44);
    // 连着点两下不当成“双击放大”
    expect(ruleOf('.bar-hop')).toMatch(/touch-action:\s*manipulation;/);
  });

  it('样式表里：浅色的带子有它自己的颜色——隔开东西的那种灰里重一点的一种，不是墨蓝（那一条没了的话带子是黑的）', () => {
    expect(ruleOf('.bar-away')).toMatch(/^\s*fill:\s*var\(--color-line-strong\);\s*$/);
    expect(ruleOf('.bar-stay')).toMatch(/fill:\s*var\(--color-accent\);/);
  });
});
