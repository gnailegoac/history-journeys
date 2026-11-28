// 放图片的程序（定格图的沙盘）是单独的一小块（src/stage/still），页面那一边用动态 import 取它（src/stage/engines.ts）。沙盘栏这一边：
//   这一栏一摆上就先去要（沙盘的数据还在读的时候它已经在路上）；
//   头一回它还没到：栏里等着——没有图片，写着 loading，立体的沙盘也先不去取（图片的那一层挂上了才往下走）；到了，图片出来，然后才取沙盘程序；
//   没取到：照“这一次不放图片”办（控制台里记一笔），立体的沙盘照常去取、摆好——不卡住；
//   只放图片的时候没取到：说的是没有图片时原有的那一句，按钮照旧；读到另一小节、浏览器说网又通了，再取一次，到了图片就出来；
//   它已经到了，这时候再摆一栏：不再去取，也不用等。
// 那一小块在这里换成一个替身：取它的每一回先压着，由测试放行、或者说取不到；里面交出来的是定格图的替身（src/ui/dev/fakeStill.ts）。
// 取它的那几处自己怎么记、怎么忘，在 tests/unit/still-chunk.test.ts；到了以后不等，在 tests/stage/made-up-labels.test.ts；
// “来源”页（没有沙盘栏）读到了自己的东西才去要它，在 tests/unit/page/home-sources.test.tsx 的最后一条（摆那一页的测试只放在那一个文件里）。
// 每一条都从头装一遍页面的程序（engines.ts 记着取到的那一个，不从头装的话后一条看到的是前一条取来的）。在 Node 里跑，用那个很小的假 DOM。
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SectionInfo, StopScene } from '../../../src/domain';
import type { StillManifest } from '../../../src/domain/stills';
import type { StageEngine, StopTable } from '../../../src/stage/types';
import { FIXTURE_HEADINGS, fixtureScene } from '../../support/fixtureScene';
import { installMiniDom, MiniElement } from './miniDom';

const doc = installMiniDom('');
const win = (globalThis as any).window;

/** 那一小块的替身：取了几回；每一回怎么了结由测试说（放行、取不到）。 */
const chunk = { asked: 0, settle: [] as { come: () => void; fail: () => void }[] };
/** 立体的沙盘的替身什么时候交出来由测试说；取了几回记着。null 是这个“浏览器”画不了立体的沙盘（照 miniDom 自己答的）。 */
const stage = { gate: null as Promise<void> | null, asked: 0 };

/** 取那一小块的一回：先压着，等测试说。取到过一回以后测试的工具自己记着它，不再叫这里；没取到的那一回它不记，下一回还叫这里。 */
const stillChunk = async (): Promise<Record<string, unknown>> => {
  chunk.asked += 1;
  await new Promise<void>((come, fail) => chunk.settle.push({ come, fail: () => fail(new Error('那一小块没有取到')) }));
  const { createFakeStillEngine } = await import('../../../src/ui/dev/fakeStill');
  return { stillEngine: createFakeStillEngine(), provideScale: () => {} };
};

/** 取立体的沙盘的那一处换成等测试放行的替身；取定格图的沙盘、先去要它的那两处是真的。 */
const enginesWithHeldTable = async (original: <T>() => Promise<T>): Promise<Record<string, unknown>> => {
  const actual = await original<typeof import('../../../src/stage/engines')>();
  return {
    ...actual,
    probeWebgl: () => (stage.gate ? { webgl2: true, caveat: false } : actual.probeWebgl()),
    loadStageEngine: async (style?: string): Promise<StageEngine> => {
      if (!stage.gate) return actual.loadStageEngine(style);
      stage.asked += 1;
      await stage.gate;
      const { createFakeStageEngine } = await import('../../../src/ui/dev/fakeStage');
      return createFakeStageEngine();
    },
  };
};

// 沙盘旁边的字用假的（同 pane-stills.test.tsx）
vi.mock('../../../src/domain', async (original) => {
  const actual = await original<typeof import('../../../src/domain')>();
  return {
    ...actual,
    sectionHeadings: (scene: StopScene) => scene.sections.map((s) => s.heading),
    sectionInfo: (scene: StopScene, heading: string): SectionInfo => {
      const s = scene.sections.find((x) => x.heading === heading)!;
      return { section: heading, date: s.date, line: s.line, note: { short: '短', brief: '更短', lines: ['长一', '长二'] }, far: [] };
    },
    stripTexts: (scene: StopScene, heading: string, names: 'ancient' | 'modern') => {
      const s = scene.sections.find((x) => x.heading === heading)!;
      return s.strips.map((id) => {
        const strip = scene.strips.find((x) => x.id === id)!;
        const tone = strip.of === 'river' ? 'water' : strip.of === 'far-town' ? 'far' : 'place';
        return { id, text: names === 'modern' && strip.modern ? strip.modern : strip.text, tone } as const;
      });
    },
  };
});

const [FIRST, SECOND] = FIXTURE_HEADINGS;
const table: StopTable = { kind: 'stop', key: 'f/chunk', scene: fixtureScene(), terrainUrl: 't.bin', stills: { manifest: {} as StillManifest, urls: {} } };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const attr = (el: MiniElement | null, name: string) => el?.getAttribute(name) ?? null;
/** 一个由测试放行的门。 */
function gate(): { wait: Promise<void>; open: () => void } {
  let open = (): void => {};
  const wait = new Promise<void>((resolve) => (open = resolve));
  return { wait, open };
}

/** 从头装一遍页面的程序，摆一栏。search 是地址里问号后面的；loading 是真的时候沙盘的数据还在读。 */
async function mount(search: string, loading = false) {
  vi.resetModules();
  // 两个替身每一回重新挂一遍：上一条取到过的那一小块、上一条那一份 engines.ts 都不留着
  vi.doMock('../../../src/stage/still', stillChunk);
  vi.doMock('../../../src/stage/engines', enginesWithHeldTable);
  chunk.asked = 0;
  chunk.settle.length = 0;
  stage.asked = 0;
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { StagePane } = await import('../../../src/ui/StagePane');
  const { STAGE_TEXT } = await import('../../../src/ui/text');
  win.location.search = search;
  win.matchMedia = () => ({ matches: false });
  const container = doc.createElement('div');
  doc.body.appendChild(container);
  const root = createRoot(container as any);
  let section: string | null = null;
  let reading = loading;
  const render = () =>
    act(async () => {
      root.render(<StagePane onStopPage written table={reading ? { state: 'loading' } : { state: 'ready', value: table }} section={section} route={{ state: 'ready', value: null }} onReloadTable={() => {}} />);
    });
  await render();
  const settle = (ms = 20) => act(async () => void (await sleep(ms)));
  const pane = () => container.querySelector('.stage-pane');
  /** 等到 ok() 成立：等的是结果，不是固定的一段时间。 */
  const until = async (ok: () => boolean, what: string, ms = 10_000) => {
    const end = Date.now() + ms;
    while (!ok() && Date.now() < end) await settle(10);
    if (!ok()) throw new Error(`等不到：${what}`);
  };
  return {
    STAGE_TEXT,
    settle,
    until,
    state: () => attr(pane(), 'data-stage-state'),
    picture: () => attr(pane(), 'data-stage-picture'),
    shows: () => attr(pane(), 'data-stage-section'),
    stills: () => container.querySelectorAll('.stage-still-host .fake-still').length,
    tables: () => container.querySelectorAll('.stage-host .fake-stage').length,
    notice: () => container.querySelector('.stage-notice p')?.textContent ?? null,
    message: () => container.querySelector('.stage-message p')?.textContent ?? null,
    button: () => container.querySelector('.stage-retry')?.textContent ?? null,
    said: () => container.querySelectorAll('.stage-says p').map((p) => p.textContent),
    act: (run: () => void) => act(async () => run()),
    /** 沙盘的数据读出来了。 */
    arrive: () => {
      reading = false;
      return render();
    },
    /** 读到另一小节。 */
    read: (heading: string) => {
      section = heading;
      return render();
    },
    unmount: async () => {
      await act(async () => root.unmount());
      container.remove();
    },
  };
}

afterEach(() => {
  stage.gate = null;
  vi.restoreAllMocks();
});

describe('定格图的沙盘是单独的一小块：沙盘栏头一回等它，到了才放图片；没取到照“这一次不放图片”办，不卡住', () => {
  it('这一栏一摆上就先去要那一小块：沙盘的数据还在读、栏里还没有沙盘的时候它已经在路上；数据到了不多取一回，它到了图片就出来', { timeout: 60_000 }, async () => {
    const page = await mount('?tier=still', true);
    await page.until(() => chunk.settle.length === 1, '那一小块被取了一回');
    expect(page.state()).toBe('loading');
    expect(page.picture()).toBe('none');
    await page.arrive();
    await page.settle(40);
    expect(chunk.asked).toBe(1);
    expect(page.picture()).toBe('none');
    expect(page.stills()).toBe(0);
    await page.act(() => chunk.settle[0].come());
    await page.until(() => page.picture() === 'still', '图片出来');
    expect(page.shows()).toBe(FIRST);
    expect(page.notice()).toBe(page.STAGE_TEXT.stillOnly);
    expect(chunk.asked).toBe(1);
    await page.unmount();
  });

  it('头一回，那一小块还没到：栏里没有图片、写着 loading，立体的沙盘也还没有去取；到了：图片出来，这才去取沙盘程序，摆好了盖上去', { timeout: 60_000 }, async () => {
    const table3d = gate();
    stage.gate = table3d.wait;
    const page = await mount('');
    await page.until(() => chunk.settle.length === 1, '那一小块被取了一回');
    await page.settle(60);
    expect(page.state()).toBe('loading');
    expect(page.picture()).toBe('none');
    expect(page.stills()).toBe(0);
    // 图片的那一层还没挂上：沙盘程序先不取
    expect(stage.asked).toBe(0);
    await page.act(() => chunk.settle[0].come());
    await page.until(() => page.picture() === 'still', '图片出来');
    expect(page.state()).toBe('loading');
    await page.until(() => stage.asked === 1, '沙盘程序被取了一回');
    await page.act(() => table3d.open());
    await page.until(() => page.state() === 'ready' && page.picture() === 'table', '立体的沙盘摆好了');
    expect(page.tables()).toBe(1);
    expect(chunk.asked).toBe(1);
    await page.unmount();
  });

  it('那一小块没取到：这一次不放图片（控制台里记一笔），立体的沙盘照常去取、摆好——不卡住，也不多说一句话', { timeout: 60_000 }, async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const table3d = gate();
    stage.gate = table3d.wait;
    const page = await mount('');
    await page.until(() => chunk.settle.length === 1, '那一小块被取了一回');
    expect(stage.asked).toBe(0);
    await page.act(() => chunk.settle[0].fail());
    await page.until(() => stage.asked === 1, '沙盘程序被取了一回');
    expect(warn.mock.calls.some((call) => String(call[0]).includes('这一小节的图片取不到，这一次不放图片了'))).toBe(true);
    expect(page.picture()).toBe('none');
    expect(page.state()).toBe('loading');
    await page.act(() => table3d.open());
    await page.until(() => page.state() === 'ready' && page.picture() === 'table', '立体的沙盘摆好了');
    expect(page.stills()).toBe(0);
    // 栏里没有哪一句“没能摆出来”“太慢”
    expect(page.said().filter((text) => text !== page.STAGE_TEXT.loading)).toEqual([]);
    await page.unmount();
  });

  it('只放图片的时候那一小块没取到：说的是没有图片时原有的那一句、按钮照旧；浏览器说网又通了再取一次，还是没取到，话不变；读到另一小节再取一次，这一回到了，图片出来', { timeout: 60_000 }, async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const page = await mount('?tier=still');
    await page.until(() => chunk.settle.length === 1, '那一小块被取了一回');
    await page.act(() => chunk.settle[0].fail());
    await page.until(() => page.message() !== null, '栏里说了一句话');
    expect(page.message()).toBe(page.STAGE_TEXT.slow);
    expect(page.button()).toBe(page.STAGE_TEXT.tryTable);
    expect(page.state()).toBe('slow');
    expect(page.picture()).toBe('none');
    // 浏览器说网又通了：再取一次（第二回）；又没取到，还是那一句
    await page.act(() => win.fire('online'));
    await page.until(() => chunk.settle.length === 2, '那一小块被取了第二回');
    await page.act(() => chunk.settle[1].fail());
    await page.until(() => page.message() !== null, '栏里还是那一句话');
    expect(page.message()).toBe(page.STAGE_TEXT.slow);
    // 读到另一小节：再取一次（第三回）；到了，图片出来，摆的是读到的那一节
    await page.read(SECOND);
    await page.until(() => chunk.settle.length === 3, '那一小块被取了第三回');
    await page.act(() => chunk.settle[2].come());
    await page.until(() => page.picture() === 'still', '图片出来');
    expect(page.shows()).toBe(SECOND);
    expect(page.message()).toBeNull();
    expect(page.notice()).toBe(page.STAGE_TEXT.stillOnly);
    expect(chunk.asked).toBe(3);
    await page.unmount();
  });

  it('它已经到了，这时候再摆一栏：不再去取，图片不用等它', { timeout: 60_000 }, async () => {
    const page = await mount('?tier=still');
    await page.until(() => chunk.settle.length === 1, '那一小块被取了一回');
    await page.act(() => chunk.settle[0].come());
    await page.until(() => page.picture() === 'still', '图片出来');
    await page.unmount();
    // 同一份页面的程序里再摆一栏（不从头装）：那一小块记着，不再取
    const { act } = await import('react');
    const { createRoot } = await import('react-dom/client');
    const { StagePane } = await import('../../../src/ui/StagePane');
    const container = doc.createElement('div');
    doc.body.appendChild(container);
    const root = createRoot(container as any);
    await act(async () => {
      root.render(<StagePane onStopPage written table={{ state: 'ready', value: table }} section={null} route={{ state: 'ready', value: null }} onReloadTable={() => {}} />);
    });
    const end = Date.now() + 10_000;
    const picture = () => attr(container.querySelector('.stage-pane'), 'data-stage-picture');
    while (picture() !== 'still' && Date.now() < end) await act(async () => void (await sleep(10)));
    expect(picture()).toBe('still');
    expect(chunk.asked).toBe(1);
    await act(async () => root.unmount());
    container.remove();
  });
});
