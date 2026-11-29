// 从全程沙盘潜到一站自己的沙盘，规矩和先后是单独的一小块程序（src/ui/dive.ts），摆全程沙盘的栏用动态 import 取它（src/ui/StagePane.tsx）。这里查沙盘栏怎么接：
//   它和沙盘程序一起取，两样都有了回话才摆沙盘——它还没到，沙盘不摆（栏上写着 loading），点一站没有人拦；
//   可是不死等：等它满了一秒钟（差一毫秒都还没有）它还没有回话，沙盘照常摆好，这时候点一站没有人拦；它后来到了，当场听上，
//   沙盘不重摆，从此点了就潜（那一秒钟用测试的工具的假钟走，不看墙上的钟）；
//   那一秒钟为同一个请求只白等一回：它叫沙盘等满过一秒钟、还没有回话，沙盘重摆的时候不再等它；它有了回话以后的下一个请求照旧等；
//   它到了：沙盘摆出来；栏上写着“摆好了”的那一下点一站有自己的沙盘的，被拦下，栏上写着正往哪一站潜；
//   它没取到：沙盘照常摆好，点了没有人拦（照平常换页），栏上不写潜的记号，什么也不说；下一回摆沙盘的时候再取一遍；
//   开关关着（沙盘的替身不带 ?dive=1；?dive=none）、只放图片的栏：不取它；
//   各站的印里没有哪一站有自己的沙盘（没有地方可潜）：不取它，也不等它；
//   它还在路上的时候栏拿走了、各站的印换了一份：晚到的那一块不替已经不在的那一回听上（窗口上不多出一个没有人收的）。
// 文件末尾另有一条，查另一小块什么时候取——?debug=1 那一行读数怎么写（src/ui/debugLine.ts）：地址里带着 ?debug=1、沙盘摆好了才取，
// 不带的一回也不取（这里只数它被取了几回；那一行怎么写在 tests/unit/page/pane-stills.test.tsx）。
// 那一小块在这里先压着：取它的每一回由测试放行（放行了交出来的是真的那一个文件）、或者说取不到。哪一下点击算数、先后怎么排，
// 在 tests/unit/dive.test.ts（用假的窗口和钟）；真的浏览器里从头潜到尾，在 tests/e2e/dive.spec.ts。
// 沙盘是替身，全程沙盘的场景和各站的印照 content/ 里苏轼的。每一条都从头装一遍页面的程序。在 Node 里跑，用那个很小的假 DOM。
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Figure, RouteScene } from '../../../src/domain';
import type { RouteTable, StageOptions } from '../../../src/stage/types';
import { readBytes } from '../../support/readBytes';
import { installMiniDom, MiniElement } from './miniDom';

const doc = installMiniDom('?stage=fake&dive=1');
const win = (globalThis as any).window;
// 潜的时候页面问一句栏上现在是哪一种排法（--stage-shape，去取那一站头一张图片用的）：假 DOM 没有这一样，这里答“没写”
(globalThis as any).getComputedStyle = () => ({ getPropertyValue: () => '' });

const readJson = <T,>(path: string): T => JSON.parse(new TextDecoder().decode(readBytes(path))) as T;
const figure = readJson<Figure>('content/figures/su-shi/figure.json');
const route = readJson<RouteScene>('content/figures/su-shi/scenes/route.json');
const table: RouteTable = { kind: 'route', key: 'su-shi/route', scene: route, terrainUrl: 't.bin' };
/** 有自己的沙盘的一站，和没有的一站（照 figure.json 里写的 table）。 */
const OWN = figure.stops.find((stop) => stop.table === true)!.id;
const BARE = figure.stops.find((stop) => stop.table !== true)!.id;
/** 有自己的沙盘的各站里排在最后的一站：它不是头一站，也不是上面的 OWN（文件末尾前一条用它：各站的印里只有它一站“有自己的沙盘”）。 */
const LATER = [...figure.stops].reverse().find((stop) => stop.table === true)!.id;

/** 那一小块的替身：取了几回；每一回怎么了结由测试说（放行、取不到）。 */
const chunk = { asked: 0, settle: [] as { come: () => void; fail: () => void }[] };
/** 取那一小块的一回：先压着，等测试说。放行了交出来的是真的那一个文件；没取到的那一回测试的工具不记，下一回还叫这里。 */
const diveChunk = async (original: <T>() => Promise<T>): Promise<Record<string, unknown>> => {
  chunk.asked += 1;
  await new Promise<void>((come, fail) => chunk.settle.push({ come, fail: () => fail(new Error('那一小块没有取到')) }));
  return { ...(await original<typeof import('../../../src/ui/dive')>()) };
};

/** ?debug=1 那一行读数怎么写的那一小块：这里只数它被取了几回（每装一遍页面的程序从零数起），交出来的是真的那一个文件。 */
const debugChunk = { asked: 0 };
const debugLineChunk = async (original: <T>() => Promise<T>): Promise<Record<string, unknown>> => {
  debugChunk.asked += 1;
  return { ...(await original<typeof import('../../../src/ui/debugLine')>()) };
};

/** 真的钟（有的测试把页面用的钟换成假的：等取文件、等重画用的还是真的这一个）。 */
const realTimeout = setTimeout;
const sleep = (ms: number) => new Promise((resolve) => realTimeout(resolve, ms));
/** 页面用的钟换成假的：定的时只在测试叫它走的时候走。 */
const holdTheClock = () => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
const attr =(el: MiniElement | null, name: string) => el?.getAttribute(name) ?? null;

/**
 * 从头装一遍页面的程序，在人物页的栏里摆上全程沙盘（不带时间轴：这里不查它）。
 * nowhere 是真的时候，各站的印上一站也不写“有自己的沙盘”（own）：这座全程沙盘上没有地方可潜。
 */
async function mount(search: string, nowhere = false) {
  vi.resetModules();
  vi.doMock('../../../src/ui/dive', diveChunk);
  vi.doMock('../../../src/ui/debugLine', debugLineChunk);
  chunk.asked = 0;
  chunk.settle.length = 0;
  debugChunk.asked = 0;
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { StagePane } = await import('../../../src/ui/StagePane');
  const { stopMarks } = await import('../../../src/domain/stopMarks');
  win.location.search = search;
  win.location.hash = '#/su-shi';
  win.matchMedia = () => ({ matches: false });
  win.listeners.clear();
  const container = doc.createElement('div');
  doc.body.appendChild(container);
  const root = createRoot(container as any);
  let bare = nowhere;
  /** 写了的时候：各站的印里只有这一站还写着“有自己的沙盘”。 */
  let only: string | undefined;
  const marksNow = (): StageOptions['marks'] => {
    const all = stopMarks(figure, (stopId) => `#/su-shi/${stopId}`);
    return bare || only ? Object.fromEntries(Object.entries(all).map(([id, mark]) => [id, { ...mark, own: !bare && id === only && mark.own }])) : all;
  };
  let marks = marksNow();
  const render = () =>
    act(async () => {
      root.render(<StagePane onStopPage={false} noBar table={{ state: 'ready', value: null }} section={null} route={{ state: 'ready', value: table }} marks={marks} onReloadTable={() => {}} />);
    });
  await render();
  const settle = (ms = 20) => act(async () => void (await sleep(ms)));
  const pane = () => container.querySelector('.stage-pane');
  const until = async (ok: () => boolean, what: string, ms = 10_000) => {
    const end = Date.now() + ms;
    while (!ok() && Date.now() < end) await settle(10);
    if (!ok()) throw new Error(`等不到：${what}`);
  };
  /** 假钟走 ms 毫秒（只在把钟换成假的那几条里用）。 */
  const tick = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
  /** 等到 ok() 成立，一边等一边让假钟一小步一小步地走（沙盘的替身摆好要过它自己定的一小会儿）。 */
  const passing = async (ok: () => boolean, what: string, ms = 10_000) => {
    const end = Date.now() + ms;
    while (!ok() && Date.now() < end) {
      await tick(10);
      await settle(5);
    }
    if (!ok()) throw new Error(`等不到：${what}`);
  };
  return {
    settle,
    until,
    tick,
    passing,
    /** 栏里摆着的那一座沙盘的替身（看它是不是还是原来的那一座）。 */
    tableNode: () => container.querySelector('.stage-host .fake-stage'),
    state: () => attr(pane(), 'data-stage-state'),
    picture: () => attr(pane(), 'data-stage-picture'),
    diving: () => attr(pane(), 'data-stage-dive'),
    tables: () => container.querySelectorAll('.stage-host .fake-stage').length,
    fakeDive: () => attr(container.querySelector('.stage-host .fake-stage'), 'data-fake-dive'),
    said: () => container.querySelectorAll('.stage-says p').map((p) => p.textContent),
    /** ?debug=1 的那一行读数现在写着什么；栏里没有这一行是 null。 */
    debugLine: () => container.querySelector('.stage-debug')?.textContent ?? null,
    act: (run: () => void) => act(async () => run()),
    /** 有几个人听着窗口上的点击。 */
    listening: () => (win.listeners.get('click')?.size ?? 0) as number,
    /** 在通到这一站的站内链接上平常地点一下：有没有人拦下（拦下了浏览器就不换地址）。 */
    press: async (stopId: string) => {
      let prevented = false;
      const link = { getAttribute: (name: string) => (name === 'href' ? `#/su-shi/${stopId}` : null) };
      const event = {
        defaultPrevented: false,
        button: 0,
        metaKey: false,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        target: { closest: () => link },
        preventDefault: () => {
          prevented = true;
        },
      };
      await act(async () => [...(win.listeners.get('click') ?? [])].forEach((listener: (e: unknown) => void) => listener(event)));
      return prevented;
    },
    /** 按栏里的一个按钮。 */
    click: (selector: string) => act(async () => container.querySelector(selector)!.click()),
    /**
     * 各站的印换了一份（内容一样；写了 nowhere 就照它换成“没有地方可潜”或者“有地方可潜”的一份；写了 onlyOwn，有地方可潜的那一份里只有那一站
     * 还写着“有自己的沙盘”）：这一栏照新的重听一遍、重摆一遍沙盘。
     */
    remark: (nowhere = bare, onlyOwn?: string) => {
      bare = nowhere;
      only = onlyOwn;
      marks = marksNow();
      return render();
    },
    unmount: async () => {
      await act(async () => root.unmount());
      container.remove();
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('潜的规矩和先后是单独的一小块：摆全程沙盘的栏和沙盘程序一起取它，它有了回话才摆沙盘', () => {
  it('它还没到，等它还不满一秒（差一毫秒）：沙盘不摆，栏上写着 loading，点一站没有人拦；到了：沙盘摆出来，栏上写着“摆好了”的那一下点有自己的沙盘的一站，被拦下，栏上写着正往哪一站潜；点没有自己的沙盘的一站不拦', { timeout: 60_000 }, async () => {
    holdTheClock();
    const page = await mount('?stage=fake&dive=1');
    await page.until(() => chunk.settle.length === 1, '那一小块被取了一回');
    await page.tick(999);
    await page.settle(80);
    expect(page.state()).toBe('loading');
    expect(page.tables()).toBe(0);
    expect(page.listening()).toBe(0);
    expect(await page.press(OWN)).toBe(false);
    expect(page.diving()).toBeNull();
    await page.act(() => chunk.settle[0].come());
    // 它到了、听上了（这一步假钟不走：还差着的那一毫秒没有过，沙盘是等到了它才摆的）
    await page.until(() => page.listening() === 1, '那一小块到了、听上了');
    await page.passing(() => page.state() === 'ready' && page.picture() === 'table', '全程沙盘摆好了');
    // 摆好了的这一下：已经有人听着
    expect(page.listening()).toBe(1);
    expect(await page.press(BARE)).toBe(false);
    expect(page.diving()).toBeNull();
    expect(await page.press(OWN)).toBe(true);
    expect(page.diving()).toBe(OWN);
    expect(page.fakeDive()).toBe(OWN);
    expect(chunk.asked).toBe(1);
    await page.unmount();
    // 栏拿走了：不再听
    expect(page.listening()).toBe(0);
  });

  it('它一直没有回话：等它满了一秒钟（差一毫秒还没有），沙盘照常摆好，栏上写着“摆好了”，没有人听着，点有自己的沙盘的一站没有人拦（照平常换页），栏上不写潜的记号，什么也不说；它这时候才到：当场听上（一个人），沙盘还是原来的那一座，点了就潜', { timeout: 60_000 }, async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    holdTheClock();
    const page = await mount('?stage=fake&dive=1');
    await page.until(() => chunk.settle.length === 1, '那一小块被取了一回');
    await page.tick(999);
    await page.settle(80);
    expect(page.state()).toBe('loading');
    expect(page.tables()).toBe(0);
    await page.tick(1);
    // 到点了沙盘就摆上：这一步假钟不再走（等得比一秒钟长的话，这里等不到）
    await page.until(() => page.tables() === 1, '到点了沙盘就摆上（假钟不再走）');
    await page.passing(() => page.state() === 'ready' && page.picture() === 'table', '全程沙盘摆好了');
    expect(page.listening()).toBe(0);
    expect(await page.press(OWN)).toBe(false);
    expect(page.diving()).toBeNull();
    expect(page.fakeDive()).toBeNull();
    expect(page.said()).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    // 那一小块这时候才到：不重摆沙盘，当场听上
    const standing = page.tableNode();
    await page.act(() => chunk.settle[0].come());
    await page.until(() => page.listening() === 1, '晚到的那一块听上了');
    expect(page.state()).toBe('ready');
    expect(page.tableNode()).toBe(standing);
    expect(await page.press(BARE)).toBe(false);
    expect(page.diving()).toBeNull();
    expect(await page.press(OWN)).toBe(true);
    expect(page.diving()).toBe(OWN);
    expect(page.fakeDive()).toBe(OWN);
    expect(chunk.asked).toBe(1);
    await page.unmount();
    expect(page.listening()).toBe(0);
  });

  it('它叫沙盘等满过一秒钟、到现在还没有回话：沙盘重摆一遍，不再为它等——假钟不走，沙盘就摆上了，它还是只被取过一回，没有人听着；它这才说取不到：再重摆一遍取的是新的一回，又为它等满一秒钟（差一毫秒还没有）；这一回它到了：听着的是一个人，点了就潜', { timeout: 60_000 }, async () => {
    holdTheClock();
    const page = await mount('?stage=fake&dive=1');
    const ready = () => page.state() === 'ready' && page.picture() === 'table';
    /** 画面断了，读者点“重新摆出来”：这一栏没有重挂，各站的印也没有换，沙盘从头再摆一遍。交回断掉的那一座。 */
    const again = async () => {
      const before = page.tableNode();
      await page.click('.fake-stage-lose');
      await page.passing(() => page.state() === 'lost', '画面断了');
      await page.click('.stage-retry');
      return before;
    };
    await page.until(() => chunk.settle.length === 1, '那一小块被取了一回');
    await page.tick(1000);
    await page.passing(ready, '全程沙盘摆好了');
    // 重摆一遍：还是那一个请求、还没有回话——不再陪它等一秒钟（假钟不走）
    const first = await again();
    await page.until(() => page.tables() === 1 && page.tableNode() !== first, '不再为它等：假钟不走，新的一座沙盘就摆上了');
    await page.passing(ready, '全程沙盘又摆好了');
    expect(chunk.asked).toBe(1);
    expect(page.listening()).toBe(0);
    // 它这才说取不到：那一笔抹掉。再重摆一遍，取的是新的一回——照旧为它等满一秒钟
    await page.act(() => chunk.settle[0].fail());
    await page.settle(40);
    await again();
    await page.until(() => chunk.settle.length === 2, '那一小块被取了第二回');
    await page.tick(999);
    await page.settle(80);
    expect(page.tables()).toBe(0);
    expect(page.state()).toBe('loading');
    await page.tick(1);
    await page.until(() => page.tables() === 1, '等满了一秒钟，沙盘摆上了（假钟不再走）');
    await page.act(() => chunk.settle[1].come());
    await page.until(() => page.listening() === 1, '晚到的那一块听上了');
    await page.passing(ready, '全程沙盘第三回摆好了');
    expect(page.listening()).toBe(1);
    expect(await page.press(OWN)).toBe(true);
    expect(page.diving()).toBe(OWN);
    expect(chunk.asked).toBe(2);
    await page.unmount();
    expect(page.listening()).toBe(0);
  });

  it('它没取到：沙盘照常摆好；点有自己的沙盘的一站没有人拦（照平常换页），栏上不写潜的记号，什么也不说，控制台里也不记；下一回摆沙盘再取一遍，这一回到了，点了就潜', { timeout: 60_000 }, async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const page = await mount('?stage=fake&dive=1');
    await page.until(() => chunk.settle.length === 1, '那一小块被取了一回');
    await page.act(() => chunk.settle[0].fail());
    await page.until(() => page.state() === 'ready' && page.picture() === 'table', '全程沙盘摆好了');
    expect(page.listening()).toBe(0);
    expect(await page.press(OWN)).toBe(false);
    expect(page.diving()).toBeNull();
    expect(page.fakeDive()).toBeNull();
    expect(page.said()).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    // 沙盘重摆一遍（画面断了，读者点“重新摆出来”——这一栏没有重挂，各站的印也没有换）：那一小块再取一回
    await page.click('.fake-stage-lose');
    await page.until(() => page.state() === 'lost', '画面断了');
    await page.click('.stage-retry');
    await page.until(() => chunk.settle.length === 2, '那一小块被取了第二回');
    await page.act(() => chunk.settle[1].come());
    await page.until(() => page.state() === 'ready' && page.picture() === 'table' && page.listening() === 1, '全程沙盘又摆好了');
    expect(await page.press(OWN)).toBe(true);
    expect(page.diving()).toBe(OWN);
    await page.unmount();
  });

  it('各站的印换了一份：这一栏重听一遍、沙盘重摆一遍，那一小块已经到过，不再去取；摆好了照样有一个人听着，点了就潜', { timeout: 60_000 }, async () => {
    const page = await mount('?stage=fake&dive=1');
    await page.until(() => chunk.settle.length === 1, '那一小块被取了一回');
    await page.act(() => chunk.settle[0].come());
    await page.until(() => page.state() === 'ready' && page.picture() === 'table' && page.listening() === 1, '全程沙盘摆好了');
    // 沙盘重摆一遍（画面断了，读者点“重新摆出来”——这一栏没有重挂，各站的印也没有换）：听着的还是原来的那一个人，不多出一个；那一小块不再去取
    await page.click('.fake-stage-lose');
    await page.until(() => page.state() === 'lost', '画面断了');
    await page.click('.stage-retry');
    await page.until(() => page.state() === 'ready' && page.picture() === 'table', '全程沙盘又摆好了');
    await page.settle(60);
    expect(page.listening()).toBe(1);
    expect(chunk.asked).toBe(1);
    await page.remark();
    await page.until(() => page.state() === 'ready' && page.picture() === 'table' && page.listening() === 1, '全程沙盘又摆好了');
    expect(chunk.asked).toBe(1);
    expect(await page.press(OWN)).toBe(true);
    expect(page.diving()).toBe(OWN);
    await page.unmount();
    expect(page.listening()).toBe(0);
  });

  it('开关关着（沙盘的替身不带 ?dive=1；带着 ?dive=none）、只放图片的栏（?tier=still）：不取它，沙盘照常摆好，点了没有人拦', { timeout: 60_000 }, async () => {
    for (const search of ['?stage=fake', '?stage=fake&dive=none', '?stage=fake&dive=1&tier=still']) {
      const page = await mount(search);
      await page.until(() => page.state() === (search.includes('tier=still') ? 'slow' : 'ready'), `${search}：栏到了它的样子`);
      await page.settle(60);
      expect(chunk.asked, search).toBe(0);
      expect(page.listening(), search).toBe(0);
      expect(await page.press(OWN), search).toBe(false);
      expect(page.diving(), search).toBeNull();
      await page.unmount();
    }
  });

  it('各站的印里没有哪一站有自己的沙盘（这座全程沙盘上没有地方可潜）：不取它，也不等它——沙盘照常摆好，没有人听着，点哪一站都没有人拦，什么也不说；各站的印换成有地方可潜的一份：这才取一回，到了点了就潜', { timeout: 60_000 }, async () => {
    const page = await mount('?stage=fake&dive=1', true);
    await page.until(() => page.state() === 'ready' && page.picture() === 'table', '全程沙盘摆好了');
    await page.settle(60);
    expect(chunk.asked).toBe(0);
    expect(page.listening()).toBe(0);
    expect(await page.press(OWN)).toBe(false);
    expect(await page.press(BARE)).toBe(false);
    expect(page.diving()).toBeNull();
    expect(page.said()).toEqual([]);
    // 换成有地方可潜的一份：只有排在后面的一站（LATER）有自己的沙盘，头一站没有——“有没有地方可潜”看的是每一站，不是头一站
    expect(LATER).not.toBe(OWN);
    expect(figure.stops[0].id).not.toBe(LATER);
    await page.remark(false, LATER);
    await page.until(() => chunk.settle.length === 1, '那一小块被取了一回');
    await page.act(() => chunk.settle[0].come());
    await page.until(() => page.state() === 'ready' && page.picture() === 'table' && page.listening() === 1, '全程沙盘又摆好了');
    expect(await page.press(OWN)).toBe(false);
    expect(page.diving()).toBeNull();
    expect(await page.press(LATER)).toBe(true);
    expect(page.diving()).toBe(LATER);
    expect(chunk.asked).toBe(1);
    await page.unmount();
    expect(page.listening()).toBe(0);
  });

  it('它还没有回话的时候栏拿走了：等它的那个钟一起收掉，没有留下一个没人管的定时', { timeout: 60_000 }, async () => {
    holdTheClock();
    const page = await mount('?stage=fake&dive=1');
    await page.until(() => chunk.settle.length === 1, '那一小块被取了一回');
    await page.tick(500);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    await page.unmount();
    expect(vi.getTimerCount()).toBe(0);
    await page.act(() => chunk.settle.forEach((one) => one.come()));
    await page.settle(60);
    expect(page.listening()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('“叫人等满过一秒钟、还没有回话”两小块各记各的：放图片的那一小块等满过了，等它的不再等，等潜的那一小块的照旧等满自己的一秒钟（差一毫秒还没有）；反过来也一样', { timeout: 60_000 }, async () => {
    holdTheClock();
    const never = new Promise<void>(() => {});
    /** 这一处等到了没有（came 兑现了没有）。 */
    const watch = (wait: { came: Promise<unknown> }) => {
      let came = false;
      void wait.came.then(() => (came = true));
      return () => came;
    };
    for (const [first, other] of [
      ['still', 'dive'],
      ['dive', 'still'],
    ]) {
      // 每一轮从头装一遍：记着的那几笔从零起
      vi.resetModules();
      const { atMost } = await import('../../../src/ui/StagePane');
      const ranOut = watch(atMost(first, never));
      await vi.advanceTimersByTimeAsync(1000);
      expect(ranOut(), first).toBe(true);
      // 同一小块、还是没有回话：不再等（假钟不走）
      const again = watch(atMost(first, never));
      await sleep(5);
      expect(again(), first).toBe(true);
      // 另一小块：照旧等满它自己的一秒钟
      const others = watch(atMost(other, never));
      await vi.advanceTimersByTimeAsync(999);
      await sleep(5);
      expect(others(), other).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await sleep(5);
      expect(others(), other).toBe(true);
    }
  });

  it('它还在路上的时候栏拿走了：晚到的那一块不替这一栏听上；它还在路上的时候各站的印换了一份：到了以后只有新的那一回听着（一个人，不是两个），点了就潜，栏拿走以后没有人听', { timeout: 60_000 }, async () => {
    const gone = await mount('?stage=fake&dive=1');
    await gone.until(() => chunk.settle.length === 1, '那一小块被取了一回');
    await gone.unmount();
    await gone.act(() => chunk.settle.forEach((one) => one.come()));
    await gone.settle(80);
    expect(gone.listening()).toBe(0);

    const page = await mount('?stage=fake&dive=1');
    await page.until(() => chunk.settle.length === 1, '那一小块被取了一回');
    await page.remark();
    await page.settle(40);
    // 换印以前的那一回、换印以后的那一回等着的都放行（测试的工具压着几回就放几回）
    await page.until(() => (chunk.settle.forEach((one) => one.come()), page.state() === 'ready' && page.picture() === 'table'), '全程沙盘摆好了');
    await page.settle(80);
    expect(page.listening()).toBe(1);
    expect(await page.press(OWN)).toBe(true);
    expect(page.diving()).toBe(OWN);
    await page.unmount();
    expect(page.listening()).toBe(0);
  });
});

describe('?debug=1 那一行读数怎么写也是单独的一小块：地址里带着 ?debug=1、沙盘摆好了才取', () => {
  it('不带 ?debug=1：沙盘摆好了也不取它，栏里没有那一行；带着：沙盘摆好以后取一回，那一行印出来；带着、可是只放图片（沙盘不摆）：不取', { timeout: 60_000 }, async () => {
    const plain = await mount('?stage=fake');
    await plain.until(() => plain.state() === 'ready' && plain.picture() === 'table', '全程沙盘摆好了');
    await plain.settle(80);
    expect(debugChunk.asked).toBe(0);
    expect(plain.debugLine()).toBeNull();
    await plain.unmount();

    const page = await mount('?stage=fake&debug=1');
    await page.until(() => page.state() === 'ready' && page.picture() === 'table', '全程沙盘摆好了');
    await page.until(() => (page.debugLine() ?? '') !== '', '那一行读数印出来了');
    expect(debugChunk.asked).toBe(1);
    await page.unmount();

    const still = await mount('?stage=fake&debug=1&tier=still');
    await still.until(() => still.state() === 'slow', '栏到了只放图片的样子');
    await still.settle(80);
    expect(debugChunk.asked).toBe(0);
    expect(still.debugLine()).toBeNull();
    await still.unmount();
  });
});
