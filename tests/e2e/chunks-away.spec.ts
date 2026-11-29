// 页面一打开就下载的程序外面另有三小块，用到才取：放图片的程序（定格图的沙盘，src/stage/still）、从全程沙盘潜到一站的规矩和先后
//（src/ui/dive.ts）、?debug=1 那一行读数怎么写（src/ui/debugLine.ts）。这里在真的浏览器里把它们的请求拦下来（压住不放、断一回、一直断），
// 看页面是什么样：
//   放图片的那一小块压着：栏里还没有图片，不说“没能……”，目录照常；放行了图片就出来；从头到尾只要过一回；
//   压着、要摆立体的沙盘（真沙盘）：沙盘程序不陪着死等——那一小块还压着，沙盘程序已经去要了，沙盘照常摆好；
//   断一回：页面自己再要一遍，图片出来，读者什么也不用按——栏已经等着它的时候断的那一回也一样，栏里没有说过“没有图片可放”的那一句；
//   一直断：只放图片的栏说它没有图片可放时的那一句（说以前自己再要过一遍），不卡住，正文照常；网通了（online）再要一遍，图片出来，那一行话换回平常的一句；
//   潜的那一小块一直断、压着：全程沙盘照常摆好；点有自己的沙盘的一站照平常换页，栏上不写潜的记号，什么也不说；
//   压着的放行了：一到就听上，沙盘不重摆，点了就潜；
//   没有地方可潜的全程沙盘（各站都没有自己的沙盘的人物）：一回也不要潜的那一小块；
//   ?debug=1 那一小块一直断：那一行在，空着，沙盘照常；取得到就印出来；不带 ?debug=1 的页面一回也不要它。
// 没有出错没人接的（每一条都看）。假 DOM 里的那一半（先后、取几回、等不等、等多久——那里用假的钟量那一秒钟和那 400 毫秒）在
// tests/unit/still-chunk.test.ts、tests/unit/page/still-chunk-pane.test.tsx、tests/unit/page/dive-chunk-pane.test.tsx、tests/unit/page/start-up.test.tsx。
// 这里不看钟：等多久由压着的请求说——那一小块一直不放，后面的事照样发生了，就是没有死等它。
// 图片是真的（?tier=still：只放图片，不摆立体的沙盘，不靠 WebGL）；要摆沙盘的几条用替身（?stage=fake），替身上潜的开关要带 ?dive=1 才开；
// 只有“沙盘程序不陪着放图片的那一小块死等”那一条摆真沙盘（替身不放真的图片）。
// 真沙盘上从头潜到尾在 tests/e2e/dive.spec.ts。运行：npx playwright test tests/e2e/chunks-away.spec.ts

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { namesIn, readBytes } from '../support/readBytes';
import { expectRealTable, fakeStage, fakeUrl, firstOpenFigureOnDisk, realUrl, routeOnDisk, stagePane, stopsWithScenes } from './helpers';
import { PANE_SAYS, notice } from './paneHelpers';

/** 三小块的请求：构建出来的叫 still-<一串字符>.js、dive-<一串字符>.js、debugLine-<一串字符>.js，开发服务上是源文件。 */
const STILL_REQUEST = /\/still(-[\w-]+)?\.js(\?.*)?$|\/src\/stage\/still\/index\.ts(\?.*)?$/;
const DIVE_REQUEST = /\/dive(-[\w-]+)?\.(js|ts)(\?.*)?$/;
const DEBUG_REQUEST = /\/debugLine(-[\w-]+)?\.(js|ts)(\?.*)?$/;
/** 沙盘程序的请求（和 tests/e2e/pane-stills.spec.ts 认的是同一个名字）。 */
const ENGINE_REQUEST = /\/engine(-[\w-]+)?\.(js|ts)(\?.*)?$/;
/** 真沙盘从打开页面到摆好，最多等这么久（没有显卡的机器上要几十秒；和 tests/e2e/real-table.spec.ts 一样宽）。 */
const READY_MS = 120_000;

const FIGURE = firstOpenFigureOnDisk();
/** 全程沙盘上排在最前面的、有自己的沙盘、正文也写好了的一站：只放图片的几条看它的页面，潜的两条点的是它。 */
const STOP = (() => {
  if (FIGURE === null) return null;
  const written = new Set(stopsWithScenes().filter((one) => one.figureId === FIGURE && one.written).map((one) => one.stopId));
  return routeOnDisk(FIGURE)?.sections.find((section) => section.stop && written.has(section.stop))?.stop ?? null;
})();
const NOTHING = 'content/ 里没有可以点进去的人物，或者他的全程沙盘上没有写好了正文又有自己的沙盘的站';
/**
 * 有全程沙盘、各站却都没有自己的沙盘的一位人物和他的头一站（figure.json 里一站也没写 table）：他的全程沙盘上没有地方可潜。
 * 照文件夹名的先后取头一位；一位也没有（每位人物都有了自己的站点沙盘）是 null，那一条就跳过——假 DOM 里的那一条不靠内容，照旧守着。
 */
const NOWHERE = (() => {
  for (const figureId of namesIn('content/figures')) {
    if (figureId.includes('.') || routeOnDisk(figureId) === null) continue;
    let stops: { id: string; table?: boolean }[];
    try {
      stops = (JSON.parse(new TextDecoder().decode(readBytes(`content/figures/${figureId}/figure.json`))) as { stops: { id: string; table?: boolean }[] }).stops;
    } catch {
      continue;
    }
    if (stops.length > 0 && !stops.some((stop) => stop.table === true)) return { figureId, stopId: stops[0].id };
  }
  return null;
})();

/** 只放图片的栏没有图片可放时的那一句（src/ui/text.ts 的 slow），照原样抄在这里。 */
const NO_PICTURE = '立体的沙盘在这台设备上太慢，先不摆了，正文可以照常读。';

/** 只放图片的地址（?tier=still，真的图片）。 */
const stillUrl = (hash: string): string => realUrl(hash, null, '&tier=still');

/** 没人接的出错记在这里。 */
function watchErrors(page: Page): string[] {
  const uncaught: string[] = [];
  page.on('pageerror', (error) => uncaught.push(String(error)));
  return uncaught;
}

/** 在页面里装一个记事的：栏上潜的记号（data-stage-dive）每出来一回记一笔，记的是往哪一站。 */
async function watchDiveMarks(page: Page): Promise<void> {
  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { __diveMarks: string[] }).__diveMarks = log;
    let last: string | null = null;
    new MutationObserver(() => {
      const now = document.querySelector('.stage-pane')?.getAttribute('data-stage-dive') ?? null;
      if (now !== null && now !== last) log.push(now);
      last = now;
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-stage-dive'] });
  });
}
const diveMarks = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { __diveMarks: string[] }).__diveMarks.slice());

/** 页面里记下的几样（见 notePane）。 */
interface PaneNotes {
  /** 沙盘栏上“现在放着的是什么”（data-stage-picture）先后是哪几样。 */
  pictures: string[];
  /** 栏里带按钮的那一句话（.stage-message）先后说过哪几句。 */
  messages: string[];
  /** 窗口上现在有几个听 pagehide 的：潜的那一小块听上的时候添一个、收掉的时候去一个（src/ui/dive.ts 的 watchDives），页面里别处不听它。 */
  diveListeners: number;
}

/**
 * 在页面的程序跑起来以前装一个记事的（换了页面也在）：沙盘栏上放着的是什么每变一回记一笔，栏里带按钮的那一句话每出来一回记一笔，
 * 潜的那一小块听上了没有也数着。当场记，所以“中间有没有说过那一句”不会漏掉；用 paneNotes 取回来。
 */
async function notePane(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const notes: PaneNotes = { pictures: [], messages: [], diveListeners: 0 };
    (window as unknown as { __paneNotes: PaneNotes }).__paneNotes = notes;
    const add = window.addEventListener.bind(window) as (...args: unknown[]) => void;
    const remove = window.removeEventListener.bind(window) as (...args: unknown[]) => void;
    window.addEventListener = ((...args: unknown[]) => {
      if (args[0] === 'pagehide') notes.diveListeners += 1;
      add(...args);
    }) as typeof window.addEventListener;
    window.removeEventListener = ((...args: unknown[]) => {
      if (args[0] === 'pagehide') notes.diveListeners -= 1;
      remove(...args);
    }) as typeof window.removeEventListener;
    const look = (): void => {
      const pane = document.querySelector('.stage-pane');
      const picture = pane?.getAttribute('data-stage-picture') ?? null;
      if (picture !== null && picture !== notes.pictures[notes.pictures.length - 1]) notes.pictures.push(picture);
      const said = pane?.querySelector('.stage-message p')?.textContent ?? null;
      if (said !== null && said !== notes.messages[notes.messages.length - 1]) notes.messages.push(said);
    };
    const begin = (): void => {
      if (!document.documentElement) return void setTimeout(begin, 0);
      new MutationObserver(look).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-stage-picture'] });
    };
    begin();
  });
}
const paneNotes = (page: Page): Promise<PaneNotes> => page.evaluate(() => ({ ...(window as unknown as { __paneNotes: PaneNotes }).__paneNotes }));

/** 人物页目录里通到这一站的那一行。 */
const stopLink = (page: Page, stopId: string) => page.locator(`a.stop-item[data-stop-id="${stopId}"]`);

/** 到了这一站的页面，它自己的沙盘（替身）摆好了，栏里什么话也没有。 */
async function expectStopPageQuiet(page: Page, stopId: string): Promise<void> {
  await expect(page.locator('.stop-page')).toHaveAttribute('data-stop-id', stopId);
  const pane = stagePane(page);
  await expect(pane).toHaveAttribute('data-stage-state', 'ready');
  await expect(pane).not.toHaveAttribute('data-stage-level', 'route');
  await expect(pane.locator('.stage-says p')).toHaveCount(0);
  await expect(pane.locator('.stage-retry')).toHaveCount(0);
}

test.describe('放图片的那一小块（只放图片的栏，图片是真的）', () => {
  test('压着不放：栏里先没有图片，不说“没能……”，目录照常；放行了图片就出来；从头到尾只要过一回', async ({ page }) => {
    test.skip(FIGURE === null, NOTHING);
    const uncaught = watchErrors(page);
    let release = (): void => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let asked = 0;
    await page.route(STILL_REQUEST, async (routed) => {
      asked += 1;
      await held;
      await routed.continue();
    });
    await page.goto(stillUrl(`#/${FIGURE}`));

    const pane = stagePane(page);
    await expect(page.locator('.stop-item').first()).toBeVisible();
    await expect(pane).toHaveAttribute('data-stage-state', 'slow');
    await expect.poll(() => asked).toBe(1);
    await expect(pane).toHaveAttribute('data-stage-picture', 'none');
    // 栏里说的还是只放图片的栏平常的那一句，不是“没有图片可放”的那一句
    await expect(notice(page).locator('p')).toHaveText(PANE_SAYS.only);
    await expect(pane.locator('.stage-message')).toHaveCount(0);

    release();
    await expect(pane).toHaveAttribute('data-stage-picture', 'still');
    await expect(notice(page).locator('p')).toHaveText(PANE_SAYS.only);
    await expect(pane.locator('.stage-message')).toHaveCount(0);
    expect(asked).toBe(1);
    expect(uncaught).toEqual([]);
  });

  test('压着不放、要摆立体的沙盘（真沙盘）：沙盘程序不陪着它死等——它还压着，沙盘程序已经去要了，沙盘照常摆好，栏里什么也不说；这时候才放行：沙盘已经盖上了，还是沙盘；两样各只要过一回', async ({ page }) => {
    test.skip(FIGURE === null || STOP === null, NOTHING);
    test.setTimeout(300_000);
    const uncaught = watchErrors(page);
    let release = (): void => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let asked = 0;
    await page.route(STILL_REQUEST, async (routed) => {
      asked += 1;
      await held;
      await routed.continue();
    });
    const engineAsked: string[] = [];
    page.on('request', (request) => {
      if (ENGINE_REQUEST.test(new URL(request.url()).pathname)) engineAsked.push(request.url());
    });
    await notePane(page);
    await page.goto(realUrl(`#/${FIGURE}/${STOP}`));

    const pane = stagePane(page);
    await expect.poll(() => asked).toBe(1);
    // 那一小块一直压着，沙盘程序还是去要了：这一栏没有死等它
    await expect.poll(() => engineAsked.length, { timeout: 30_000 }).toBe(1);
    await expect(pane).toHaveAttribute('data-stage-state', /^(?!still$|loading$)/, { timeout: READY_MS });
    await expectRealTable(page, 'full');
    await expect(pane.locator('.stage-message')).toHaveCount(0);

    // 这时候才放行：那一小块到了，沙盘已经稳稳盖上，图片不放了
    const arrived = page.waitForResponse((response) => STILL_REQUEST.test(new URL(response.url()).pathname));
    release();
    await (await arrived).finished();
    await expectRealTable(page, 'full');
    const notes = await paneNotes(page);
    expect(notes.pictures).toEqual(['none', 'table']);
    expect(notes.messages).toEqual([]);
    expect(asked).toBe(1);
    expect(engineAsked).toHaveLength(1);
    expect(uncaught).toEqual([]);
  });

  test('栏已经等着它的时候头一回没取到（断了）：页面隔一会儿自己再要一遍，图片出来；栏里从头到尾没有说过“没有图片可放”的那一句，读者什么也不用按', async ({ page }) => {
    test.skip(FIGURE === null || STOP === null, NOTHING);
    const uncaught = watchErrors(page);
    let cutNow = (): void => {};
    const waiting = new Promise<void>((resolve) => (cutNow = resolve));
    const asked: string[] = [];
    await page.route(STILL_REQUEST, async (routed) => {
      const first = asked.length === 0;
      asked.push(first ? 'cut' : 'through');
      if (!first) return routed.continue();
      // 头一回先压着，等栏摆上了、等着它了，再断掉
      await waiting;
      return routed.abort();
    });
    await notePane(page);
    await page.goto(stillUrl(`#/${FIGURE}/${STOP}`));

    const pane = stagePane(page);
    await expect(page.locator('.text-section').first()).toBeVisible();
    await expect(pane).toHaveAttribute('data-stage-state', 'slow');
    await expect(notice(page).locator('p')).toHaveText(PANE_SAYS.only);
    await expect(pane).toHaveAttribute('data-stage-picture', 'none');
    expect(asked).toEqual(['cut']);

    cutNow();
    await expect(pane).toHaveAttribute('data-stage-picture', 'still');
    await expect(notice(page).locator('p')).toHaveText(PANE_SAYS.only);
    await expect(pane.locator('.stage-message')).toHaveCount(0);
    expect(asked).toEqual(['cut', 'through']);
    expect((await paneNotes(page)).messages).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  for (const how of ['断了', '答的是 404'] as const) {
    test(`头一回没取到（${how}）：页面自己再要一遍，图片出来，读者什么也不用按`, async ({ page }) => {
      test.skip(FIGURE === null, NOTHING);
      const uncaught = watchErrors(page);
      const asked: string[] = [];
      await page.route(STILL_REQUEST, (routed) => {
        const first = asked.length === 0;
        asked.push(first ? 'cut' : 'through');
        if (!first) return routed.continue();
        return how === '断了' ? routed.abort() : routed.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
      });
      await page.goto(stillUrl(`#/${FIGURE}`));

      const pane = stagePane(page);
      await expect(pane).toHaveAttribute('data-stage-picture', 'still');
      await expect(pane).toHaveAttribute('data-stage-state', 'slow');
      await expect(notice(page).locator('p')).toHaveText(PANE_SAYS.only);
      await expect(pane.locator('.stage-message')).toHaveCount(0);
      expect(asked[0]).toBe('cut');
      expect(asked.slice(1)).toContain('through');
      expect(asked.slice(1)).not.toContain('cut');
      expect(uncaught).toEqual([]);
    });
  }

  test('一直取不到：页面自己再要过一遍以后，栏里是没有图片可放时的那一句和“试试立体的沙盘”，不卡住，正文照常；网通了再要一遍，图片出来，那一行话换回平常的一句', async ({ page }) => {
    test.skip(FIGURE === null || STOP === null, NOTHING);
    const uncaught = watchErrors(page);
    let cut = true;
    const asked: string[] = [];
    await page.route(STILL_REQUEST, (routed) => {
      asked.push(cut ? 'cut' : 'through');
      return cut ? routed.abort() : routed.continue();
    });
    await page.goto(stillUrl(`#/${FIGURE}/${STOP}`));

    const pane = stagePane(page);
    await expect(pane.locator('.stage-message p')).toHaveText(NO_PICTURE);
    await expect(pane.locator('.stage-retry')).toHaveText(PANE_SAYS.tryTable);
    await expect(pane).toHaveAttribute('data-stage-state', 'slow');
    await expect(pane).toHaveAttribute('data-stage-picture', 'none');
    // 正文照常读得到
    await expect(page.locator('.stop-page')).toHaveAttribute('data-stop-text', 'written');
    await expect(page.locator('.text-section').first()).toBeVisible();
    // 说这一句以前，头一回没取到的那一趟自己再要过一遍
    expect(asked.length).toBeGreaterThanOrEqual(2);
    expect(asked).not.toContain('through');
    const before = asked.length;

    // 网通了：浏览器说一声 online，页面再要一遍，这一回取到了
    cut = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(pane).toHaveAttribute('data-stage-picture', 'still');
    await expect(notice(page).locator('p')).toHaveText(PANE_SAYS.only);
    await expect(pane.locator('.stage-message')).toHaveCount(0);
    expect(asked.slice(before)).toContain('through');
    expect(asked.slice(before)).not.toContain('cut');
    expect(uncaught).toEqual([]);
  });
});

test.describe('潜的那一小块（沙盘是替身，潜的开关开着）', () => {
  test('一直取不到：全程沙盘照常摆好；点有自己的沙盘的一站照平常换页，栏上不写潜的记号，什么也不说', async ({ page }) => {
    test.skip(FIGURE === null || STOP === null, NOTHING);
    const uncaught = watchErrors(page);
    let asked = 0;
    await page.route(DIVE_REQUEST, (routed) => {
      asked += 1;
      return routed.abort();
    });
    await page.goto(fakeUrl(`#/${FIGURE}`, '&dive=1'));

    const pane = stagePane(page);
    await expect(pane).toHaveAttribute('data-stage-state', 'ready');
    await expect(pane).toHaveAttribute('data-stage-level', 'route');
    await expect(pane.locator('.stage-says p')).toHaveCount(0);
    expect(asked).toBeGreaterThanOrEqual(1);
    await watchDiveMarks(page);
    await stopLink(page, STOP!).click();
    await expectStopPageQuiet(page, STOP!);
    expect(await diveMarks(page)).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  test('压着不放：全程沙盘不陪着它死等，照常摆好；点有自己的沙盘的一站照平常换页，栏上不写潜的记号，什么也不说；回到人物页，全程沙盘又摆好了，这才放行：它一到就听上，沙盘还是那一座，点同一站，这一回潜下去再换页；从头到尾只要过一回', async ({ page }) => {
    test.skip(FIGURE === null || STOP === null, NOTHING);
    const uncaught = watchErrors(page);
    let release = (): void => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let asked = 0;
    await page.route(DIVE_REQUEST, async (routed) => {
      asked += 1;
      await held;
      await routed.continue();
    });
    await notePane(page);
    await page.goto(fakeUrl(`#/${FIGURE}`, '&dive=1'));

    const pane = stagePane(page);
    await expect(stopLink(page, STOP!)).toBeVisible();
    await expect.poll(() => asked).toBe(1);
    // 那一小块一直压着，全程沙盘还是摆好了：没有死等它。这时候没有人听着点击
    await expect(pane).toHaveAttribute('data-stage-level', 'route');
    await expect(pane).toHaveAttribute('data-stage-state', 'ready');
    await expect(pane).toHaveAttribute('data-stage-picture', 'table');
    expect((await paneNotes(page)).diveListeners).toBe(0);
    await watchDiveMarks(page);
    await stopLink(page, STOP!).click();
    await expectStopPageQuiet(page, STOP!);
    expect(await diveMarks(page)).toEqual([]);

    await page.goBack();
    await expect(pane).toHaveAttribute('data-stage-level', 'route');
    await expect(pane).toHaveAttribute('data-stage-state', 'ready');
    await expect(pane).toHaveAttribute('data-stage-picture', 'table');
    expect((await paneNotes(page)).diveListeners).toBe(0);
    // 这才放行：它一到就听上——沙盘还是原来摆着的那一座，没有重摆
    const standing = await fakeStage(page).elementHandle();
    release();
    await expect.poll(async () => (await paneNotes(page)).diveListeners).toBe(1);
    expect(await standing!.evaluate((node) => node.isConnected)).toBe(true);
    await expect(fakeStage(page)).toHaveCount(1);
    await expect(pane).toHaveAttribute('data-stage-state', 'ready');
    await stopLink(page, STOP!).click();
    await expect(page.locator('.stop-page')).toHaveAttribute('data-stop-id', STOP!);
    expect(await diveMarks(page)).toEqual([STOP]);
    expect(asked).toBe(1);
    expect(uncaught).toEqual([]);
  });

  test('没有地方可潜的全程沙盘（各站都没有自己的沙盘的人物）：一回也不要潜的那一小块，沙盘照常摆好，没有人听着点击；点一站照平常换页，什么也不说', async ({ page }) => {
    test.skip(NOWHERE === null, 'content/ 里每一位有全程沙盘的人物都有了自己的站点沙盘：没有“没有地方可潜”的全程沙盘（tests/unit/page/dive-chunk-pane.test.tsx 里编出来的那一条照旧守着）');
    const uncaught = watchErrors(page);
    const asked: string[] = [];
    page.on('request', (request) => {
      if (DIVE_REQUEST.test(new URL(request.url()).pathname)) asked.push(request.url());
    });
    await notePane(page);
    await page.goto(fakeUrl(`#/${NOWHERE!.figureId}`, '&dive=1'));

    const pane = stagePane(page);
    await expect(pane).toHaveAttribute('data-stage-level', 'route');
    await expect(pane).toHaveAttribute('data-stage-state', 'ready');
    await expect(pane).toHaveAttribute('data-stage-picture', 'table');
    // 沙盘摆好了：要取的话，和沙盘程序一起早就取了
    expect(asked).toEqual([]);
    expect((await paneNotes(page)).diveListeners).toBe(0);
    await watchDiveMarks(page);
    await stopLink(page, NOWHERE!.stopId).click();
    await expect(page.locator('.stop-page')).toHaveAttribute('data-stop-id', NOWHERE!.stopId);
    await expect(stagePane(page).locator('.stage-message')).toHaveCount(0);
    expect(await diveMarks(page)).toEqual([]);
    expect(asked).toEqual([]);
    expect(uncaught).toEqual([]);
  });
});

test.describe('?debug=1 那一行读数怎么写的那一小块（沙盘是替身）', () => {
  test('不带 ?debug=1：一回也不要它；带着、它一直取不到：那一行在，空着，沙盘照常；取得到：那一行印出来', async ({ page }) => {
    test.skip(FIGURE === null, NOTHING);
    const uncaught = watchErrors(page);
    let cut = true;
    const asked: string[] = [];
    await page.route(DEBUG_REQUEST, (routed) => {
      asked.push(cut ? 'cut' : 'through');
      return cut ? routed.abort() : routed.continue();
    });
    const pane = stagePane(page);
    const line = pane.locator('.stage-debug');

    await page.goto(fakeUrl(`#/${FIGURE}`));
    await expect(pane).toHaveAttribute('data-stage-state', 'ready');
    await expect(line).toHaveCount(0);
    // 沙盘摆好了：要取的话这时候已经取了。再等一会儿也没有
    await page.waitForTimeout(500);
    expect(asked).toEqual([]);

    await page.goto(fakeUrl(`#/${FIGURE}`, '&debug=1'));
    await expect(pane).toHaveAttribute('data-stage-state', 'ready');
    await expect(line).toHaveCount(1);
    await expect.poll(() => asked.length).toBeGreaterThanOrEqual(1);
    // 那一行平常每一秒重写一遍：过了两遍的工夫还是空的
    await page.waitForTimeout(2_200);
    await expect(line).toHaveText('');
    await expect(pane).toHaveAttribute('data-stage-state', 'ready');
    await expect(pane.locator('.stage-says p')).toHaveCount(0);
    expect(asked).not.toContain('through');

    cut = false;
    await page.reload();
    await expect(pane).toHaveAttribute('data-stage-state', 'ready');
    await expect(line).toHaveText(/摆好用了 \d+\.\d 秒$/);
    expect(asked.at(-1)).toBe('through');
    expect(uncaught).toEqual([]);
  });
});
