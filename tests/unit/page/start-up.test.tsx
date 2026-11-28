// 页面的程序一开始跑（src/main.tsx）先去要的东西里，这里查放图片的那一小块（定格图的沙盘，src/stage/still）：
//   “来源”页以外的地址一打开就去要一回——首页、人物页、一站的页面都要，地址里的人物、那一站有没有这时候还不知道，也要；
//   “来源”页一打开不要（那一页等自己的东西读到了再要：tests/unit/page/home-sources.test.tsx 末尾那一条；
//   沙盘栏一摆上再要的那一遍在 tests/unit/page/still-chunk-pane.test.tsx）。
// 这里不画页面：整棵页面换成一个空的替身，挂页面的那一句（createRoot）、跟着地址换字体的那一句、内容的清单也是替身——
// 查的只是 main.tsx 里那一行什么时候叫 warmStill（它的替身只数叫了几回，不去取）。每一个地址都从头装一遍 main.tsx。
// 在 Node 里跑，用那个很小的假 DOM。
import { describe, expect, it, vi } from 'vitest';
import { installMiniDom } from './miniDom';

const doc = installMiniDom('');
const win = (globalThis as any).window;
// main.tsx 把页面挂在 #root 上：假 DOM 没有按 id 找元素的那一样，这里给一个
(doc as any).getElementById = () => doc.createElement('div');

const seen = { warmed: 0, mounted: 0 };
vi.mock('../../../src/stage/engines', async (original) => ({
  ...(await original<typeof import('../../../src/stage/engines')>()),
  warmStill: () => void (seen.warmed += 1),
}));
vi.mock('../../../src/domain', async (original) => ({
  ...(await original<typeof import('../../../src/domain')>()),
  loadLists: () => Promise.resolve(),
}));
vi.mock('../../../src/fonts/scope', () => ({ followFontScope: () => {} }));
vi.mock('../../../src/app/App', () => ({ App: () => null }));
vi.mock('react-dom/client', () => ({ createRoot: () => ({ render: () => void (seen.mounted += 1) }) }));

/** 地址是 hash 的时候从头跑一遍 main.tsx：放图片的那一小块要了几回，页面挂了几回。 */
async function start(hash: string): Promise<{ warmed: number; mounted: number }> {
  vi.resetModules();
  seen.warmed = 0;
  seen.mounted = 0;
  win.location.hash = hash;
  await import('../../../src/main');
  return { ...seen };
}

describe('页面的程序一开始跑：放图片的那一小块什么时候去要', () => {
  it('“来源”页以外的地址一打开就去要一回：首页、人物页、一站的页面；地址里的人物、那一站这时候还不知道有没有，也要', { timeout: 60_000 }, async () => {
    for (const hash of ['', '#', '#/', '#/a-figure', '#/a-figure/a-stop', '#/sources-too', '#/a-figure/sources']) {
      expect(await start(hash), `地址 "${hash}"`).toEqual({ warmed: 1, mounted: 1 });
    }
  });

  it('“来源”页一打开不要它，页面照常挂上', { timeout: 60_000 }, async () => {
    for (const hash of ['#/sources', '#/sources/']) {
      expect(await start(hash), `地址 "${hash}"`).toEqual({ warmed: 0, mounted: 1 });
    }
  });
});
