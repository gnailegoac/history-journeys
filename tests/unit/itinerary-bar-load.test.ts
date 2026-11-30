// 一位人物时间轴用的那一份行迹是怎么去要的（src/domain/content.ts 的 loadItineraryBar、warmItineraryBar）。
// 内容的清单换成一份编的：两位编出来的人物各有一份，要哪一份记一笔；第三位没有。
// 几条测试是照先后写的：头一条要在谁也没取过内容的清单的时候跑。
import { describe, expect, it, vi } from 'vitest';

const asked: string[] = [];
let fail = false;
let listsFetched = 0;

vi.mock('../../src/domain/contentLists', () => {
  listsFetched += 1;
  const bar = (who: string) => () => {
    asked.push(who);
    return fail ? Promise.reject(new Error('取不到')) : Promise.resolve({ name: who });
  };
  return {
    itineraryBars: { '/content/figures/jia/itinerary.bar.json': bar('jia'), '/content/figures/yi/itinerary.bar.json': bar('yi') },
    itinerarySources: {},
  };
});

const { loadItineraryBar, loadLists, warmItineraryBar } = await import('../../src/domain/content');
const tick = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));

describe('一位人物时间轴用的那一份行迹怎么去要', () => {
  it('内容的清单还没到的时候说了要先取（warmItineraryBar）：它自己不去取清单，记着；清单一到就去要，只要一回', async () => {
    warmItineraryBar('yi');
    warmItineraryBar('yi');
    await tick();
    expect(listsFetched).toBe(0);
    expect(asked).toEqual([]);
    await loadLists();
    expect(listsFetched).toBe(1);
    expect(asked).toEqual(['yi']);
    // 清单再叫一回：记着的那一位已经要过，不再要
    await loadLists();
    expect(asked).toEqual(['yi']);
  });

  it('清单已经在手上：叫它的那一刻就去要了（这一句还没完，不再等一下）——时间轴的那一条同那一段程序是同一刻去要的；先取也是当场去要', async () => {
    asked.length = 0;
    const got = loadItineraryBar('jia');
    expect(asked).toEqual(['jia']);
    expect(await got).toEqual({ name: 'jia' });
    warmItineraryBar('jia');
    expect(asked).toEqual(['jia', 'jia']);
  });

  it('要的是这位人物的那一份，不是别人的；没有行迹的人物什么也不要，给 null', async () => {
    asked.length = 0;
    expect(await loadItineraryBar('yi')).toEqual({ name: 'yi' });
    expect(asked).toEqual(['yi']);
    expect(await loadItineraryBar('bing')).toBeNull();
    warmItineraryBar('bing');
    await tick();
    expect(asked).toEqual(['yi']);
  });

  it('先取没取到不说什么（不留下没人接的出错：那样跑测试的程序自己会算作没通过），下一回照样去要，那一回没取到是说出来的', async () => {
    asked.length = 0;
    try {
      fail = true;
      expect(warmItineraryBar('yi')).toBeUndefined();
      expect(asked).toEqual(['yi']);
      await tick();
      await expect(loadItineraryBar('yi')).rejects.toThrow('取不到');
      expect(asked).toEqual(['yi', 'yi']);
    } finally {
      fail = false;
    }
  });
});
