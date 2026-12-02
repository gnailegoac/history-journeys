// 歌德的全程沙盘在浏览器里：他的人物页和八站的页面，照地址打开（首页上他的卡片合着、开着都一样）。
// 这是头一份在浏览器里摆“平着的纸条”的测试。2026-11-27 到 2026-12-01 他还没有行迹，这一份查的是“没有行迹的人物的页面”
//（栏上没有时间轴）；2026-12-01 他的行迹进了仓库：人物页的栏带着时间轴，沙盘上有他的小像，下面各条照这个样子查。
// 时间轴的那一条和小像自己在 tests/e2e/goethe-bar.spec.ts；“页面不知道有行迹的人物”的栏在 tests/e2e/pane-boxes.spec.ts 里量。
//   一、人物页，四种标准的窗口和 820 × 1180，真的沙盘程序：摆得出来，看的是头一节；栏上带着时间轴（写着 data-stage-bar，
//       有那一条，时间轴的那一段程序取了一次），停在头一天，小像站在法兰克福；他的样式的那一半取了一次，苏轼的样式不取；
//       平着的纸条那一小块取了；楷体的文件不取。苏轼的人物页上反过来：歌德的样式、平着的纸条那一小块都不取。
//       小像站在沙盘上的时候题签让开他：有点的题签一条不少、离自己那一点不超过 70 像素、不压着他占的那一块，什么题签也不压着他本人；
//       没有点的名字可以不画（连数印出来）。每一站的页面上没有时间轴、没有小像，纸条照旧一条不少、引线不超过 48 像素。
//   二、九节（人物页的头一节，八站的页面各一节，还是同一块画布）：每一节画几批在预算里；纸条每一条都摆出来，不出留出来的那一块，
//       引线不超过 48 像素，古名、今名两种；这一节讲的那一站，圆点外面有一圈；每一站的页面上是第二种说法
//       （“这一站的正文还没写。沙盘上是这一站的路。”），按钮下面没有那一行话，中间的按钮是“回到这一段”，底下那一条两头的站对。
//       魏玛的纸条前头两个圆点（三、八），各按一下到各自的那一站。
//   三、只放图片（?tier=still）：宽、窄两种栏上九节各一张，一共十八张，就是清单里的那十八张；纸条摆在图片上；
//       那一句“这里放的是沙盘的图片，不能转动。”；题记旁边的短句里有“地面没抹平”，“说明”里有地形怎么整理的那一句。
//   四、他的样式那一半没取到、取得慢；平着的纸条那一小块头一回没取到（自己再取一次，读者不用按什么）、两回都没取到（“再试一次”）、取得慢。
//   五、字：人物页、一站的页面、点开的凭据，显出来的每一段字都是随站的字体画的；纸条上的字是宋体；楷体的文件没有取。
//   六、凭据：开头是那几条总的说明，照文件里的先后；有“记号”一栏（他的小像的那三句），最后是行迹的出处。
//   七、不出网站：他的页面、苏轼的页面，每一个请求都是网站自己的；苏轼的页面上没有取他的哪一个文件（两位共用的那几块里列着的名字不算）。
//   八、首页上他的卡片：合着是单子上的一行，标着“还没写”；开着是链接，最后一行是“先看他走过的路”，点了到他的人物页。照卡片现在的样子查。
// 另有一条看“内容的清单晚到的那一会儿”：他的栏上从头写着 data-stage-bar，清单到了栏还是那么高，时间轴的那一条摆上来。
// 用真的沙盘程序的几项指定完整的一档；没有显卡的机器上、发布流程的软件渲染里都要过，所以等的地方都是轮着问，不靠固定的时间。
// 只认 Chromium。纸条出不出地面的边，这里不查（页面上拿不到地面的四个角）：Node 里的验收照沙盘程序拿到的画面查着
//（tests/stage/route-views.test.ts；那个画面有多大，tests/e2e/pane-boxes.spec.ts 在页面上量过）。

import { expect, test } from '@playwright/test';
import type { CDPSession, Page } from '@playwright/test';
import type { ItineraryBar, ItinerarySource } from '../../src/domain/itinerary';
import type { RouteScene } from '../../src/domain/scene';
import { stripTexts } from '../../src/domain/sceneText';
import type { StillManifest } from '../../src/domain/stills';
import type { Figure, FigureCard } from '../../src/domain/types';
import { STYLES, labelKind } from '../../src/stage/styles';
import { DRAW_CALLS_MAX } from '../stage/support/budgets';
import { ROUTE_PANES, ROUTE_UPRIGHT_PANES, STANDARD_PANES, engineSize } from '../stage/support/standardPanes';
import type { StandardPane } from '../stage/support/standardPanes';
import { MADE_FILES_PENDING } from '../support/pendingTables';
import { namesIn, readBytes } from '../support/readBytes';
import { FONT_RECORD, fontFileOf, plainName } from './fontHelpers';
import { expectRealTable, firstOpenFigureOnDisk, fontsReady, foldBodiesReady, realUrl, routeOnDisk, sceneOnDisk, stagePane, stageReadout, stopsWithScenes } from './helpers';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};

/** 这份测试查的那一位。 */
const FIGURE = 'goethe';
const readJson = <T>(path: string): T => JSON.parse(new TextDecoder().decode(readBytes(path))) as T;
const figure = readJson<Figure>(`content/figures/${FIGURE}/figure.json`);
const route = routeOnDisk(FIGURE) as RouteScene;
const stills = readJson<StillManifest>(`content/figures/${FIGURE}/stills/route.json`);
/** 他时间轴用的那一份行迹（工具做的）；手写的那一份里的出处（凭据最后印它们）。 */
const made = readJson<ItineraryBar>(`content/figures/${FIGURE}/itinerary.bar.json`);
const itinerarySources = readJson<{ sources: ItinerarySource[] }>(`content/figures/${FIGURE}/itinerary.json`).sources;
const cards = readJson<FigureCard[]>('content/figures/index.json').sort((a, b) => a.sortYear - b.sortYear);
const card = cards.find((one) => one.id === FIGURE);
/** 首页上头一位可以点进去的人物（沙盘栏里摆的是他的全程沙盘）；另一位人物的页面拿他来看。 */
const FIRST_OPEN = firstOpenFigureOnDisk();
const OTHER = cards.find((one) => one.available && one.id !== FIGURE)?.id ?? null;
/** 他的八站里有自己的沙盘的（魏玛（上）；那一座还在做，在 tests/support/pendingTables.ts 的表里）。 */
const HIS_TABLES = ['weimar-1'];

const WHOLE = route.sections[0].heading;
/** 一站的页面上全程沙盘看的那一节。 */
const viewOf = (stopId: string): string => route.sections.find((section) => section.stop === stopId)!.heading;
/** 一节的纸条：id 和两种叫法的字。 */
const slipsOf = (heading: string, names: 'ancient' | 'modern'): { id: string; text: string }[] => stripTexts(route, heading, names).map((strip) => ({ id: strip.id, text: strip.text }));

/** 头一天他站的那个地名点（最前面一段是住在法兰克福），和“全程”一节里指着它的那一条纸条。 */
const FIRST_PLACE = made.stretches[0].place!;
const FIRST_SLIP = route.sections[0].strips.find((id) => route.strips.find((strip) => strip.id === id)?.of === FIRST_PLACE)!;

const READY_MS = 120_000;
const SECTION_MS = 60_000;
const LEADER_MAX_PX = 48;
/** 小像站在沙盘上、题签让开他的时候，有点的题签离自己那一点最远多少（src/stage/overlay/placeAround.ts 的 LEADER_MAX_PX）。 */
const YIELD_LEADER_MAX_PX = 70;
/**
 * 看“几小块取不到、取得慢”的那几条用的窗口：横着拿的平板（人物页的栏是带着时间轴的 584 × 768）。2026-12-01 以前这几条用的是 1024 × 640，
 * 一种不在标准的栏里的窗口；人物页上有了小像以后纸条照“让开他以后”的样子查，那是照标准的栏验收过的（tests/stage/piece-tables.test.ts），
 * 所以换成标准的窗口。这几条查的是取不到的时候页面怎么办，同窗口多大没有关系。
 */
const HIM_WINDOW = ROUTE_PANES[1].window;
const STILL_LINE = '这里放的是沙盘的图片，不能转动。';
const FAILED_WORDS = '沙盘没能摆出来';

/** 取一小块程序的请求：构建出来的叫 <名字>-<一串字符>.js，开发服务上是源文件。 */
const chunk = (name: string): RegExp => new RegExp(`/${name}(-[\\w-]{8})?\\.(js|ts|tsx)(\\?.*)?$`);
const HIS_STYLE = route.style;
const HIS_HALF = chunk(`${HIS_STYLE}-route`);
const SLIPS = chunk('slips');
const BAR = chunk('TimeBar');
const LISTS = chunk('contentLists');
const KAI_FILE = /yanlu-kai[^/]*\.woff2/;
/** 他的页面可以取的字体文件，照记录（src/fonts/fonts.json）：框架的两个，和范围是他的那几个（名字不带文件夹、不带 .woff2）。 */
const HIS_FONTS = FONT_RECORD.files.filter((item) => item.scope === 'frame' || item.scope === FIGURE).map((item) => plainName(item.file));
/**
 * 一串请求里别的范围的字体文件：字体文件是按范围分的，他的页面只该取框架的两个（yanlu-sans、yanlu-song）和他自己的
 *（yanlu-sans-<他的 id>、yanlu-song-<他的 id>、yanlu-song-<他的 id>-more）。别人的一个也不该取。
 * 一个请求要的是哪个文件照记录认（fontFileOf：先试长的名字，构建以后名字后面多的那一串八个字符才不会和别人的 id 认混——
 * 光看名字的样子，yanlu-song-<八个字符的 id>.woff2 和构建出来的框架的宋体分不开）；记录里没有的 .woff2 也算别人的。
 */
const othersFonts = (urls: string[]): string[] => urls.map(fontFileOf).filter((name): name is string => name !== null && !HIS_FONTS.includes(name));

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

/** 记下这一页发出去的每一个请求的地址。 */
function watchRequests(page: Page): { all: () => string[]; of: (pattern: RegExp) => string[] } {
  const seen: string[] = [];
  page.on('request', (request) => seen.push(request.url()));
  return { all: () => [...seen], of: (pattern) => seen.filter((url) => pattern.test(url)) };
}

/** 页面上的报错，记下来最后一起看。 */
function watchProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`页面出错：${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`控制台报错：${message.text()}`);
  });
  return problems;
}

/** 不重新打开页面，换到另一个地址（人物页、他的哪一站）：还是那一块画布。 */
async function go(page: Page, hash: string): Promise<void> {
  await page.evaluate((to) => {
    window.location.hash = to;
  }, hash);
}

interface SeenSlip {
  id: string;
  text: string;
  shown: boolean;
  box: { left: number; top: number; right: number; bottom: number };
  /** 引线多长；没有引线（没有点的名字，或者没画）是 0。 */
  leader: number;
  ring: boolean;
  /** 是不是没有点的名字（一片山、一个国、一片海的名字：页面在纸条上写着 data-area）。 */
  area: boolean;
}

/** 一层画面（立体的沙盘那一层，或者图片那一层）上现在的纸条，和留出来的那一块（按钮下面、题记上面）。 */
async function slipsOn(page: Page, host: '.stage-host' | '.stage-still-host'): Promise<{ slips: SeenSlip[]; free: { left: number; top: number; right: number; bottom: number }; kind: string | null }> {
  return page.evaluate((host) => {
    const pane = document.querySelector('.stage-pane')!.getBoundingClientRect();
    const layer = document.querySelector(host)!;
    const below = (selector: string): number | null => {
      const el = document.querySelector(selector);
      const box = el?.getBoundingClientRect();
      return box && box.height > 0 ? box.bottom : null;
    };
    const foot = document.querySelector('.stage-foot')?.getBoundingClientRect();
    const free = { left: pane.left, top: below('.stage-notice') ?? below('.stage-controls') ?? pane.top, right: pane.right, bottom: foot && foot.height > 0 ? foot.top : pane.bottom };
    const slips = Array.from(layer.querySelectorAll<HTMLElement>('.strip-slip')).map((el) => {
      const id = el.dataset.stripId ?? '';
      const box = el.getBoundingClientRect();
      const line = layer.querySelector<SVGLineElement>(`line[data-strip-leader="${id}"]`);
      const drawn = line !== null && getComputedStyle(line).display !== 'none';
      const n = (name: string): number => Number(line?.getAttribute(name) ?? 0);
      return {
        id,
        text: el.querySelector('.strip-name')?.textContent ?? '',
        shown: getComputedStyle(el).visibility !== 'hidden' && box.width > 0,
        box: { left: box.left, top: box.top, right: box.right, bottom: box.bottom },
        leader: drawn ? Math.hypot(n('x2') - n('x1'), n('y2') - n('y1')) : 0,
        ring: false,
        area: el.dataset.area === 'true',
      };
    });
    return { slips, free, kind: layer.querySelector<HTMLElement>('[data-kind]')?.dataset.kind ?? null };
  }, host);
}

/**
 * 等这一层上的纸条摆好（要的每一条都在、都显出来，连着两次问到的位置一样），再查：一条不少，字对，不出留出来的那一块，
 * 引线不超过 48 像素。返回最长的引线。
 * leaders 写 'printed' 的时候不查 48 像素，只把最长的引线交回去给人印：按钮下面多一行话的栏上，每一座全程沙盘的验收
 * 也只查纸条摆不摆得下（tests/stage/route-views.test.ts 的“上面多一行说明的画面”），只放图片的一档从头到尾是这样的栏。
 */
async function expectSlips(page: Page, host: '.stage-host' | '.stage-still-host', wanted: { id: string; text: string }[], where: string, leaders: 'capped' | 'printed' = 'capped'): Promise<number> {
  let last = '';
  let seen = await slipsOn(page, host);
  await expect
    .poll(
      async () => {
        seen = await slipsOn(page, host);
        const now = JSON.stringify(seen.slips.map((slip) => [slip.id, slip.text, slip.shown, Math.round(slip.box.left), Math.round(slip.box.top)]));
        const settled = now === last && wanted.every((want) => seen.slips.some((slip) => slip.id === want.id && slip.shown && slip.text === want.text));
        last = now;
        return settled;
      },
      { message: `${where}：纸条没有摆齐（要 ${wanted.map((want) => want.text).join('、')}）`, timeout: SECTION_MS, intervals: [200, 300, 500] },
    )
    .toBe(true);
  expect(seen.kind, `${where}：这一层的题签是平着的纸条`).toBe('slip');
  expect(seen.slips.map((slip) => slip.id), `${where}：纸条不多不少`).toEqual(wanted.map((want) => want.id));
  const problems: string[] = [];
  for (const slip of seen.slips) {
    if (slip.box.left < seen.free.left - 0.5 || slip.box.right > seen.free.right + 0.5 || slip.box.top < seen.free.top - 0.5 || slip.box.bottom > seen.free.bottom + 0.5) problems.push(`“${slip.text}”出了留出来的那一块`);
    if (leaders === 'capped' && slip.leader > LEADER_MAX_PX + 0.05) problems.push(`“${slip.text}”的引线 ${slip.leader.toFixed(1)} 像素`);
  }
  expect(problems, where).toEqual([]);
  return Math.max(0, ...seen.slips.map((slip) => slip.leader));
}

/** 他每一站的页面上没有时间轴：栏上不写，那一条不在。 */
async function expectNoBar(page: Page, where: string): Promise<void> {
  expect(await stagePane(page).getAttribute('data-stage-bar'), `${where}：栏上不写 data-stage-bar`).toBeNull();
  await expect(page.locator('.stage-bar'), `${where}：没有时间轴的那一条`).toHaveCount(0);
}

/** 他的人物页上带着时间轴：栏上写着，那一条在，里面画出来了，停在头一天。 */
async function expectBar(page: Page, where: string): Promise<void> {
  await expect(stagePane(page), `${where}：栏上写着 data-stage-bar`).toHaveAttribute('data-stage-bar', '');
  await expect(page.locator('.stage-bar'), `${where}：时间轴的那一条`).toHaveCount(1);
  await expect(page.locator('.stage-bar .bar-axis svg'), `${where}：时间轴画出来了`).toHaveCount(1, { timeout: SECTION_MS });
  await expect(page.locator('.stage-bar .bar-label'), `${where}：停在头一天`).toHaveText(made.first.label);
}

/** 沙盘的读数里的小像（地址里带 ?debug=1 才有读数）：脚下那一点在页面上的哪里、多高。没有是 null。 */
const himOn = (page: Page): Promise<{ x: number; y: number; h: number } | null> =>
  page.evaluate(() => {
    const piece = (window as Window & { __stageReadout?: () => { piece?: { px: { x: number; y: number; h: number } } | null } }).__stageReadout?.()?.piece;
    const canvas = document.querySelector('.stage-host canvas')?.getBoundingClientRect();
    return piece && canvas ? { x: canvas.left + piece.px.x, y: canvas.top + piece.px.y, h: piece.px.h } : null;
  });

/**
 * 小像站在沙盘上的时候（人物页，真的沙盘，时间轴停在头一天：他站在法兰克福）这一层的纸条。题签让开他，所以查的同没有小像的时候不一样：
 *   纸条不多不少、字对（摆没摆出来另说）；摆出来的都不出留出来的那一块；
 *   有点的题签一条不少，引线不超过 70 像素（让开他以后许到这么长），没有一条压着他占的那一块；
 *   什么题签也不压着他本人；他脚下那个地名点自己的题签摆着；
 *   没有点的名字在他近处没处让的时候不画：许它不画，连数交回去给人印。
 * 都是照页面上量到的方块（让出半个像素：摆法拿到的题签大小是整像素，画出来的方块差零点几）。返回最长的引线和没画的名字。
 * 小像不在的时候（每一站的页面、只放图片的一档）用 expectSlips：一条不少，引线不超过 48 像素。
 */
async function expectSlipsWithHim(page: Page, wanted: { id: string; text: string }[], where: string): Promise<{ longest: number; notDrawn: string[] }> {
  let last = '';
  let seen = await slipsOn(page, '.stage-host');
  let him = await himOn(page);
  await expect
    .poll(
      async () => {
        seen = await slipsOn(page, '.stage-host');
        him = await himOn(page);
        const now = JSON.stringify([him ? [Math.round(him.x), Math.round(him.y)] : null, seen.slips.map((slip) => [slip.id, slip.text, slip.shown, Math.round(slip.box.left), Math.round(slip.box.top)])]);
        const settled = now === last && him !== null && wanted.every((want) => seen.slips.some((slip) => slip.id === want.id && slip.text === want.text));
        last = now;
        return settled;
      },
      { message: `${where}：小像和纸条没有摆定（要 ${wanted.map((want) => want.text).join('、')}；沙盘的读数里要有小像，地址里要带 ?debug=1）`, timeout: SECTION_MS, intervals: [200, 300, 500] },
    )
    .toBe(true);
  expect(seen.kind, `${where}：这一层的题签是平着的纸条`).toBe('slip');
  expect(seen.slips.map((slip) => slip.id), `${where}：纸条不多不少`).toEqual(wanted.map((want) => want.id));
  const at = him!;
  // 他占的那一块：脚下那一点左右各 10 像素，从帽顶到脚下再多 8 像素；他本人：左右各是他的高的两成
  const block = { left: at.x - 10, right: at.x + 10, top: at.y - at.h, bottom: at.y + 8 };
  const body = { left: at.x - at.h * 0.2, right: at.x + at.h * 0.2, top: at.y - at.h, bottom: at.y };
  const over = (a: SeenSlip['box'], b: SeenSlip['box']): boolean => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
  const problems: string[] = [];
  for (const slip of seen.slips) {
    if (!slip.shown) {
      if (!slip.area) problems.push(`“${slip.text}”（有点的题签）没有摆出来`);
      continue;
    }
    if (slip.box.left < seen.free.left - 0.5 || slip.box.right > seen.free.right + 0.5 || slip.box.top < seen.free.top - 0.5 || slip.box.bottom > seen.free.bottom + 0.5) problems.push(`“${slip.text}”出了留出来的那一块`);
    if (!slip.area && slip.leader > YIELD_LEADER_MAX_PX + 0.05) problems.push(`“${slip.text}”的引线 ${slip.leader.toFixed(1)} 像素`);
    if (!slip.area && over(slip.box, block)) problems.push(`“${slip.text}”压着他占的那一块`);
    if (over(slip.box, body)) problems.push(`“${slip.text}”压着他本人`);
  }
  if (!seen.slips.some((slip) => slip.id === FIRST_SLIP && slip.shown)) problems.push('他脚下那个地名点自己的题签没有摆出来');
  expect(problems, where).toEqual([]);
  return { longest: Math.max(0, ...seen.slips.map((slip) => slip.leader)), notDrawn: seen.slips.filter((slip) => !slip.shown).map((slip) => slip.text) };
}

test.describe('歌德的全程沙盘', () => {
  // 2026-12-01 以前这一条的名字里写的是“没有行迹”，查的是文件夹里没有 itinerary.json；他的行迹那一天进了仓库，别的几句照旧
  // 2026-12-02 以前这一条的名字里写的是“八站都还没写、都没有自己的沙盘；他的样式只有全程沙盘用的那一半”，查的是八站的 table 都不是 true、
  // 他名下一个场景文件也没有、他的样式那一行没有 load。魏玛（上）的沙盘那一天进了仓库（先只有地面，还在做）：八站还是都没写；
  // 有自己的沙盘的正好是魏玛（上）一站，它在“还没做出来”的表里（表里的沙盘不发布）；他的样式两半都有了。别的几句照旧
  test('内容里的样子：他有全程沙盘，有行迹（手写的一份和工具做的一份，公历纪日，最前面一段是住在法兰克福），八站都还没写，有自己的沙盘的只有魏玛（上）一站、那一座还在做；他的样式两半都有，题签是平着的纸条；清单里十八张定格图；场景里写着他的小像的那三句', () => {
    const files = namesIn(`content/figures/${FIGURE}`);
    expect(files).toContain('itinerary.json');
    expect(files).toContain('itinerary.bar.json');
    expect(made.dating).toBe('gregorian');
    expect([made.stretches[0].look, made.stretches[0].place]).toEqual(['stop', FIRST_PLACE]);
    expect(route.places.find((place) => place.id === FIRST_PLACE)?.name).toBe('法兰克福');
    expect(FIRST_SLIP, '“全程”一节里要有指着他头一天站的那个地名点的纸条').toBeDefined();
    expect(itinerarySources.length).toBeGreaterThan(0);
    expect(route.piece?.name).toBe(`${figure.name}的小像`);
    expect(figure.stops.map((stop) => stop.id)).toEqual(route.sections.slice(1).map((section) => section.stop));
    expect(figure.stops).toHaveLength(8);
    expect(figure.stops.every((stop) => stop.status === 'outline')).toBe(true);
    expect(figure.stops.filter((stop) => stop.table === true).map((stop) => stop.id)).toEqual(HIS_TABLES);
    expect(stopsWithScenes().filter((one) => one.figureId === FIGURE).map((one) => [one.stopId, one.written])).toEqual(HIS_TABLES.map((stopId) => [stopId, false]));
    // 这一座还在做：在“还没做出来”的表里，定格图还没有拍
    for (const stopId of HIS_TABLES) {
      expect(MADE_FILES_PENDING).toContain(`${FIGURE}/${stopId}`);
      expect(namesIn(`content/figures/${FIGURE}/stills`)).not.toContain(`${stopId}.json`);
    }
    expect(route.sections).toHaveLength(9);
    expect(labelKind(HIS_STYLE)).toBe('slip');
    expect(typeof STYLES.find((row) => row.id === HIS_STYLE)?.load).toBe('function');
    expect(stills.stills).toHaveLength(18);
    // 首页上有他的一张卡片，写着各站都还没写
    expect(card, 'content/figures/index.json 里要有他的卡片').toBeDefined();
    expect(card?.outline).toBe(true);
  });

  // 2026-12-01 以前这一条的名字里写的是“没有时间轴，那一段程序不去取”，栏是不带时间轴的那几种，纸条照“一条不少、引线不超过 48 像素”查。
  // 他有了行迹：栏带着时间轴（ROUTE_PANES），那一段程序和他的那一份行迹各取一次，小像站在法兰克福，纸条照让开他以后的样子查
  test('人物页，四种标准的窗口和 820 × 1180，真的沙盘程序（完整的一档）：摆得出来，看的是头一节；带着时间轴，那一段程序取一次、他的那一份行迹取一次，停在头一天，小像站在法兰克福；他的样式那一半取一次，别的样式不取；平着的纸条那一小块取一次；楷体的文件不取；沙盘程序拿到的画面是栏里面的那一块；题签让开小像——有点的题签一条不少、引线不超过 70 像素、不压着他占的那一块，什么题签也不压着他本人，没有点的名字没画的连数印出来', async ({ page }) => {
    test.setTimeout(420_000);
    const first = ROUTE_PANES[0];
    await page.setViewportSize(first.window);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const problems = watchProblems(page);
    const requests = watchRequests(page);
    await page.goto(realUrl(`#/${FIGURE}`, 'full', '&debug=1'));
    await needWebGL2(page);
    const pane = stagePane(page);
    await expect(pane).toHaveAttribute('data-stage-level', 'route', { timeout: READY_MS });
    await expectRealTable(page, 'full', READY_MS);
    await expect(pane).toHaveAttribute('data-stage-section', WHOLE);
    await expect(page.locator('.page-title')).toHaveText(figure.name);
    await expect(page.locator('.stops a.stop-item')).toHaveCount(figure.stops.length);
    await expectBar(page, '人物页');
    await expect(page.locator('.stage-bar .bar-when span')).toHaveText(['1749年', '不满1岁', made.first.label]);
    await expect(pane.locator('.stage-reset')).toHaveText('回到全程');
    await expectSlipsWithHim(page, slipsOf(WHOLE, 'ancient'), `窗口 ${first.window.width} × ${first.window.height}`);
    // 取了什么：他的样式那一半一次，平着的纸条那一小块一次，时间轴的那一段程序一次，他时间轴用的那一份行迹一次（先要了一遍、
    // 那一条摆上的时候又要一遍，已经到了的不另下载）；别的样式、楷体的文件都没有取
    expect(requests.of(HIS_HALF), '他的样式那一半').toHaveLength(1);
    expect(requests.of(SLIPS), '平着的纸条那一小块').toHaveLength(1);
    expect(requests.of(BAR), '时间轴的那一段程序').toHaveLength(1);
    expect(requests.all().filter(isHisMadeFile), '他时间轴用的那一份行迹').toHaveLength(1);
    for (const row of STYLES.filter((one) => one.id !== HIS_STYLE)) expect(requests.of(chunk(`${row.id}(-route)?`)), `别的样式 ${row.id}`).toEqual([]);
    expect(requests.of(KAI_FILE), '楷体的文件').toEqual([]);
    // 字体文件是按范围分的：他的人物页上，另一位人物的、“来源”页的字体文件一个也没有取
    expect(othersFonts(requests.all()), '别的范围的字体文件').toEqual([]);

    // 五种窗口：改窗口的大小，等沙盘程序拿到的画面换成这种栏里面的那一块，再看
    const upright = ROUTE_UPRIGHT_PANES.find((one) => one.window.width === 820 && one.window.height === 1180);
    expect(upright, 'standardPanes.ts 的 ROUTE_UPRIGHT_PANES 里要有 820 × 1180 的窗口').toBeDefined();
    const windows: StandardPane[] = [...ROUTE_PANES, upright!];
    const said: string[] = [];
    for (const one of windows) {
      const where = `窗口 ${one.window.width} × ${one.window.height}`;
      await page.setViewportSize(one.window);
      const wanted = engineSize(one);
      await expect
        .poll(async () => JSON.stringify((await stageReadout(page))?.shot?.size ?? null), { message: `${where}：沙盘程序拿到的画面`, timeout: SECTION_MS })
        .toBe(JSON.stringify(wanted));
      await expectRealTable(page, 'full', READY_MS);
      await expect(pane).toHaveAttribute('data-stage-section', WHOLE);
      await expectBar(page, where);
      expect(await pane.evaluate((el: HTMLElement) => `${el.offsetWidth} × ${el.offsetHeight}`), `${where}：沙盘栏的大小`).toBe(`${one.size.width} × ${one.size.height}`);
      // 上下留的空是页面量了栏里的东西以后才交给沙盘程序的，比画面的大小晚一步：等它到
      await expect
        .poll(
          async () => {
            const insets = (await stageReadout(page))?.shot?.insets;
            return insets ? [insets.top, insets.bottom] : null;
          },
          { message: `${where}：上下留的空`, timeout: SECTION_MS },
        )
        .toEqual([one.insets.top, one.insets.bottom]);
      const { longest, notDrawn } = await expectSlipsWithHim(page, slipsOf(WHOLE, 'ancient'), where);
      const readout = (await stageReadout(page))!;
      said.push(`歌德的人物页 ${where}：沙盘栏 ${one.size.width} × ${one.size.height}，画面 ${wanted.width} × ${wanted.height}，${readout.triangles} 个三角形、画 ${readout.drawCalls} 批；头一天小像站在法兰克福，十一条纸条最长的引线 ${longest.toFixed(1)} 像素，没画的没有点的名字 ${notDrawn.length} 条${notDrawn.length ? `（${notDrawn.join('、')}）` : ''}`);
      expect(readout.drawCalls).toBeLessThanOrEqual(DRAW_CALLS_MAX);
    }
    console.log(said.join('\n'));
    // 换了五回窗口，样式、纸条那一小块、时间轴的那一段程序、他的那一份行迹都没有再取
    expect(requests.of(HIS_HALF)).toHaveLength(1);
    expect(requests.of(SLIPS)).toHaveLength(1);
    expect(requests.of(BAR)).toHaveLength(1);
    expect(requests.all().filter(isHisMadeFile)).toHaveLength(1);
    expect(problems).toEqual([]);
  });

  test('另一位人物（有行迹的）的人物页，真的沙盘程序：歌德的样式、平着的纸条那一小块都不取，他的哪一个内容文件也不取；栏上带着时间轴', async ({ page }) => {
    test.setTimeout(300_000);
    test.skip(OTHER === null, 'content/ 里没有另一位可以点进去的人物');
    await page.setViewportSize(STANDARD_PANES[0].window);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const requests = watchRequests(page);
    await page.goto(realUrl(`#/${OTHER}`, 'full'));
    await needWebGL2(page);
    await expect(stagePane(page)).toHaveAttribute('data-stage-level', 'route', { timeout: READY_MS });
    await expectRealTable(page, 'full', READY_MS);
    await expect(stagePane(page)).toHaveAttribute('data-stage-bar', '');
    expect(requests.of(HIS_HALF), '歌德的样式').toEqual([]);
    expect(requests.of(SLIPS), '平着的纸条那一小块').toEqual([]);
    expect(requests.all().filter(isHisContent), '歌德的内容文件').toEqual([]);
    // 这个认法在这一页上认不认得出来：叫页面照它认的名字取他的一个内容文件，再数一遍，数到的就该是这一个。
    // （构建出来的网站里他的文件叫 assets/<名字>-<一串字符>，地址里没有他的文件夹：只照文件夹认，上面那一句永远是空的。）
    const probe = hisBuiltPaths()[0] ?? `content/figures/${FIGURE}/figure.json`;
    await page.evaluate(async (path) => {
      await fetch(path).catch(() => undefined);
    }, probe);
    await expect.poll(() => requests.all().filter(isHisContent).length, { message: `取了他的一个内容文件（${probe}）以后，认法该认出这一个` }).toBe(1);
  });

  // 2026-12-01 以前这一条的名字是“…纸条一条不少、不出留出来的那一块、引线不超过 48 像素，古名今名两种；…”：九节都这样查，都没有时间轴。
  // 他有了行迹：人物页的那一节带着时间轴、小像站在法兰克福，那一节的纸条照让开他以后的样子查；八站的页面照旧
  // 2026-12-02 以前这一条的名字开头是“九节，真的沙盘程序（完整的一档），还是同一块画布”，八站的页面一站一站走，每一站看的都是全程沙盘上
  // 它自己的那一节，末了“魏玛的两个圆点各到各的一站”。魏玛（上）有了自己的沙盘（还在做）：它的页面上摆的是它自己的沙盘的头一处，
  // 全程沙盘上讲它的那一节，它自己的页面上不摆了（人物页上时间轴停在这一站的那几年的时候，看的还是这一节：src/timebar/barState.ts 的 sectionAt；
  // 这一条不走那里，tests/e2e/goethe-bar.spec.ts 走）。全程和没有自己的沙盘的七站照原来的每一样查（一样没有少）；魏玛（上）的页面另查：摆的是站点沙盘的
  // 头一处、没有时间轴、没有小像、那一句话和中间的按钮是有自己的沙盘的站的；“同一块画布”说的是全程沙盘的各节之间（去过它自己的沙盘再回来，画布是新的）
  test('全程和没有自己的沙盘的七站一共八节，真的沙盘程序（完整的一档），全程沙盘的各节之间还是同一块画布：每一节画几批在预算里；这七站的页面上没有时间轴、没有小像，纸条一条不少、不出留出来的那一块、引线不超过 48 像素，古名今名两种；人物页的那一节带着时间轴、小像站在法兰克福，有点的题签一条不少、引线不超过 70 像素、不压着他占的那一块，什么题签也不压着他本人；这一节讲的那一站圆点外面有一圈；这七站的页面上是第二种说法，按钮下面没有那一行话，“回到这一段”，八站底下那一条两头的站都对；有自己的沙盘的魏玛（上）的页面上摆的是它自己的沙盘的头一处，没有时间轴、没有小像，“回到这一处”；魏玛的两个圆点各到各的一站（到魏玛（上）是它自己的沙盘）', async ({ page }) => {
    test.setTimeout(600_000);
    await page.setViewportSize(STANDARD_PANES[0].window);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const problems = watchProblems(page);
    await page.goto(realUrl(`#/${FIGURE}`, 'full', '&debug=1'));
    await needWebGL2(page);
    const pane = stagePane(page);
    await expectRealTable(page, 'full', READY_MS);
    await page.locator('.stage-host canvas').evaluate((el) => el.setAttribute('data-same-canvas', 'yes'));
    const batches: string[] = [];

    /**
     * 这一节摆好了：画几批，纸条两种叫法各查一遍（换了今名再换回来）。
     * 人物页上（withHim）栏带着时间轴，小像站在法兰克福，纸条照让开他以后的样子查；每一站的页面上没有时间轴、没有小像，照旧查。
     */
    const checkView = async (heading: string, withHim: boolean): Promise<void> => {
      await expect(pane).toHaveAttribute('data-stage-section', heading, { timeout: SECTION_MS });
      await expectRealTable(page, 'full', READY_MS);
      await expect(page.locator('.stage-host canvas')).toHaveAttribute('data-same-canvas', 'yes');
      await expect(page.locator('.stage-caption')).toHaveAttribute('data-section', heading);
      if (withHim) await expectBar(page, heading);
      else await expectNoBar(page, heading);
      const slips = async (names: 'ancient' | 'modern', where: string): Promise<number> =>
        withHim ? (await expectSlipsWithHim(page, slipsOf(heading, names), where)).longest : expectSlips(page, '.stage-host', slipsOf(heading, names), where);
      const ancient = await slips('ancient', `“${heading}”，古名`);
      const readout = (await stageReadout(page))!;
      expect(readout.drawCalls, `“${heading}”画几批`).toBeGreaterThan(5);
      expect(readout.drawCalls, `“${heading}”画几批`).toBeLessThanOrEqual(DRAW_CALLS_MAX);
      // 每一站的页面上沙盘的读数里没有小像
      if (!withHim) expect(readout.piece ?? null, `“${heading}”：这一站的页面上没有小像`).toBeNull();
      await pane.locator('.names-switch button', { hasText: '今名' }).click();
      const modern = await slips('modern', `“${heading}”，今名`);
      await pane.locator('.names-switch button', { hasText: '古名' }).click();
      await slips('ancient', `“${heading}”，换回古名`);
      batches.push(`${heading} ${readout.drawCalls} 批（${readout.triangles} 个三角形；引线最长 ${ancient.toFixed(0)} / ${modern.toFixed(0)} 像素${withHim ? '，小像站在法兰克福' : ''}）`);
    };

    // 头一节：人物页（带着时间轴，小像站在法兰克福）
    await checkView(WHOLE, true);
    // 魏玛是两站：纸条前头两个圆点，写着这两站是第几站
    const numbers = '一二三四五六七八九十';
    const twice = route.places.find((place) => (place.stops?.length ?? 0) === 2);
    expect(twice, '要有一个地方是两站').toBeDefined();
    const twiceStrip = route.sections[0].strips.find((id) => route.strips.find((strip) => strip.id === id)?.of === twice!.id)!;
    const discs = pane.locator(`.stage-host .strip-slip[data-strip-id="${twiceStrip}"] a.strip-disc`);
    await expect(discs).toHaveCount(2);
    expect(await discs.evaluateAll((list) => list.map((disc) => [disc.getAttribute('data-stop-id'), disc.textContent, disc.getAttribute('href')]))).toEqual(
      twice!.stops!.map((stopId) => [stopId, numbers[figure.stops.findIndex((stop) => stop.id === stopId)], `#/${FIGURE}/${stopId}`]),
    );

    // 八站的页面：照先后走一遍。没有自己的沙盘的七站，每一站看的是全程沙盘上它自己的那一节；
    // 有自己的沙盘的一站（魏玛（上），那一座还在做）摆的是它自己的沙盘的头一处——全程沙盘上讲它的那一节，它自己的页面上不摆了
    // （人物页上时间轴停在这一站的那几年的时候看的还是这一节，这一条不走那里）。
    // 它自己的沙盘是另造的一块画布；从它回到全程沙盘，画布又是新的：回来以后重新做记号，往后几站还查“同一块画布”
    let marked = true;
    for (const [i, stop] of figure.stops.entries()) {
      const heading = viewOf(stop.id);
      await go(page, `#/${FIGURE}/${stop.id}`);
      await expect(page.locator('.stop-page')).toHaveAttribute('data-stop-id', stop.id);
      if (HIS_TABLES.includes(stop.id)) {
        const own = sceneOnDisk(FIGURE, stop.id)!;
        await expect(pane, stop.id).toHaveAttribute('data-stage-section', own.sections[0].heading, { timeout: SECTION_MS });
        await expectRealTable(page, 'full', READY_MS);
        await expect(pane, `${stop.id}：摆的是站点沙盘`).not.toHaveAttribute('data-stage-level', 'route');
        await expectNoBar(page, stop.id);
        // 有自己的沙盘、正文还没写的站的那一句；中间的按钮是“回到这一处”
        await expect(page.locator('.not-written'), stop.id).toHaveText('这一站的正文还没写。按下面的一行，沙盘就换到那一处；各处的时间写在每一行里，不一定都在上面这几年里。');
        await expect(pane.locator('.stage-reset'), stop.id).toHaveText('回到这一处');
        expect((await stageReadout(page))!.piece ?? null, `${stop.id}：这一站的页面上没有小像`).toBeNull();
        marked = false;
      } else {
        if (!marked) {
          await expect(pane).toHaveAttribute('data-stage-section', heading, { timeout: SECTION_MS });
          await expectRealTable(page, 'full', READY_MS);
          await page.locator('.stage-host canvas').evaluate((el) => el.setAttribute('data-same-canvas', 'yes'));
          marked = true;
        }
        await checkView(heading, false);
        // 第二种说法；按钮下面没有那一行话；中间的按钮
        await expect(page.locator('.not-written'), stop.id).toHaveText('这一站的正文还没写。沙盘上是这一站的路。');
        await expect(page.locator('.stage-notice'), `${stop.id}：按钮下面没有那一行话`).toHaveCount(0);
        await expect(pane.locator('.stage-reset'), stop.id).toHaveText('回到这一段');
        // 这一节讲的那一站：它的圆点外面有一圈；别的站没有
        const here = await pane.locator('.stage-host .strip-disc').evaluateAll((list) => list.map((disc) => `${disc.getAttribute('data-stop-id')} ${disc.getAttribute('data-here')}`));
        expect(here.filter((one) => one.endsWith(' true')), `${stop.id}：有一圈的圆点`).toEqual([`${stop.id} true`]);
      }
      // 底下那一条：上一站、下一站
      const ends = await page.locator('.guide-dock a[rel]').evaluateAll((links) => links.map((link) => `${link.getAttribute('rel')} ${link.getAttribute('href')}`));
      expect(ends, `${stop.id}：底下那一条`).toEqual([...(i > 0 ? [`prev #/${FIGURE}/${figure.stops[i - 1].id}`] : []), ...(i < figure.stops.length - 1 ? [`next #/${FIGURE}/${figure.stops[i + 1].id}`] : [])]);
    }
    // 走到的节数：全程一节，加上没有自己的沙盘的各站
    expect(batches).toHaveLength(1 + figure.stops.length - HIS_TABLES.length);
    console.log(`歌德的全程沙盘 ${batches.length} 节（完整的一档，窗口 1440 × 900；有自己的沙盘的 ${HIS_TABLES.join('、')} 那一节它自己的页面上不摆）：\n  ${batches.join('\n  ')}`);

    // 魏玛的两个圆点：回到人物页，各按一下（像手指那样点在圆点的正中），各到各的一站。
    // 到没有自己的沙盘的那一站：还是这一块画布，看的是全程沙盘上它的那一节；到有自己的沙盘的那一站（魏玛（上））：镜头先潜下去，
    // 换了地址以后摆的是它自己的沙盘的头一处（另一块画布）
    for (const stopId of twice!.stops!) {
      await go(page, `#/${FIGURE}`);
      await expect(page.locator('.stops a.stop-item').first()).toBeVisible();
      await expect(pane).toHaveAttribute('data-stage-section', WHOLE, { timeout: SECTION_MS });
      await expectRealTable(page, 'full', READY_MS);
      if (!marked) {
        await page.locator('.stage-host canvas').evaluate((el) => el.setAttribute('data-same-canvas', 'yes'));
        marked = true;
      }
      await expectSlipsWithHim(page, slipsOf(WHOLE, 'ancient'), '回到人物页');
      const box = (await pane.locator(`.stage-host .strip-slip[data-strip-id="${twiceStrip}"] a.strip-disc[data-stop-id="${stopId}"]`).boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(page).toHaveURL(new RegExp(`#/${FIGURE}/${stopId}$`), { timeout: SECTION_MS });
      await expect(page.locator('.stop-page')).toHaveAttribute('data-stop-id', stopId);
      if (HIS_TABLES.includes(stopId)) {
        await expect(pane).toHaveAttribute('data-stage-section', sceneOnDisk(FIGURE, stopId)!.sections[0].heading, { timeout: SECTION_MS });
        await expectRealTable(page, 'full', READY_MS);
        marked = false;
      } else {
        await expect(pane).toHaveAttribute('data-stage-section', viewOf(stopId), { timeout: SECTION_MS });
        await expect(page.locator('.stage-host canvas')).toHaveAttribute('data-same-canvas', 'yes');
      }
    }
    expect(problems).toEqual([]);
  });

  // 2026-12-01 以前这一条的名字末尾是“没有时间轴，沙盘程序不取”：九节都没有时间轴。他有了行迹：人物页的那一节带着时间轴
  //（第二行多半句“；图片上没有他的小像”），八站的页面上没有；沙盘程序照旧不取
  // 2026-12-02 以前这一条的名字里写的是“九节各一张图片，一共十八张，就是清单里的那十八张”，八站的页面每一站放的都是全程沙盘上它那一节的图片。
  // 魏玛（上）有了自己的沙盘（还在做，定格图还没有拍）：只放图片的时候它的页面上栏里没有图片，全程沙盘上讲它的那一节的两张，这一条走到的页面上都不放
  // （人物页上时间轴停在这一站的那几年的时候看的还是这一节；只放图片的时候那里放不放这两张，这一条没有走，也没有另查）。
  // 全程和没有自己的沙盘的七站照原来的每一样查；放出来的十六张正好是清单里十八张去掉那两张；魏玛（上）的页面另查：没有图片，没有时间轴
  test('只放图片（?tier=still）：宽、窄两种栏上全程和没有自己的沙盘的七站各一张图片，一共十六张，是清单里的十八张去掉讲魏玛（上）的那两张——魏玛（上）有自己的沙盘、还没有定格图，它的页面上栏里没有图片；纸条摆在图片上；“这里放的是沙盘的图片，不能转动。”；题记旁边的短句里有“地面没抹平”，“说明”里有地形怎么整理的那一句；人物页的那一节带着时间轴、说“图片上没有他的小像”，八站的页面上没有时间轴；沙盘程序不取', async ({ page }) => {
    test.setTimeout(300_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const problems = watchProblems(page);
    const requests = watchRequests(page);
    const pane = stagePane(page);
    const shown: string[] = [];
    /** 清单里有、页面上不放的：全程沙盘上讲“有自己的沙盘的那一站”的那一节的图片。 */
    const notShown: string[] = [];
    const plain = (url: string): string => decodeURIComponent(url.slice(url.lastIndexOf('/') + 1)).replace(/-[\w-]{8}(\.\w+)$/, '$1');
    for (const [shape, size] of [
      ['wide', STANDARD_PANES[0].window],
      ['narrow', STANDARD_PANES[2].window],
    ] as const) {
      await page.goto('about:blank');
      await page.setViewportSize(size);
      await page.goto(`/?tier=still#/${FIGURE}`);
      const longest: string[] = [];
      for (const [n, section] of route.sections.entries()) {
        const where = `${shape === 'wide' ? '宽' : '窄'}的栏，“${section.heading}”`;
        if (n > 0) {
          await go(page, `#/${FIGURE}/${section.stop}`);
          await expect(page.locator('.stop-page')).toHaveAttribute('data-stop-id', section.stop!);
        }
        if (section.stop !== undefined && HIS_TABLES.includes(section.stop)) {
          // 有自己的沙盘的一站（魏玛（上）；那一座还在做，定格图还没有拍）：栏里没有图片可放，写着的是它自己的沙盘的头一处；没有时间轴。
          // 全程沙盘上讲这一站的那一节的图片，这一页不放
          const own = sceneOnDisk(FIGURE, section.stop)!;
          await expect(page.locator('.views .view-item').first(), where).toBeVisible({ timeout: SECTION_MS });
          await expect(pane, where).toHaveAttribute('data-stage-picture', 'none');
          await expect(page.locator('.stage-caption'), where).toHaveAttribute('data-section', own.sections[0].heading, { timeout: SECTION_MS });
          await expect(page.locator('.stage-still-host img.still-picture.is-top'), where).toHaveCount(0);
          await expectNoBar(page, where);
          notShown.push(...stills.stills.filter((still) => still.section === section.heading && still.shape === shape).map((still) => still.file));
          continue;
        }
        await expect(pane, where).toHaveAttribute('data-stage-state', 'slow', { timeout: SECTION_MS });
        await expect(pane, where).toHaveAttribute('data-stage-picture', 'still', { timeout: SECTION_MS });
        await expect(pane, where).toHaveAttribute('data-stage-section', section.heading, { timeout: SECTION_MS });
        await expect(page.locator('.stage-notice p'), where).toHaveText(STILL_LINE);
        await expect(pane.locator('.stage-retry'), where).toHaveText('试试立体的沙盘');
        if (n === 0) {
          // 人物页：带着时间轴，停在头一天；图片上不画小像，第二行说出来
          await expectBar(page, where);
          await expect(page.locator('.stage-bar .bar-known'), where).toHaveText(`${made.first.says}；图片上没有他的小像`);
        } else await expectNoBar(page, where);
        // 放着的是这一节、这种栏的那一张，画出来了
        const wanted = stills.stills.find((still) => still.section === section.heading && still.shape === shape)!;
        const img = page.locator('.stage-still-host img.still-picture.is-top');
        await expect.poll(async () => plain((await img.evaluate((el: HTMLImageElement) => (el.complete && el.naturalWidth > 0 ? el.currentSrc || el.src : ''))) || ''), { message: `${where}：放着的图片`, timeout: SECTION_MS }).toBe(wanted.file);
        expect(await img.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]), where).toEqual([wanted.width, wanted.height]);
        shown.push(wanted.file);
        // 图片上的纸条：一条不少、字对、不出留出来的那一块；按钮下面有一行话，所以引线只印出来（见 expectSlips）
        longest.push(`${section.heading} ${(await expectSlips(page, '.stage-still-host', slipsOf(section.heading, 'ancient'), where, 'printed')).toFixed(0)}`);
        // 题记旁边的短句：地面照量出来的样子，没有抹平（宽的栏印常印着的一句，窄的栏印更短的一句）
        const note = await page.locator('.stage-note').evaluate((el) => Array.from(el.querySelectorAll<HTMLElement>('.stage-note-short, .stage-note-brief')).filter((line) => getComputedStyle(line).display !== 'none').map((line) => line.textContent ?? ''));
        expect(note.length, `${where}：题记旁边的短句`).toBe(1);
        expect(note[0], where).toContain('地面没抹平');
      }
      console.log(`歌德的定格图上的纸条（${shape === 'wide' ? '宽' : '窄'}的栏，窗口 ${size.width} × ${size.height}，按钮下面一行话）：各节最长的引线 ${longest.join('，')} 像素`);
      // “说明”展开：地形怎么整理的那一句在里面
      await pane.locator('.stage-note-button').click();
      await expect(page.locator('.stage-note-panel .stage-note-lines')).toContainText(route.terrain.recipe.note!.trim());
      await pane.locator('.stage-note-close').click();
    }
    // 放出来的：清单里的十八个文件，去掉讲有自己的沙盘的那一站的那一节的（宽、窄各一张）；每一张都是从网站自己取的，没放的那两张没有取
    expect(notShown).toHaveLength(2 * HIS_TABLES.length);
    const wantedFiles = stills.stills.map((still) => still.file).filter((file) => !notShown.includes(file)).sort();
    expect(wantedFiles).toHaveLength(stills.stills.length - notShown.length);
    expect([...shown].sort()).toEqual(wantedFiles);
    const fetched = requests.all().filter((url) => /\/route-\d-(wide|narrow)[^/]*\.jpg/.test(url));
    expect([...new Set(fetched.map(plain))].sort()).toEqual(wantedFiles);
    // 只放图片：沙盘程序、样式都没有取；平着的纸条那一小块取了（图片上的纸条靠它）；时间轴的那一段取了（人物页上有那一条）；楷体的文件没有取
    expect(requests.of(chunk('engine'))).toEqual([]);
    expect(requests.of(HIS_HALF)).toEqual([]);
    expect(requests.of(SLIPS).length).toBeGreaterThanOrEqual(1);
    expect(requests.of(BAR).length).toBeGreaterThanOrEqual(1);
    expect(requests.of(KAI_FILE)).toEqual([]);
    expect(problems).toEqual([]);
  });

  test('他的样式那一半没取到：沙盘栏说立体的沙盘没能摆出来，图片照常放着、纸条在上面，带“再试一次”；点了真的再取一遍，沙盘摆出来了', async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize(HIM_WINDOW);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const uncaught: string[] = [];
    page.on('pageerror', (error) => uncaught.push(String(error)));
    let cut = true;
    const asked: string[] = [];
    await page.route(HIS_HALF, (routed) => {
      asked.push(cut ? 'cut' : 'through');
      return cut ? routed.abort() : routed.continue();
    });
    await page.goto(realUrl(`#/${FIGURE}`, 'full', '&debug=1'));
    await needWebGL2(page);
    const pane = stagePane(page);
    await expect(pane).toHaveAttribute('data-stage-state', 'failed', { timeout: READY_MS });
    await expect(pane).toContainText(FAILED_WORDS);
    await expect(pane).toHaveAttribute('data-stage-picture', 'still');
    await expectSlips(page, '.stage-still-host', slipsOf(WHOLE, 'ancient'), '样式没取到，图片上');
    await expect(page.locator('.stops a.stop-item')).toHaveCount(figure.stops.length);
    const retry = pane.locator('.stage-retry');
    await expect(retry).toHaveText('再试一次');
    expect(asked.length).toBeGreaterThanOrEqual(1);
    expect(asked).not.toContain('through');
    const before = asked.length;
    cut = false;
    await retry.click();
    await expectRealTable(page, 'full', READY_MS);
    expect(asked.slice(before)).toContain('through');
    await expect(pane.locator('.stage-retry')).toHaveCount(0);
    await expect(pane).not.toContainText(FAILED_WORDS);
    await expectSlipsWithHim(page, slipsOf(WHOLE, 'ancient'), '再试一次以后');
    expect(uncaught).toEqual([]);
  });

  test('他的样式那一半取得慢：压着的时候图片放着，不说“没能……”，没有“再试一次”；放开以后照常摆出来', async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize(HIM_WINDOW);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const uncaught: string[] = [];
    page.on('pageerror', (error) => uncaught.push(String(error)));
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let asked = 0;
    await page.route(HIS_HALF, async (routed) => {
      asked++;
      await held;
      await routed.continue();
    });
    await page.goto(realUrl(`#/${FIGURE}`, 'full', '&debug=1'));
    await needWebGL2(page);
    const pane = stagePane(page);
    await expect.poll(() => asked, { timeout: READY_MS }).toBeGreaterThanOrEqual(1);
    // 压着：图片在，纸条在上面；栏上是“正在摆”，没有那两样
    await expect(pane).toHaveAttribute('data-stage-picture', 'still', { timeout: SECTION_MS });
    await expectSlips(page, '.stage-still-host', slipsOf(WHOLE, 'ancient'), '样式压着，图片上');
    expect(await pane.getAttribute('data-stage-state')).toBe('loading');
    await expect(pane).not.toContainText(FAILED_WORDS);
    await expect(pane.locator('.stage-retry')).toHaveCount(0);
    release();
    await expectRealTable(page, 'full', READY_MS);
    await expectSlipsWithHim(page, slipsOf(WHOLE, 'ancient'), '放开以后');
    expect(asked).toBe(1);
    expect(uncaught).toEqual([]);
  });

  test('平着的纸条那一小块头一回没取到：自己再取一次，取到了——沙盘照常摆出来，纸条在，读者不用按什么，栏上从头到尾没有说过“没能摆出来”', async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize(HIM_WINDOW);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const uncaught: string[] = [];
    page.on('pageerror', (error) => uncaught.push(String(error)));
    const asked: string[] = [];
    await page.route(SLIPS, (routed) => {
      // 每一处来取的头一回断掉（图片那一层、立体的沙盘各取各的：断的是头一个请求），以后都放行
      asked.push(asked.length === 0 ? 'cut' : 'through');
      return asked.length === 1 ? routed.abort() : routed.continue();
    });
    // 栏上说过的话都记下来
    await page.addInitScript(() => {
      const said = ((window as Window & { __said?: string[] }).__said = [] as string[]);
      new MutationObserver(() => {
        const pane = document.querySelector('.stage-pane');
        const now = `${pane?.getAttribute('data-stage-state') ?? ''}|${Array.from(pane?.querySelectorAll('.stage-says p') ?? []).map((p) => p.textContent).join(' ')}`;
        if (said[said.length - 1] !== now) said.push(now);
      }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    });
    await page.goto(realUrl(`#/${FIGURE}`, 'full', '&debug=1'));
    await needWebGL2(page);
    const pane = stagePane(page);
    await expectRealTable(page, 'full', READY_MS);
    await expectSlipsWithHim(page, slipsOf(WHOLE, 'ancient'), '头一回没取到');
    expect(asked[0]).toBe('cut');
    expect(asked.slice(1).length).toBeGreaterThanOrEqual(1);
    expect(asked.slice(1)).not.toContain('cut');
    const said = await page.evaluate(() => (window as Window & { __said?: string[] }).__said ?? []);
    expect(said.filter((line) => line.startsWith('failed') || line.includes('没能摆出来')), '栏上说过的话').toEqual([]);
    await expect(pane.locator('.stage-retry')).toHaveCount(0);
    expect(uncaught).toEqual([]);
  });

  test('平着的纸条那一小块两回都没取到（网一直不通）：沙盘栏说没能摆出来，图片放着、上面没有纸条，带“再试一次”；网通了点一下，沙盘摆出来，纸条在', async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize(HIM_WINDOW);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const uncaught: string[] = [];
    page.on('pageerror', (error) => uncaught.push(String(error)));
    let cut = true;
    const asked: string[] = [];
    await page.route(SLIPS, (routed) => {
      asked.push(cut ? 'cut' : 'through');
      return cut ? routed.abort() : routed.continue();
    });
    await page.goto(realUrl(`#/${FIGURE}`, 'full', '&debug=1'));
    await needWebGL2(page);
    const pane = stagePane(page);
    await expect(pane).toHaveAttribute('data-stage-state', 'failed', { timeout: READY_MS });
    await expect(pane).toContainText(FAILED_WORDS);
    const retry = pane.locator('.stage-retry');
    await expect(retry).toHaveText('再试一次');
    // 每一处来取的都取了两回（头一回、自己再取的一回），都断了
    expect(asked.length).toBeGreaterThanOrEqual(2);
    expect(asked.length % 2, `取了 ${asked.length} 回`).toBe(0);
    expect(asked).not.toContain('through');
    // 图片放着的话，上面没有竖着的纸条，也没有平着的纸条
    await expect(page.locator('.stage-still-host .strip-slip, .stage-still-host .strip')).toHaveCount(0);
    cut = false;
    const before = asked.length;
    await retry.click();
    await expectRealTable(page, 'full', READY_MS);
    await expectSlipsWithHim(page, slipsOf(WHOLE, 'ancient'), '再试一次以后');
    expect(asked.slice(before)).toContain('through');
    expect(asked.slice(before)).not.toContain('cut');
    await expect(pane).not.toContainText(FAILED_WORDS);
    expect(uncaught).toEqual([]);
  });

  test('平着的纸条那一小块取得慢，只放图片的时候：图片先放，上面还没有纸条，说的是平常的那一句；放开以后纸条摆上去，栏上什么也不换', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize(STANDARD_PANES[0].window);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let asked = 0;
    await page.route(SLIPS, async (routed) => {
      asked++;
      await held;
      await routed.continue();
    });
    await page.goto(`/?tier=still#/${FIGURE}`);
    const pane = stagePane(page);
    await expect(pane).toHaveAttribute('data-stage-picture', 'still', { timeout: SECTION_MS });
    await expect.poll(() => asked, { timeout: SECTION_MS }).toBeGreaterThanOrEqual(1);
    await expect(pane).toHaveAttribute('data-stage-state', 'slow');
    await expect(page.locator('.stage-notice p')).toHaveText(STILL_LINE);
    await expect(page.locator('.stage-still-host .strip-slip')).toHaveCount(0);
    release();
    await expectSlips(page, '.stage-still-host', slipsOf(WHOLE, 'ancient'), '放开以后');
    await expect(pane).toHaveAttribute('data-stage-state', 'slow');
    await expect(page.locator('.stage-notice p')).toHaveText(STILL_LINE);
    await expect(pane.locator('.stage-retry')).toHaveText('试试立体的沙盘');
  });

  // 2026-12-01 以前这一条的名字是“…清单到了、全程沙盘读出来的那一下拿掉，从此没有时间轴，那一段程序没有取”：那时他没有行迹，
  // 清单一到页面知道了，栏上那一句拿掉、栏矮下去一条。他有了行迹：清单晚到的那一会儿同到了以后栏是一个样子（不在读者眼前变高变矮），
  // 时间轴的那一条摆上来。“清单到了才知道没有行迹、那一下拿掉”还有编出来的样本守着（tests/unit/page/no-itinerary.test.tsx），
  // 真的页面上把他的行迹从清单里藏起来量过（tests/e2e/pane-boxes.spec.ts）
  test('内容的清单晚到的那一会儿：他的栏上照有行迹的写着 data-stage-bar（还没有画面，那一条里还是空的）；清单到了、全程沙盘读出来，栏上照旧写着，栏还是那么高（没有在读者眼前变矮），时间轴的那一条摆上来、停在头一天，那一段程序取了一次', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(STANDARD_PANES[2].window);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const requests = watchRequests(page);
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let asked = 0;
    await page.route(LISTS, async (routed) => {
      asked++;
      await held;
      await routed.continue();
    });
    // 沙盘的替身上地址里写了 ?bar=0 才摆时间轴（不写就不摆）：这一条要看那一条摆上来
    await page.goto(`/?stage=fake&bar=0#/${FIGURE}`);
    const pane = stagePane(page);
    // 人物的资料到了（各站的目录在），清单还压着：栏在“正在摆”，没有画面，照有行迹的写着；时间轴的那一段程序还没有去取
    await expect(page.locator('.stops a.stop-item')).toHaveCount(figure.stops.length);
    await expect.poll(() => asked).toBeGreaterThanOrEqual(1);
    await expect(pane).toHaveAttribute('data-stage-state', 'loading');
    await expect(pane).toHaveAttribute('data-stage-picture', 'none');
    await expect(pane).toHaveAttribute('data-stage-bar', '');
    await expect(page.locator('.stage-bar .bar')).toHaveCount(0);
    expect(requests.of(BAR), '清单还压着：时间轴的那一段程序').toEqual([]);
    const tall = await pane.evaluate((el: HTMLElement) => el.offsetHeight);
    // 沙盘在上的排法里，带着时间轴的栏比一站的页面上的栏高出一条时间轴
    expect(tall, '压着的那一会儿栏多高').toBe(ROUTE_PANES[2].size.height);
    expect(tall - STANDARD_PANES[2].size.height, '比一站的页面上的栏高出一条时间轴').toBe(96);
    release();
    await expect(pane).toHaveAttribute('data-stage-state', 'ready', { timeout: SECTION_MS });
    // 清单到了：他有行迹，栏上照旧写着，栏还是那么高；时间轴的那一条摆上来
    await expectBar(page, '清单到了以后');
    await expect.poll(() => pane.evaluate((el: HTMLElement) => el.offsetHeight)).toBe(ROUTE_PANES[2].size.height);
    expect(requests.of(BAR)).toHaveLength(1);
  });

  // 2026-12-01 以前这一条的名字末尾是“没有‘记号’一栏，没有行迹的出处”。他有了行迹和小像：凭据里有“记号”一栏（小像的那三句），
  // 最后是行迹的出处；人物页上多了时间轴的两行字、点开的“图例”，也都查是不是随站的字体画的
  test('字：人物页（连时间轴的两行字、点开的“图例”）、一站的页面、点开的凭据，显出来的每一段字都是随站的字体画的，没有哪个字落到设备自带的字体上；纸条上的字是随站的宋体；楷体的文件没有取。凭据：开头是那几条总的说明，照文件里的先后；有“记号”一栏，是场景里他的小像的那三句；最后是行迹的出处，一条不少', async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize(STANDARD_PANES[0].window);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const requests = watchRequests(page);
    const client = await page.context().newCDPSession(page);
    await client.send('DOM.enable');
    await client.send('CSS.enable');
    const check = async (where: string, atLeast: number): Promise<void> => {
      await fontsReady(page);
      const seen = await platformFonts(page, client);
      expect(seen.length, `${where}：显出来的字太少，怕是没打开`).toBeGreaterThanOrEqual(atLeast);
      const bad = seen.flatMap(({ text, where: at, fonts }) => fonts.filter((font) => !font.isCustomFont || !/^Yanlu (Sans|Song|Kai)$/.test(font.familyName)).map((font) => `${at}“${text}”：有字是 ${font.familyName}（${font.glyphCount} 个字形，${font.isCustomFont ? '网页带的' : '设备自带的'}）画的`));
      expect(bad, `${where}：这几处的字不是随站的字体画的（字体里没有这个字就运行 npm run fonts）`).toEqual([]);
      expect(seen.flatMap(({ fonts }) => fonts.map((font) => font.familyName)).filter((name) => name === 'Yanlu Kai'), `${where}：没有哪个字是楷体画的`).toEqual([]);
    };
    // 人物页（只放图片：纸条在图片上，字都在）
    await page.goto(`/?tier=still#/${FIGURE}`);
    await expect(stagePane(page)).toHaveAttribute('data-stage-picture', 'still', { timeout: SECTION_MS });
    await expectSlips(page, '.stage-still-host', slipsOf(WHOLE, 'ancient'), '人物页');
    await check('人物页', 60);
    expect(await page.locator('.stage-still-host .strip-slip .strip-name').first().evaluate((el) => getComputedStyle(el).fontFamily), '纸条上的字').toMatch(/^"?Yanlu Song/);
    // 凭据点开：里面的东西到了以后再看
    await page.locator('details.provenance > summary').first().click();
    await foldBodiesReady(page);
    const register = page.locator('details.provenance[open] .scene-register');
    await expect(register).toHaveCount(1);
    //   开头的几条总的说明：排在各栏的前面，照文件里的先后，id 不印
    const general = route.general ?? [];
    expect(general.length).toBeGreaterThan(0);
    expect(await register.locator('p.scene-general').allTextContents()).toEqual(general.map((line) => line.text));
    const order = await register.evaluate((el) => Array.from(el.children).map((child) => (child.classList.contains('scene-general') ? 'general' : child.classList.contains('scene-register-group') ? 'group' : child.tagName.toLowerCase())));
    expect(order.lastIndexOf('general'), '总的说明排在各栏前面').toBeLessThan(order.indexOf('group'));
    for (const line of general) await expect(register, `id 不印：${line.id}`).not.toContainText(line.id);
    //   “记号”一栏：场景里他的小像的那三句（名字、依据、说明），原样印
    expect(route.piece).toBeDefined();
    const marks = page.locator('details.provenance[open] .scene-marks');
    await expect(marks).toHaveCount(1);
    await expect(marks.locator('.scene-register-name')).toHaveText(route.piece!.name);
    await expect(marks.locator('.scene-register-basis')).toHaveText(route.piece!.basis);
    await expect(marks.locator('.scene-register-unsure')).toHaveText(route.piece!.note);
    expect(route.piece!.basis).toContain('比真人大得多');
    expect(route.piece!.note).toContain('示意，没有照哪一幅画像，也不是说他一生都这样穿');
    //   最后是行迹的出处：手写的那一份里的每一条（一条印一次），下面是读了它的什么
    const read = page.locator('details.provenance[open] .itinerary-sources');
    await expect(read).toHaveCount(1);
    const once = itinerarySources.filter((source, i) => itinerarySources.findIndex((other) => other.id === source.id) === i);
    await expect(read.locator('.scene-register-name')).toHaveText(once.map((source) => source.cite));
    await expect(read.locator('.scene-register-basis')).toHaveText(once.map((source) => source.read));
    await check('人物页，凭据点开', 300);
    //   时间轴：人物页上那一条在（只放图片：第二行多半句），“图例”点开，里面的字也都是随站的字体画的
    await expectBar(page, '人物页');
    await expect(page.locator('.stage-bar .bar-when span')).toHaveText(['1749年', '不满1岁', made.first.label]);
    await page.locator('.stage-bar .bar-note').click();
    await expect(page.locator('.bar-panel .stage-note-lines p').first()).toBeVisible();
    await check('人物页，“图例”点开', 300);
    await page.keyboard.press('Escape');
    // 一站的页面
    await go(page, `#/${FIGURE}/${figure.stops[4].id}`);
    await expect(page.locator('.stop-page')).toHaveAttribute('data-stop-id', figure.stops[4].id);
    await expect(stagePane(page)).toHaveAttribute('data-stage-section', viewOf(figure.stops[4].id), { timeout: SECTION_MS });
    await expectSlips(page, '.stage-still-host', slipsOf(viewOf(figure.stops[4].id), 'ancient'), '一站的页面');
    await check(`一站的页面（${figure.stops[4].id}）`, 30);
    // 这三样看下来，楷体的文件一次也没有取；另一位人物的、“来源”页的字体文件也一个没有取（他的页面只取框架的两个和他自己的）
    expect(requests.of(KAI_FILE), '楷体的文件').toEqual([]);
    expect(othersFonts(requests.all()), '别的范围的字体文件').toEqual([]);
    expect(requests.of(new RegExp(`yanlu-song-${FIGURE}-more[^/]*\\.woff2`)), '点开了凭据：他自己点开才要的那个字体文件取了一次').toHaveLength(1);
  });

  test('不出网站：他的人物页、一站的页面、点开的凭据，另一位人物的首页、人物页、一站的页面，每一个请求都是网站自己的；另一位人物的页面上没有取他的哪一个文件', async ({ page, baseURL }) => {
    test.setTimeout(300_000);
    await page.setViewportSize(STANDARD_PANES[0].window);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const requests = watchRequests(page);
    const origin = new URL(baseURL ?? 'http://localhost:5400').origin;
    const outside = (): string[] => requests.all().filter((url) => !url.startsWith(`${origin}/`) && !url.startsWith('data:') && !url.startsWith('blob:') && url !== 'about:blank');
    // 他的页面
    await page.goto(`/?tier=still#/${FIGURE}`);
    await expect(stagePane(page)).toHaveAttribute('data-stage-picture', 'still', { timeout: SECTION_MS });
    await page.locator('details.provenance > summary').first().click();
    await foldBodiesReady(page);
    await go(page, `#/${FIGURE}/${figure.stops[0].id}`);
    await expect(stagePane(page)).toHaveAttribute('data-stage-section', viewOf(figure.stops[0].id), { timeout: SECTION_MS });
    expect(outside(), '他的页面上出了网站的请求').toEqual([]);
    // 他的文件：构建清单里 content/figures/<他>/ 底下各项的文件名，加上他的样式那一半、平着的纸条那一小块
    const mine = (url: string): boolean => isHisContent(url) || HIS_HALF.test(url) || SLIPS.test(url);
    expect(requests.all().filter(mine).length, '他的页面上取了他的文件（这个认法认得出来）').toBeGreaterThan(3);

    // 另一位人物的页面：首页、人物页、他的一站
    test.skip(OTHER === null, 'content/ 里没有另一位可以点进去的人物');
    const other = watchRequests(page);
    await page.goto('about:blank');
    await page.goto('/?tier=still#/');
    await expect(page.locator('.cards .card')).toHaveCount(cards.length);
    await expect(stagePane(page)).toHaveAttribute('data-stage-picture', 'still', { timeout: SECTION_MS });
    await go(page, `#/${OTHER}`);
    await expect(page.locator('.stops a.stop-item').first()).toBeVisible();
    await expect(stagePane(page)).toHaveAttribute('data-stage-picture', 'still', { timeout: SECTION_MS });
    const stop = readJson<Figure>(`content/figures/${OTHER}/figure.json`).stops[0].id;
    await go(page, `#/${OTHER}/${stop}`);
    await expect(page.locator('.stop-page')).toHaveAttribute('data-stop-id', stop);
    await expect(stagePane(page)).toHaveAttribute('data-stage-picture', 'still', { timeout: SECTION_MS });
    expect(other.all().filter((url) => !url.startsWith(`${origin}/`) && !url.startsWith('data:') && !url.startsWith('blob:') && url !== 'about:blank'), '另一位人物的页面上出了网站的请求').toEqual([]);
    expect(other.all().filter(mine), '另一位人物的页面上取了歌德的文件').toEqual([]);
  });

  test('首页上他的卡片，照卡片现在的样子：合着是单子上的一行，标着“还没写”，不是链接；开着是链接，最后一行是“先看他走过的路”，点了到他的人物页。沙盘栏里摆的是第一位可以点进去的人物的全程沙盘；他的页面照地址总打得开', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize(STANDARD_PANES[0].window);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?stage=fake#/');
    await expect(page.locator('.cards .card')).toHaveCount(cards.length);
    const mine = page.locator(`.cards .card[data-figure-id="${FIGURE}"]`);
    await expect(mine).toHaveCount(1);
    await expect(mine.locator('.card-name')).toHaveText(figure.name);
    await expect(mine.locator('.card-era')).toHaveText(`${card!.era} · ${card!.years}`);
    await expect(mine.locator('.card-tagline')).toHaveText(figure.tagline);
    await expect(page.locator('.home-layout')).toHaveAttribute('data-figure', FIRST_OPEN!);
    await expect(stagePane(page)).toHaveAttribute('data-stage-state', 'ready');
    if (card!.available) {
      expect(await mine.evaluate((el) => el.tagName)).toBe('A');
      await expect(mine).toHaveAttribute('href', `#/${FIGURE}`);
      await expect(mine.locator('.card-go')).toHaveText('先看他走过的路');
      await expect(mine.locator('.tag')).toHaveCount(0);
      await mine.click();
      await expect(page).toHaveURL(new RegExp(`#/${FIGURE}$`));
    } else {
      expect(await mine.evaluate((el) => el.tagName)).toBe('DIV');
      await expect(mine.locator('.tag')).toHaveText('还没写');
      await expect(mine.locator('.card-go')).toHaveCount(0);
      await expect(mine.locator('a')).toHaveCount(0);
      await mine.click();
      await expect(page).toHaveURL(/#\/$/);
      // 照地址打开
      await go(page, `#/${FIGURE}`);
    }
    await expect(page.locator('.page-title')).toHaveText(figure.name);
    await expect(page.locator('.stops a.stop-item')).toHaveCount(figure.stops.length);
    await expect(stagePane(page)).toHaveAttribute('data-stage-level', 'route');
    await expect(stagePane(page)).toHaveAttribute('data-stage-section', WHOLE);
    // 他有行迹：栏上写着带时间轴（沙盘的替身上地址里不写 ?bar= 就不摆那一条里面的东西，这里只看栏）
    await expect(stagePane(page), '他的人物页：栏上写着 data-stage-bar').toHaveAttribute('data-stage-bar', '');
    // 目录里每一站都标着“还没写”，都点得进去
    await expect(page.locator('.stops a.stop-item .tag')).toHaveText(figure.stops.map(() => '还没写'));
  });
});

interface UsedFont {
  familyName: string;
  postScriptName: string;
  isCustomFont: boolean;
  glyphCount: number;
}

/**
 * 页面上显出来的每一段字（文字节点）各是哪些字体画的（浏览器的调试接口说的）。不算沙盘和定格图的替身、没显出来的、只有空白的。
 * 和 tests/e2e/fonts.spec.ts 是同一种问法。
 */
async function platformFonts(page: Page, client: CDPSession): Promise<{ where: string; text: string; fonts: UsedFont[] }[]> {
  const runs = await page.evaluate(() => {
    const found: { where: string; text: string }[] = [];
    const nodes: Text[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = (node.textContent ?? '').trim();
      const el = node.parentElement;
      if (text === '' || !el) continue;
      if (el.closest('.fake-stage, .fake-still, script, style, noscript')) continue;
      if (el.getClientRects().length === 0) continue;
      if (!el.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true })) continue;
      nodes.push(node as Text);
      found.push({ where: `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className.trim() !== '' ? `.${el.className.trim().split(/\s+/).join('.')}` : ''}`, text: text.length > 24 ? `${text.slice(0, 24)}…` : text });
    }
    (window as Window & { __fontRuns?: Text[] }).__fontRuns = nodes;
    return found;
  });
  await client.send('DOM.getDocument', { depth: 0 });
  const { result: list } = (await client.send('Runtime.evaluate', { expression: 'window.__fontRuns', returnByValue: false })) as { result: { objectId?: string } };
  if (!list.objectId) throw new Error('页面上没有记下那些字');
  const { result: properties } = (await client.send('Runtime.getProperties', { objectId: list.objectId, ownProperties: true })) as { result: { name: string; value?: { objectId?: string } }[] };
  const handles = new Map(properties.filter((property) => /^\d+$/.test(property.name)).map((property) => [Number(property.name), property.value?.objectId]));
  const out: { where: string; text: string; fonts: UsedFont[] }[] = [];
  for (const [i, run] of runs.entries()) {
    const objectId = handles.get(i);
    if (!objectId) continue;
    const { nodeId } = (await client.send('DOM.requestNode', { objectId })) as { nodeId: number };
    const { fonts } = (await client.send('CSS.getPlatformFontsForNode', { nodeId })) as { fonts: UsedFont[] };
    out.push({ ...run, fonts });
  }
  await client.send('Runtime.releaseObject', { objectId: list.objectId });
  return out;
}

/** 构建出来的网站里他的内容文件叫什么（照 dist/.vite/manifest.json；没有构建过、或者对着开发服务跑的时候是空的，那时照地址里的文件夹认）。 */
function hisBuiltFiles(): string[] {
  return hisBuiltPaths().map((path) => path.slice(path.lastIndexOf('/') + 1));
}

/** 同上，连着文件夹（assets/<名字>-<一串字符>.<后缀>）：从网站的根取得到。 */
function hisBuiltPaths(): string[] {
  try {
    const manifest = readJson<Record<string, { file: string; assets?: string[] }>>('dist/.vite/manifest.json');
    return Object.keys(manifest)
      .filter((key) => key.startsWith(`content/figures/${FIGURE}/`))
      .map((key) => manifest[key].file);
  } catch {
    return [];
  }
}

/** 这个地址取的是不是他时间轴用的那一份行迹（itinerary.bar.json 打包成的那一小块；开发服务上照地址里的文件名认）。 */
function isHisMadeFile(url: string): boolean {
  if (url.includes(`/figures/${FIGURE}/itinerary.bar.json`)) return true;
  try {
    const item = readJson<Record<string, { file: string }>>('dist/.vite/manifest.json')[`content/figures/${FIGURE}/itinerary.bar.json`];
    return item !== undefined && url.endsWith(`/${item.file.slice(item.file.lastIndexOf('/') + 1)}`);
  } catch {
    return false;
  }
}

/** 这个地址取的是不是他的内容文件：开发服务上照地址里他的文件夹认，构建出来的网站里照构建清单里他那几个文件的名字认。 */
function isHisContent(url: string): boolean {
  return url.includes(`/figures/${FIGURE}/`) || hisBuiltFiles().some((name) => url.endsWith(`/${name}`));
}
