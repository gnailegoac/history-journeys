// 小像，照沙盘一座一座查：content/ 里每一座样式写了小像的全程沙盘。在 Node 里跑，不要浏览器。
// 头一位人物的小像另有它自己的一个文件（./piece.test.ts：他的数、他的地名，题签怎么让开他）；这里查的是哪一座沙盘的小像都要有的几样：
//   形状是样式里写的（src/stage/three/internal.ts 的 PieceStyle.parts），照着造出来是一个网格、不超过三百个三角形，从脚到帽顶高 1，最宽的是底座；
//   第二种形状（彩绘地形模型那一种样式的：长外套、窄檐圆帽）是定下来的那个样子，颜色都是那一套里本来就有的；
//   多大是样式里的一个数（px，不写是 49.9）。多高照沙盘程序自己的量法量（脚下那一点和帽顶各投到画面上一次）；写了 px 的那一个数是怎么取的
//   （一像素高的小像最高的地方乘上去不超过 36 的最大的整数）、照沙盘程序的量法他真的多高，两样分开查、分开印。
// 后一半照行迹一座一座查：content/ 里每一位有行迹的人物的全程沙盘，再加一座编出来的（公历的短行迹，tests/content/fixtures/gregorian/，
// 地面借编出来的那一座沙盘的，题签是平着的纸条）：
//   他站在一个带着名字的地名点上、眼前这一节又没有它的题签的时候（和站在线上没有立名字的一处的时候），旁边立出那个名字——题签的摆法真的摆得出来，
//   不压着他，离他不远（平着的纸条的沙盘上，他近处实在没有位置、整个重摆的那几回，引线多长是多长，连数印出来）；别的题签不压着他；
//   时间轴停得住的每一处（站着的各段；路上的各段每八分之一一处），看的是停在那里时摆的那一节（头一天另外还有页面刚打开时摆的全程）：
//   有点的题签没有一条压着他占的那一块，没有点的名字（一座山脉、一片海的名字）没有一条压着他本人；头一天和他站在一站自己的地名点上的各段，
//   他脚下那个地名点自己的题签摆出来了，平着的纸条的沙盘上各站的题签这时候还都摆着、离自己那一点都不超过 70 像素；
//   因为他没有画出来的题签、引线超过 70 像素的有点的题签连数印出来，题签离他占的那一块最近多少印出来；
//   每一条题签的宽和高各多算 2 像素再查一遍（Node 里题签多大是照字体里的数算的，浏览器里量出来差一点）；
//   平着的纸条的沙盘上整个重摆了几回印出来（这里摆的每一回都是从头摆的。照页面上题签层的规矩、同一节里带着上一处摆出来的那一份接着摆，
//   试过：摆出来同从头摆的一条不差，所以不另查一遍）；
//   时间轴停在每一段的时候摆的那一节（写了 wide 的一段看全程）装得下他：他站过的每一处、走过的每一趟路上，脚都在沙盘的那一块里，
//   人不被栏的边切掉，头往上探进按钮那一行不超过 26 像素，可不站在哪一个按钮的后面（按钮各占哪一块写在 ./support/standardPanes.ts，
//   “站在后面”怎么算在 tests/support/itineraryViews.ts 的 behindControl）；按钮下面多一行话的时候，整个人在那一行话的下面；
//   按钮下面多一行话的那一种栏（留给题签的那一块矮一截）拿最挤的一种也照行迹走一遍：守两样，别的印出来；
//   停着的时候他多高印出来——样式里写了 px 的，停着的时候哪一处都不超过 36 像素，px 多 1 就有地方超过。
//   （头一位人物的这几条原来只在 ./piece.test.ts 里照他的沙盘查；那几条还在，这里是照每一座有行迹的沙盘查的同一件事。）
// 真的：样式（登记表里的那一份）、小像的模型（src/stage/three/piece.ts）、全程沙盘的场景和算出来的地面、镜头（src/stage/three/rig.ts 的 placeCamera）、
// 行迹（时间轴用的那一份）、页面那一边“这一段站在哪”（src/timebar/barWhere.ts）、立不立名字的规矩（src/stage/pieceWhere.ts 的 pieceName）、
// 题签的两种摆法（竖着的 placeStrips，平着的 placeSlips）和“让开小像”的那一个（placeAround.ts）。平着的纸条只摆在地面的四个角围成的那一块里面：
// 沙盘程序每一帧把这四个角交给它（rig.ts 的 groundCorners），这里摆的每一回也交。摆镜头、算点、摆题签用的画面是沙盘程序拿到的那么大
//（比栏少一条一像素的边线：tests/support/itineraryViews.ts 的 BarPane），题签用大的还是小的看栏自己的宽——同页面上一样。

import { Color, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import type { ItineraryBar } from '../../src/domain/itinerary';
import type { NamesMode, RouteScene, RouteSection } from '../../src/domain/scene';
import { placeStrips } from '../../src/stage/overlay';
import type { StripInput, StripPlacement, StripPlacer } from '../../src/stage/overlay';
import type { LabelKind, YieldingPlacer } from '../../src/stage/overlay/types';
import { LEADER_MAX_PX, NAME_LEADER_MAX_PX, PIECE_NAME, aroundPiece, leavesAt } from '../../src/stage/overlay/placeAround';
import { slipKit } from '../../src/stage/overlay/slips';
import { pieceName } from '../../src/stage/pieceWhere';
import { labelKind } from '../../src/stage/styles';
import type { PiecePart, PieceStyle } from '../../src/stage/three/internal';
import { PIECE_PX, buildPiece } from '../../src/stage/three/piece';
import { centreShift, equivalentDistance, placeCamera, project } from '../../src/stage/three/rig';
import type { PiecePlace, StageInsets } from '../../src/stage/types';
import { sectionAt } from '../../src/timebar/barState';
import { whereInStretch } from '../../src/timebar/barWhere';
import { stretchPlaces } from '../support/itineraryTool';
import { BAR_PANES, FIGURE_MARGIN_PX, behindControl, contentViews, footInside, tableViews, underNotice } from '../support/itineraryViews';
import type { BarPane, FigureOnPane, TableViews } from '../support/itineraryViews';
import { readBytes } from '../support/readBytes';
import { madeUpRouteOf } from './support/madeUpRoute';
import { style as madeUpStyle } from './support/madeUpStyle';
import { realRouteScene, realSceneKeys } from './support/realScenes';
import { CONTROL_MARGIN_PX, NOTICE_HEAD_PX, ROUTE_HOME_PANES, ROUTE_NOTICE_ROW_TOP, ROUTE_PANES, ROUTE_UPRIGHT_PANES, topRowBoxes } from './support/standardPanes';
import { isAreaName, labelSize, routeSectionStrips, stripSizeKind } from './support/stripSizes';
import { styleFor } from './support/styles';

/** content/ 里样式写了小像的全程沙盘（“人物/route”），和它的小像。 */
const TABLES: { key: string; piece: PieceStyle }[] = realSceneKeys('route').flatMap((key) => {
  const piece = styleFor(realRouteScene(key).scene.style).piece;
  return piece ? [{ key, piece }] : [];
});
const KEYS = TABLES.map((table) => table.key);
const pieceOf = (key: string): PieceStyle => (TABLES.find((table) => table.key === key) as { piece: PieceStyle }).piece;
const lightOf = (key: string): [number, number, number] => styleFor(realRouteScene(key).scene.style).light('day').dir;

/** 一段里最宽的一圈的半径、最低和最高的一圈的高。 */
const widest = (part: PiecePart): number => Math.max(...part[2].map((ring) => ring[0]));
const lowest = (part: PiecePart): number => Math.min(...part[2].map((ring) => ring[1]));
const highest = (part: PiecePart): number => Math.max(...part[2].map((ring) => ring[1]));
const partOf = (piece: PieceStyle, colour: PiecePart[0]): PiecePart => {
  const found = piece.parts.filter((part) => part[0] === colour);
  if (found.length !== 1) throw new Error(`小像的形状里“${colour}”这种颜色的段有 ${found.length} 个，该是正好一个`);
  return found[0];
};
/** 深浅照红绿蓝三个数加起来比。 */
const sum = (hex: string): number => [1, 3, 5].reduce((total, i) => total + parseInt(hex.slice(i, i + 2), 16), 0);

describe('每一座全程沙盘的小像：形状是样式里写的', () => {
  it('两位人物的全程沙盘，样式里都写了小像', () => {
    expect(KEYS).toEqual(['goethe/route', 'su-shi/route']);
  });

  it.each(KEYS)('%s：一个网格、一批画完，不超过 300 个三角形；从脚到帽顶高 1，最宽的地方是底座（半径 0.2），头和帽子都没有超出去', (key) => {
    const piece = buildPiece(pieceOf(key), lightOf(key));
    const index = piece.mesh.geometry.getIndex();
    const triangles = (index?.count ?? 0) / 3;
    expect(triangles).toBeGreaterThan(100);
    expect(triangles).toBeLessThanOrEqual(300);
    expect(Array.isArray(piece.mesh.material)).toBe(false);
    const position = piece.mesh.geometry.getAttribute('position');
    let top = -Infinity;
    let bottom = Infinity;
    let wide = 0;
    for (let i = 0; i < position.count; i++) {
      top = Math.max(top, position.getY(i));
      bottom = Math.min(bottom, position.getY(i));
      wide = Math.max(wide, Math.hypot(position.getX(i), position.getZ(i)));
    }
    expect(top).toBeCloseTo(1, 6);
    expect(bottom).toBeCloseTo(0, 6);
    expect(wide).toBeCloseTo(0.2, 6);
    piece.dispose();
    console.log(`${key} 的小像：${triangles} 个三角形`);
  });

  it.each(KEYS)('%s：各段照从下到上的先后——底座的边、底座的面、身上的衣服、头、帽子，每一种颜色正好一段；每一段里一圈比一圈高（或者一样高），头一段从地上起，最后一段在顶上收拢', (key) => {
    const { parts } = pieceOf(key);
    expect(parts.map((part) => part[0])).toEqual(['rim', 'base', 'robe', 'head', 'cap']);
    for (const [colour, sides, rings] of parts) {
      expect(sides, colour).toBeGreaterThanOrEqual(8);
      expect(rings.length, colour).toBeGreaterThanOrEqual(2);
      rings.forEach(([radius, height], i) => {
        expect(radius, `${colour} 第 ${i} 圈`).toBeGreaterThanOrEqual(0);
        if (i > 0) expect(height, `${colour} 第 ${i} 圈`).toBeGreaterThanOrEqual(rings[i - 1][1]);
      });
    }
    expect(lowest(parts[0])).toBe(0);
    // 底座：边是直的一圈，最宽；面从边上收到衣服的下摆
    expect(parts[0][2].map((ring) => ring[0])).toEqual([0.2, 0.2]);
    expect(parts[1][2][0]).toEqual([0.2, highest(parts[0])]);
    // 帽子在顶上收拢成一点
    const last = parts[parts.length - 1][2];
    expect(last[last.length - 1]).toEqual([0, 1]);
  });

  it('两位人物的小像形状不一样：一个是长袍、高帽，一个是长外套、窄檐圆帽', () => {
    expect(JSON.stringify(pieceOf('goethe/route').parts)).not.toBe(JSON.stringify(pieceOf('su-shi/route').parts));
    // 高帽比头窄；圆帽的檐比头宽
    const first = pieceOf('su-shi/route');
    expect(widest(partOf(first, 'cap'))).toBeLessThan(widest(partOf(first, 'head')));
    const second = pieceOf('goethe/route');
    expect(widest(partOf(second, 'cap'))).toBeGreaterThan(widest(partOf(second, 'head')));
  });
});

describe('每一座全程沙盘的小像：在画面上多高', () => {
  interface Pane {
    name: string;
    size: { width: number; height: number };
    insets: StageInsets;
  }
  const plain = ({ name, size, insets }: Pane): Pane => ({ name, size, insets });
  /** 带着时间轴的十一种栏，和每一种在按钮下面多一行话、再给他的头留出 36 像素时的样子：一共二十二种。 */
  const PANES: Pane[] = [...ROUTE_PANES.map(plain), ...ROUTE_HOME_PANES.slice(0, 2).map(plain), ...ROUTE_UPRIGHT_PANES.map(plain)];
  const FORMS: Pane[] = [
    ...PANES,
    ...PANES.map((pane) => {
      const row = ROUTE_NOTICE_ROW_TOP[pane.name] ?? ROUTE_NOTICE_ROW_TOP[ROUTE_PANES[pane.size.width > pane.size.height ? 0 : 2].name];
      return { name: `${pane.name}，上面多一行话`, size: pane.size, insets: { ...pane.insets, top: row + NOTICE_HEAD_PX } };
    }),
  ];
  /** 折算过的远近是 1 米时，沙盘里的 1 米合多少像素（piece.ts 里的那个数）。 */
  const FOCAL_PX = 2428;

  /**
   * 一座沙盘的每一节：平着看 px 像素高的小像，站在这一节看得见的各个地名点上（脚在留出来的那一块里），在二十二种栏上最矮、最高多少像素。
   * 量法是沙盘程序自己的（src/stage/three/view.ts 的 pieceOnScreen）：脚下那一点和帽顶各投到画面上一次，两点差多少就是多高。
   * 帽顶比脚离镜头近，所以它不是“1 像素高的小像有多高，再乘上 px”：px 是 40 的时候比那样乘出来的多三分之一个像素上下。
   * 镜头是 placeCamera 摆的，模型放大多少照折算过的远近（piece.ts 的 size）。px 给 1，量的就是“一像素高的小像”。
   */
  function heights(key: string, px: number): { heading: string; pitch: number; low: number; high: number; where: string }[] {
    const { scene, coords, samplers } = realRouteScene(key);
    const style = styleFor(scene.style);
    const sea = scene.water.levels.values.normal ?? -Infinity;
    const lift = style.route?.roads.liftM ?? 0;
    return scene.sections.map((section) => {
      let low = Infinity;
      let high = 0;
      let where = '';
      for (const pane of FORMS) {
        const view = placeCamera(section, scene, samplers, coords, style, pane.size, pane.insets);
        const camera = new PerspectiveCamera(view.pose.fov, pane.size.width / pane.size.height, Math.max(60, view.distanceM * 0.1), view.distanceM * 3 + 30000);
        camera.position.set(...view.pose.position);
        camera.lookAt(...view.pose.target);
        const [shiftX, shiftY] = centreShift(pane.insets);
        if (shiftX || shiftY) camera.setViewOffset(pane.size.width, pane.size.height, -shiftX, -shiftY, pane.size.width, pane.size.height);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld(true);
        const tall = (px * Math.max(1, equivalentDistance(view.distanceM, view.pose.fov, pane.size.height))) / FOCAL_PX;
        for (const place of scene.places) {
          const at = coords.toLocal(place.at);
          const foot: [number, number, number] = [at[0], coords.y(Math.max(samplers.height(at[0], at[1]), sea)) + lift, at[1]];
          const p = project(foot, camera, pane.size);
          if (p.x < pane.insets.left || p.x > pane.size.width - pane.insets.right || p.y < pane.insets.top || p.y > pane.size.height - pane.insets.bottom) continue;
          const h = p.y - project([foot[0], foot[1] + tall, foot[2]], camera, pane.size).y;
          low = Math.min(low, h);
          if (h > high) {
            high = h;
            where = `${pane.name} ${place.name}`;
          }
        }
      }
      return { heading: section.heading, pitch: section.camera.pitch, low, high, where };
    });
  }

  it('按钮下面那一行话底下给小像的头留的是 36 像素', () => {
    expect(NOTICE_HEAD_PX).toBe(36);
    expect(PIECE_PX).toBe(49.9);
    expect(FORMS).toHaveLength(22);
  });

  it.each(KEYS)('%s：每一节里他多高印出来（各种栏、看得见的各个地名点里最矮到最高）；每一节都在“px 乘倾角的正弦”上下——近处高一些、远处矮一些，差不出一成二', { timeout: 60_000 }, (key) => {
    const px = pieceOf(key).px ?? PIECE_PX;
    const lines: string[] = [];
    for (const { heading, pitch, low, high } of heights(key, px)) {
      expect(Number.isFinite(low), heading).toBe(true);
      const want = Math.sin((pitch * Math.PI) / 180);
      expect(low / px, heading).toBeGreaterThan(want * 0.88);
      expect(high / px, heading).toBeLessThan(want * 1.12);
      lines.push(`${heading}（${pitch} 度）${low.toFixed(1)}–${high.toFixed(1)}`);
    }
    console.log(`${key} 的小像（px ${px}）在各节的画面上多高（像素，沙盘程序的量法）：${lines.join('，')}`);
  });

  it.each(KEYS)(
    '%s：样式里写了 px 的——这个数是这样取的：一像素高的小像在各节、各种栏上最高的地方有多高，乘上去不超过 36 的最大的整数（多 1 就超过），定它的是看得最斜的那一节；照沙盘程序的量法（脚和帽顶各投一次）他真的比这样乘出来的高一点，差不到半个像素——真的最高多少、在哪一处印出来；没有写的是头一位人物的 49.9，他最高的地方三十六像素上下',
    { timeout: 60_000 },
    (key) => {
      const piece = pieceOf(key);
      // 一像素高的小像（定 px 的那一个数用的是它）
      const rows = heights(key, 1);
      const worst = rows.reduce((a, b) => (b.high > a.high ? b : a));
      // 照样式里的 px 造出来的小像，沙盘程序量出来的
      const real = heights(key, piece.px ?? PIECE_PX);
      const tallest = real.reduce((a, b) => (b.high > a.high ? b : a));
      if (piece.px === undefined) {
        // 头一位人物的：不写，照 49.9。他最高的地方是三十六像素上下（他的小像在那一行话底下放不放得下，./piece.test.ts 照他真的站的每一处查着）
        expect(key).toBe('su-shi/route');
        expect(worst.high * PIECE_PX).toBeGreaterThan(35);
        expect(worst.high * PIECE_PX).toBeLessThan(37);
        expect(tallest.high).toBeGreaterThan(35);
        expect(tallest.high).toBeLessThan(37);
        console.log(`${key}：px 没有写（49.9），沙盘程序量出来最高的地方是${tallest.heading}那一节的 ${tallest.where}，${tallest.high.toFixed(1)} 像素（一像素高的小像乘出来是 ${(worst.high * PIECE_PX).toFixed(1)}）`);
        return;
      }
      expect(Number.isInteger(piece.px)).toBe(true);
      expect(worst.high * piece.px, `${worst.heading} ${worst.where}`).toBeLessThanOrEqual(NOTICE_HEAD_PX);
      expect(worst.high * (piece.px + 1), `${worst.heading} ${worst.where}`).toBeGreaterThan(NOTICE_HEAD_PX);
      // 定它的是看得最斜的那一节
      expect(worst.pitch).toBe(Math.max(...rows.map((row) => row.pitch)));
      // 沙盘程序量出来的：最高的也在那一节，比乘出来的高一点，差不到半个像素
      expect(tallest.heading).toBe(worst.heading);
      expect(tallest.high).toBeGreaterThan(worst.high * piece.px);
      expect(tallest.high - worst.high * piece.px).toBeLessThan(0.5);
      const more = heights(key, piece.px + 1).reduce((a, b) => (b.high > a.high ? b : a));
      expect(more.high).toBeGreaterThan(tallest.high + 0.5);
      console.log(
        `${key}：px ${piece.px}。取这个数用的算法（一像素高的小像乘上去）：最高的地方是${worst.heading}那一节的 ${worst.where}，${(worst.high * piece.px).toFixed(1)} 像素；px ${piece.px + 1} 的话是 ${(worst.high * (piece.px + 1)).toFixed(1)}。` +
          `沙盘程序量出来的：最高是${tallest.heading}那一节的 ${tallest.where}，${tallest.high.toFixed(2)} 像素；px ${piece.px + 1} 的话是 ${more.high.toFixed(2)}`,
      );
    },
  );

  it.each(KEYS)('%s：造出来的小像照样式里的 px 定大小（不写的照 49.9）——折算过的远近是 D 的时候，模型放大 px × D ÷ 2428 倍；D 不到 1 的照 1 算', (key) => {
    const style = pieceOf(key);
    const piece = buildPiece(style, lightOf(key));
    const px = style.px ?? PIECE_PX;
    for (const D of [1, 2428, 52_000]) {
      piece.size(D);
      expect(piece.mesh.scale.toArray()).toEqual([(px * D) / FOCAL_PX, (px * D) / FOCAL_PX, (px * D) / FOCAL_PX]);
    }
    piece.size(0.2);
    expect(piece.mesh.scale.y).toBe(px / FOCAL_PX);
    // 两位人物的不一样大：一个照 49.9，一个照样式里写的 40
    expect(px).toBe(key === 'su-shi/route' ? 49.9 : 40);
    piece.dispose();
  });

  it('goethe/route：px 是 40；全程（倾角 48 度）三十像素上下，看得最斜的罗马那一节（56 度）最高，看得最平的魏玛（下）（36 度）最矮、不到二十六像素', () => {
    const piece = pieceOf('goethe/route');
    expect(piece.px).toBe(40);
    // 沙盘程序的量法，照 40 像素的小像量
    const rows = heights('goethe/route', 40);
    const of = (heading: string) => rows.find((row) => row.heading === heading) as (typeof rows)[number];
    expect(of('全程').low).toBeGreaterThan(28);
    expect(of('全程').high).toBeLessThan(31);
    expect(of('罗马').high).toBe(Math.max(...rows.map((row) => row.high)));
    expect(of('魏玛（下）').low).toBe(Math.min(...rows.map((row) => row.low)));
    expect(of('魏玛（下）').high).toBeLessThan(26);
    expect(of('魏玛（下）').low).toBeGreaterThan(21);
  });
});

// ---------------------------------------------------------------- 照行迹一座一座查

/** 一座有行迹的全程沙盘：它的行迹（时间轴用的那一份）、场景、各节的镜头、小像平着看多高、题签是哪一种。 */
interface Walked {
  name: string;
  bar: ItineraryBar;
  scene: RouteScene;
  views: TableViews;
  px: number;
  /** 样式里写没写 px（没有写的照 49.9）。 */
  written: boolean;
  labels: LabelKind;
}

const madeFiles = import.meta.glob<ItineraryBar>('/content/figures/*/itinerary.bar.json', { import: 'default', eager: true });
/** 编出来的短行迹（公历，十一段，一站分两截）：场景是它自己的，地面借编出来的那一座沙盘的（同一个范围、同一张高程网格），样式是编出来的那一种。 */
const FIXTURE = 'tests/content/fixtures/gregorian/figures/walker';
const fixtureJson = <T>(file: string): T => JSON.parse(new TextDecoder().decode(readBytes(`${FIXTURE}/${file}`))) as T;
const fixtureScene = fixtureJson<RouteScene>('scenes/route.json');

const WALKED: Walked[] = [
  ...Object.keys(madeFiles)
    .sort()
    .map((path): Walked => {
      const id = /^\/content\/figures\/([^/]+)\//.exec(path)?.[1] ?? '';
      const { scene } = realRouteScene(`${id}/route`);
      const views = contentViews(id);
      if (!views) throw new Error(`${id} 有行迹，却没有全程沙盘`);
      const px = styleFor(scene.style).piece?.px;
      return { name: `${id}/route`, bar: madeFiles[path], scene, views, px: px ?? PIECE_PX, written: px !== undefined, labels: labelKind(scene.style) };
    }),
  { name: '编出来的短行迹', bar: fixtureJson<ItineraryBar>('itinerary.bar.json'), scene: fixtureScene, views: tableViews(madeUpRouteOf(fixtureScene), madeUpStyle), px: madeUpStyle.piece?.px ?? PIECE_PX, written: madeUpStyle.piece?.px !== undefined, labels: 'slip' },
];
const WALKED_NAMES = WALKED.map((table) => table.name);
const walked = (name: string): Walked => WALKED.find((table) => table.name === name) as Walked;

/** 小像在画面上占的那一块：脚下那一点左右各多少像素，往下多少像素（view.ts 里的两个数）。 */
const HALF = 10;
const UNDER = 8;
type Rect = { x0: number; y0: number; x1: number; y1: number };
const overlap = (a: Rect, b: Rect): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const rectOf = (p: StripPlacement, s: { w: number; h: number }): Rect => ({ x0: p.x - s.w / 2, y0: p.y - s.h / 2, x1: p.x + s.w / 2, y1: p.y + s.h / 2 });
const NAMES: NamesMode[] = ['ancient', 'modern'];

/** 这一段从第几天起。 */
const startOf = (bar: ItineraryBar, i: number): number => (i === 0 ? 0 : bar.stretches[i - 1].until);
/** 站着的一段他站在哪（页面那一边交给沙盘的那一句）；路上的、沙盘上没有他的是 null。 */
const standingAt = (bar: ItineraryBar, i: number): PiecePlace | null => {
  const stretch = bar.stretches[i];
  return stretch.ways ? null : whereInStretch(stretch, startOf(bar, i), startOf(bar, i));
};
/** 时间轴停在第 i 段的时候沙盘栏摆的那一节（落在哪一站讲的年月里就是那一站的那一节；写了 wide 的一段、不在哪一站里的一段是全程）。 */
const restSection = (table: Walked, i: number): RouteSection => {
  const { bar, scene } = table;
  const heading = sectionAt(bar, scene.sections, (startOf(bar, i) + bar.stretches[i].until) / 2);
  const section = scene.sections.find((item) => item.heading === heading);
  if (!section) throw new Error(`没有这一节：${heading}`);
  return section;
};
/** 方向键在一段路上停得到几处：每八分之一一处，连两头是九处（src/timebar/barState.ts）。 */
const ROAD_RESTS = 8;
/**
 * 时间轴在第 i 段里停得住的各处：站着的一段是他站的那一处；路上的一段是方向键停得到的九处（照日子取，同页面那一边摆他用的是一个函数）；
 * 沙盘上没有他的一段一处也没有。at 是印出来的时候说的“路上的哪一处”。
 */
const restPlaces = (bar: ItineraryBar, i: number): { where: PiecePlace; at: string }[] => {
  const stretch = bar.stretches[i];
  const from = startOf(bar, i);
  const days = stretch.ways ? Array.from({ length: ROAD_RESTS + 1 }, (_, k) => from + ((stretch.until - from) * k) / ROAD_RESTS) : [from];
  return days.flatMap((day, k) => {
    const where = whereInStretch(stretch, from, day);
    return where ? [{ where, at: stretch.ways ? `，路上八分之 ${k}` : '' }] : [];
  });
};

describe('每一座有行迹的全程沙盘：他站的地方眼前没有题签的时候，旁边立出那一处的名字', () => {
  it('查的是 content/ 里有行迹的每一位人物的全程沙盘，和编出来的短行迹', () => {
    expect(WALKED_NAMES).toContain('su-shi/route');
    expect(WALKED_NAMES).toContain('编出来的短行迹');
    // content/ 里的每一份时间轴用的行迹都在里面
    expect(WALKED_NAMES.length).toBe(Object.keys(madeFiles).length + 1);
  });

  it('编出来的短行迹：寅镇那一段带着名字；停在那一段的时候摆的是子城那一节，那一节没有寅镇的纸条——立；拖着的时候摆的是全程，全程有它的纸条——不立；站在这一截年月那一站的地名点上的各段不带名字，哪一节都不立', () => {
    const { bar, scene } = walked('编出来的短行迹');
    const named = bar.stretches.flatMap((stretch, i) => (stretch.name !== undefined ? [i] : []));
    expect(named.map((i) => [bar.stretches[i].id, bar.stretches[i].place, bar.stretches[i].name])).toEqual([['s06', 'p-yin', '寅镇']]);
    const where = standingAt(bar, named[0]) as PiecePlace;
    expect(where).toEqual({ on: 'place', place: 'p-yin', name: '寅镇' });
    const rest = sectionAt(bar, scene.sections, (startOf(bar, named[0]) + bar.stretches[named[0]].until) / 2);
    expect(rest).toBe('子城那几年');
    expect(pieceName(scene, rest, where, false)).toBe('寅镇');
    expect(pieceName(scene, rest, where, true)).toBe('寅镇');
    expect(pieceName(scene, scene.sections[0].heading, where, false)).toBe('');
    // 站在一站的地名点上的各段：页面交过去的没有名字，哪一节都不立
    const stays = bar.stretches.flatMap((stretch, i) => (stretch.look === 'stop' ? [standingAt(bar, i) as PiecePlace] : []));
    expect(stays.length).toBeGreaterThan(3);
    for (const stay of stays) {
      expect('name' in stay).toBe(false);
      for (const section of scene.sections) expect(pieceName(scene, section.heading, stay, false)).toBe('');
    }
  });

  it('su-shi/route：行迹里没有一段带着地名点的名字——他站在哪一个地名点上、看哪一节都不立（同原来一样）；立名字的只有线上没有立名字的那几处', () => {
    const { bar, scene } = walked('su-shi/route');
    expect(bar.stretches.some((stretch) => stretch.name !== undefined)).toBe(false);
    let places = 0;
    let spots = 0;
    bar.stretches.forEach((_, i) => {
      const where = standingAt(bar, i);
      if (!where) return;
      for (const section of scene.sections) {
        for (const modern of [false, true]) {
          const name = pieceName(scene, section.heading, where, modern);
          if (where.on === 'place') {
            places++;
            expect(name).toBe('');
          } else if (where.on === 'spot') {
            spots++;
            expect(name).toBe((modern && where.modern) || where.name);
          }
        }
      }
    });
    expect(places).toBeGreaterThan(300);
    expect(spots).toBeGreaterThan(100);
  });

  it.each(WALKED_NAMES)(
    '%s：他站着的每一段（时间轴停在那里时摆的那一节，和拖着的时候摆的全程），带时间轴的每一种栏，古名今名——要立名字的每一回，名字都摆出来了，不压着他，引线从他占的那一块的边上量不超过 40 像素（平着的纸条的沙盘上，他近处实在没有位置、整个重摆的那几回除外：那一回名字排在最前头先挑，摆出来多长是多长，连数印出来）；别的题签没有一条压着他、压着他旁边的名字，没有点的名字也一样；因为他摆不下的别的题签——竖着的纸条的沙盘上一条也没有，平着的纸条的沙盘上只有两种、连数印出来：没有点的名字在自己那一圈里没处让的，有点的题签只在整个重摆的那几回（几回、最长的引线印出来）',
    { timeout: 240_000 },
    (name) => {
      const { bar, scene, views, px, labels } = walked(name);
      /** 这座沙盘的题签的摆法：平着的纸条的那一层把“让开小像”的那一个套在自己的摆法外面（slips.ts 的 slipKit），竖着的直接用它。 */
      const placer = (): ((input: StripInput) => StripPlacement[]) => {
        const around = aroundPiece();
        return labels === 'slip' ? slipKit({ dataset: {} } as unknown as HTMLElement).place(around) : around;
      };
      /** 这座沙盘的题签自己的摆法（不经过“让开小像”的那一个）：每一条都躲着交来的那几块从头挑——整个重摆的那一回就是这样摆的。 */
      const plain: (input: StripInput) => StripPlacement[] = labels === 'slip' ? slipKit({ dataset: {} } as unknown as HTMLElement).place(placeStrips) : placeStrips;
      let cases = 0;
      let longest = { px: 0, where: '' };
      const texts = new Set<string>();
      const lost: string[] = [];
      /** 平着的纸条的沙盘上整个重摆的那几回里：名字的引线超过 40 像素的，和有点的题签摆不下的。 */
      const farAfterAll: string[] = [];
      const lostAfterAll: string[] = [];
      /** 没有点的名字因为他（或者他旁边的名字）没有画出来的各回。 */
      const areaGone: string[] = [];
      bar.stretches.forEach((stretch, i) => {
        const where = standingAt(bar, i);
        if (!where) return;
        const rest = sectionAt(bar, scene.sections, (startOf(bar, i) + stretch.until) / 2);
        for (const heading of [...new Set([rest, scene.sections[0].heading])]) {
          const section = scene.sections.find((item) => item.heading === heading);
          if (!section) throw new Error(`没有这一节：${heading}`);
          for (const names of NAMES) {
            const text = pieceName(scene, heading, where, names === 'modern');
            if (text === '') continue;
            for (const pane of BAR_PANES as readonly BarPane[]) {
              const f = views.figure(section, pane, where, px);
              // 这一节的画面里看不见他的不算（拖着的时候摆的是全程：全程里他总看得见，下面那一组另查着）
              if (!f || !footInside(f, pane)) continue;
              cases++;
              texts.add(text);
              const box: Rect = { x0: f.x - HALF, y0: f.y - f.h, x1: f.x + HALF, y1: f.y + UNDER };
              // 题签用大的还是小的看栏自己的宽（paneWidth）；摆法拿到的画面是沙盘程序拿到的那么大（pane.size）
              const strips = routeSectionStrips(scene, heading, pane.paneWidth, names, labels);
              const size = labelSize(labels, text, stripSizeKind(pane.paneWidth));
              const input: StripInput = {
                strips: [...strips, { id: PIECE_NAME, ...size, rank: strips.length }],
                anchors: [...views.anchors(section, pane), { id: PIECE_NAME, x: f.x, y: f.y, visible: true }],
                size: pane.size,
                insets: pane.insets,
                avoid: [box],
                // 平着的纸条只摆在地面的四个角围成的那一块里面：沙盘程序每一帧把这四个角交给它，这里也交
                ground: labels === 'slip' ? views.ground(section, pane) : undefined,
              };
              const without = placer()({ ...input, strips, anchors: input.anchors.slice(0, -1), avoid: undefined });
              const all = placer()(input);
              const mine = all[strips.length];
              const state = `${pane.name} ${heading} ${names} ${stretch.id} ${stretch.label}（${text}）`;
              /**
               * 这一回是不是整个重摆摆出来的（只有平着的纸条的沙盘上才认）：名字排在最前头、每一条都躲着他从头挑，摆出来的每一条的位置同这一回的一样。
               * 用到了才算，一回只算一次。
               */
              let replaced: boolean | undefined;
              const afterAll = (): boolean => {
                if (replaced === undefined) {
                  const direct = labels === 'slip' ? plain({ ...input, strips: [...strips, { id: PIECE_NAME, ...size, rank: -1 }] }) : [];
                  replaced = labels === 'slip' && direct.every((p, k) => p.hidden === all[k].hidden && (p.hidden || (p.x === all[k].x && p.y === all[k].y)));
                }
                return replaced;
              };
              expect(mine.hidden, `${state}：他旁边的名字没有摆出来`).toBe(false);
              expect(overlap(rectOf(mine, size), box), `${state}：名字压着他`).toBe(false);
              const from = mine.leader ? leavesAt(mine.leader as readonly [number, number, number, number], box) : 0;
              const leader = mine.leader ? Math.hypot(mine.leader[2] - mine.leader[0], mine.leader[3] - mine.leader[1]) * (1 - from) : Infinity;
              // 程序的规矩：不超过 40 像素；他近处实在没有位置的那一回整个重摆，摆出来多长是多长
              if (leader > NAME_LEADER_MAX_PX && afterAll()) farAfterAll.push(`${state} ${leader.toFixed(1)} 像素`);
              else expect(leader, `${state}：名字的引线`).toBeLessThanOrEqual(NAME_LEADER_MAX_PX);
              if (leader > longest.px) longest = { px: leader, where: state };
              all.slice(0, strips.length).forEach((p, k) => {
                const isArea = (strips[k] as { area?: boolean }).area === true;
                if (p.hidden) {
                  // 没有他的时候摆得出来、有了他摆不下的：记下来。没有点的名字在自己那一圈里没处让，就是不画；有点的题签只有整个重摆也摆不下才不画
                  if (without[k].hidden) return;
                  if (isArea) areaGone.push(`${state}：${p.id}`);
                  else if (afterAll()) lostAfterAll.push(`${state}：${p.id}`);
                  else lost.push(`${state}：${p.id}`);
                  return;
                }
                expect(overlap(rectOf(p, strips[k]), box), `${state}：“${p.id}”压着他`).toBe(false);
                expect(overlap(rectOf(p, strips[k]), rectOf(mine, size)), `${state}：“${p.id}”压着他旁边的名字`).toBe(false);
              });
            }
          }
        }
      });
      console.log(`${name}：要在他旁边立名字的 ${cases} 回（哪一段 × 哪一节 × 哪一种栏 × 古今名字），立出来的名字 ${texts.size} 个；引线最长 ${longest.px.toFixed(0)} 像素（${longest.where}）；因为他摆不下的别的题签 ${lost.length} 条${lost.length ? `：${[...new Set(lost)].slice(0, 12).join('；')}` : ''}`);
      console.log(
        `${name}：整个重摆的那几回里，名字的引线超过 ${NAME_LEADER_MAX_PX} 像素的 ${farAfterAll.length} 回${farAfterAll.length ? `（${farAfterAll.join('；')}）` : ''}，有点的题签摆不下的 ${lostAfterAll.length} 回${lostAfterAll.length ? `（${lostAfterAll.join('；')}）` : ''}；` +
          `没有点的名字因为他或者他旁边的名字没有画出来的 ${areaGone.length} 回${areaGone.length ? `（照名字数：${[...new Set(areaGone.map((item) => item.slice(item.lastIndexOf('：') + 1)))].map((id) => `${id} ${areaGone.filter((item) => item.endsWith(`：${id}`)).length}`).join('，')}）` : ''}`,
      );
      expect(cases).toBeGreaterThan(0);
      expect(lost).toEqual([]);
      // 竖着的纸条的沙盘上没有这两条路：没有一回算在里面
      if (labels !== 'slip') expect([farAfterAll, lostAfterAll, areaGone]).toEqual([[], [], []]);
    },
  );
});

describe('每一座有行迹的全程沙盘：他停着的时候，题签压不压着他', () => {
  /** Node 里题签多大是照字体里的数算的，浏览器里量出来差一点：每一条的宽和高各多算这么多像素再查一遍。 */
  const LABEL_MARGIN_PX = 2;

  it.each(WALKED_NAMES)(
    '%s：时间轴停得住的每一处（站着的各段；路上的各段每八分之一一处），看的是时间轴停在那里时摆的那一节（头一天另外还有页面刚打开时摆的全程），带时间轴的十一种栏，古名今名——有点的题签（带引线的，和紧贴着自己那一点、没有引线的）没有一条压着他占的那一块；没有点的名字没有一条压着他本人；头一天、和他站在一站自己的地名点上的各段（读者一打开、一进这一站就看见的），他脚下那个地名点自己的题签摆出来了，平着的纸条的沙盘上各站的题签还都摆着、离自己那一点都不超过 70 像素；因为他没有画出来的题签（没有点的名字在自己那一圈里没处让的，有点的题签整个重摆也摆不下的）连数印出来，平着的纸条的沙盘上整个重摆了几回也印出来，引线超过 70 像素的有点的题签（没有他的时候不这么长的）也连数印出来，题签离他占的那一块最近多少印出来；每一条题签的宽和高各多算 2 像素再查一遍，也都过',
    { timeout: 900_000 },
    (name) => {
      const table = walked(name);
      const { bar, scene, views, px, labels } = table;
      /** 整个重摆了几回（平着的纸条的沙盘上才数；下面每查一遍从 0 数起）。 */
      let wholes = 0;
      const placer = (): StripPlacer => {
        const around = aroundPiece();
        if (labels !== 'slip') return around;
        // 平着的纸条：把那一层交给“让开小像”的那一个的摆法包一层来数。这里摆的每一回手都没有在动，那一个在这种时候躲着他
        //（带着 avoid）、又不照“手还在动”的规矩叫摆法的，只有整个重摆的那一回。竖着的纸条的沙盘不能这样数：
        // 包了一层，那一个就认不出手里是竖着的纸条的摆法了
        const counting: YieldingPlacer = Object.assign(
          (input: StripInput, prev?: StripPlacement[], opts?: { moving?: boolean }, place?: StripPlacer) =>
            around(
              input,
              prev,
              opts,
              place &&
                ((i, p, o) => {
                  if (i.avoid?.length && !o?.moving) wholes++;
                  return place(i, p, o);
                }),
            ),
          { yields: true as const },
        );
        return slipKit({ dataset: {} } as unknown as HTMLElement).place(counting);
      };
      /** 压着他的各处：哪一节｜哪一段（路上的哪一处）：哪一条 → 哪几种栏。 */
      const note = (into: Map<string, Set<string>>, key: string, pane: string): void => {
        if (!into.has(key)) into.set(key, new Set());
        into.get(key)?.add(pane);
      };
      /** 两块隔多远（挨着、叠着是 0）。 */
      const apart = (a: Rect, b: Rect): number => Math.hypot(Math.max(b.x0 - a.x1, 0, a.x0 - b.x1), Math.max(b.y0 - a.y1, 0, a.y0 - b.y1));
      /** 一条摆好的题签的引线多长（没有引线是 0）。 */
      const reachOf = (p: StripPlacement): number => (p.leader ? Math.hypot(p.leader[2] - p.leader[0], p.leader[3] - p.leader[1]) : 0);
      /** 各站的题签：指着一站自己的地名点的各条（没有点的名字不算）。 */
      const stopSlips = new Set(scene.strips.filter((strip) => !isAreaName(scene, strip.id) && (scene.places.find((place) => place.id === strip.of)?.stops?.length ?? 0) > 0).map((strip) => strip.id));
      /** 栏的名字只留大小（“768 × 669”）。 */
      const list = (found: Map<string, Set<string>>): string => [...found].map(([key, panes]) => `${key}（${panes.size} 种栏：${[...panes].map((pane) => pane.split('，')[0]).join('、')}）`).join('\n  ');
      const stretchesOf = (found: Map<string, Set<string>>): number => new Set([...found.keys()].map((key) => key.split('｜')[1].split(' ')[0])).size;
      const byLabel = (found: Map<string, Set<string>>): string => {
        const per = new Map<string, number>();
        for (const key of found.keys()) {
          const id = key.slice(key.lastIndexOf('：') + 1);
          per.set(id, (per.get(id) ?? 0) + 1);
        }
        return [...per].map(([id, n]) => `${id} ${n} 处`).join('，');
      };
      for (const grow of [0, LABEL_MARGIN_PX]) {
        wholes = 0;
        /** 整个重摆过的各处（哪一节｜哪一段，路上的哪一处）。 */
        const replaced = new Set<string>();
        /** 有点的题签压着他占的那一块（沙盘程序叫题签让开的那一块：左右各 10 像素，从帽顶到脚下再多 8 像素）。 */
        const pointed = new Map<string, Set<string>>();
        /** 没有点的名字压着他本人（从脚到帽顶，左右各是他的高的两成——底座那么宽）。 */
        const area = new Map<string, Set<string>>();
        /** 头一天、他站在一站自己的地名点上的时候，他脚下那个地名点自己的题签没有摆出来。 */
        const ownGone = new Map<string, Set<string>>();
        /** 没有他的时候摆得出来、他停在这里的时候没有画的：没有点的名字，有点的题签。 */
        const areaGone = new Map<string, Set<string>>();
        const pointedGone = new Map<string, Set<string>>();
        /** 有点的题签引线超过 70 像素的（没有他的时候不这么长的）。 */
        const farAway = new Map<string, Set<string>>();
        /** 头一天、他站在一站自己的地名点上的时候：哪一站的题签没有摆出来，或者离自己那一点超过 70 像素。 */
        const stopFar = new Map<string, Set<string>>();
        let longest = { px: 0, where: '' };
        let looked = 0;
        let rests = 0;
        let nearest = { px: Infinity, where: '' };
        bar.stretches.forEach((stretch, i) => {
          // 读者一打开就看见的头一天；一进这一站就看见的：他站在这一截年月那一站的地名点上
          const met = (i === 0 || stretch.look === 'stop') && !stretch.ways;
          // 停在这一段时摆的那一节；头一天另外还有全程——页面刚打开、时间轴还没有动过的时候摆的是全程，他已经站在那里
          const sections = i === 0 ? [...new Set([restSection(table, i), scene.sections[0]])] : [restSection(table, i)];
          restPlaces(bar, i).forEach(({ where, at }) => {
            rests++;
            // 他脚下那个地名点自己的题签（场景里指着它的各条）
            const own = met && where.on === 'place' ? scene.strips.filter((strip) => strip.of === where.place).map((strip) => strip.id) : [];
            for (const section of sections) {
              const heading = section.heading;
              for (const names of NAMES) {
                const text = pieceName(scene, heading, where, names === 'modern');
                for (const pane of BAR_PANES as readonly BarPane[]) {
                  const f = views.figure(section, pane, where, px);
                  // 这一节的画面里他不在沙盘的那一块里的不算（下面那一组查着：停着的时候他总在里面）
                  if (!f || !footInside(f, pane)) continue;
                  looked++;
                  const box: Rect = { x0: f.x - HALF, y0: f.y - f.h, x1: f.x + HALF, y1: f.y + UNDER };
                  const body: Rect = { x0: f.x - f.h * 0.2, y0: f.y - f.h, x1: f.x + f.h * 0.2, y1: f.y };
                  const wider = <T extends { w: number; h: number }>(strip: T): T => ({ ...strip, w: strip.w + grow, h: strip.h + grow });
                  const strips = routeSectionStrips(scene, heading, pane.paneWidth, names, labels).map(wider);
                  const mine = text === '' ? [] : [wider({ id: PIECE_NAME, ...labelSize(labels, text, stripSizeKind(pane.paneWidth)), rank: strips.length })];
                  const input: StripInput = {
                    strips: [...strips, ...mine],
                    anchors: text === '' ? views.anchors(section, pane) : [...views.anchors(section, pane), { id: PIECE_NAME, x: f.x, y: f.y, visible: true }],
                    size: pane.size,
                    insets: pane.insets,
                    avoid: [box],
                    // 平着的纸条只摆在地面的四个角围成的那一块里面：沙盘程序每一帧把这四个角交给它，这里也交
                    ground: labels === 'slip' ? views.ground(section, pane) : undefined,
                  };
                  const before = wholes;
                  const placed = placer()(input).slice(0, strips.length);
                  if (wholes > before) replaced.add(`${heading}｜${stretch.id}${at}`);
                  // 有没画出来的、有引线超过 70 像素的：没有他的时候摆一遍，看是不是因为他
                  const without = placed.some((p) => p.hidden || reachOf(p) > LEADER_MAX_PX) ? placer()({ ...input, strips, anchors: views.anchors(section, pane), avoid: undefined }) : undefined;
                  placed.forEach((p, k) => {
                    const key = `${heading}｜${stretch.id} ${stretch.label}${at}：${p.id}`;
                    const isArea = (strips[k] as { area?: boolean }).area === true;
                    if (p.hidden) {
                      if (own.includes(p.id)) note(ownGone, key, pane.name);
                      if (without && !without[k].hidden) {
                        note(isArea ? areaGone : pointedGone, key, pane.name);
                        if (met && stopSlips.has(p.id)) note(stopFar, key, pane.name);
                      }
                      return;
                    }
                    if (!isArea && without && reachOf(p) > LEADER_MAX_PX && reachOf(without[k]) <= LEADER_MAX_PX) {
                      note(farAway, key, pane.name);
                      if (met && stopSlips.has(p.id)) note(stopFar, key, pane.name);
                      if (reachOf(p) > longest.px) longest = { px: reachOf(p), where: `${pane.name.split('，')[0]} ${key}` };
                    }
                    const rect = rectOf(p, strips[k]);
                    const gap = apart(rect, box);
                    if (gap < nearest.px) nearest = { px: gap, where: `${pane.name.split('，')[0]} ${key}` };
                    if (isArea) {
                      if (overlap(rect, body)) note(area, key, pane.name);
                    } else if (overlap(rect, box)) note(pointed, key, pane.name);
                  });
                }
              }
            }
          });
        });
        const sized = grow === 0 ? '' : `（每条题签宽、高各多算 ${grow} 像素）`;
        console.log(
          `${name}${sized}：${bar.stretches.length} 段、时间轴停得住的 ${rests} 处，照停在那里时摆的那一节、十一种栏、古今名字一共摆了 ${looked} 回。` +
            `有点的题签压着他占的那一块的：${pointed.size === 0 ? '没有' : `${stretchesOf(pointed)} 段、${pointed.size} 处（哪一节｜哪一段，路上的哪一处：哪一条）\n  ${list(pointed)}`}；` +
            `没有点的名字压着他本人的：${area.size === 0 ? '没有' : `${stretchesOf(area)} 段、${area.size} 处\n  ${list(area)}`}；` +
            `题签离他占的那一块最近 ${Number.isFinite(nearest.px) ? nearest.px.toFixed(2) : '—'} 像素（${nearest.where}）`,
        );
        console.log(
          `${name}${sized}：因为他没有画出来的——没有点的名字（自己那一圈里没处让）${areaGone.size === 0 ? '没有' : `${stretchesOf(areaGone)} 段、${areaGone.size} 处（${byLabel(areaGone)}）`}；` +
            `有点的题签（整个重摆也摆不下）${pointedGone.size === 0 ? '没有' : `${stretchesOf(pointedGone)} 段、${pointedGone.size} 处（${byLabel(pointedGone)}）\n  ${list(pointedGone)}`}；` +
            (labels === 'slip'
              ? `整个重摆的 ${wholes} 回（${new Set([...replaced].map((key) => key.split('｜')[1].split('，')[0])).size} 段、${replaced.size} 处）`
              : '整个重摆了几回这里不数（竖着的纸条的沙盘：数的办法在平着的纸条的沙盘上才用得上）'),
        );
        console.log(
          `${name}${sized}：有点的题签引线超过 ${LEADER_MAX_PX} 像素的（没有他的时候不这么长的）${farAway.size === 0 ? '没有' : `${stretchesOf(farAway)} 段、${farAway.size} 处（${byLabel(farAway)}），最长 ${longest.px.toFixed(0)} 像素（${longest.where}）`}；` +
            `头一天、他站在一站自己的地名点上的时候，各站的题签没有摆出来或者离自己那一点超过 ${LEADER_MAX_PX} 像素的：${stopFar.size === 0 ? '没有' : `${stretchesOf(stopFar)} 段、${stopFar.size} 处\n  ${list(stopFar)}`}`,
        );
        expect(looked).toBeGreaterThan(rests);
        expect([...pointed.keys()], `有点的题签压着停着的他${sized}`).toEqual([]);
        expect([...area.keys()], `没有点的名字压着他本人${sized}`).toEqual([]);
        expect([...ownGone.keys()], `头一天、他站在一站自己的地名点上的时候，他脚下那个地名点自己的题签没有摆出来${sized}`).toEqual([]);
        // 平着的纸条的沙盘（整个重摆是找出来的）守着这一条；竖着的纸条的沙盘上只印出来
        if (labels === 'slip') expect([...stopFar.keys()], `头一天、他站在一站自己的地名点上的时候，有一站的题签没有摆出来或者离自己那一点超过 ${LEADER_MAX_PX} 像素${sized}`).toEqual([]);
      }
    },
  );

  // 按钮下面多一行话的那一种栏：读者在只放图片的时候点了“试试立体的沙盘”，那一行话（“设备慢的话，可以换回图片。”）留着，它下面再给小像的头留 36 像素——
  // 留给题签的那一块矮了一截。上面那一项走的十一种栏里没有这一种；这里拿最挤的一种（竖着拿的平板，768 × 669）照行迹走一遍。
  // 守着的只有页面上看到守得住的两样；别的只印出来，定不定规矩看印出来的再说。只走平着的纸条、content/ 里真的沙盘（现在是歌德的）。
  const NOTICE_TABLES = WALKED.filter((table) => table.labels === 'slip' && table.name !== '编出来的短行迹').map((table) => table.name);
  it.each(NOTICE_TABLES)(
    '%s：按钮下面多一行话的那一种栏（768 × 669，带时间轴，那一行话下面再给小像留 36 像素）也照行迹走一遍，时间轴停得住的每一处、古名今名——守着的两样：有点的题签没有一条压着他占的那一块；他脚下那个地名点自己的题签（这一节里有的）摆出来了，要在他旁边立的名字也摆出来了。只印出来、不守的：头一天和他站在一站自己的地名点上的各段，哪一站的题签没有画、哪一条引线超过 70 像素、哪几对引线相交、哪一条没有点的名字没有画',
    { timeout: 300_000 },
    (name) => {
      const table = walked(name);
      const { bar, scene, views, px, labels } = table;
      const base = (BAR_PANES as readonly BarPane[]).find((pane) => pane.name.startsWith('768 × 669'));
      if (!base) throw new Error('带时间轴的十一种栏里没有 768 × 669 的那一种');
      const { pane, row } = underNotice(base);
      // 留给沙盘的那一块：从那一行话下面 36 像素到时间轴上面
      expect(pane.insets.top).toBe(row + NOTICE_HEAD_PX);
      const placer = (): ((input: StripInput) => StripPlacement[]) => slipKit({ dataset: {} } as unknown as HTMLElement).place(aroundPiece());
      const reachOf = (p: StripPlacement): number => (p.leader ? Math.hypot(p.leader[2] - p.leader[0], p.leader[3] - p.leader[1]) : 0);
      /** 两条引线相交（各在对方的两边；只碰着一头的不算）。 */
      const cross = (a: [number, number, number, number], b: [number, number, number, number]): boolean => {
        const side = (px0: number, py0: number, px1: number, py1: number, x: number, y: number): number => (px1 - px0) * (y - py0) - (py1 - py0) * (x - px0);
        const [d1, d2, d3, d4] = [side(b[0], b[1], b[2], b[3], a[0], a[1]), side(b[0], b[1], b[2], b[3], a[2], a[3]), side(a[0], a[1], a[2], a[3], b[0], b[1]), side(a[0], a[1], a[2], a[3], b[2], b[3])];
        return ((d1 > 0.01 && d2 < -0.01) || (d1 < -0.01 && d2 > 0.01)) && ((d3 > 0.01 && d4 < -0.01) || (d3 < -0.01 && d4 > 0.01));
      };
      const stopSlips = new Set(scene.strips.filter((strip) => !isAreaName(scene, strip.id) && (scene.places.find((place) => place.id === strip.of)?.stops?.length ?? 0) > 0).map((strip) => strip.id));
      const textOf = (id: string): string => scene.strips.find((strip) => strip.id === id)?.text ?? id;
      /** 守着的：有点的题签压着他占的那一块；他脚下那个地名点自己的题签没有摆出来；要立的名字没有摆出来。 */
      const pointed: string[] = [];
      const ownGone: string[] = [];
      const nameGone: string[] = [];
      /** 印出来的：读者一打开、一进这一站就看见的各处（头一天，他站在一站自己的地名点上的各段），一处一行。 */
      const met: string[] = [];
      let metStates = 0;
      let metClean = 0;
      /** 印出来的：时间轴停得住的所有地方里各有几回。 */
      const all = { stops: 0, far: 0, cross: 0, area: 0, longest: { px: 0, where: '' } };
      let rests = 0;
      let looked = 0;
      let outside = 0;
      bar.stretches.forEach((stretch, i) => {
        const first = (i === 0 || stretch.look === 'stop') && !stretch.ways;
        const sections = i === 0 ? [...new Set([restSection(table, i), scene.sections[0]])] : [restSection(table, i)];
        restPlaces(bar, i).forEach(({ where, at }) => {
          rests++;
          for (const section of sections) {
            const heading = section.heading;
            for (const names of NAMES) {
              const f = views.figure(section, pane, where, px);
              // 这一种栏上他的脚不在留出来的那一块里的不算（数印出来）
              if (!f || !footInside(f, pane)) {
                outside++;
                continue;
              }
              looked++;
              const text = pieceName(scene, heading, where, names === 'modern');
              const box: Rect = { x0: f.x - HALF, y0: f.y - f.h, x1: f.x + HALF, y1: f.y + UNDER };
              const strips = routeSectionStrips(scene, heading, pane.paneWidth, names, labels);
              const mine = text === '' ? [] : [{ id: PIECE_NAME, ...labelSize(labels, text, stripSizeKind(pane.paneWidth)), rank: strips.length }];
              const input: StripInput = {
                strips: [...strips, ...mine],
                anchors: text === '' ? views.anchors(section, pane) : [...views.anchors(section, pane), { id: PIECE_NAME, x: f.x, y: f.y, visible: true }],
                size: pane.size,
                insets: pane.insets,
                avoid: [box],
                ground: views.ground(section, pane),
              };
              const everything = placer()(input);
              const placed = everything.slice(0, strips.length);
              const key = `${heading}｜${stretch.id} ${stretch.label}${at}｜${names === 'modern' ? '今名' : '古名'}`;
              const isArea = (k: number): boolean => (strips[k] as { area?: boolean }).area === true;
              placed.forEach((p, k) => {
                if (!p.hidden && !isArea(k) && overlap(rectOf(p, strips[k]), box)) pointed.push(`${key}：${p.id}`);
              });
              if (where.on === 'place') for (const p of placed) if (p.hidden && scene.strips.some((strip) => strip.id === p.id && strip.of === where.place)) ownGone.push(`${key}：${p.id}`);
              if (text !== '' && everything[strips.length].hidden) nameGone.push(`${key}：${text}`);
              // 只印出来的四样
              const stops = placed.filter((p) => p.hidden && stopSlips.has(p.id)).map((p) => textOf(p.id));
              const far = placed.filter((p, k) => !p.hidden && !isArea(k) && reachOf(p) > LEADER_MAX_PX).map((p) => `${textOf(p.id)} ${reachOf(p).toFixed(0)}`);
              const leaders = placed.filter((p) => !p.hidden && p.leader);
              const crossed: string[] = [];
              for (let a = 0; a < leaders.length; a++) for (let b = a + 1; b < leaders.length; b++) if (cross(leaders[a].leader as [number, number, number, number], leaders[b].leader as [number, number, number, number])) crossed.push(`${textOf(leaders[a].id)}×${textOf(leaders[b].id)}`);
              const area = placed.filter((p, k) => p.hidden && isArea(k)).map((p) => textOf(p.id));
              all.stops += stops.length > 0 ? 1 : 0;
              all.far += far.length > 0 ? 1 : 0;
              all.cross += crossed.length > 0 ? 1 : 0;
              all.area += area.length > 0 ? 1 : 0;
              for (const p of placed) if (!p.hidden && reachOf(p) > all.longest.px) all.longest = { px: reachOf(p), where: `${key}：${textOf(p.id)}` };
              if (!first) continue;
              metStates++;
              if (stops.length + far.length + crossed.length + area.length === 0) metClean++;
              else met.push(`${key}：${[stops.length ? `站的题签没画 ${stops.join('、')}` : '', far.length ? `引线超过 ${LEADER_MAX_PX} 像素 ${far.join('、')}` : '', crossed.length ? `引线相交 ${crossed.join('、')}` : '', area.length ? `没有点的名字没画 ${area.join('、')}` : ''].filter(Boolean).join('；')}`);
            }
          }
        });
      });
      console.log(
        [
          `${name}，${pane.name}（那一行话的下边在 ${row} 像素，沙盘上面留 ${pane.insets.top}；留给沙盘的那一块 ${pane.size.height - pane.insets.top - pane.insets.bottom} 像素高）：${bar.stretches.length} 段、时间轴停得住的 ${rests} 处，照停在那里时摆的那一节、古今名字摆了 ${looked} 回（他的脚不在这一种栏留出来的那一块里、没有摆的 ${outside} 回）。`,
          `守着的：有点的题签压着他占的那一块 ${pointed.length} 回；他脚下那个地名点自己的题签没有摆出来 ${ownGone.length} 回；要立的名字没有摆出来 ${nameGone.length} 回。`,
          `只印出来的（所有摆过的 ${looked} 回里）：有一站的题签没有画的 ${all.stops} 回；有引线超过 ${LEADER_MAX_PX} 像素的 ${all.far} 回；有引线相交的 ${all.cross} 回；有没有点的名字没有画的 ${all.area} 回；最长的引线 ${all.longest.px.toFixed(0)} 像素（${all.longest.where}）。`,
          `头一天和他站在一站自己的地名点上的各段（${metStates} 回，四样都没有的 ${metClean} 回），有哪一样的一回一行（哪一节｜哪一段｜古名今名）：`,
          ...(met.length ? met.map((line) => `  ${line}`) : ['  没有']),
        ].join('\n'),
      );
      expect(looked).toBeGreaterThan(rests);
      expect(pointed, '有点的题签压着停着的他').toEqual([]);
      expect(ownGone, '他脚下那个地名点自己的题签没有摆出来').toEqual([]);
      expect(nameGone, '要在他旁边立的名字没有摆出来').toEqual([]);
    },
  );
});

describe('每一座有行迹的全程沙盘：时间轴要看的那一节装得下他', () => {
  it.each(WALKED_NAMES)(
    '%s：时间轴停在每一段的时候（看的是这一段那一站的那一节；写了 wide 的一段看全程），他站过的每一处、路上沿着走的六十五处，在带时间轴的十一种栏上脚都在沙盘的那一块里，整个人不出栏的边，也不站在栏上边那一排按钮哪一样的后面（他画出来的那一块同按钮占的方块四边各多算 2 像素也不碰着）；头往上探出那一块的，都是探进按钮那一行里没有按钮的地方，最多 26 像素（各种栏上的数、他离按钮最近多少印出来）',
    { timeout: 240_000 },
    (name) => {
      const table = walked(name);
      const { bar, views, px } = table;
      const lines: string[] = [];
      let seen = 0;
      for (const pane of BAR_PANES as readonly BarPane[]) {
        let worst = { px: 0, where: '' };
        /** 他画出来的那一块（不多算）离按钮占的方块（不多算）最近多少。 */
        let near = { px: Infinity, where: '' };
        bar.stretches.forEach((stretch, i) => {
          const section = restSection(table, i);
          for (const where of stretchPlaces(bar, i)) {
            const f = views.figure(section, pane, where, px);
            const at = `${pane.name} ${section.heading} ${stretch.id} ${stretch.label}`;
            expect(f, `${at}：沙盘上没有这个地方`).not.toBeNull();
            if (!f) continue;
            seen++;
            // 脚在沙盘的那一块里：不出左右，不落到时间轴底下，也不在按钮那一排上面
            if (!footInside(f, pane)) expect.fail(`${at}：脚落在 (${f.x.toFixed(0)}, ${f.y.toFixed(0)})，出了沙盘的那一块`);
            // 整个人不出沙盘栏的边
            if (f.x - HALF < 0 || f.x + HALF > pane.size.width || f.y - f.h < 0) expect.fail(`${at}：他被栏的边切掉了`);
            // 不站在按钮后面
            const button = behindControl(f, pane);
            if (button) expect.fail(`${at}：他站在按钮那一排的 ${button.name} 后面——他画出来的那一块 (${(f.x - f.half).toFixed(0)}, ${(f.y - f.h).toFixed(0)})–(${(f.x + f.half).toFixed(0)}, ${f.y.toFixed(0)})`);
            for (const box of pane.controls) {
              const gap = Math.hypot(Math.max(box.x0 - (f.x + f.half), f.x - f.half - box.x1, 0), Math.max(box.y0 - f.y, f.y - f.h - box.y1, 0));
              if (gap < near.px) near = { px: gap, where: `${section.heading} ${stretch.id} ${stretch.label}，${box.name}` };
            }
            const above = pane.insets.top - (f.y - f.h);
            if (above > worst.px) worst = { px: above, where: `${section.heading} ${stretch.id} ${stretch.label}` };
          }
        });
        lines.push(`${pane.name}：${worst.px > 0 ? `最多 ${worst.px.toFixed(1)} 像素（${worst.where}）` : '不探出去'}；离按钮最近 ${near.px.toFixed(1)} 像素（${near.where}）`);
        expect(worst.px, pane.name).toBeLessThanOrEqual(26);
        // 两边各多算的 2 像素加起来：最近的也在这以外
        expect(near.px, pane.name).toBeGreaterThanOrEqual(FIGURE_MARGIN_PX + CONTROL_MARGIN_PX);
      }
      // 每一段他在沙盘上的每一处都查到了（沙盘上没有他的一段没有地方可查）
      const places = bar.stretches.reduce((sum, _, i) => sum + stretchPlaces(bar, i).length, 0);
      expect(seen).toBe(places * BAR_PANES.length);
      expect(places).toBeGreaterThan(bar.stretches.filter((stretch) => stretch.look !== 'off').length);
      console.log(`${name}：${bar.stretches.length} 段、他站过走过的 ${places} 处，十一种栏上都在时间轴要看的那一节里；写了 wide 的 ${bar.stretches.filter((stretch) => stretch.wide).length} 段。头往上探出沙盘那一块多少（探进按钮的那一行里）：\n  ${lines.join('\n  ')}`);
    },
  );

  it.each(WALKED_NAMES)(
    '%s：写了 wide 的每一段，它那一站的那一节真的装不下他（十一种栏里至少一种上有一处脚出了沙盘的那一块，或者他画出来的那一块碰着栏上边那一排按钮里的一样）；没有写的每一段，那一节在十一种栏上都装得下——时间轴用的那一份里的 wide 同现在的镜头对得上；只因为按钮才写的是哪几段，印出来',
    { timeout: 240_000 },
    (name) => {
      const { bar, views, px } = walked(name);
      /** 只因为按钮才装不下的各段（脚在哪一种栏上都没有出那一块）。 */
      const byButton: string[] = [];
      bar.stretches.forEach((stretch, i) => {
        if (stretch.group === undefined) {
          expect(stretch.wide, stretch.id).toBeUndefined();
          return;
        }
        const places = stretchPlaces(bar, i);
        const held = places.every((where) => views.holds(stretch.group as string, where));
        // 没有写 stop-years 的沙盘（头一位人物的）工具不算这一样，哪一段都不写；那样的沙盘上每一段它那一站的那一节都装得下（上面那一条查着）
        expect(stretch.wide === true, `${stretch.id} ${stretch.label}`).toBe(!held);
        // holds 的回答就是这两样：十一种栏、他站过的每一处，一样一样问出来的
        const section = views.sectionOf(stretch.group);
        const seen = places.flatMap((where) => (BAR_PANES as readonly BarPane[]).map((pane) => ({ pane, f: views.figure(section, pane, where, px) })));
        const feet = seen.every(({ pane, f }) => f !== null && footInside(f, pane));
        const clear = seen.every(({ pane, f }) => f === null || behindControl(f, pane) === undefined);
        expect(held, `${stretch.id} ${stretch.label}`).toBe(feet && clear);
        if (feet && !clear) byButton.push(stretch.id);
      });
      const wide = bar.stretches.filter((stretch) => stretch.wide);
      console.log(`${name}：写了 wide 的 ${wide.length} 段；其中只因为他会站到按钮后面才写的 ${byButton.length} 段${byButton.length ? `（${byButton.join(' ')}）` : ''}`);
      for (const id of byButton) expect(wide.map((stretch) => stretch.id)).toContain(id);
    },
  );

  it.each(WALKED_NAMES)(
    '%s：读者点了“试试立体的沙盘”、按钮下面那一行话留着的时候（那一行话下面多留 36 像素）：时间轴停在每一段时摆的那一节里，和拖着的时候摆的全程里，他站过走过的每一处只要脚在沙盘的那一块里，整个人就在那一行话的下面（各种栏上帽顶离那一行话最近多少印出来）',
    { timeout: 240_000 },
    (name) => {
      const table = walked(name);
      const { bar, scene, views, px } = table;
      const lines: string[] = [];
      for (const base of BAR_PANES as readonly BarPane[]) {
        const { pane, row } = underNotice(base);
        expect(row, base.name).toBeGreaterThan(base.insets.top);
        let least = { px: Infinity, where: '' };
        let seen = 0;
        bar.stretches.forEach((stretch, i) => {
          const rest = restSection(table, i);
          for (const section of rest === scene.sections[0] ? [rest] : [rest, scene.sections[0]]) {
            for (const where of stretchPlaces(bar, i)) {
              const f = views.figure(section, pane, where, px);
              if (!f || !footInside(f, pane)) continue;
              seen++;
              // 帽顶到那一行话的下边还有多远
              const clear = f.y - f.h - row;
              if (clear < least.px) least = { px: clear, where: `${section.heading} ${stretch.id} ${stretch.label}（他高 ${f.h.toFixed(1)} 像素）` };
              if (clear < 0) expect.fail(`${pane.name} ${section.heading} ${stretch.id} ${stretch.label}：帽顶在那一行话下边以上 ${(-clear).toFixed(1)} 像素`);
            }
          }
        });
        expect(seen, pane.name).toBeGreaterThan(0);
        lines.push(`${pane.name}：帽顶离那一行话的下边最近 ${least.px.toFixed(1)} 像素（${least.where}）`);
      }
      console.log(`${name}：那一行话下面给小像留出 ${NOTICE_HEAD_PX} 像素以后：\n  ${lines.join('\n  ')}`);
    },
  );

  it.each(WALKED_NAMES)(
    '%s：时间轴停在每一段的时候摆的那一节里，他站过走过的每一处在画面上多高（沙盘程序的量法：脚和帽顶各投一次；带时间轴的十一种栏，和按钮下面多一行话时的十一种）——最矮、最高在哪一处印出来；样式里写了 px 的沙盘，停着的时候哪一处都不超过 36 像素，px 多 1 就有地方超过',
    { timeout: 240_000 },
    (name) => {
      const table = walked(name);
      const { bar, views, px, written } = table;
      const forms: BarPane[] = [...(BAR_PANES as readonly BarPane[]), ...(BAR_PANES as readonly BarPane[]).map((pane) => underNotice(pane).pane)];
      /** 照 size 像素的小像量：停着的时候最矮、最高。 */
      const range = (size: number) => {
        let low = { px: Infinity, where: '' };
        let high = { px: 0, where: '' };
        bar.stretches.forEach((stretch, i) => {
          const section = restSection(table, i);
          for (const where of stretchPlaces(bar, i)) {
            for (const pane of forms) {
              const f = views.figure(section, pane, where, size);
              if (!f || !footInside(f, pane)) continue;
              if (f.h < low.px) low = { px: f.h, where: `${pane.name} ${section.heading} ${stretch.id} ${stretch.label}` };
              if (f.h > high.px) high = { px: f.h, where: `${pane.name} ${section.heading} ${stretch.id} ${stretch.label}` };
            }
          }
        });
        return { low, high };
      };
      const { low, high } = range(px);
      expect(high.px).toBeGreaterThan(0);
      console.log(`${name}：停着的时候（px ${px}${written ? '' : '，样式里没有写'}）他最矮 ${low.px.toFixed(2)} 像素（${low.where}），最高 ${high.px.toFixed(2)} 像素（${high.where}）`);
      if (!written) return;
      expect(high.px, high.where).toBeLessThanOrEqual(NOTICE_HEAD_PX);
      const more = range(px + 1).high;
      expect(more.px, more.where).toBeGreaterThan(NOTICE_HEAD_PX);
      console.log(`${name}：px ${px + 1} 的话停着的时候最高 ${more.px.toFixed(2)} 像素（${more.where}）`);
    },
  );
});

describe('带时间轴的十一种栏：“装得下”是一种栏一种栏问出来的', () => {
  it.each(KEYS)('%s：每一站的那一节、沙盘上的每一个地名点——holds 的回答，同十一种栏一种一种问出来的（脚在不在留出来的那一块里，他画出来的那一块碰不碰着按钮那一排里的一样）一样；只有一种栏装不下的地方，各是哪一种栏印出来；脚在里面、只因为按钮装不下的有几处也印出来', (key) => {
    const { scene } = realRouteScene(key);
    const views = contentViews(key.split('/')[0]);
    if (!views) throw new Error(`${key} 没有全程沙盘的镜头`);
    const px = pieceOf(key).px ?? PIECE_PX;
    expect(BAR_PANES).toHaveLength(11);
    let asked = 0;
    let held = 0;
    /** 脚在十一种栏上都在那一块里、只因为按钮装不下的地方有几处。 */
    let button = 0;
    /** 只有它一种栏装不下的地方有几处。 */
    const alone = new Map<string, number>();
    for (const section of scene.sections) {
      if (section.stop === undefined) continue;
      for (const place of scene.places) {
        const where: PiecePlace = { on: 'place', place: place.id };
        const feet = BAR_PANES.map((pane) => {
          const f = views.figure(section, pane, where, px);
          return f !== null && footInside(f, pane);
        });
        const inside = BAR_PANES.map((pane, k) => {
          const f = views.figure(section, pane, where, px);
          return feet[k] && f !== null && behindControl(f, pane) === undefined;
        });
        expect(views.holds(section.stop, where), `${section.heading} ${place.name}`).toBe(inside.every(Boolean));
        asked++;
        if (inside.every(Boolean)) held++;
        else if (feet.every(Boolean)) button++;
        const out = inside.flatMap((ok, k) => (ok ? [] : [k]));
        if (out.length === 1) alone.set(BAR_PANES[out[0]].name, (alone.get(BAR_PANES[out[0]].name) ?? 0) + 1);
      }
    }
    expect(asked).toBeGreaterThan(100);
    expect(held).toBeGreaterThan(0);
    expect(held).toBeLessThan(asked);
    console.log(`${key}：问了 ${asked} 处（哪一站的那一节 × 哪一个地名点），十一种栏都装得下的 ${held} 处；脚都在里面、只因为按钮装不下的 ${button} 处；只有一种栏装不下的：${alone.size === 0 ? '没有' : [...alone].map(([pane, n]) => `${pane.split('，')[0]} ${n} 处`).join('，')}`);
  });

  it('栏上边那一排按钮各占哪一块（standardPanes.ts 的 topRowBoxes，页面上量出来的）：左右排的版面两样——“古名／今名”的开关和它旁边的按钮，离画面的左边、上边 16 像素；沙盘在上的版面离 8 像素，右边多一样“收起沙盘”，贴着右边 8 像素；每一样 46 像素高，下边正是页面让沙盘上面留出来的那一条的下边；带时间轴的十一种栏各带着自己的那几块', () => {
    expect(CONTROL_MARGIN_PX).toBe(2);
    expect(FIGURE_MARGIN_PX).toBe(2);
    const standard = [...ROUTE_PANES, ...ROUTE_HOME_PANES.slice(0, 2), ...ROUTE_UPRIGHT_PANES];
    expect(standard.map((pane) => pane.name)).toEqual(BAR_PANES.map((pane) => pane.name));
    standard.forEach((pane, k) => {
      const boxes = topRowBoxes(pane);
      expect(BAR_PANES[k].controls, pane.name).toEqual(boxes);
      const sideBySide = pane.window.width >= 960 && pane.window.width > pane.window.height;
      const edge = sideBySide ? 16 : 8;
      expect(boxes.map((box) => box.name), pane.name).toEqual(sideBySide ? ['names', 'reset'] : ['names', 'reset', 'fold']);
      for (const box of boxes) {
        expect([box.y0, box.y1], `${pane.name} ${box.name}`).toEqual([edge, edge + 46]);
        // 那一排的下边就是上面留的空的下边（62、54 像素）：沙盘的那一块从按钮的下边起
        expect(box.y1, `${pane.name} ${box.name}`).toBe(pane.insets.top);
        expect(box.x1, `${pane.name} ${box.name}`).toBeGreaterThan(box.x0);
      }
      const [names, reset, fold] = boxes;
      expect(names.x0, pane.name).toBe(edge);
      expect(names.x1 - names.x0, pane.name).toBeCloseTo(139.91, 6);
      // 旁边的按钮隔 8 像素，照最宽的字（“回到这一段”）算：104 像素
      expect(reset.x0 - names.x1, pane.name).toBeCloseTo(8, 6);
      expect(reset.x1 - reset.x0, pane.name).toBeCloseTo(104, 6);
      if (sideBySide) expect(fold, pane.name).toBeUndefined();
      else {
        // “收起沙盘”贴着画面的右边（沙盘在上的版面上画面同栏一样宽）
        expect(fold.x1, pane.name).toBe(pane.size.width - edge);
        expect(fold.x1 - fold.x0, pane.name).toBeCloseTo(88.41, 6);
        expect(fold.x0, pane.name).toBeGreaterThan(reset.x1);
      }
    });
    // 按钮下面多一行话的那一种栏：按钮还是那几块
    for (const pane of BAR_PANES as readonly BarPane[]) expect(underNotice(pane).pane.controls, pane.name).toEqual(pane.controls);
  });

  it('他是不是站在按钮后面（behindControl）：他画出来的那一块——从脚到帽顶、左右到底座的边——四边各多算 2 像素，按钮占的方块四边也各多算 2 像素，碰着就算；正好隔 4 像素的不算；栏上没有按钮的哪里都不算；碰着的是哪一样交回来', () => {
    // 编的一种栏：一个按钮从 (100, 10) 到 (200, 50)，另一个从 (300, 10) 到 (360, 50)
    const pane: Pick<BarPane, 'controls'> = { controls: [{ name: 'names', x0: 100, y0: 10, x1: 200, y1: 50 }, { name: 'fold', x0: 300, y0: 10, x1: 360, y1: 50 }] };
    /** 脚在 (x, y)、高 30、底座从正中到边 8 像素的小像。 */
    const at = (x: number, y: number): FigureOnPane => ({ x, y, h: 30, half: 8 });
    // 整个在按钮里面、压着一个角：算
    expect(behindControl(at(150, 45), pane)?.name).toBe('names');
    expect(behindControl(at(204, 70), pane)?.name).toBe('names');
    expect(behindControl(at(330, 60), pane)?.name).toBe('fold');
    // 在按钮下面：帽顶离按钮的下边 4 像素整的不算，不到 4 像素的算
    expect(behindControl(at(150, 84), pane)).toBeUndefined();
    expect(behindControl(at(150, 83.9), pane)?.name).toBe('names');
    // 在按钮右边、左边：底座的边离按钮 4 像素整的不算，不到的算
    expect(behindControl(at(212, 40), pane)).toBeUndefined();
    expect(behindControl(at(211.9, 40), pane)?.name).toBe('names');
    expect(behindControl(at(88, 40), pane)).toBeUndefined();
    expect(behindControl(at(88.1, 40), pane)?.name).toBe('names');
    // 两个按钮之间的空里（250 上下）不算；沙盘中间不算
    expect(behindControl(at(250, 40), pane)).toBeUndefined();
    expect(behindControl(at(150, 300), pane)).toBeUndefined();
    // 高一些、宽一些的小像：照他自己的高和宽算
    expect(behindControl({ x: 150, y: 88, h: 36, half: 10 }, pane)?.name).toBe('names');
    expect(behindControl({ x: 214, y: 40, h: 36, half: 10.1 }, pane)?.name).toBe('names');
    expect(behindControl({ x: 214, y: 40, h: 36, half: 10 }, pane)).toBeUndefined();
    // 没有按钮的栏
    expect(behindControl(at(150, 45), { controls: [] })).toBeUndefined();
  });
});

describe('goethe/route 的小像：长外套、窄檐圆帽，颜色是彩绘地形模型那一套里本来就有的', () => {
  const piece = pieceOf('goethe/route');
  const { parts, px: _px, ...colours } = piece;

  it('形状一个数一个数对着：各段用哪一种颜色、一圈分几段、每一圈的半径和高，都是定下来的那一份（改形状，这里跟着改）；照它造出来的网格是 288 个三角形，每一段的每一个顶点涂的都是这一段自己的颜色——背光的一面暗一些（留七成到十成亮），红绿蓝三个数的比不变', () => {
    const head = [0, 1, 2, 3, 4].map((i) => [0.076 * Math.sin((i * Math.PI) / 4), 0.755 - 0.076 * Math.cos((i * Math.PI) / 4)]);
    expect(parts).toEqual([
      ['rim', 12, [[0.2, 0], [0.2, 0.06]]],
      ['base', 12, [[0.2, 0.06], [0.17, 0.06]]],
      ['robe', 12, [[0.17, 0.06], [0.15, 0.34], [0.12, 0.56], [0.135, 0.62], [0.045, 0.69]]],
      ['head', 8, head],
      ['cap', 10, [[0.14, 0.845], [0.085, 0.86], [0.08, 0.96], [0.055, 1], [0, 1]]],
    ]);
    const built = buildPiece(piece, lightOf('goethe/route'));
    expect((built.mesh.geometry.getIndex()?.count ?? 0) / 3).toBe(288);
    const colour = built.mesh.geometry.getAttribute('color');
    let at = 0;
    for (const [name, sides, rings] of parts) {
      const own = new Color(piece[name]);
      // 这一段的顶点：每两圈之间一圈分几段、每一段上下各一个
      const count = (rings.length - 1) * sides * 2;
      const strongest = Math.max(own.r, own.g, own.b);
      for (let v = at; v < at + count; v++) {
        const lit = Math.max(colour.getX(v), colour.getY(v), colour.getZ(v)) / strongest;
        expect(lit, `${name} 第 ${v - at} 个顶点`).toBeGreaterThan(0.7 - 1e-5);
        expect(lit, `${name} 第 ${v - at} 个顶点`).toBeLessThan(1 + 1e-5);
        expect(Math.abs(colour.getX(v) - own.r * lit), `${name} 第 ${v - at} 个顶点（红）`).toBeLessThan(1e-5);
        expect(Math.abs(colour.getY(v) - own.g * lit), `${name} 第 ${v - at} 个顶点（绿）`).toBeLessThan(1e-5);
        expect(Math.abs(colour.getZ(v) - own.b * lit), `${name} 第 ${v - at} 个顶点（蓝）`).toBeLessThan(1e-5);
      }
      at += count;
    }
    expect(at).toBe(colour.count);
    built.dispose();
  });

  it('形状：外套拖到地（下摆是它最宽的一圈，直接落在底座的面上），占了一大半的高；肩那一圈比腰宽；帽檐比头宽出一圈、比底座窄，是帽子最低最宽的一圈，檐上面的帽身不比头宽多少、顶是收圆的', () => {
    const [rim, base, coat, head, hat] = [partOf(piece, 'rim'), partOf(piece, 'base'), partOf(piece, 'robe'), partOf(piece, 'head'), partOf(piece, 'cap')];
    // 外套：从底座的面起，下摆最宽，一直到领口
    const hem = coat[2][0];
    expect(hem[1]).toBe(highest(rim));
    expect(hem).toEqual(base[2][base[2].length - 1]);
    expect(hem[0]).toBe(widest(coat));
    expect(hem[0]).toBeGreaterThanOrEqual(0.16);
    expect(highest(coat) - lowest(coat)).toBeGreaterThan(0.6);
    // 腰收进去，肩又宽出来
    const radii = coat[2].map((ring) => ring[0]);
    const waist = Math.min(...radii.slice(0, -1));
    const shoulder = radii[radii.length - 2];
    expect(shoulder).toBeGreaterThan(waist);
    // 头露在外套和帽子之间
    expect(lowest(head)).toBeLessThan(highest(coat) + 1e-9);
    expect(highest(head)).toBeGreaterThan(lowest(hat) - 0.02);
    // 帽子：檐是最低的一圈，也是最宽的一圈；比头宽出零点零几（窄檐），比底座窄
    const brim = hat[2][0];
    expect(brim[0]).toBe(widest(hat));
    expect(brim[1]).toBe(lowest(hat));
    expect(brim[0] - widest(head)).toBeGreaterThan(0.04);
    expect(brim[0] - widest(head)).toBeLessThan(0.08);
    expect(brim[0]).toBeLessThan(0.2);
    // 帽身：檐上面紧接着收到同头差不多宽，往上有一截（不是一顶尖帽子，也不是高帽），顶是圆的
    const crown = hat[2][1];
    expect(crown[0]).toBeLessThan(brim[0] - 0.04);
    expect(Math.abs(crown[0] - widest(head))).toBeLessThan(0.02);
    expect(1 - crown[1]).toBeGreaterThan(0.1);
    expect(1 - crown[1]).toBeLessThan(0.2);
    expect(hat[2].length).toBeGreaterThanOrEqual(5);
  });

  it('颜色：外套是深蓝，就是纸签上写水名的那种蓝墨；帽子是纸签上的字的那种墨，比外套还深；底座的边是“这一站那几年走的路”的胭脂红；底座的面和头是这一套里的两种浅色，比外套、帽子浅得多', () => {
    const style = styleFor('painted-relief');
    // 这位人物那一套记号（src/styles/tokens.css 里他的那一块）
    const tokens = new TextDecoder().decode(readBytes('src/styles/tokens.css'));
    const block = /\[data-figure='goethe'\] \.stage-pane \{([^}]*)\}/.exec(tokens)?.[1] ?? '';
    const written = (name: string): string => new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(block)?.[1] ?? '';
    expect(written('figure-water')).toMatch(/^#[0-9a-f]{6}$/);
    expect(colours.robe).toBe(written('figure-water'));
    expect(colours.cap).toBe(written('figure-ink'));
    expect(colours.rim).toBe(style.route?.roads.lines.now.colour);
    expect(colours.base).toBe(style.palette.blockSide);
    expect(colours.head).toBe(style.palette.band);
    expect(Object.keys(colours).sort()).toEqual(['base', 'cap', 'head', 'rim', 'robe']);
    // 深蓝：蓝最多、红最少，三个数加起来不到三百
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(colours.robe.slice(i, i + 2), 16));
    expect(b).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(r);
    expect(sum(colours.robe)).toBeLessThan(300);
    expect(sum(colours.cap)).toBeLessThan(sum(colours.robe));
    expect(sum(colours.head)).toBeGreaterThan(sum(colours.robe) + 150);
    expect(sum(colours.base)).toBeGreaterThan(sum(colours.robe) + 150);
    expect(parts.length).toBe(5);
  });
});
