// 这位人物时间轴用的那一份行迹没取到的时候（时间轴的那一段程序取到了，只是他的行迹那一小块没取到）：时间轴的那一条里说的是
// 那一段程序没取到时的同一句话，别的照常；这一栏下一回摆上时两样再取一遍，取到了就画出来。
// 用假 DOM（miniDom.ts）在 Node 里连同 content/ 里真的内容和沙盘的替身跑一遍；内容的清单里苏轼的那一份行迹换成一个
// 头一回取就出错、放行以后才给真的那一份的。时间轴的那一段程序是真的，取它的时候记一笔。
// 他的行迹每要一回也记一笔：那一刻时间轴的那一条摆上了没有、时间轴的那一段程序到了没有——
// 人物页一知道栏里要摆谁的全程沙盘就先要一遍（那时沙盘的数据还在读，那一条还没摆上）；那一条摆上的时候同那一段程序一起再要
//（两样同时去要：要他的行迹的那一刻，那一段程序还没到）。
// 这个文件自己一个进程：替身是整个文件换掉的，不同别的页面测试共用。
import { describe, expect, it, vi } from 'vitest';
import { installMiniDom, MiniElement } from './miniDom';

const doc = installMiniDom('?stage=fake&bar=0');
const g = globalThis as any;
g.__madeAsked = 0;
g.__madeOk = false;
g.__barAsked = 0;
g.__barCome = 0;
/** 每一回要他的行迹的那一刻：[时间轴的那一条摆上了没有, 时间轴的那一段程序到了没有]。 */
g.__madeWhen = [] as [boolean, boolean][];

vi.mock('../../../src/domain/contentLists', async (original) => {
  const actual = await original<typeof import('../../../src/domain/contentLists')>();
  const flags = globalThis as any;
  const path = '/content/figures/su-shi/itinerary.bar.json';
  return {
    ...actual,
    itineraryBars: {
      ...actual.itineraryBars,
      [path]: () => {
        flags.__madeAsked += 1;
        flags.__madeWhen.push([flags.document.querySelector('.stage-bar') !== null, flags.__barCome > 0]);
        return flags.__madeOk ? actual.itineraryBars[path]() : Promise.reject(new Error('取不到这位人物的行迹'));
      },
    },
  };
});
vi.mock('../../../src/timebar/TimeBar', async (original) => {
  (globalThis as any).__barAsked += 1;
  const actual = await original<typeof import('../../../src/timebar/TimeBar')>();
  (globalThis as any).__barCome += 1;
  return actual;
});

const { act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { FigureLayout } = await import('../../../src/ui/FigureLayout');
const { HomePage } = await import('../../../src/ui/HomePage');
const win = (globalThis as any).window;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const settle = (ms = 60) => act(async () => void (await sleep(ms)));
const attr = (el: MiniElement | null, name: string) => el?.getAttribute(name) ?? null;
async function waitFor(ok: () => boolean, ms = 15000) {
  const until = Date.now() + ms;
  while (!ok() && Date.now() < until) await settle(20);
  if (!ok()) throw new Error('等不到');
}

describe('这位人物时间轴用的那一份行迹没取到', () => {
  it('那一段程序取到了、他的行迹没取到：这一条里是那同一句话（读屏会念），时间轴不画，别的照常；这一栏下一回摆上时再取一遍，取到了就画出来', { timeout: 60_000 }, async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    g.__sectionTops = {};
    const container = doc.createElement('div');
    doc.body.appendChild(container);
    const root = createRoot(container as any);
    const show = (stopId: string | null) => act(async () => root.render(<FigureLayout figureId="su-shi" stopId={stopId} />));
    await show(null);
    const pane = () => container.querySelector('.stage-pane');
    await waitFor(() => attr(pane(), 'data-stage-state') === 'ready');
    await waitFor(() => (container.querySelector('.stage-bar')?.textContent ?? '') !== '');
    // 他的行迹要了两回，时间轴的那一段程序取了一回：
    //   头一回是人物页先要的——那时沙盘的数据还在读，时间轴的那一条还没摆上，那一段程序还没去取（没取到，不说什么）；
    //   第二回是那一条摆上的时候同那一段程序一起要的：要的那一刻那一段程序还没到（两样是同时去要的，不是等它到了再要）
    expect(g.__madeAsked).toBe(2);
    expect(g.__barAsked).toBe(1);
    expect(g.__madeWhen).toEqual([
      [false, false],
      [true, false],
    ]);
    // 这一条里是时间轴的那一段程序没取到时的那一句，一个字不多
    const band = container.querySelector('.stage-bar')!;
    expect(band.textContent).toBe('时间轴没能读出来，刷新一下网页再试。');
    const line = band.querySelector('p')!;
    expect(attr(line, 'role')).toBe('status');
    expect(line.className).toBe('quiet');
    // 时间轴里面的东西没有；沙盘栏照常
    expect(container.querySelector('.bar')).toBeNull();
    expect(attr(pane(), 'data-stage-bar')).toBe('');
    expect(container.querySelector('.stage-caption')).not.toBeNull();
    expect(attr(pane(), 'data-stage-state')).toBe('ready');
    // 这一条还摆着的时候不自己再取
    await settle(300);
    expect(g.__madeAsked).toBe(2);
    // 去一站的页面（没有这一条，也不先要他的行迹），再回人物页：人物页又先要一遍，这一条重新摆上的时候两样再取一遍；
    // 这一回他的行迹取到了，时间轴画出来
    const stop = attr(container.querySelector('.stop-item'), 'data-stop-id');
    await show(stop);
    await waitFor(() => container.querySelector('.stage-bar') === null);
    await settle(100);
    expect(g.__madeAsked).toBe(2);
    g.__madeOk = true;
    await show(null);
    await waitFor(() => container.querySelector('.stage-bar .bar') !== null);
    expect(g.__madeAsked).toBe(4);
    expect(container.textContent).not.toContain('时间轴没能读出来');
    expect(container.querySelector('.bar .bar-when')?.textContent ?? '').toContain('生在眉州');
    await act(async () => root.unmount());
    quiet.mockRestore();
  });

  it('首页也先要一遍：栏里摆着的这位人物的行迹，去读他的全程沙盘的那一刻就去要——那时时间轴的那一条还没摆上、那一段程序还没到；摆上的时候再要的是同一份，时间轴画出来', { timeout: 60_000 }, async () => {
    g.__madeOk = true;
    g.__madeAsked = 0;
    g.__madeWhen.length = 0;
    g.__barCome = 0;
    win.location.hash = '#/';
    const container = doc.createElement('div');
    doc.body.appendChild(container);
    const root = createRoot(container as any);
    await act(async () => root.render(<HomePage />));
    await waitFor(() => container.querySelector('.stage-bar .bar') !== null);
    // 头一回是首页先要的（那一条还没摆上）；第二回是那一条摆上的时候同那一段程序一起要的
    expect(g.__madeAsked).toBe(2);
    expect(g.__madeWhen[0]).toEqual([false, false]);
    expect(g.__madeWhen[1][0]).toBe(true);
    expect(container.querySelector('.bar .bar-when')?.textContent ?? '').toContain('生在眉州');
    await act(async () => root.unmount());
  });
});
