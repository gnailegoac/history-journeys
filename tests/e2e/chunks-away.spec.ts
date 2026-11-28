// 页面一打开就下载的程序外面另有三小块，用到才取：放图片的程序（定格图的沙盘，src/stage/still）、从全程沙盘潜到一站的规矩和先后
//（src/ui/dive.ts）、?debug=1 那一行读数怎么写（src/ui/debugLine.ts）。这里在真的浏览器里把它们的请求拦下来（压住不放、断一回、一直断），
// 看页面是什么样：
//   放图片的那一小块压着：栏里还没有图片，不说“没能……”，目录照常；放行了图片就出来；从头到尾只要过一回；
//   断一回：页面自己再要一遍，图片出来，读者什么也不用按；
//   一直断：只放图片的栏说它没有图片可放时的那一句，不卡住，正文照常；网通了（online）再要一遍，图片出来，那一行话换回平常的一句；
//   潜的那一小块一直断、压着：点有自己的沙盘的一站照平常换页，栏上不写潜的记号，什么也不说；放行以后回到人物页，点了就潜；
//   ?debug=1 那一小块一直断：那一行在，空着，沙盘照常；取得到就印出来；不带 ?debug=1 的页面一回也不要它。
// 没有出错没人接的（每一条都看）。假 DOM 里的那一半（先后、取几回、等不等）在 tests/unit/still-chunk.test.ts、
// tests/unit/page/still-chunk-pane.test.tsx、tests/unit/page/dive-chunk-pane.test.tsx、tests/unit/page/start-up.test.tsx。
// 图片是真的（?tier=still：只放图片，不摆立体的沙盘，不靠 WebGL）；要摆沙盘的几条用替身（?stage=fake），替身上潜的开关要带 ?dive=1 才开。
// 真沙盘上从头潜到尾在 tests/e2e/dive.spec.ts。运行：npx playwright test tests/e2e/chunks-away.spec.ts

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { fakeUrl, firstOpenFigureOnDisk, realUrl, routeOnDisk, stagePane, stopsWithScenes } from './helpers';
import { PANE_SAYS, notice } from './paneHelpers';

/** 三小块的请求：构建出来的叫 still-<一串字符>.js、dive-<一串字符>.js、debugLine-<一串字符>.js，开发服务上是源文件。 */
const STILL_REQUEST = /\/still(-[\w-]+)?\.js(\?.*)?$|\/src\/stage\/still\/index\.ts(\?.*)?$/;
const DIVE_REQUEST = /\/dive(-[\w-]+)?\.(js|ts)(\?.*)?$/;
const DEBUG_REQUEST = /\/debugLine(-[\w-]+)?\.(js|ts)(\?.*)?$/;

const FIGURE = firstOpenFigureOnDisk();
/** 全程沙盘上排在最前面的、有自己的沙盘、正文也写好了的一站：只放图片的几条看它的页面，潜的两条点的是它。 */
const STOP = (() => {
  if (FIGURE === null) return null;
  const written = new Set(stopsWithScenes().filter((one) => one.figureId === FIGURE && one.written).map((one) => one.stopId));
  return routeOnDisk(FIGURE)?.sections.find((section) => section.stop && written.has(section.stop))?.stop ?? null;
})();
const NOTHING = 'content/ 里没有可以点进去的人物，或者他的全程沙盘上没有写好了正文又有自己的沙盘的站';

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

  test('一直取不到：栏里是没有图片可放时的那一句和“试试立体的沙盘”，不卡住，正文照常；网通了再要一遍，图片出来，那一行话换回平常的一句', async ({ page }) => {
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
    expect(asked.length).toBeGreaterThanOrEqual(1);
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

  test('压着不放：点有自己的沙盘的一站照平常换页，栏上不写潜的记号，什么也不说；放行以后回到人物页，全程沙盘摆好了点同一站，这一回潜下去再换页；从头到尾只要过一回', async ({ page }) => {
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
    await page.goto(fakeUrl(`#/${FIGURE}`, '&dive=1'));

    await expect(stopLink(page, STOP!)).toBeVisible();
    await expect.poll(() => asked).toBe(1);
    await watchDiveMarks(page);
    await stopLink(page, STOP!).click();
    await expectStopPageQuiet(page, STOP!);
    expect(await diveMarks(page)).toEqual([]);

    release();
    await page.goBack();
    const pane = stagePane(page);
    await expect(pane).toHaveAttribute('data-stage-level', 'route');
    await expect(pane).toHaveAttribute('data-stage-state', 'ready');
    await expect(pane).toHaveAttribute('data-stage-picture', 'table');
    await stopLink(page, STOP!).click();
    await expect(page.locator('.stop-page')).toHaveAttribute('data-stop-id', STOP!);
    expect(await diveMarks(page)).toEqual([STOP]);
    expect(asked).toBe(1);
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
