// 全程沙盘的各节在带时间轴的各种栏上的镜头，摆好了问：小像站在一处的时候，在哪一节、哪一种栏的画面上的哪里，那一节装不装得下他。
// 两处用它：行迹的工具照镜头和地面算时间轴用的那一份里的 wide、playIn（./itineraryTool.ts 的第五段，说明见 docs/data-spec.md“行迹”里
// “工具另写两样”）；照沙盘一座一座查小像的测试（tests/stage/piece-tables.test.ts）。只在 Node 里跑，src/ 里的程序不要用。
//
// 用的都是沙盘程序自己的东西，和 tests/stage/piece.test.ts 查头一位人物的小像用的是同一套：
//   镜头    src/stage/three/rig.ts 的 placeCamera（页面上的沙盘摆每一节用的就是它），照每一种栏里沙盘程序拿到的画面的大小（见下面的 BarPane）
//           和四边留的空摆；
//   地面    照场景和地形文件算出来的那一份（tests/stage/support/realScenes.ts 的 realRouteScene）；
//   站在哪  src/stage/pieceWhere.ts（平面上的位置），脚下多高同 src/stage/three/routeLevel.ts 的 pieceFoot 一个算法；
//   栏      带着时间轴的十一种（tests/stage/support/standardPanes.ts：人物页的四种、首页宽屏上的两种、别的竖着拿的平板五种）。
// “装得下”说的是两样：他脚下那一点落在沙盘的那一块里（四边留出来的空以内）；他画出来的那一块（从脚到帽顶、底座那么宽，四边各多算 2 像素）
// 不碰着栏上边那一排按钮里的哪一样（按钮各占哪一块写在 standardPanes.ts 的 topRowBoxes，四边也各多算 2 像素）。头可以往上探进按钮的那一行，
// 只要不在哪一个按钮的后面（原来只问脚：他的头最多探进那一行 26 像素，那里要是正好有一个按钮，差不多整个人都在它后面）。

import { PerspectiveCamera, Vector3 } from 'three';
import type { RouteScene, RouteSection, SceneStrip } from '../../src/domain/scene';
import type { FrameCoords } from '../../src/domain/sceneGeo';
import type { GroundSamplers } from '../../src/stage/ground/types';
import type { StripInput } from '../../src/stage/overlay';
import { pieceWhere } from '../../src/stage/pieceWhere';
import type { TableStyle } from '../../src/stage/three/internal';
import { PIECE_PX } from '../../src/stage/three/piece';
import { centreShift, equivalentDistance, groundCorners, placeCamera, project, screenAnchors } from '../../src/stage/three/rig';
import type { PiecePlace, StageInsets } from '../../src/stage/types';
import { realRouteScene, realSceneKeys } from '../stage/support/realScenes';
import { CONTROL_MARGIN_PX, NOTICE_HEAD_PX, ROUTE_HOME_PANES, ROUTE_NOTICE_ROW_TOP, ROUTE_PANES, ROUTE_UPRIGHT_PANES, engineSize, topRowBoxes } from '../stage/support/standardPanes';
import type { ControlBox, StandardPane } from '../stage/support/standardPanes';
import { styleFor } from '../stage/support/styles';

/** 行迹的工具照镜头和地面算 wide、playIn 的时候要问的那一件事。 */
export interface BarViews {
  /**
   * 小像站在 where 的时候，讲 stop 这一站的那一节装不装得下他：带着时间轴的每一种栏上，他脚下那一点都落在沙盘的那一块里
   *（四边留出来的空以内），他画出来的那一块也不碰着栏上边那一排按钮里的哪一样（behindControl）。沙盘上没有这个地方算装不下。
   */
  holds(stop: string, where: PiecePlace): boolean;
}

/**
 * 一种栏。size 是沙盘程序拿到的画面多大：放画面的那一块里面，比栏少栏自己的那一条一像素的边线（左右排的版面少在宽上，沙盘在上的版面少在高上；
 * tests/stage/support/standardPanes.ts 的 engineSize，tests/e2e/pane-boxes.spec.ts 到页面上量着）——页面上摆镜头、算题签指的点、摆题签拿到的
 * 都是它，这里也都照它算（2026-12-01 起；这以前用的是栏自己的大小：940 × 900 的栏上差一像素宽，768 × 669 的栏上差一像素高，
 * 挤的画面上有的题签就站到了另一个位置上——在仓库外面拿页面真的交给摆法的东西对过）。四边留的空不变（从栏的上边、下边量的）。
 * paneWidth 是栏自己多宽（连边线）：题签用大的还是小的看它（页面量的是 offsetWidth）。
 * controls 是栏上边那一排按钮在这个画面里各占哪一块（standardPanes.ts 的 topRowBoxes：页面上量出来的原数）。
 */
export interface BarPane {
  name: string;
  size: { width: number; height: number };
  insets: StageInsets;
  paneWidth: number;
  controls: readonly ControlBox[];
}

const plain = (pane: StandardPane): BarPane => ({ name: pane.name, size: engineSize(pane), insets: pane.insets, paneWidth: pane.size.width, controls: topRowBoxes(pane) });

/** 带着时间轴的十一种栏：人物页的四种，首页宽屏上的两种，别的竖着拿的平板五种（小像只在这些栏上有）。 */
export const BAR_PANES: readonly BarPane[] = [...ROUTE_PANES.map(plain), ...ROUTE_HOME_PANES.slice(0, 2).map(plain), ...ROUTE_UPRIGHT_PANES.map(plain)];

/**
 * 读者点了“试试立体的沙盘”以后的样子：按钮下面那一行话留着，它下面再给小像的头留出 NOTICE_HEAD_PX。
 * row 是那一行话的下边在栏里多高（从栏的上边量）。
 */
export function underNotice(pane: BarPane): { pane: BarPane; row: number } {
  const row = ROUTE_NOTICE_ROW_TOP[pane.name] ?? ROUTE_NOTICE_ROW_TOP[ROUTE_PANES[pane.size.width > pane.size.height ? 0 : 2].name];
  return { pane: { name: `${pane.name}，上面多一行话`, size: pane.size, insets: { ...pane.insets, top: row + NOTICE_HEAD_PX }, paneWidth: pane.paneWidth, controls: pane.controls }, row };
}

/** 折算过的远近是 1 米时，沙盘里的 1 米合多少像素（src/stage/three/piece.ts 里的那个数）。 */
const FOCAL_PX = 2428;

/** 一座全程沙盘：场景、范围、取高度的函数（realRouteScene 给的东西里的这三样）。 */
export interface ViewTable {
  scene: RouteScene;
  coords: FrameCoords;
  samplers: GroundSamplers;
}

/** 小像在一种栏、一节的画面上：脚下那一点（x、y），多高（h，照交来的 px），底座从正中到边多宽（half，也照交来的 px）。 */
export interface FigureOnPane {
  x: number;
  y: number;
  h: number;
  half: number;
}

/** 小像最宽的地方是底座，半径是他的高的两成（样式里的形状；tests/stage/piece-tables.test.ts 照造出来的网格查着，两位人物的都是）。 */
const PIECE_RADIUS = 0.2;

/** 算他是不是站在按钮后面的时候，他画出来的那一块四边各多算这么多像素。 */
export const FIGURE_MARGIN_PX = 2;

/**
 * 他站在按钮后面：他画出来的那一块（从脚到帽顶、左右到底座的边，四边各多算 FIGURE_MARGIN_PX）碰着这种栏上边那一排按钮里的一样
 *（那一样占的方块四边各多算 CONTROL_MARGIN_PX）。碰着的是哪一样交回来；哪一样也没碰着是 undefined。
 */
export function behindControl(f: FigureOnPane, pane: Pick<BarPane, 'controls'>): ControlBox | undefined {
  const [x0, x1, y0, y1] = [f.x - f.half - FIGURE_MARGIN_PX, f.x + f.half + FIGURE_MARGIN_PX, f.y - f.h - FIGURE_MARGIN_PX, f.y + FIGURE_MARGIN_PX];
  return pane.controls.find((box) => x0 < box.x1 + CONTROL_MARGIN_PX && x1 > box.x0 - CONTROL_MARGIN_PX && y0 < box.y1 + CONTROL_MARGIN_PX && y1 > box.y0 - CONTROL_MARGIN_PX);
}

/** 一座沙盘的各节在各种栏上的镜头，摆好了问。 */
export interface TableViews extends BarViews {
  /** 小像站在 where 的时候，在 section 这一节、pane 这一种栏的画面上的哪里；沙盘上没有这个地方是 null。px 是他平着看多少像素高。 */
  figure(section: RouteSection, pane: BarPane, where: PiecePlace, px: number): FigureOnPane | null;
  /** section 这一节写着的各条题签，在 pane 这一种栏的画面上各指着哪一点（交给摆题签的函数的那一份）。 */
  anchors(section: RouteSection, pane: BarPane): StripInput['anchors'];
  /**
   * section 这一节、pane 这一种栏的画面上，地面的四个角落在哪里（沙盘程序每一帧交给平着的纸条那一层的那一份：rig.ts 的 groundCorners；
   * 平着的纸条只摆在这一块里面，所以照沙盘上的样子摆题签的测试要把它一起交给摆法）。
   */
  ground(section: RouteSection, pane: BarPane): StripInput['ground'];
  /** 讲 stop 这一站的那一节；没有这样的一节是头一节（全程）——时间轴也是这样取的（src/timebar/barState.ts 的 headingOf）。 */
  sectionOf(stop: string | undefined): RouteSection;
}

/** 他的脚在不在这一种栏留出来的那一块里。 */
export const footInside = (f: { x: number; y: number }, pane: BarPane): boolean => f.x >= pane.insets.left && f.x <= pane.size.width - pane.insets.right && f.y >= pane.insets.top && f.y <= pane.size.height - pane.insets.bottom;

/** 照一座全程沙盘的场景、地面和样式，摆好它每一节在每一种栏上的镜头。 */
export function tableViews(table: ViewTable, style: TableStyle): TableViews {
  const { scene, coords, samplers } = table;
  const sea = scene.water.levels.values.normal ?? -Infinity;
  const lift = style.route?.roads.liftM ?? 0;
  /** 这座沙盘的小像平着看多少像素高（样式里写的；没有写的照 49.9）：holds 照它量他画出来的那一块。 */
  const piecePx = style.piece?.px ?? PIECE_PX;
  const cameras = new Map<string, { camera: PerspectiveCamera; D: number; right: Vector3 }>();
  const cameraOf = (section: RouteSection, pane: BarPane): { camera: PerspectiveCamera; D: number; right: Vector3 } => {
    const key = `${section.heading}|${pane.name}|${pane.insets.top}`;
    const have = cameras.get(key);
    if (have) return have;
    const view = placeCamera(section, scene, samplers, coords, style, pane.size, pane.insets);
    const camera = new PerspectiveCamera(view.pose.fov, pane.size.width / pane.size.height, Math.max(60, view.distanceM * 0.1), view.distanceM * 3 + 30000);
    camera.position.set(...view.pose.position);
    camera.lookAt(...view.pose.target);
    const [shiftX, shiftY] = centreShift(pane.insets);
    if (shiftX || shiftY) camera.setViewOffset(pane.size.width, pane.size.height, -shiftX, -shiftY, pane.size.width, pane.size.height);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    // right 是镜头的“右边”在沙盘里的方向（量底座多宽用）
    const made = { camera, D: equivalentDistance(view.distanceM, view.pose.fov, pane.size.height), right: new Vector3().setFromMatrixColumn(camera.matrixWorld, 0).normalize() };
    cameras.set(key, made);
    return made;
  };
  /** 小像脚下那一点（沙盘里的米）；一处只算一次。 */
  const feet = new Map<string, [number, number, number] | null>();
  const footOf = (where: PiecePlace): [number, number, number] | null => {
    const key = JSON.stringify(where);
    const have = feet.get(key);
    if (have !== undefined) return have;
    const at = pieceWhere(scene, coords, where);
    const foot: [number, number, number] | null = at && [at[0], coords.y(Math.max(samplers.height(at[0], at[1]), sea)) + lift, at[1]];
    feet.set(key, foot);
    return foot;
  };
  const sectionOf = (stop: string | undefined): RouteSection => scene.sections.find((section) => stop !== undefined && section.stop === stop) ?? scene.sections[0];
  const figure = (section: RouteSection, pane: BarPane, where: PiecePlace, px: number): FigureOnPane | null => {
    const foot = footOf(where);
    if (!foot) return null;
    const { camera, D, right } = cameraOf(section, pane);
    const p = project(foot, camera, pane.size);
    // 小像的模型放大了多少倍（piece.ts 的 size）
    const tall = (px * Math.max(1, D)) / FOCAL_PX;
    // 底座的边：从脚下那一点往镜头的右边走半径那么远，投到画面上离脚下那一点多少像素
    const rim = PIECE_RADIUS * tall;
    const side = project([foot[0] + right.x * rim, foot[1] + right.y * rim, foot[2] + right.z * rim], camera, pane.size);
    return { x: p.x, y: p.y, h: p.y - project([foot[0], foot[1] + tall, foot[2]], camera, pane.size).y, half: Math.abs(side.x - p.x) };
  };
  return {
    figure,
    sectionOf,
    anchors(section, pane) {
      const { camera, D } = cameraOf(section, pane);
      const written = section.strips.map((id) => scene.strips.find((strip) => strip.id === id)).filter((strip): strip is SceneStrip => strip !== undefined);
      return screenAnchors(written, scene, samplers, coords, style, D, camera, pane.size);
    },
    ground(section, pane) {
      return groundCorners(coords, cameraOf(section, pane).camera, pane.size);
    },
    holds(stop, where) {
      const section = sectionOf(stop);
      return BAR_PANES.every((pane) => {
        const f = figure(section, pane, where, piecePx);
        return f !== null && footInside(f, pane) && behindControl(f, pane) === undefined;
      });
    },
  };
}

/** content/ 里各位人物的全程沙盘的镜头，摆过的留着（场景和地形文件照磁盘上的读，一座只算一次）。 */
const contentTables = new Map<string, TableViews | undefined>();

/**
 * content/ 里 figureId 这位人物的全程沙盘的镜头；没有全程沙盘的是 undefined。
 * 做文件的工具（tests/tools/make-itinerary.test.ts）和内容校验的第十句（tests/content/itineraryRules.ts）给写了 stop-years 的沙盘用的都是它。
 */
export function contentViews(figureId: string): TableViews | undefined {
  if (contentTables.has(figureId)) return contentTables.get(figureId);
  const key = `${figureId}/route`;
  const table = realSceneKeys('route').includes(key) ? realRouteScene(key) : undefined;
  const views = table && tableViews(table, styleFor(table.scene.style));
  contentTables.set(figureId, views);
  return views;
}
