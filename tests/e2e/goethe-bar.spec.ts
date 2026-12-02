// 歌德的时间轴和小像在浏览器里（他的行迹是公历纪日的，二百七十六段，带着 sizes、legend、wide、playIn、name）。
// 他的全程沙盘自己（九节、纸条、只放图片的一档、几小块取不到的时候）在 tests/e2e/goethe-route.spec.ts；这里看时间轴的那一条和小像：
//   一、沙盘的替身上，“下一段”一下一下按完二百七十六段：每一段的两行字是做出来的那一份里的，页面叫沙盘把小像摆在哪、停下来看哪一节
//       （这一段写着 wide 的看全程）都对；“进第N站”只在他住在这一站的一段上有；“图例”里是他自己的九句。
//   二、只放图片（不靠 WebGL）：人物页的四种栏、首页的两种栏（把排在他前面的那位人物的卡片合上，首页摆的就是他的），两行字各有多少地方、
//       各多宽，同在 Node 里照字体文件和样式表算的差不到一个像素——每打开一页先在页面上探出眼前的浏览器怎么摆字，照探到的那一种算
//      （tests/support/barFit.ts 开头）；头一天第一行是“1749年　不满1岁　生在法兰克福”，第二行多半句“；图片上没有他的小像”；
//       刻度、圆点是那两个函数给的；时间轴取的是他自己的那一份行迹，不是别人的。
//   三、真的沙盘（完整的一档），两种窗口：头一天、他住在每一站自己的地名点上、三趟路的半路、他旁边立着名字的一段、写着 wide 的一段——
//       小像在沙盘的读数里（站着的时候正在那个地名点上，三十像素上下高）；照页面上量到的方块：有点的题签没有一条压着他占的那一块，
//       他脚下那个地名点自己的题签摆着，头一天和站在一站自己的地名点上的时候什么题签也不压着他本人（让出半个像素：摆法拿到的题签大小是
//       整像素，画出来的方块差零点几）。不拿页面上摆出来的同 Node 里摆的比：发布流程的浏览器量题签是照整像素的。
//       古名、今名换一下，他旁边立的名字跟着换；“播放”按得动、“暂停”停得住。每一处还问页面：他的头、腰、脚三处最上面是不是栏上边那一排按钮里的一样。
//   四、真的沙盘，横着、竖着拿的平板：原来他站在按钮后面的三段和另外三段（做出来的那一份里都写着 wide），停在那里看的是全程，按钮不压着他。
//   五、只放图片：原来头两个年份叠着的四种窗口上（歌德的三种，苏轼的一种），照页面上量到的数字自己的方块，年份之间都隔得开。
// 等的都是结果（expect.poll），等沙盘停下来看的是沙盘程序自己数的帧数（地址里带 ?debug=1 才有读数），不数画了几帧、不限定多少毫秒以内。
// 没有显卡的机器上、发布流程的软件渲染里都要过。只认 Chromium。

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { ItineraryBar } from '../../src/domain/itinerary';
import type { RouteScene } from '../../src/domain/scene';
import { routeCoords } from '../../src/domain/sceneGeoRoute';
import type { Figure, FigureCard } from '../../src/domain/types';
import { BAR_NOTE_TEXT } from '../../src/timebar/barNoteText';
import { barDiscs, barScale, barTicks, drawnTicks, groupSpans, labelledTicks } from '../../src/timebar/barScale';
import { stretchStart, whereAt } from '../../src/timebar/barWhere';
import { wordsAt } from '../../src/timebar/barWords';
import { entryAt, fontsFor, roomsOf, textWidth } from '../support/barFit';
import type { GlyphPlacing } from '../support/barFit';
import { BAR_PANES } from '../support/barPanes';
import type { BarPane } from '../support/barPanes';
import { readBytes } from '../support/readBytes';
import { closeCardOf, expectRealTable, fakeStage, fontsReady, realUrl, stagePane } from './helpers';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const readJson = <T>(path: string): T => JSON.parse(new TextDecoder().decode(readBytes(path))) as T;

/** 这份测试查的那一位。 */
const FIGURE = 'goethe';
const figure = readJson<Figure>(`content/figures/${FIGURE}/figure.json`);
const route = readJson<RouteScene>(`content/figures/${FIGURE}/scenes/route.json`);
const bar = readJson<ItineraryBar>(`content/figures/${FIGURE}/itinerary.bar.json`);
const cards = readJson<FigureCard[]>('content/figures/index.json').sort((a, b) => a.sortYear - b.sortYear);
const scale = barScale(bar);
const fonts = fontsFor(FIGURE);
const WHOLE = route.sections[0].heading;
const NUMBERS = '一二三四五六七八九十';
const markOf = (stopId: string): string => NUMBERS[figure.stops.findIndex((stop) => stop.id === stopId)];
/** 一站的那一节叫什么。 */
const viewOf = (stopId: string): string => route.sections.find((section) => section.stop === stopId)!.heading;
/** 时间轴停在第 i 段的时候沙盘栏看哪一节：这一段落在哪一站讲的年月里就看那一站的那一节；写着 wide 的（那一节装不下他）看全程。 */
const restView = (i: number): string => {
  const stretch = bar.stretches[i];
  return stretch.group !== undefined && stretch.wide !== true ? viewOf(stretch.group) : WHOLE;
};
/** 这一节的题签里指着这个地名点的那一条（没有是 undefined）。 */
const stripOf = (heading: string, placeId: string): string | undefined => {
  const section = route.sections.find((one) => one.heading === heading)!;
  return section.strips.find((id) => route.strips.find((strip) => strip.id === id)?.of === placeId);
};
/** “图例”里细线下面的几句（照 src/timebar/BarNote.tsx 的先后；他的行迹里没有沙盘上没有他的一段，讲空着的虚线格子的那一句不印）。 */
const legendLines = (pictures: boolean): string[] => {
  const own = bar.legend ?? {};
  return [pictures ? BAR_NOTE_TEXT.pictures : own.figure, own.scale, own.narrow, BAR_NOTE_TEXT.even, pictures ? undefined : own.names, own.moves, own.ages, own.camera, own.discs].filter((line): line is string => typeof line === 'string');
};

const READY_MS = 120_000;
const SECTION_MS = 60_000;
/** 真的沙盘的测试收尾时腾浏览器，三步合起来最多等这么久（见 leaveBrowserFree）。 */
const FREE_MS = 420_000;

/**
 * 真的沙盘的测试收尾时叫：把摆着沙盘的这一页关掉，等它真的没了，再在同一个浏览器里开一页空白页，等它画出两帧再关掉。
 * 缘故：发布流程的机器上（软件渲染），这份测试里真的沙盘的一条跑完以后，紧跟着的那一条两回都卡在“给它开一个新的窗口”上，
 * 等满六十秒算超时，重跑一遍才过（2026-12-02 的两次流程：768 × 1024 的那一条跟在 1440 × 900 的后面，1024 × 768 的那一条跟在
 * 768 × 1024 的后面）。浏览器那时候还在收拾上一座沙盘。收拾的工夫该算在摆沙盘的这一条自己头上（它自己的时限是十分钟、十五分钟），
 * 不该算在下一条开窗口的六十秒里：所以这一条等到浏览器又答得上话、画得出帧才算完。查的东西一样没有动。
 * 三步各用了多久印出来（只印，不查）：流程的记录里看得出浏览器是一下就腾出来了，还是等了几十秒。
 * 量到过的：发布流程的机器上（软件渲染的浏览器），加了这一段以后的头一回流程里四条各等了 135 秒、105 秒、24 秒、21 秒上下，
 * 差不多全在“开出一页空白页”这一步上（关掉那一页 3 到 8 毫秒，画出两帧 7 到 36 毫秒）；台式的电脑上三步合起来一两秒。
 * 三步合起来有一个自己的时限（FREE_MS，七分钟）：到了时限浏览器还没有腾出来，这一条不过，话里说停在哪一步。这是一个时限，同一条测试
 * 自己的时限是一回事（等不到就算不过），不是说浏览器该有多快：这样的时限要比它跑的最慢的机器上平常的数高出一大截，七分钟是
 * 那里量到的最慢一回的三倍多。叫它的四条自己的时限（十五分钟的两条、十分钟的两条）都比“它自己查的那些要用的工夫加上这七分钟”
 * 长。没有它，浏览器不回来的时候这三步要等满这一条自己的十分钟、十五分钟。它只管这三步：这一条不过以后，测试工具收拾这一条
 * 开的窗口另有一段时限（同这一条自己的时限一样长），浏览器真的不回来的话那一段还会再等，这里没有管，也没有试过。
 */
async function leaveBrowserFree(page: Page): Promise<void> {
  const context = page.context();
  const started = Date.now();
  let at = '关掉摆着沙盘的那一页';
  const steps = (async (): Promise<void> => {
    await page.close();
    await expect.poll(() => context.pages().length, { message: '摆着沙盘的那一页关掉了', timeout: READY_MS }).toBe(0);
    const closed = Date.now();
    at = '开一页空白页';
    const blank = await context.newPage();
    await blank.goto('about:blank');
    const opened = Date.now();
    at = '等空白页画出两帧';
    const frames = await blank.evaluate(() => new Promise<number>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(2)))));
    expect(frames, '浏览器又画得出帧了').toBe(2);
    const drawn = Date.now();
    await blank.close();
    console.log(`腾浏览器：关掉摆着沙盘的那一页 ${closed - started} 毫秒，开出一页空白页 ${opened - closed} 毫秒，画出两帧 ${drawn - opened} 毫秒`);
  })();
  // 时限先到的话，这三步后来再出的错不另报一回
  steps.catch(() => undefined);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`摆着真的沙盘的那一页关掉以后，等了 ${FREE_MS / 1000} 秒，浏览器还没有腾出来（停在“${at}”这一步）`)),
      FREE_MS,
    );
  });
  try {
    await Promise.race([steps, late]);
  } finally {
    clearTimeout(timer);
  }
}
/** 取一小块程序的请求：构建出来的叫 <名字>-<一串字符>.js，开发服务上是源文件。 */
const chunk = (name: string): RegExp => new RegExp(`/${name}(-[\\w-]{8})?\\.(js|ts|tsx)(\\?.*)?$`);
const BAR_CHUNK = chunk('TimeBar');

/** 构建出来的网站里一位人物时间轴用的那一份行迹叫什么（照 dist/.vite/manifest.json）；没有构建过的时候是 null（那时照地址里的文件夹认）。 */
function madeFileOf(figureId: string): string | null {
  try {
    const manifest = readJson<Record<string, { file: string }>>('dist/.vite/manifest.json');
    const item = manifest[`content/figures/${figureId}/itinerary.bar.json`];
    return item ? item.file.slice(item.file.lastIndexOf('/') + 1) : null;
  } catch {
    return null;
  }
}
/** 这个请求取的是不是这位人物时间轴用的那一份行迹。 */
const asksMadeFile = (url: string, figureId: string): boolean => {
  const built = madeFileOf(figureId);
  return url.includes(`/figures/${figureId}/itinerary.bar.json`) || (built !== null && url.endsWith(`/${built}`));
};

function watchRequests(page: Page): { all: () => string[] } {
  const seen: string[] = [];
  page.on('request', (request) => seen.push(request.url()));
  return { all: () => [...seen] };
}
function watchProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`页面出错：${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`控制台报错：${message.text()}`);
  });
  return problems;
}

/** 这个浏览器有没有 WebGL2。没有时：发布流程里算没通过，自己的机器上跳过。 */
async function needWebGL2(page: Page): Promise<void> {
  const hasWebGL2 = await page.evaluate(() => {
    try {
      return document.createElement('canvas').getContext('webgl2') !== null;
    } catch {
      return false;
    }
  });
  if (env.CI) expect(hasWebGL2, '发布流程的浏览器没有 WebGL2：真沙盘一次也没有起来过，不能算通过').toBe(true);
  else test.skip(!hasWebGL2, '这个浏览器没有 WebGL2');
}

/** 第一行的几样、第二行，现在印着什么。 */
const linesNow = (page: Page): Promise<{ when: string[]; known: string; enter: string | null; href: string | null }> =>
  page.evaluate(() => {
    const enter = document.querySelector('.stage-bar .bar-enter');
    return {
      when: [...document.querySelectorAll('.stage-bar .bar-when span')].map((span) => span.textContent ?? ''),
      known: document.querySelector('.stage-bar .bar-known')?.textContent ?? '',
      enter: enter ? (enter.textContent ?? '') : null,
      href: enter ? enter.getAttribute('href') : null,
    };
  });

/** 第 i 段起头的那一天第一行该印的几样（人物页上，栏够宽：年份、岁数、在哪）。 */
const whenOf = (day: number): string[] => {
  const words = wordsAt(bar, day);
  return [words.year, words.age, words.label];
};

test.describe('歌德的时间轴和小像', () => {
  test('他的行迹是这样的一份：公历纪日，二百七十六段，每一段都落在哪一站讲的年月里，八站各有他住下来的一段；带着“上一段”“下一段”和浅色带子的画法；挨着的两段第二行的句子没有一样的（下面一段一段走的时候照它认走到了哪一段）', () => {
    expect(bar.dating).toBe('gregorian');
    expect(bar.stretches).toHaveLength(276);
    expect(bar.stretches.every((stretch) => stretch.group !== undefined)).toBe(true);
    expect([...new Set(bar.stretches.filter((stretch) => stretch.look === 'stop').map((stretch) => stretch.group))].sort()).toEqual(figure.stops.map((stop) => stop.id).sort());
    expect([bar.sizes?.steps, bar.sizes?.band]).toEqual([true, true]);
    for (let i = 1; i < bar.stretches.length; i++) expect(bar.stretches[i].says, bar.stretches[i].id).not.toBe(bar.stretches[i - 1].says);
    expect(route.roads?.stopShows).toBe('stop-years');
    expect(whenOf(0)).toEqual(['1749年', '不满1岁', '生在法兰克福']);
    expect(bar.name).toBe(figure.name);
  });

  test('沙盘的替身上，“下一段”一下一下按完二百七十六段：每一段第一行的年份、周岁、“在哪”和第二行的句子是做出来的那一份里的；页面叫沙盘把小像摆在这一段起头的地方，说的是“停着”；停下来看的是这一段那一站的那一节，写着 wide 的看全程；“进第N站”只在他住在这一站的一段上有，通到那一站；“上一段”退回去；最后按到去世的那一天。“图例”点开是他自己的九句，说不准的印在前面', async ({ page }) => {
    test.setTimeout(600_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    const problems = watchProblems(page);
    await page.goto(`/?stage=fake&bar=0#/${FIGURE}`);
    const pane = stagePane(page);
    await expect(pane).toHaveAttribute('data-stage-state', 'ready', { timeout: SECTION_MS });
    await expect(pane).toHaveAttribute('data-stage-bar', '');
    await expect(page.locator('.stage-bar .bar-axis svg')).toHaveCount(1, { timeout: SECTION_MS });
    await expect(page.locator('.stage-bar .bar-hop')).toHaveText(['上一段', '下一段']);
    await expect(page.locator('.stage-bar .bar-step')).toHaveCount(0);
    await expect(page.locator('.stage-bar .bar-play')).toHaveText('播放');
    // 头一天
    await expect(page.locator('.stage-bar .bar-when span')).toHaveText(['1749年', '不满1岁', bar.first.label]);
    await expect(page.locator('.stage-bar .bar-known')).toHaveText(bar.first.says);
    await expect.poll(() => fakeStage(page).getAttribute('data-fake-piece')).toBe(JSON.stringify(whereAt(bar, 0)));
    // 一段一段往下：每按一下到下一段的起头
    const next = page.locator('.stage-bar .bar-hop').nth(1);
    let entries = 0;
    let wide = 0;
    for (let i = 1; i < bar.stretches.length; i++) {
      const stretch = bar.stretches[i];
      const day = stretchStart(bar, i);
      await next.click();
      await expect(page.locator('.stage-bar .bar-known'), stretch.id).toHaveText(stretch.says);
      const seen = await linesNow(page);
      expect(seen.when, stretch.id).toEqual(whenOf(day));
      expect(seen.when[2], stretch.id).toBe(stretch.label);
      // 小像：这一段起头的地方（路上的一段是那趟路的起点），时间轴停着
      await expect.poll(() => fakeStage(page).getAttribute('data-fake-piece'), { message: `${stretch.id}：小像摆在哪` }).toBe(JSON.stringify(whereAt(bar, day)));
      await expect(fakeStage(page), stretch.id).toHaveAttribute('data-fake-piece-rest', 'true');
      // 看哪一节
      await expect(pane, `${stretch.id}：停下来看的那一节`).toHaveAttribute('data-stage-section', restView(i), { timeout: SECTION_MS });
      if (stretch.wide) wide += 1;
      // 入口：只在他住在这一站的一段上
      const stays = stretch.look === 'stop';
      expect(seen.enter, `${stretch.id}：进一站的入口`).toBe(stays ? `进第${markOf(stretch.group!)}站` : null);
      if (stays) {
        expect(seen.href, stretch.id).toBe(`#/${FIGURE}/${stretch.group}`);
        entries += 1;
      }
      expect(await page.locator('.stage-bar .bar').getAttribute('data-bar-look'), stretch.id).toBe(stretch.look);
    }
    expect(wide, '写着 wide 的各段都走到了').toBe(bar.stretches.filter((stretch) => stretch.wide).length);
    expect(wide).toBeGreaterThan(0);
    expect(entries).toBe(bar.stretches.filter((stretch, i) => i > 0 && stretch.look === 'stop').length);
    // “上一段”：先到这一段的起头（已经在了），再按到上一段的起头
    await page.locator('.stage-bar .bar-hop').nth(0).click();
    await expect(page.locator('.stage-bar .bar-known')).toHaveText(bar.stretches[bar.stretches.length - 2].says);
    // 走到最后一天：最后一个位置的两行字
    await next.click();
    await next.click();
    await expect(page.locator('.stage-bar .bar-label')).toHaveText(bar.last.label);
    await expect(page.locator('.stage-bar .bar-known')).toHaveText(bar.last.says);
    // “图例”：点开是他自己的九句（摆着沙盘的时候），最前面是这一段的三样和那一句
    await page.locator('.stage-bar .bar-note').click();
    await expect(page.locator('.bar-panel .stage-note-lines p')).toHaveText(legendLines(false));
    expect(legendLines(false)).toHaveLength(9);
    await page.keyboard.press('Escape');
    await expect(page.locator('.bar-panel')).toHaveCount(0);
    // 有说不准的一段：点开以后那一句印在前面
    const doubt = bar.stretches.findIndex((stretch, i) => i > 0 && (stretch.unsure ?? '') !== '');
    expect(doubt).toBeGreaterThan(0);
    await page.locator('.stage-bar .bar-track').focus();
    await page.keyboard.press('Home');
    for (let i = 0; i < doubt; i++) await page.keyboard.press('PageUp');
    await expect(page.locator('.stage-bar .bar-known')).toHaveText(bar.stretches[doubt].says);
    await page.locator('.stage-bar .bar-note').click();
    await expect(page.locator('.bar-panel .bar-now-unsure')).toHaveText(`说不准的：${bar.stretches[doubt].unsure}`);
    expect(problems).toEqual([]);
  });

  // ---------------------------------------------------------------- 两行字：页面上量的同 Node 里算的

  /** 探的时候量的那一串字：十个数字各两个（随站的黑体里数字的宽不是整像素；汉字两种办法摆出来一样，探不出来）。 */
  const PROBE_RUN = '01234567890123456789';
  const PLACING_NAMES: Record<GlyphPlacing, string> = { fractional: '留着小数', whole: '每个字取整像素' };

  /** 探一下眼前的浏览器在这一页上是怎么摆字的（同 tests/e2e/bar-life.spec.ts 的那一个是一种问法）：两种算法都对不上的通不过。 */
  async function placingOf(page: Page, size: number, where: string): Promise<GlyphPlacing> {
    const sums: Record<GlyphPlacing, number> = { fractional: textWidth(PROBE_RUN, fonts.sans, size).width, whole: textWidth(PROBE_RUN, fonts.sans, size, 0, 'whole').width };
    expect(Math.abs(sums.whole - sums.fractional), `${where}：${size} 像素的字号上两种摆字的办法算出来的这一串数字只差这么多，探不出是哪一种`).toBeGreaterThan(2);
    const wide = await page.evaluate(
      ({ run, size }) => {
        const probe = document.createElement('span');
        probe.textContent = run;
        probe.style.cssText = `position: absolute; left: 0; top: 0; visibility: hidden; white-space: nowrap; letter-spacing: 0; font-size: ${size}px;`;
        (document.querySelector('.bar-when') as HTMLElement).appendChild(probe);
        const range = document.createRange();
        range.selectNodeContents(probe);
        const width = range.getBoundingClientRect().width;
        probe.remove();
        return width;
      },
      { run: PROBE_RUN, size },
    );
    const fits = (Object.keys(sums) as GlyphPlacing[]).filter((way) => Math.abs(wide - sums[way]) < 0.5);
    expect(fits, `${where}：探这个浏览器怎么摆字——“${PROBE_RUN}”（黑体，${size} 像素，不放字距）在页面上量到 ${wide}；留着小数算的是 ${sums.fractional}，每个字取整像素算的是 ${sums.whole}：哪一种都对不上`).toHaveLength(1);
    return fits[0];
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

  /** 在 Node 里算的：停在第 day 天的时候（index 是那一天所在的那一段，头一天是 0），这种栏上两行各有多少地方、各多宽。只放图片的栏。 */
  function wantedOn(pane: BarPane, index: number, day: number, placing: GlyphPlacing): { whenRoom: number; whenWide: number; knownRoom: number; knownWide: number; says: string; when: string[] } {
    const room = roomsOf(pane, { steps: true, calm: false, entry: entryAt(bar, index, true) }, fonts, placing);
    const words = wordsAt(bar, day, true);
    const pieces = [...(room.roomy && pane.home ? [bar.name] : []), words.year, ...(room.age && words.age ? [words.age] : []), words.label];
    // 最后一个字后面的字距没有算进“字多宽”；页面上量到的带着它（够宽的栏上是 0.34 像素），在一个像素的限度里头
    const whenWide = pieces.reduce((sum, piece) => sum + textWidth(piece, fonts.sans, room.size, room.spacing, placing).width, 0) + (pieces.length - 1) * room.between * room.size - room.spacing * room.size;
    return { whenRoom: room.when, whenWide, knownRoom: room.known, knownWide: textWidth(words.says, fonts.serif, 14, 0, placing).width, says: words.says, when: pieces };
  }

  /** 抽出来量的各段：每隔二十三段一段，“在哪”最长的两段，第二行最长的两段，在 Node 里算出来第一行最挤的那一段（t004）。 */
  const SAMPLE = (() => {
    const picked = new Set<number>();
    for (let i = 1; i < bar.stretches.length; i += 23) picked.add(i);
    [...bar.stretches.keys()].sort((a, b) => bar.stretches[b].label.length - bar.stretches[a].label.length).slice(0, 2).forEach((i) => picked.add(i));
    [...bar.stretches.keys()].sort((a, b) => bar.stretches[b].says.length - bar.stretches[a].says.length).slice(0, 2).forEach((i) => picked.add(i));
    picked.add(bar.stretches.findIndex((stretch) => stretch.id === 't004'));
    picked.delete(-1);
    picked.delete(0);
    return [...picked].sort((a, b) => a - b);
  })();

  test('只放图片（不靠 WebGL），人物页的四种栏和首页的两种栏（排在他前面的那位人物的卡片合上，首页摆的就是他的全程沙盘和时间轴）：头一天第一行是“1749年　不满1岁　生在法兰克福”（首页上栏够宽的时候前面是他的名字），第二行多半句“；图片上没有他的小像”；头一天和抽出来的各段，两行各有多少地方、各多宽，同在 Node 里照探到的摆字的办法算的差不到一个像素，算出来放得下的页面上没有截；刻度（1750 年的那一道不画）和圆点是那两个函数给的；时间轴取的是他自己的那一份行迹，别人的没有取；“图例”里头一句换成说图片的那一句，讲他旁边立名字的那一句不说', async ({ page }) => {
    test.setTimeout(600_000);
    const problems = watchProblems(page);
    const requests = watchRequests(page);
    const worst = [0, 0, 0, 0];
    let measuredSpots = 0;
    const found = new Set<GlyphPlacing>();
    const runs = groupSpans(scale);
    const others = cards.filter((card) => card.available && card.id !== FIGURE);
    // 首页摆的是头一位可以点进去的人物：排在他前面的各位合上（页面取到的卡片里），摆的就是他
    for (const card of cards.filter((one) => one.available && one.sortYear < (cards.find((mine) => mine.id === FIGURE)?.sortYear ?? 0))) await closeCardOf(page, card.id);
    for (const pane of BAR_PANES) {
      const where = `${pane.name}${pane.home ? '（首页）' : ''}`;
      await page.goto('about:blank');
      await page.setViewportSize(pane.window);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.goto(`/?tier=still#/${pane.home ? '' : FIGURE}`);
      if (pane.home) await expect(page.locator('.home-layout'), where).toHaveAttribute('data-figure', FIGURE, { timeout: SECTION_MS });
      await expect(stagePane(page), where).toHaveAttribute('data-stage-picture', 'still', { timeout: SECTION_MS });
      await expect(page.locator('.bar-axis svg'), where).toHaveCount(1, { timeout: SECTION_MS });
      await fontsReady(page);
      await expect.poll(() => page.locator('.bar-axis').evaluate((el) => el.clientWidth), { message: where }).toBe(pane.axis);
      const placing = await placingOf(page, roomsOf(pane, { steps: true, calm: false, entry: false }, fonts).size, where);
      found.add(placing);
      // 头一天，再是抽出来的各段（翻页键一下到下一段的起头）
      await page.locator('.bar-track').focus();
      let at = 0;
      for (const index of [0, ...SAMPLE]) {
        for (; at < index; at++) await page.keyboard.press('PageUp');
        const day = index === 0 ? 0 : stretchStart(bar, index) + 0.01;
        const want = wantedOn(pane, index, day, placing);
        const spot = `${where}，${index === 0 ? '头一天' : bar.stretches[index].id}`;
        await expect.poll(async () => (await measure(page)).says, { message: spot }).toBe(want.says);
        const got = await measure(page);
        expect((await linesNow(page)).when, spot).toEqual(want.when);
        expect(Math.abs(got.whenRoom - want.whenRoom), `${spot}：第一行的地方量到 ${got.whenRoom}，算的是 ${want.whenRoom}`).toBeLessThan(1);
        expect(Math.abs(got.whenWide - want.whenWide), `${spot}：第一行的字量到 ${got.whenWide}，算的是 ${want.whenWide}`).toBeLessThan(1);
        expect(Math.abs(got.knownRoom - want.knownRoom), `${spot}：第二行的地方量到 ${got.knownRoom}，算的是 ${want.knownRoom}`).toBeLessThan(1);
        expect(Math.abs(got.knownWide - want.knownWide), `${spot}：第二行的字量到 ${got.knownWide}，算的是 ${want.knownWide}`).toBeLessThan(1);
        // 这一份行迹在 Node 里算，每一处都放得下（tests/unit/bar-real-gregorian.test.ts）：页面上没有截
        expect(want.whenWide, spot).toBeLessThanOrEqual(want.whenRoom);
        expect(want.knownWide, spot).toBeLessThanOrEqual(want.knownRoom);
        expect(got.cut, spot).toBe(false);
        [got.whenRoom - want.whenRoom, got.whenWide - want.whenWide, got.knownRoom - want.knownRoom, got.knownWide - want.knownWide].forEach((off, k) => (worst[k] = Math.max(worst[k], Math.abs(off))));
        measuredSpots += 1;
        if (index === 0) {
          // 头一天：年份、不满1岁、生在法兰克福；只放图片，第二行多半句
          expect(want.when.slice(-3), spot).toEqual(['1749年', '不满1岁', '生在法兰克福']);
          expect(want.when[0], spot).toBe(pane.home && pane.inner >= 640 ? bar.name : '1749年');
          expect(got.says, spot).toBe(`${bar.first.says}；图片上没有他的小像`);
        }
      }
      // 刻度和圆点：照那两个函数；1750 年的那一道离最前面的一道不到 2 像素，不画
      const px = pane.axis / scale.total;
      const ticks = drawnTicks(barTicks(bar, scale), px);
      expect(ticks.map((tick) => tick.year), where).toEqual([1749, 1760, 1770, 1780, 1790, 1800, 1810, 1820, 1830]);
      const drawn = await page.evaluate(() => ({
        ticks: [...document.querySelectorAll('.bar-axis .bar-tick')].map((line) => Number(line.getAttribute('x1'))),
        years: [...document.querySelectorAll('.bar-track .bar-year')].map((year) => year.textContent ?? ''),
        discs: [...document.querySelectorAll('.bar-track .bar-disc')].map((disc) => [disc.textContent ?? '', (disc as HTMLElement).style.left]),
        spans: document.querySelectorAll('.bar-axis .bar-span').length,
        stays: document.querySelectorAll('.bar-axis rect.bar-stay').length,
        others: document.querySelectorAll('.bar-axis .bar-road, .bar-axis .bar-quiet, .bar-axis .bar-off').length,
      }));
      expect(drawn.ticks, where).toEqual(ticks.map((tick) => Math.round(tick.u * px * 10) / 10 + 0.5));
      expect(drawn.years, where).toEqual(labelledTicks(ticks, px).map((tick) => String(tick.year)));
      expect(drawn.years, where).not.toContain('1750');
      expect(drawn.discs, where).toEqual(barDiscs(runs, px, pane.axis).map((disc) => [markOf(disc.stop), `${Math.round(disc.x * 10) / 10}px`]));
      expect(drawn.spans, where).toBe(11);
      expect(drawn.stays, where).toBe(scale.blocks.filter((block) => block.look === 'stop').length);
      expect(drawn.others, where).toBe(0);
      // “上一段”“下一段”在，轴的两头没有按钮
      await expect(page.locator('.bar-hop'), where).toHaveText(['上一段', '下一段']);
      await expect(page.locator('.bar-step'), where).toHaveCount(0);
    }
    expect([...found], '各页上探到的摆字的办法不是同一种').toHaveLength(1);
    console.log(`  歌德的两行字：量了 ${measuredSpots} 处（六种栏，头一天和抽出来的 ${SAMPLE.length} 段）；量到的同算出来的最多差：第一行的地方 ${worst[0].toFixed(2)}，第一行的字 ${worst[1].toFixed(2)}，第二行的地方 ${worst[2].toFixed(2)}，第二行的字 ${worst[3].toFixed(2)} 像素；这个浏览器摆字的办法（在页面上探到的）：${[...found].map((way) => PLACING_NAMES[way]).join('、')}`);
    // “图例”：只放图片的时候头一句是说图片的那一句，讲他旁边立名字的那一句不说，别的是他自己的
    await page.locator('.stage-bar .bar-note').click();
    await expect(page.locator('.bar-panel .stage-note-lines p')).toHaveText(legendLines(true));
    expect(legendLines(true)).toHaveLength(8);
    expect(legendLines(true)[0]).toBe('这台设备上放的是沙盘的图片，图片上没有小像；时间轴上的字照样说他在哪里。');
    // 时间轴要的是这一栏摆着的那一位的行迹：他的取了，别人的一份也没有取；时间轴的那一段程序取了
    expect(requests.all().filter((url) => asksMadeFile(url, FIGURE)).length, '他时间轴用的那一份行迹').toBeGreaterThanOrEqual(1);
    for (const other of others) expect(requests.all().filter((url) => asksMadeFile(url, other.id)), `${other.id} 的那一份行迹`).toEqual([]);
    expect(requests.all().filter((url) => BAR_CHUNK.test(url)).length, '时间轴的那一段程序').toBeGreaterThanOrEqual(1);
    expect(madeFileOf(FIGURE) === null || others.every((other) => madeFileOf(other.id) !== madeFileOf(FIGURE)), '两位人物的那一小块不是同一个文件').toBe(true);
    expect(problems).toEqual([]);
  });

  // ---------------------------------------------------------------- 真的沙盘：小像和题签

  interface SeenLabel {
    id: string;
    text: string;
    shown: boolean;
    area: boolean;
    box: { left: number; top: number; right: number; bottom: number };
  }
  interface SeenTable {
    labels: SeenLabel[];
    /** 沙盘的读数里的小像：脚下那一点在页面上的哪里、多高；at 是沙盘里的米。没有是 null。 */
    him: { x: number; y: number; h: number; at: [number, number, number] } | null;
    frames: number;
  }

  /** 沙盘上现在的题签（照页面上量到的方块）和读数里的小像（脚下那一点换成页面上的位置：画布的左上角加读数里的数）。 */
  const tableNow = (page: Page): Promise<SeenTable> =>
    page.evaluate(() => {
      const read = (window as Window & { __stageReadout?: () => { piece?: { at: [number, number, number]; px: { x: number; y: number; h: number } } | null; perf?: { frames: number } } }).__stageReadout?.();
      const canvas = document.querySelector('.stage-host canvas')?.getBoundingClientRect();
      const layer = document.querySelector('.stage-host');
      const labels = Array.from(layer?.querySelectorAll<HTMLElement>('.strip-slip') ?? []).map((el) => {
        const box = el.getBoundingClientRect();
        return {
          id: el.dataset.stripId ?? '',
          text: el.querySelector('.strip-name')?.textContent ?? '',
          shown: getComputedStyle(el).visibility !== 'hidden' && box.width > 0,
          area: el.dataset.area === 'true',
          box: { left: box.left, top: box.top, right: box.right, bottom: box.bottom },
        };
      });
      const piece = read?.piece;
      return { labels, him: piece && canvas ? { x: canvas.left + piece.px.x, y: canvas.top + piece.px.y, h: piece.px.h, at: piece.at } : null, frames: read?.perf?.frames ?? -1 };
    });

  /** 等沙盘停下来、题签摆定：沙盘程序自己数的帧数连着几回不动，题签的方块连着两回一样。 */
  async function tableAtRest(page: Page, where: string): Promise<SeenTable> {
    let last = '';
    let still = 0;
    let seen = await tableNow(page);
    await expect
      .poll(
        async () => {
          seen = await tableNow(page);
          const now = JSON.stringify([seen.frames, seen.him ? [Math.round(seen.him.x * 10), Math.round(seen.him.y * 10)] : null, seen.labels.map((label) => [label.id, label.shown, Math.round(label.box.left * 10), Math.round(label.box.top * 10)])]);
          still = now === last && seen.frames >= 0 ? still + 1 : 0;
          last = now;
          return still >= 4;
        },
        { message: `${where}：沙盘一直没有停下来`, timeout: SECTION_MS, intervals: [250] },
      )
      .toBe(true);
    return seen;
  }

  /** 两个方块叠着的地方有没有超过半个像素（让出半个像素：摆法拿到的题签大小是整像素，画出来的方块差零点几）。 */
  const over = (a: { left: number; top: number; right: number; bottom: number }, b: { left: number; top: number; right: number; bottom: number }): boolean =>
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;

  /** 这一处照页面上量到的方块查那一条线；交回这一处的小像。own 是他脚下那个地名点自己的题签（这一节里有才写），strict 是“什么题签也不压着他本人”也查。 */
  function checkLine(seen: SeenTable, where: string, options: { own?: string; strict: boolean }): NonNullable<SeenTable['him']> {
    expect(seen.him, `${where}：沙盘的读数里要有小像`).not.toBeNull();
    const him = seen.him!;
    // 他占的那一块：脚下那一点左右各 10 像素，从帽顶到脚下再多 8 像素（src/stage/three/view.ts）；他本人：左右各是他的高的两成
    const block = { left: him.x - 10, right: him.x + 10, top: him.y - him.h, bottom: him.y + 8 };
    const body = { left: him.x - him.h * 0.2, right: him.x + him.h * 0.2, top: him.y - him.h, bottom: him.y };
    const shown = seen.labels.filter((label) => label.shown);
    expect(shown.filter((label) => !label.area && over(label.box, block)).map((label) => label.text), `${where}：有点的题签压着他占的那一块`).toEqual([]);
    if (options.strict) expect(shown.filter((label) => over(label.box, body)).map((label) => label.text), `${where}：有题签压着他本人`).toEqual([]);
    if (options.own !== undefined) expect(shown.map((label) => label.id), `${where}：他脚下那个地名点自己的题签摆着`).toContain(options.own);
    // 三十像素上下高（看得最斜的一节里三十六像素上下，魏玛（下）那一节二十二到二十五）
    expect(him.h, `${where}：小像多高`).toBeGreaterThan(20);
    expect(him.h, `${where}：小像多高`).toBeLessThan(37.5);
    return him;
  }

  /**
   * 小像的头、腰、脚三处，页面上最上面的东西里有没有栏上边那一排按钮（.stage-controls）里的一样：问页面那一点上从上到下叠着什么
   *（elementsFromPoint），画布上面的各样里在那一排里的，说出来是哪一处、哪一样。读数里没有小像是 null。
   */
  const controlsOnHim = (page: Page): Promise<string[] | null> =>
    page.evaluate(() => {
      const read = (window as Window & { __stageReadout?: () => { piece?: { px: { x: number; y: number; h: number } } | null } }).__stageReadout?.();
      const canvas = document.querySelector('.stage-host canvas');
      const piece = read?.piece;
      if (!piece || !canvas) return null;
      const box = canvas.getBoundingClientRect();
      const out: string[] = [];
      for (const [name, dy] of [
        ['头', 2 - piece.px.h],
        ['腰', -piece.px.h / 2],
        ['脚', -2],
      ] as const) {
        const stack = document.elementsFromPoint(box.left + piece.px.x, box.top + piece.px.y + dy);
        const at = stack.indexOf(canvas);
        for (const el of at < 0 ? stack : stack.slice(0, at)) if (el.closest('.stage-controls')) out.push(`${name}：${(el.textContent ?? '').trim() || el.className}`);
      }
      return out;
    });

  /** 要看的各处：第几段，往里走几下（一下是这一段的八分之一），是什么。照先后。 */
  const STATES = (() => {
    const list: { index: number; arrows: number; what: 'first' | 'home' | 'road' | 'named' | 'wide' }[] = [{ index: 0, arrows: 0, what: 'first' }];
    // 他住在每一站自己的地名点上：每一站他住下来的头一段（最前面的那一段不算：停在它起头就是头一天）
    for (const stop of figure.stops) list.push({ index: bar.stretches.findIndex((stretch, i) => i > 0 && stretch.look === 'stop' && stretch.group === stop.id), arrows: 0, what: 'home' });
    // 三趟路的半路（不是写着 wide 的）：前、中、后各一趟
    for (const from of [20, 110, 230]) list.push({ index: bar.stretches.findIndex((stretch, i) => i >= from && stretch.look === 'road' && stretch.wide !== true), arrows: 4, what: 'road' });
    // 他旁边立着名字的一段：站在一个地名点上、带着名字，这一段那一站的那一节里又没有指着它的题签（不是写着 wide 的）
    list.push({ index: bar.stretches.findIndex((stretch, i) => stretch.name !== undefined && stretch.place !== undefined && stretch.wide !== true && stripOf(restView(i), stretch.place) === undefined), arrows: 0, what: 'named' });
    // 写着 wide 的一段（站着的）：停下来看的是全程
    list.push({ index: bar.stretches.findIndex((stretch) => stretch.wide === true && stretch.look !== 'road'), arrows: 0, what: 'wide' });
    return list.filter((state) => state.index >= 0).sort((a, b) => a.index - b.index || a.arrows - b.arrows);
  })();

  for (const window of [
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
  ]) {
    test(`真的沙盘（完整的一档），窗口 ${window.width} × ${window.height}：头一天、他住在每一站自己的地名点上、三趟路的半路、他旁边立着名字的一段、写着 wide 的一段——沙盘的读数里有小像（站着的时候正在那个地名点上），三十像素上下高；照页面上量到的方块，有点的题签没有一条压着他占的那一块，他脚下那个地名点自己的题签摆着，头一天和站在一站自己的地名点上的时候什么题签也不压着他本人（让出半个像素）；他旁边立的名字古名今名跟着换；“进第N站”只在住在这一站的一段上有；“播放”按得动，“暂停”停得住`, async ({ page }) => {
      test.setTimeout(900_000);
      await page.setViewportSize(window);
      const problems = watchProblems(page);
      await page.goto(realUrl(`#/${FIGURE}`, 'full', '&debug=1'));
      await needWebGL2(page);
      const pane = stagePane(page);
      await expect(pane).toHaveAttribute('data-stage-level', 'route', { timeout: READY_MS });
      await expectRealTable(page, 'full', READY_MS);
      await expect(pane).toHaveAttribute('data-stage-bar', '');
      await expect(page.locator('.stage-bar .bar-axis svg')).toHaveCount(1, { timeout: SECTION_MS });
      await expect(page.locator('.stage-bar .bar-label')).toHaveText(bar.first.label);
      expect(STATES.map((state) => state.what).sort()).toEqual(['first', 'home', 'home', 'home', 'home', 'home', 'home', 'home', 'home', 'named', 'road', 'road', 'road', 'wide']);
      const coords = routeCoords(route.frame);
      const lines: string[] = [];
      await page.locator('.stage-bar .bar-track').focus();
      let at = 0;
      for (const state of STATES) {
        const stretch = bar.stretches[state.index];
        const where = `${window.width} × ${window.height}，${state.what === 'first' ? '头一天' : `${stretch.id}${state.arrows ? ` 往里 ${state.arrows}/8` : ''}（${stretch.label}）`}`;
        for (; at < state.index; at++) await page.keyboard.press('PageUp');
        for (let k = 0; k < state.arrows; k++) await page.keyboard.press('ArrowRight');
        await expect(page.locator('.stage-bar .bar-known'), where).toHaveText(state.what === 'first' ? bar.first.says : stretch.says);
        await expect(pane, `${where}：看的那一节`).toHaveAttribute('data-stage-section', state.what === 'first' ? WHOLE : restView(state.index), { timeout: SECTION_MS });
        await expectRealTable(page, 'full', READY_MS);
        const heading = state.what === 'first' ? WHOLE : restView(state.index);
        const standing = stretch.place;
        const own = standing !== undefined ? stripOf(heading, standing) : undefined;
        const seen = await tableAtRest(page, where);
        const him = checkLine(seen, where, { own, strict: state.what === 'first' || state.what === 'home' });
        // 他不在栏上边那一排按钮的后面（问页面：他的头、腰、脚三处最上面是什么）
        expect(await controlsOnHim(page), `${where}：栏上边那一排按钮压着他`).toEqual([]);
        if (standing !== undefined) {
          // 站着的一段：小像正在那个地名点上（平面上的位置就是那个点）
          const place = route.places.find((one) => one.id === standing)!;
          const [x, z] = coords.toLocal(place.at);
          expect(Math.abs(him.at[0] - x), `${where}：小像在 (${him.at[0]}, ${him.at[2]})，${place.name}的点在 (${x}, ${z})`).toBeLessThan(0.01);
          expect(Math.abs(him.at[2] - z), `${where}：小像在 (${him.at[0]}, ${him.at[2]})，${place.name}的点在 (${x}, ${z})`).toBeLessThan(0.01);
        }
        // 入口：只在他住在这一站的一段上
        await expect(page.locator('.stage-bar .bar-enter'), `${where}：进一站的入口`).toHaveCount(stretch.look === 'stop' && state.arrows === 0 ? 1 : 0);
        const named = seen.labels.find((label) => label.id === 'piece-name');
        if (state.what === 'named') {
          // 这一节里没有指着这个地名点的题签：他旁边立出它的名字；换成今名，立的跟着换（沙盘上指着它的题签写了今名的）
          expect(named?.shown, `${where}：他旁边立出的名字`).toBe(true);
          expect(named?.text, where).toBe(stretch.name);
          const modern = route.strips.find((strip) => strip.of === standing && strip.modern !== undefined)?.modern;
          await pane.locator('.names-switch button', { hasText: '今名' }).click();
          const after = await tableAtRest(page, `${where}，今名`);
          checkLine(after, `${where}，今名`, { strict: false });
          expect(after.labels.find((label) => label.id === 'piece-name')?.text, `${where}，今名`).toBe(modern ?? stretch.name);
          await pane.locator('.names-switch button', { hasText: '古名' }).click();
          const back = await tableAtRest(page, `${where}，换回古名`);
          expect(back.labels.find((label) => label.id === 'piece-name')?.text, `${where}，换回古名`).toBe(stretch.name);
          await page.locator('.stage-bar .bar-track').focus();
        } else if (own !== undefined || stretch.look === 'road') {
          // 这一节里有他脚下那个地名点的题签、或者他在路上：旁边不另立名字
          expect(named?.shown ?? false, `${where}：他旁边不立名字`).toBe(false);
        }
        const hidden = seen.labels.filter((label) => !label.shown);
        lines.push(`  ${where}：看“${heading}”，小像 ${him.h.toFixed(1)} 像素高；题签 ${seen.labels.length} 条，没摆的 ${hidden.length} 条${hidden.length ? `（${hidden.map((label) => `${label.text}${label.area ? '·没有点' : ''}`).join('、')}）` : ''}`);
        // 往里走过的退回这一段的起头，下一处照旧从起头数
        for (let k = 0; k < state.arrows; k++) await page.keyboard.press('ArrowLeft');
      }
      console.log(`歌德的小像和题签（真的沙盘，完整的一档）：\n${lines.join('\n')}`);
      // 播放：按一下走起来（圆钮往前），再按一下停住（按钮上的字换回来，圆钮不动了）
      const play = page.locator('.stage-bar .bar-play');
      const now = (): Promise<number> => page.locator('.stage-bar .bar-track').evaluate((el) => Number(el.getAttribute('aria-valuenow')));
      await page.locator('.stage-bar .bar-track').focus();
      await page.keyboard.press('Home');
      await expect(page.locator('.stage-bar .bar-label')).toHaveText(bar.first.label);
      await expect(play).toHaveText('播放');
      const before = await now();
      await play.click();
      await expect(play).toHaveText('暂停');
      await expect.poll(now, { message: '播放起来以后圆钮往前走', timeout: SECTION_MS }).toBeGreaterThan(before);
      await play.click();
      await expect(play).toHaveText('播放');
      const stopped = await now();
      await expect.poll(async () => [await now(), await now()], { message: '停住以后圆钮不动' }).toEqual([stopped, stopped]);
      expect(problems).toEqual([]);
      await leaveBrowserFree(page);
    });
  }

  // ---------------------------------------------------------------- 他不站在按钮后面
  //
  // 2026-12-02 以前工具算“这一节装不装得下他”只问脚：t023（回埃姆斯的路上，法兰克福那一节）在竖着拿的平板上他只露出下摆，
  // 横着拿的平板上 t023、t127（在皮尔蒙特）、t128 他的头在按钮后面。现在他画出来的那一块碰着按钮的各段也写 wide、看全程。
  // 这里到真的页面上、那两种窗口上看那三段，和另外三段（也是因为按钮才写 wide 的）。

  /** 原来他站在按钮后面的三段，和另外挑的三段：都是只因为按钮才写着 wide 的。 */
  const BEHIND = ['t022', 't023', 't069', 't099', 't127', 't128'];

  for (const window of [
    { width: 1024, height: 768 },
    { width: 768, height: 1024 },
  ]) {
    test(`真的沙盘（完整的一档），窗口 ${window.width} × ${window.height}：原来他站在栏上边那一排按钮后面的三段（t023、t127、t128）和另外三段（t022、t069、t099）——做出来的那一份里这六段都写着 wide，时间轴停在它们起头的时候看的是全程；小像在沙盘的读数里，他的头、腰、脚三处页面上最上面的都不是那一排按钮里的哪一样`, async ({ page }) => {
      test.setTimeout(600_000);
      const indexes = BEHIND.map((id) => bar.stretches.findIndex((stretch) => stretch.id === id));
      expect(indexes.every((index) => index > 0), '这六段都在做出来的那一份里').toBe(true);
      for (const index of indexes) expect(bar.stretches[index].wide, `${bar.stretches[index].id} 写着 wide`).toBe(true);
      await page.setViewportSize(window);
      const problems = watchProblems(page);
      await page.goto(realUrl(`#/${FIGURE}`, 'full', '&debug=1'));
      await needWebGL2(page);
      const pane = stagePane(page);
      await expect(pane).toHaveAttribute('data-stage-level', 'route', { timeout: READY_MS });
      await expectRealTable(page, 'full', READY_MS);
      await expect(page.locator('.stage-bar .bar-axis svg')).toHaveCount(1, { timeout: SECTION_MS });
      await expect(page.locator('.stage-bar .bar-label')).toHaveText(bar.first.label);
      // 那一排按钮在：开关和它旁边的按钮（沙盘在上的窗口上还有“收起沙盘”）
      await expect(pane.locator('.stage-controls .names-switch')).toHaveCount(1);
      await expect(pane.locator('.stage-controls .stage-reset')).toHaveCount(1);
      const lines: string[] = [];
      await page.locator('.stage-bar .bar-track').focus();
      let at = 0;
      for (const index of indexes) {
        const stretch = bar.stretches[index];
        const where = `${window.width} × ${window.height}，${stretch.id}（${stretch.label}）`;
        for (; at < index; at++) await page.keyboard.press('PageUp');
        await expect(page.locator('.stage-bar .bar-known'), where).toHaveText(stretch.says);
        await expect(pane, `${where}：看的是全程`).toHaveAttribute('data-stage-section', WHOLE, { timeout: SECTION_MS });
        await expectRealTable(page, 'full', READY_MS);
        const seen = await tableAtRest(page, where);
        expect(seen.him, `${where}：沙盘的读数里要有小像`).not.toBeNull();
        expect(await controlsOnHim(page), `${where}：栏上边那一排按钮压着他`).toEqual([]);
        lines.push(`  ${where}：看“${WHOLE}”，小像 ${seen.him?.h.toFixed(1)} 像素高，头、腰、脚三处最上面都不是按钮`);
      }
      console.log(`歌德的小像不站在按钮后面（真的沙盘，完整的一档）：\n${lines.join('\n')}`);
      expect(problems).toEqual([]);
      await leaveBrowserFree(page);
    });
  }

  // ---------------------------------------------------------------- 轴下面的年份
  //
  // 头两个年份的数字原来在这几种窗口上是叠着的（歌德的“1749”“1770”，苏轼的“1037”“1050”）：紧跟着头一个写的那一个现在要多隔半个数字的宽
  //（src/timebar/barScale.ts 的 labelledTicks；tests/unit/bar-scale.test.ts 照两份行迹一个像素一个像素的轴宽查着）。这里到页面上量数字自己的方块。
  // 只放图片的那一档就有时间轴，不靠 WebGL。量的都是页面上的方块，不拿去同算出来的宽比：只查“不叠着、隔得开”，
  // 和一个数字不比规矩里算的宽（规矩里取的是两种摆字的办法里宽的那一个：32 像素）。

  test('轴下面的年份（只放图片，不靠 WebGL）：歌德的人物页 1536 × 864、1600 × 900、1024 × 1366，苏轼的人物页 1920 × 1080——原来头两个年份叠着的四种窗口上，照页面上量到的数字自己的方块，哪两个年份之间都空着 7 像素以上，一个数字不超过 32 像素半宽；写出来的就是那个函数给的那几个（歌德的没有“1770”，苏轼的没有“1050”）', async ({ page }) => {
    test.setTimeout(300_000);
    const problems = watchProblems(page);
    const lines: string[] = [];
    for (const [figureId, window, gone] of [
      [FIGURE, { width: 1536, height: 864 }, '1770'],
      [FIGURE, { width: 1600, height: 900 }, '1770'],
      [FIGURE, { width: 1024, height: 1366 }, '1770'],
      ['su-shi', { width: 1920, height: 1080 }, '1050'],
    ] as const) {
      const where = `${figureId} ${window.width} × ${window.height}`;
      const made = figureId === FIGURE ? bar : readJson<ItineraryBar>(`content/figures/${figureId}/itinerary.bar.json`);
      const madeScale = barScale(made);
      await page.goto('about:blank');
      await page.setViewportSize(window);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.goto(`/?tier=still#/${figureId}`);
      await expect(stagePane(page), where).toHaveAttribute('data-stage-picture', 'still', { timeout: SECTION_MS });
      await expect(page.locator('.bar-axis svg'), where).toHaveCount(1, { timeout: SECTION_MS });
      await fontsReady(page);
      /** 轴画出来多宽，每一个年份写的是什么、数字自己的方块从哪到哪（从轴的左头量）。 */
      const read = (): Promise<{ axis: number; years: { text: string; left: number; right: number }[] }> =>
        page.evaluate(() => {
          const line = document.querySelector('.bar-axis') as HTMLElement;
          const axis = line.getBoundingClientRect();
          return {
            // 程序照它算一个单位多少像素的那个宽（整数）
            axis: line.clientWidth,
            years: [...document.querySelectorAll('.bar-track .bar-year')].map((el) => {
              const range = document.createRange();
              range.selectNodeContents(el);
              const box = range.getBoundingClientRect();
              return { text: el.textContent ?? '', left: box.left - axis.left, right: box.right - axis.left };
            }),
          };
        });
      // 量到连着两回一样才算数（刚打开、字体刚到的时候轴还在变宽）
      let seen = await read();
      let last = '';
      await expect
        .poll(
          async () => {
            seen = await read();
            const now = JSON.stringify(seen);
            const same = now === last;
            last = now;
            return same && seen.years.length > 0;
          },
          { message: `${where}：年份一直在变`, timeout: SECTION_MS, intervals: [200] },
        )
        .toBe(true);
      // 写出来的就是那个函数照这么宽的轴给的那几个；原来叠着的那一个不写了
      const px = seen.axis / madeScale.total;
      const wanted = labelledTicks(drawnTicks(barTicks(made, madeScale), px), px).map((tick) => String(tick.year));
      expect(seen.years.map((year) => year.text), where).toEqual(wanted);
      expect(wanted, where).not.toContain(gone);
      // 数字自己的方块：一个不超过 32 像素半宽，哪两个之间都空着 7 像素以上（规矩是 8，量到的差零点几）
      for (const year of seen.years) expect(year.right - year.left, `${where}：“${year.text}”多宽`).toBeLessThanOrEqual(32.5);
      const gaps = seen.years.slice(1).map((year, i) => year.left - seen.years[i].right);
      gaps.forEach((gap, i) => expect(gap, `${where}：“${seen.years[i].text}”和“${seen.years[i + 1].text}”之间`).toBeGreaterThan(7));
      // 头一个从轴的左头写起，不往左探
      expect(seen.years[0].left, `${where}：头一个年份`).toBeGreaterThan(-0.5);
      lines.push(`  ${where}：轴 ${seen.axis} 像素，年份 ${seen.years.map((year) => year.text).join(' ')}；最挤的两个之间空 ${Math.min(...gaps).toFixed(2)} 像素，最宽的数字 ${Math.max(...seen.years.map((year) => year.right - year.left)).toFixed(2)} 像素`);
    }
    console.log(`轴下面的年份（页面上量到的数字自己的方块）：\n${lines.join('\n')}`);
    expect(problems).toEqual([]);
  });
});
