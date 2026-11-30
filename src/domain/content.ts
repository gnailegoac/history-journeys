// 读取 content/ 目录里的内容。加一位人物只加内容文件，这里不用改。
// 页面一打开就下载的那一块里只有两张清单：首页的卡片，每位人物的 figure.json（一位人物一项）。
// 每位人物别的文件列在另一小块里（contentLists.ts），用 loadLists 取。

import { annotate, parseBody } from './body';
import type { ItineraryBar, ItinerarySource } from './itinerary';
import type { Figure, FigureCard, StopContent } from './types';

const ROOT = '/content/figures';

const cardFiles = import.meta.glob<FigureCard[]>('/content/figures/index.json', { import: 'default' });
const figureFiles = import.meta.glob<Figure>('/content/figures/*/figure.json', { import: 'default' });

/**
 * 内容的清单（每位人物的每个文件怎么读，和沙盘用到的文件的网址）。第一次叫它时才下载；正在取、取到了的，再叫给的是同一份；
 * 没取到的话，下一次叫它再取。页面的程序一开始跑就叫一次（src/main.tsx），读一站、读一座沙盘的时候它多半已经到了。
 */
export const loadLists = () =>
  import('./contentLists').then((lists) => {
    arrived = lists;
    // 清单还没到的时候有人要先取哪位人物时间轴用的那一份行迹（warmItineraryBar）：现在去要
    for (const figureId of [...early]) warmItineraryBar(figureId);
    return lists;
  });

/** 内容的清单到了以后记在这里：有一处要当场知道它到没到、里面有什么（lacksItinerary），不能等。 */
let arrived: typeof import('./contentLists') | undefined;

/** 清单还没到的时候说了要先取行迹的那几位人物：清单一到就去要（清单不为这个去取——谁也没要过清单的时候，这里等着）。 */
const early = new Set<string>();

/**
 * 这位人物没有行迹（content/figures/<人物>/ 里没有 itinerary.json）。当场答，不等、不另取什么：照内容的清单答，
 * 清单还没到（或者还不知道是哪位人物：figureId 是空的）答 false——还不知道的时候，页面照有行迹的办。
 * 沙盘栏照它决定带不带时间轴（src/ui/StagePane.tsx 的 noBar；docs/data-spec.md“谁要有行迹”）。
 */
export const lacksItinerary = (figureId: string): boolean => !!figureId && !!arrived && !(`${ROOT}/${figureId}/itinerary.json` in arrived.itinerarySources);

/** 首页的人物卡片，按时代先后排列。 */
export async function loadFigureCards(): Promise<FigureCard[]> {
  const load = cardFiles[`${ROOT}/index.json`];
  if (!load) return [];
  return [...(await load())].sort((a, b) => a.sortYear - b.sortYear);
}

/** 一位人物；没有这位人物时返回 null。 */
export async function loadFigure(figureId: string): Promise<Figure | null> {
  const load = figureFiles[`${ROOT}/${figureId}/figure.json`];
  return load ? await load() : null;
}

/** 一站的完整内容；这一站还没写（没有正文文件）时返回 null。 */
export async function loadStop(figureId: string, stopId: string): Promise<StopContent | null> {
  const lists = await loadLists();
  const loadJson = lists.stopJson[`${ROOT}/${figureId}/stops/${stopId}.json`];
  const loadBody = lists.stopBody[`${ROOT}/${figureId}/stops/${stopId}.md`];
  if (!loadJson || !loadBody) return null;
  const [extras, body] = await Promise.all([loadJson(), loadBody()]);
  const { sections } = annotate(parseBody(body), extras.notes);

  const imageUrls: Record<string, string> = {};
  await Promise.all(
    extras.images.map(async (image) => {
      const loadUrl = lists.images[`${ROOT}/${figureId}/images/${image.file}`];
      if (loadUrl) imageUrls[image.file] = await loadUrl();
    }),
  );
  return { ...extras, sections, imageUrls };
}

/**
 * 这位人物时间轴用的那一份行迹（itinerary.bar.json，工具做的）；这位人物没有行迹时是 null。
 * 沙盘栏摆上他的全程沙盘的时候，同时间轴的那一段程序一起取（src/ui/StagePane.tsx 的 BarBand）；带时间轴的那一栏要摆他的全程沙盘、
 * 沙盘的数据还在读的时候已经先要过一遍（下面的 warmItineraryBar）：在路上的、到了的，再叫给的是同一份，不另取。
 */
export async function loadItineraryBar(figureId: string): Promise<ItineraryBar | null> {
  // 清单已经在手上的（摆上全程沙盘的时候总是在的）不再等一下：他的那一份行迹同时间轴的那一段程序是同一刻去要的
  const load = (arrived ?? (await loadLists())).itineraryBars[`${ROOT}/${figureId}/itinerary.bar.json`];
  return load ? await load() : null;
}

/**
 * 先把这位人物时间轴用的那一份行迹要来：人物页、首页一知道栏里要摆谁的全程沙盘就叫（那时沙盘的数据还在读，时间轴的那一段程序还没去取）。
 * 这样时间轴摆上的时候，等的只有那一段程序，同行迹还打在那一段程序里的时候一样；这一小块也不同沙盘的头一张图片挤在同一刻去要。
 * 没取到不说什么：时间轴摆上的时候照样再要一遍（loadItineraryBar），那一回没取到才说。没有行迹的人物什么也不取。
 * 内容的清单还没到的时候先记着，清单一到就要（它自己不去取清单：页面的程序一开始跑就取过了）。
 */
export function warmItineraryBar(figureId: string): void {
  if (!arrived) return void early.add(figureId);
  early.delete(figureId);
  void loadItineraryBar(figureId).catch(() => {});
}

/** 这位人物的行迹的出处（手写的那一份行迹里的 sources，照文件里的先后）；这位人物没有行迹时是空的。 */
export async function loadItinerarySources(figureId: string): Promise<ItinerarySource[]> {
  const load = (await loadLists()).itinerarySources[`${ROOT}/${figureId}/itinerary.json`];
  return load ? await load() : [];
}
