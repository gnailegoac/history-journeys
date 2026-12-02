// 小城这一家（src/stage/three/families/town.ts）和样式里说它的房屋怎么跟着远近变的那一张（StageStyle.kinds）。
// 查的是：单座的房屋照场景里写的大小造（平面、几层、两种屋顶、颜色、记号的类和脚），墙脚哪个远近上都不悬空；
// 题签的那个点在模型放大的两头都在屋脊上面，不压着它也不飘得太高（造模型的和算题签的各写着一层多高、屋顶多陡，两边不一样这里不通过）；
// 没有写大小的、写了还没有造的样子的，造的时候停下来说；挨着小屋的树照这一家的种法种在两边和屋后，不挡在镜头和它之间；
// 位置写成一条线、写成两个点的摆件，线上的点原样到了那一家的造法手里（成排的房屋、石桥还没有造，用编出来的一家查）。
// 地面用的是魏玛那一座沙盘真的地面（河边是一面坡）；摆的东西都是测试里编的，不靠场景文件里现在摆着什么。

import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import type { SceneDressing, SceneStrip, SceneThing, StopScene, ThingKind } from '../../src/domain/scene';
import { THING_KINDS, THING_PLACING } from '../../src/domain/sceneKinds';
import type { LngLat } from '../../src/domain/types';
import type { Vec3 } from '../../src/stage/ground/types';
import { family as town } from '../../src/stage/three/families/town';
import { TOWN_BUILT, TOWN_PARAMS } from '../../src/stage/three/families/town/params';
import type { FigureClass, KitContext, StageStyle } from '../../src/stage/three/internal';
import { buildModels } from '../../src/stage/three/kit';
import type { KitFamily } from '../../src/stage/three/kit/families';
import { figureGroups, figureTimes, kindFigure } from '../../src/stage/three/kit/figure';
import { FIGURE_SLOT, figureMove, makeFigureUniforms, setFigure } from '../../src/stage/three/kit/figureMaterial';
import type { FigureMarks, FigureUniforms } from '../../src/stage/three/kit/figureMaterial';
import { Batch, box, T } from '../../src/stage/three/kit/geo';
import { makeMaterials } from '../../src/stage/three/kit/materials';
import { facingRy, footOf, groundY, local } from '../../src/stage/three/kit/pass';
import type { Bucket, Pass } from '../../src/stage/three/kit/pass';
import { surveyWalls } from '../../src/stage/three/kit/site';
import { plantTrees } from '../../src/stage/three/kit/trees';
import { hex } from '../../src/stage/three/kit/util';
import { meshHeightAt } from '../../src/stage/three/meshHeight';
import { FULL_QUALITY, REDUCED_QUALITY } from '../../src/stage/three/quality';
import { anchorOf } from '../../src/stage/three/rig';
import { realScene } from './support/realScenes';
import { styleFor } from './support/styles';

const R = realScene('goethe/weimar-1');
const relief = styleFor('painted-relief');
/** 河东岸坡脚上的一点（坡在这里一百米升十几米）。 */
const AT: LngLat = [11.33691, 50.97609];
/** 镜头在它东边、朝西北看过去的那一节（“河边的草地”）。 */
const SECTION = 2;
const GROUNDS = { class: 'schematic', basis: '测试里添的。', sourceIds: [] } as const;

function block(id: string, params: SceneThing['params'], more: Partial<SceneThing> = {}): SceneThing {
  return { id, name: id, kind: 'block', at: AT, params, ...GROUNDS, sourceIds: [], ...more };
}

/**
 * 魏玛那一座沙盘的范围和地面上，只摆测试里给的东西：场景文件里原来的摆件、点缀和指着它们的题签都拿掉。
 * pointAt：给这样东西添一条题签，放进 SECTION 那一节。
 */
function tableWith(things: SceneThing[], dressing: SceneDressing[] = [], pointAt?: string): StopScene {
  const scene = structuredClone(R.scene);
  const gone = new Set([...scene.things.map((t) => t.id), ...scene.dressing.map((d) => d.id)]);
  scene.strips = scene.strips.filter((strip) => !gone.has(strip.of));
  const kept = new Set(scene.strips.map((strip) => strip.id));
  for (const section of scene.sections) section.strips = section.strips.filter((id) => kept.has(id));
  scene.things = things;
  scene.dressing = dressing;
  if (pointAt) {
    scene.strips.push({ id: 't-made-up', text: '小屋', of: pointAt });
    scene.sections[SECTION].strips.unshift('t-made-up');
  }
  return scene;
}

function ctxOf(scene: StopScene, style: StageStyle = relief, kit: KitFamily = town): KitContext {
  return { scene, ground: R.ground, samplers: R.samplers, coords: R.coords, style, quality: FULL_QUALITY, kit };
}

/** 只造这一样摆件：零件都放进同一组。 */
function solo(scene: StopScene, id: string, style: StageStyle = relief): { pass: Pass; parts: Map<string, BufferGeometry[]>; thing: SceneThing } {
  const ctx = ctxOf(scene, style);
  const bucket: Bucket = { main: new Batch(), raised: new Batch(), boats: [] };
  const pass: Pass = { ctx, survey: surveyWalls(ctx), yards: [], lots: [], bucket: () => bucket };
  const thing = scene.things.find((t) => t.id === id);
  if (!thing) throw new Error(`没有 ${id}`);
  const build = town.things?.[thing.kind as keyof NonNullable<KitFamily['things']>];
  if (!build) throw new Error(`town 这一家不造 ${thing.kind}`);
  build(pass, thing);
  return { pass, parts: bucket.main.parts, thing };
}

function marksOf(g: BufferGeometry, i: number): FigureMarks {
  const p = g.attributes.aPivot;
  const q = g.attributes.aGroup;
  const f = g.attributes.aFig;
  return { pivot: [p.getX(i), p.getY(i), p.getZ(i)], group: [q.getX(i), q.getY(i), q.getZ(i)], fig: [f.getX(i), f.getY(i), f.getZ(i), f.getW(i)] };
}

/** 镜头在 D 这么远时交给显卡的那一份数（水位取平时的）。 */
function figureAt(style: StageStyle, D: number): FigureUniforms {
  const u = makeFigureUniforms();
  const level = R.scene.water.levels.values.normal;
  setFigure(u, style, D, R.coords.y(level), R.coords.y(level + 1) - R.coords.y(level));
  return u;
}

/** 零件的每个顶点：本来在哪。 */
function points(g: BufferGeometry): Vec3[] {
  const pos = g.attributes.position;
  return Array.from({ length: pos.count }, (_, i): Vec3 => [pos.getX(i), pos.getY(i), pos.getZ(i)]);
}

/** 每个顶点在 D 这么远时画在哪。 */
function moved(g: BufferGeometry, u: FigureUniforms): Vec3[] {
  return points(g).map((p, i) => figureMove(p, marksOf(g, i), u));
}

/** 样式里的一种颜色写成顶点上的数（线性的光），取三位小数好比较。 */
function linear(style: StageStyle, name: string): string {
  const srgb = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return hex(style.palette[name])
    .map((v) => srgb(v / 255).toFixed(3))
    .join(' ');
}

/**
 * 近的一头（哪一类都是本来的大小）和远的一头（放大到了头）。放大是圆着起头的：比表里写的那个远近（holdFromM）近一些的地方
 * 已经大了一点点，所以近的一头取得比哪一类的 holdFromM 都近得多；读者能贴到的最近处（900）另查一遍。
 */
const NEAR_D = 300;
const CLOSEST_D = 900;
const FAR_D = 1e9;

// 魏玛那一座的地面要算一遍（一两秒）：给整组一个时限
describe('town 这一家：单座的房屋（block）', { timeout: 60_000 }, () => {
  it.each<[string, 'saddle' | 'hipped', number | undefined]>([
    ['两面坡，正面朝西偏南', 'saddle', 259],
    ['四面坡，正面朝西偏南', 'hipped', 259],
    ['四面坡，不写朝向（朝南）', 'hipped', undefined],
  ])('%s：平面是场景里写的长和宽，檐口是几层 × 一层的高，屋脊顺着长边；墙是墙的颜色，屋顶是瓦的颜色；只有它自己的那一种材质', (_name, roof, facing) => {
    const lengthM = 12;
    const depthM = 8;
    const storeys = 2;
    const scene = tableWith([block('b', { lengthM, depthM, storeys, roof, cover: 'tile', alone: true }, { facing })]);
    const { pass, parts, thing } = solo(scene, 'b');
    expect([...parts.keys()]).toEqual(['town']);
    const geos = parts.get('town') ?? [];
    expect(geos).toHaveLength(1);
    const g = geos[0];
    const [x, z] = local(pass, AT);
    const footY = groundY(pass, x, z) - 1;
    // 回到它自己的坐标里：u 顺着长边，w 是进深，h 是比脚高多少
    const ry = facingRy(facing);
    const own = points(g).map(([px, py, pz]): Vec3 => {
      const dx = px - x;
      const dz = pz - z;
      return [dx * Math.cos(ry) - dz * Math.sin(ry), py - footY, dx * Math.sin(ry) + dz * Math.cos(ry)];
    });
    const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.02;
    // 平面
    expect(Math.max(...own.map((p) => Math.abs(p[0])))).toBeCloseTo(lengthM / 2, 1);
    expect(Math.max(...own.map((p) => Math.abs(p[2])))).toBeCloseTo(depthM / 2, 1);
    // 高：檐口 2 × 3.2，屋脊再高出 进深 × 0.64
    const eaves = storeys * 3.2;
    const top = eaves + depthM * 0.64;
    expect(Math.max(...own.map((p) => p[1]))).toBeCloseTo(top, 1);
    const ridge = own.filter((p) => near(p[1], top));
    expect(ridge.length).toBeGreaterThan(0);
    for (const p of ridge) expect(Math.abs(p[2])).toBeLessThan(0.02);
    // 屋脊多长：两面坡同房子一样长；四面坡两头各收进半个进深
    expect(Math.max(...ridge.map((p) => Math.abs(p[0])))).toBeCloseTo(roof === 'hipped' ? lengthM / 2 - depthM / 2 : lengthM / 2, 1);
    // 檐口那一圈在四个角上
    const atEaves = own.filter((p) => near(p[1], eaves));
    for (const su of [-1, 1]) for (const sw of [-1, 1]) expect(atEaves.some((p) => near(p[0], (su * lengthM) / 2) && near(p[2], (sw * depthM) / 2)), `${su} ${sw}`).toBe(true);
    // 颜色：只有墙和瓦两种，都是样式里的；檐口以下全是墙的颜色，屋脊上有瓦的颜色
    const colour = g.attributes.color;
    const of = (i: number): string => [colour.getX(i), colour.getY(i), colour.getZ(i)].map((v) => v.toFixed(3)).join(' ');
    const wall = linear(relief, 'plaster');
    const tile = linear(relief, 'tile');
    expect(wall).not.toBe(tile);
    expect([...new Set(own.map((_, i) => of(i)))].sort()).toEqual([wall, tile].sort());
    own.forEach((p, i) => {
      if (p[1] < eaves - 0.02) expect(of(i)).toBe(wall);
    });
    expect(own.some((p, i) => near(p[1], top) && of(i) === tile)).toBe(true);
    // 两面坡的两头是山墙（墙的颜色一直到屋脊的两端）；四面坡的屋脊上只有瓦的颜色
    const ridgeEnds = own.map((p, i) => ({ p, c: of(i) })).filter(({ p }) => near(p[1], top) && near(Math.abs(p[0]), roof === 'hipped' ? lengthM / 2 - depthM / 2 : lengthM / 2));
    expect(ridgeEnds.some(({ c }) => c === wall)).toBe(roof === 'saddle');
    // 法线的长度都是 1
    const normal = g.attributes.normal;
    for (let i = 0; i < normal.count; i++) expect(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))).toBeCloseTo(1, 4);
    // 记号：独自立着的小屋是 hut 一类，绕着自己的脚放大；脚就是分组、种树的那一边问到的那一点
    for (let i = 0; i < g.attributes.position.count; i += 5) {
      const m = marksOf(g, i);
      expect(m.fig[0]).toBe(FIGURE_SLOT.hut);
      expect(m.pivot[0]).toBeCloseTo(x, 2);
      expect(m.pivot[1]).toBeCloseTo(footY, 2);
      expect(m.pivot[2]).toBeCloseTo(z, 2);
      expect(m.group).toEqual(m.pivot);
    }
    const foot = footOf(pass, thing);
    expect(foot?.[1]).toBeCloseTo(footY, 6);
    expect(figureGroups(scene, relief)).toEqual([{ main: 'b', at: [AT[0], AT[1]], cls: 'hut', members: [] }]);
  });

  it('不写 alone 的是城里的大房子（yardCity 一类），不当一组的主角；样式不认得这一种的（头一种样式）不放大', () => {
    const scene = tableWith([block('b', { lengthM: 20, depthM: 12, storeys: 3 })]);
    const g = (solo(scene, 'b').parts.get('town') ?? [])[0];
    expect(marksOf(g, 0).fig[0]).toBe(FIGURE_SLOT.yardCity);
    expect(figureGroups(scene, relief)).toEqual([]);
    expect(kindFigure(scene.things[0], relief)?.plot).toBeUndefined();
    const song = styleFor('song-qinglv');
    expect(kindFigure(scene.things[0], song)).toBeUndefined();
    const plain = (solo(scene, 'b', song).parts.get('town') ?? [])[0];
    expect(marksOf(plain, 0).fig[0]).toBe(0);
  });

  it.each<[string, boolean]>([
    ['独自立着的小屋（最多放大到四倍）', true],
    ['城里的大房子（最多一倍半）', false],
  ])('%s：墙脚在近的一头、远的一头和半路上都不悬空——四个角和四条边的中点，都在那里的地面（高程和画出来的地形板里低的那个）以下', (_name, alone) => {
    const lengthM = 16;
    const depthM = 9;
    const scene = tableWith([block('b', { lengthM, depthM, storeys: 2, roof: 'hipped', alone }, { facing: 259 })]);
    const { pass, parts } = solo(scene, 'b');
    const g = (parts.get('town') ?? [])[0];
    const mesh = meshHeightAt(R.samplers, R.coords);
    const cls: FigureClass = alone ? 'hut' : 'yardCity';
    const hold = relief.figure.rules[cls].holdFromM;
    let looked = 0;
    for (const D of [NEAR_D, hold * 1.5, hold * 2.5, FAR_D]) {
      const u = figureAt(relief, D);
      const now = moved(g, u);
      const lowest = Math.min(...now.map((p) => p[1]));
      // 最低的那一圈顶点（墙脚）
      for (const p of now.filter((q) => q[1] < lowest + 0.05)) {
        const ground = Math.min(groundY(pass, p[0], p[2]), R.coords.y(mesh(p[0], p[2])));
        expect(p[1], `D = ${D}`).toBeLessThanOrEqual(ground + 1e-3);
        looked++;
      }
    }
    expect(looked).toBeGreaterThanOrEqual(16);
    // 远的一头真的放大了：平面是本来的几倍
    const times = figureTimes(relief, cls, FAR_D);
    expect(times).toBe(relief.figure.rules[cls].maxTimes);
    const far = moved(g, figureAt(relief, FAR_D));
    const [x, z] = local(pass, AT);
    expect(Math.max(...far.map((p) => Math.hypot(p[0] - x, p[2] - z)))).toBeCloseTo(Math.hypot(lengthM / 2, depthM / 2) * times, 0);
  });

  it('大小没有默认的：长、宽、几层少写一个，造的时候停下来说是哪一座、缺什么；先起了名字、还没有造的屋顶和铺的东西也停下来说', () => {
    const whole = { lengthM: 10, depthM: 7, storeys: 2 };
    for (const name of ['lengthM', 'depthM', 'storeys'] as const) {
      const params: Record<string, number> = { ...whole };
      delete params[name];
      expect(() => solo(tableWith([block('b', params)]), 'b'), name).toThrow(/block "b" must write lengthM, depthM and storeys/);
    }
    // 屋顶、铺的东西：表里有几个词，造得出来的正好是 TOWN_BUILT 里记着的那几个；别的停下来说
    const built = TOWN_BUILT.things.block;
    if (!built) throw new Error('TOWN_BUILT 里没有 block');
    for (const roof of TOWN_PARAMS.block.roof) {
      const make = (): unknown => solo(tableWith([block('b', { ...whole, roof })]), 'b');
      if (built.words.roof.includes(roof)) expect(make, roof).not.toThrow();
      else expect(make, roof).toThrow(/roof "none".+not built yet/);
    }
    for (const cover of TOWN_PARAMS.block.cover) {
      const make = (): unknown => solo(tableWith([block('b', { ...whole, cover })]), 'b');
      if (built.words.cover.includes(cover)) expect(make, cover).not.toThrow();
      else expect(make, cover).toThrow(new RegExp(`cover "${cover}".+not built yet`));
    }
    expect(built.words.roof).toEqual(['saddle', 'hipped']);
    expect(built.words.cover).toEqual(['tile']);
    expect(built.must).toEqual(['lengthM', 'depthM', 'storeys']);
    // 不写屋顶、不写铺的东西：两面坡、瓦
    expect(() => solo(tableWith([block('b', whole)]), 'b')).not.toThrow();
  });
});

describe('题签的那个点在屋脊上面：模型放大的两头和半路上', { timeout: 60_000 }, () => {
  /** 那个点比模型最高的顶点高多少：不低于半米、不高过三米，都乘上模型现在放大的倍数。 */
  const OVER = [0.5, 3] as const;

  it('几层（1 到 4）× 两种屋顶 × 进深（6 到 20 米）× 独自立着的、城里的：那个点在模型最高的顶点上面 0.5 到 3 米（乘上放大的倍数），横竖就在它那一点上', () => {
    let looked = 0;
    for (const storeys of [1, 2, 3, 4]) {
      for (const roof of ['saddle', 'hipped'] as const) {
        for (const depthM of [6, 9, 14, 20]) {
          for (const alone of [true, false]) {
            const lengthM = depthM * 1.5;
            const scene = tableWith([block('b', { lengthM, depthM, storeys, roof, alone }, { facing: 259 })], [], 'b');
            const strip = scene.strips.find((s) => s.of === 'b') as SceneStrip;
            const { pass, parts } = solo(scene, 'b');
            const g = (parts.get('town') ?? [])[0];
            const cls: FigureClass = alone ? 'hut' : 'yardCity';
            const hold = relief.figure.rules[cls].holdFromM;
            const [x, z] = local(pass, AT);
            for (const D of [NEAR_D, CLOSEST_D, hold * 2, FAR_D]) {
              const times = figureTimes(relief, cls, D);
              const top = Math.max(...moved(g, figureAt(relief, D)).map((p) => p[1]));
              const anchor = anchorOf(strip, scene, R.samplers, R.coords, relief, D);
              const what = `${storeys} 层，${roof}，进深 ${depthM}，${alone ? '独自立着' : '城里'}，D = ${D}（${times.toFixed(2)} 倍）：屋脊 ${top.toFixed(2)}，那个点 ${anchor[1].toFixed(2)}`;
              expect(anchor[1] - top, what).toBeGreaterThanOrEqual(OVER[0] * times);
              expect(anchor[1] - top, what).toBeLessThanOrEqual(OVER[1] * times);
              // 两边的数是一样的：那个点从地面量起，模型从脚量起（脚在地面下 1 米），所以正好高出 1 米加上 1.5 米乘放大的倍数。
              // 样式里一层的高、屋顶升多高，同造模型的那一边差一点点，这一句就不成立
              expect(anchor[1] - top, what).toBeCloseTo(1 + 1.5 * times, 3);
              expect(Math.hypot(anchor[0] - x, anchor[2] - z), what).toBeLessThan(0.01);
              looked++;
            }
          }
        }
      }
    }
    expect(looked).toBe(4 * 2 * 4 * 2 * 4);
    // 两头真的是两头：近的一头是本来的大小，远的一头是表里的倍数
    for (const cls of ['hut', 'yardCity'] as const) {
      expect(figureTimes(relief, cls, NEAR_D), cls).toBeCloseTo(1, 5);
      expect(figureTimes(relief, cls, FAR_D), cls).toBe(relief.figure.rules[cls].maxTimes);
    }
  });

  it('查得出来：样式里一层的高写得同造模型的那一边不一样（矮了一米、高了一米半），那个点就压进屋顶里、或者飘得太高', () => {
    const scene = tableWith([block('b', { lengthM: 10, depthM: 7, storeys: 2, roof: 'hipped', alone: true }, { facing: 259 })], [], 'b');
    const strip = scene.strips.find((s) => s.of === 'b') as SceneStrip;
    const g = (solo(scene, 'b').parts.get('town') ?? [])[0];
    const real = relief.kinds?.block;
    if (!real) throw new Error('样式里没有 block');
    const off = (perStorey: number): number[] => {
      const style: StageStyle = { ...relief, kinds: { block: (thing) => ({ ...real(thing), lift: real(thing).lift + perStorey * 2 }) } };
      return [NEAR_D, FAR_D].map((D) => (anchorOf(strip, scene, R.samplers, R.coords, style, D)[1] - Math.max(...moved(g, figureAt(relief, D)).map((p) => p[1]))) / figureTimes(relief, 'hut', D));
    };
    for (const over of off(0)) expect(over >= OVER[0] && over <= OVER[1]).toBe(true);
    expect(off(-1).some((over) => over < OVER[0])).toBe(true);
    expect(off(1.5).some((over) => over > OVER[1])).toBe(true);
  });
});

describe('挨着小屋的树：照这一家的种法，种在两边和屋后，不挡在镜头和小屋之间', { timeout: 60_000 }, () => {
  const house = block('house', { lengthM: 10, depthM: 7, storeys: 2, roof: 'hipped', alone: true }, { facing: 259 });
  const trees: SceneDressing = { id: 'garden', name: '园子里的树', kind: 'trees', at: AT, params: { type: 'orchard', radiusM: 45, density: 12, seed: 7 }, class: 'dressing', basis: '测试里添的。', sourceIds: [] };

  it('写在小屋那一块地里的一条树的规则跟着小屋整组放大；种下的是这一家的小果树（苔点一样的一粒，五到七米宽，样式里的橄榄绿），不是沙盘程序细做的那一种；门前不种', () => {
    const scene = tableWith([house], [trees], 'house');
    expect(figureGroups(scene, relief)).toEqual([{ main: 'house', at: [AT[0], AT[1]], cls: 'hut', members: ['garden'] }]);
    const ctx = ctxOf(scene);
    const materials = makeMaterials(relief, town.materials);
    const planted = plantTrees(ctx, surveyWalls(ctx), materials.treeColours);
    materials.dispose();
    expect(planted.length).toBeGreaterThanOrEqual(3);
    expect(planted.length).toBeLessThanOrEqual(9);
    const [x, z] = R.coords.toLocal(AT);
    // 正面朝哪边（0 朝北，顺时针）：沙盘里北是 −z
    const f = (259 * Math.PI) / 180;
    const front: [number, number] = [Math.sin(f), -Math.cos(f)];
    for (const t of planted) {
      expect(t.slim, '是这一家的树').toBe(true);
      expect(t.sy, '是苔点一样的一粒，不是细做的一棵').toBeDefined();
      // s 是那一粒的半径（零件库的那一粒半径是 1）：宽是它的两倍
      expect(t.s * 2).toBeGreaterThanOrEqual(5);
      expect(t.s * 2).toBeLessThanOrEqual(7);
      // 露在地面上多高：那一粒的顶在 1.42 × sy 的地方（kit/shapes.ts 的 blobGeo），种的时候埋下去 2 米。三米到七米，不矮过宽的六成
      const over = 1.42 * (t.sy ?? 0) - 2;
      expect(over).toBeGreaterThanOrEqual(3);
      expect(over).toBeLessThanOrEqual(7);
      expect(over).toBeGreaterThanOrEqual(t.s * 2 * 0.6);
      expect(t.color).toBe(relief.palette.treeOlive);
      // 离小屋那一点半径的五成半到八成半：都在它自己那个长方形外面
      const d = Math.hypot(t.x - x, t.z - z);
      expect(d).toBeGreaterThan(45 * 0.55 - 0.01);
      expect(d).toBeLessThan(45 * 0.85 + 0.01);
      // 门前（正面左右各七十度）空着
      const angle = (Math.acos(((t.x - x) * front[0] + (t.z - z) * front[1]) / d) * 180) / Math.PI;
      expect(angle).toBeGreaterThan(69);
    }
  });

  it('题签指着小屋的那一节，从那一节的镜头看过去，没有一棵树挡在小屋前面；没有题签指着它，树一棵不少', () => {
    const count = (scene: StopScene): ReturnType<typeof plantTrees> => {
      const ctx = ctxOf(scene);
      const materials = makeMaterials(relief, town.materials);
      const planted = plantTrees(ctx, surveyWalls(ctx), materials.treeColours);
      materials.dispose();
      return planted;
    };
    const pointed = tableWith([house], [trees], 'house');
    const withStrip = count(pointed);
    const without = count(tableWith([house], [trees]));
    expect(without.length).toBeGreaterThanOrEqual(withStrip.length);
    // 留下的每一棵，照种树的那一边自己的算法（苔点放大一点、小屋放大到头）都不挡着
    const camera = pointed.sections[SECTION].camera;
    const b = (camera.bearing * Math.PI) / 180;
    const p = (camera.pitch * Math.PI) / 180;
    const right: Vec3 = [Math.cos(b), 0, Math.sin(b)];
    const up: Vec3 = [Math.sin(b) * Math.cos(p), Math.sin(p), -Math.cos(b) * Math.cos(p)];
    const forward: Vec3 = [Math.sin(b) * Math.sin(p), -Math.cos(p), -Math.cos(b) * Math.sin(p)];
    const own = kindFigure(house, relief);
    if (!own?.plot) throw new Error('样式没有给小屋写它占的那一块');
    const grow = relief.figure.rules.hut.maxTimes;
    const [x, z] = R.coords.toLocal(AT);
    // 小屋的脚：这种样式的沙盘上东西立在画出来的地形板上（onPlate），脚在地形板下面 1 米
    const foot: Vec3 = [x, R.coords.y(meshHeightAt(R.samplers, R.coords)(x, z)) - 1, z];
    const hides = (t: (typeof without)[number]): boolean => {
      const r = t.s * 1.3;
      const d: Vec3 = [t.x - foot[0], t.y + (t.sy ?? 0) * 0.6 - foot[1], t.z - foot[2]];
      const dot = (v: Vec3): number => d[0] * v[0] + d[1] * v[1] + d[2] * v[2];
      return dot(forward) < -r && Math.abs(dot(right)) < own.plot!.halfX * grow + r && dot(up) > -r && dot(up) < own.lift * grow * up[1] + r;
    };
    expect(withStrip.filter(hides)).toEqual([]);
    // 去掉的正好是挡着的那几棵
    expect(without.filter((t) => !hides(t)).length).toBe(withStrip.length);
    // 这一条不是空话：屋后（镜头那一边）本来种着树，去掉了至少一棵
    expect(without.filter(hides).length).toBeGreaterThan(0);
  });

  it('整套造出来：小屋和树都在；减配的一档树少，三角形比完整的一档少', async () => {
    const scene = tableWith([house], [trees], 'house');
    const heading = scene.sections[SECTION].heading;
    const level = scene.water.levels.values.normal;
    const full = buildModels(ctxOf(scene));
    const reduced = buildModels({ ...ctxOf(scene), quality: REDUCED_QUALITY });
    await full.prepare([heading]);
    await reduced.prepare([heading]);
    for (const D of [1000, 2600, 20000]) {
      full.apply(heading, level, D);
      reduced.apply(heading, level, D);
      expect(full.triangles(), `D = ${D}`).toBeGreaterThan(16);
      expect(reduced.triangles(), `D = ${D}`).toBeLessThan(full.triangles());
      expect(reduced.triangles(), `D = ${D}`).toBeGreaterThanOrEqual(16);
    }
    full.dispose();
    reduced.dispose();
  });
});

describe('东西立在哪：样式写了 onPlate 的沙盘上是画出来的地形板，没有写的是高程', { timeout: 60_000 }, () => {
  const house = block('house', { lengthM: 10, depthM: 7, storeys: 2, roof: 'hipped', alone: true }, { facing: 250 });
  const trees: SceneDressing = { id: 'garden', name: '园子里的树', kind: 'trees', at: AT, params: { type: 'orchard', radiusM: 45, density: 12, seed: 7 }, class: 'dressing', basis: '测试里添的。', sourceIds: [] };
  const plate = meshHeightAt(R.samplers, R.coords);
  const [x, z] = R.coords.toLocal(AT);
  const fieldY = R.coords.y(R.samplers.height(x, z));
  const plateY = R.coords.y(plate(x, z));

  /** 一种样式下：小屋的脚、模型上记着的脚、每棵树的脚、题签的那个点（模型是本来的大小时）各有多高。 */
  function standing(style: StageStyle): { ground: number; foot: number; pivot: number; trees: { x: number; y: number; z: number }[]; anchor: number; lift: number } {
    const scene = tableWith([house], [trees], 'house');
    const { pass, parts } = solo(scene, 'house', style);
    const g = (parts.get('town') ?? [])[0];
    const ctx = ctxOf(scene, style);
    const materials = makeMaterials(style, town.materials);
    const planted = plantTrees(ctx, surveyWalls(ctx), materials.treeColours);
    materials.dispose();
    const strip = scene.strips.find((s) => s.id === 't-made-up') as SceneStrip;
    const own = kindFigure(house, style);
    if (!own) throw new Error('样式没有给小屋写它那一行');
    return {
      ground: groundY(pass, x, z),
      foot: (footOf(pass, house) as Vec3)[1],
      pivot: marksOf(g, 0).pivot[1],
      trees: planted.map((t) => ({ x: t.x, y: t.y, z: t.z })),
      anchor: anchorOf(strip, scene, R.samplers, R.coords, style, NEAR_D)[1],
      lift: own.lift,
    };
  }

  it('这一点在坡上：画出来的地形板比高程矮好几米（山高夸大四倍以后），立在哪一个上不是一回事', () => {
    expect(fieldY - plateY).toBeGreaterThan(4);
  });

  it('彩绘地形模型（写了 onPlate）：小屋的脚在地形板下面 1 米，模型上记着的脚就是它；挨着它的每棵树的脚在它那一点的地形板下面 2 米；题签的点从地形板起算', () => {
    expect(relief.onPlate).toBe(true);
    const s = standing(relief);
    expect(s.ground).toBeCloseTo(plateY, 6);
    expect(s.foot).toBeCloseTo(plateY - 1, 6);
    expect(s.pivot).toBeCloseTo(plateY - 1, 3);
    expect(s.trees.length).toBeGreaterThanOrEqual(3);
    for (const t of s.trees) expect(t.y).toBeCloseTo(R.coords.y(plate(t.x, t.z)) - 2, 3);
    expect(s.anchor).toBeCloseTo(plateY + s.lift, 3);
  });

  it('同一种样式拿掉 onPlate：样样照旧立在高程上（没有写它的样式一个数也不变）', () => {
    const s = standing({ ...relief, onPlate: undefined });
    expect(s.ground).toBeCloseTo(fieldY, 6);
    expect(s.foot).toBeCloseTo(fieldY - 1, 6);
    expect(s.pivot).toBeCloseTo(fieldY - 1, 3);
    expect(s.trees.length).toBeGreaterThanOrEqual(1);
    for (const t of s.trees) expect(t.y).toBeCloseTo(R.coords.y(R.samplers.height(t.x, t.z)) - 2, 3);
    expect(s.anchor).toBeCloseTo(fieldY + s.lift, 3);
  });
});

describe('位置写成一条线、写成两个点的摆件：线上的点原样到了那一家的造法手里（用编出来的一家）', { timeout: 60_000 }, () => {
  const row: LngLat[] = [
    [11.3285, 50.9795],
    [11.3291, 50.9797],
    [11.3299, 50.9796],
  ];
  const bridge: LngLat[] = [
    [11.3349, 50.9772],
    [11.3361, 50.9771],
  ];
  const things: SceneThing[] = [
    { id: 'bridge', name: '桥', kind: 'stone-bridge', line: bridge, params: { widthM: 6, arches: 2 }, ...GROUNDS, sourceIds: [] },
    { id: 'row', name: '一排房屋', kind: 'house-row', line: row, params: { depthM: 9, storeys: 2 }, ...GROUNDS, sourceIds: [] },
    block('b', { lengthM: 10, depthM: 7, storeys: 2 }),
  ];

  it('成排的房屋（一条线）和石桥（两个点）：造法各叫到一次，拿到的就是场景里写的那几个点和参数；照零件的表里的先后造；点换成沙盘里的位置是对的；造出来的东西算在模型里', async () => {
    const seen: { kind: ThingKind; id: string; line: LngLat[] | undefined; at: LngLat | undefined; params: SceneThing['params']; local: [number, number][] }[] = [];
    /** 编出来的造法：记下拿到的东西，在线上的每个点立一个小方块。 */
    const spy = (pass: Pass, thing: SceneThing): void => {
      const pts = (thing.line ?? []).map((q) => local(pass, q));
      seen.push({ kind: thing.kind, id: thing.id, line: thing.line, at: thing.at, params: thing.params, local: pts });
      const B = pass.bucket(thing.when).main;
      for (const [px, pz] of pts) B.add('town', box(6, 6, 6), T(px, groundY(pass, px, pz), pz));
    };
    const madeUp: KitFamily = { things: { ...town.things, 'house-row': spy, 'stone-bridge': spy }, trees: town.trees, materials: town.materials };
    const scene = tableWith(things);
    const heading = scene.sections[SECTION].heading;
    const level = scene.water.levels.values.normal;
    const models = buildModels(ctxOf(scene, relief, madeUp));
    await models.prepare([heading]);
    models.apply(heading, level, 2600);
    // 表里先有成排的房屋，再有单座的房屋，最后是石桥：场景里写的先后不管
    expect(seen.map((s) => s.id)).toEqual(['row', 'bridge']);
    expect(THING_KINDS.indexOf('house-row')).toBeLessThan(THING_KINDS.indexOf('stone-bridge'));
    expect([THING_PLACING['house-row'], THING_PLACING['stone-bridge'], THING_PLACING.block]).toEqual(['line', 'line', 'point']);
    const [gotRow, gotBridge] = seen;
    expect(gotRow.line).toEqual(row);
    expect(gotRow.at).toBeUndefined();
    expect(gotRow.params).toEqual({ depthM: 9, storeys: 2 });
    expect(gotBridge.line).toEqual(bridge);
    expect(gotBridge.line).toHaveLength(2);
    expect(gotBridge.params).toEqual({ widthM: 6, arches: 2 });
    for (const got of seen) {
      (got.line ?? []).forEach((q, i) => {
        const [x, z] = R.coords.toLocal(q);
        expect(got.local[i][0]).toBeCloseTo(x, 6);
        expect(got.local[i][1]).toBeCloseTo(z, 6);
        // 在沙盘里面
        expect(x).toBeGreaterThan(R.coords.x0);
        expect(x).toBeLessThan(R.coords.x1);
        expect(z).toBeGreaterThan(R.coords.z0);
        expect(z).toBeLessThan(R.coords.z1);
      });
    }
    // 五个小方块（每个 12 个三角形）和一座房屋都在显出来的模型里
    expect(models.triangles()).toBe(5 * 12 + 16);
    models.dispose();
  });

  it('真的那一家还没有造这两种：造模型的时候停下来，说缺的是哪一种', async () => {
    const scene = tableWith(things);
    const heading = scene.sections[SECTION].heading;
    const models = buildModels(ctxOf(scene));
    expect(() => models.apply(heading, scene.water.levels.values.normal, 2600)).toThrow(/house-row/);
    models.dispose();
    expect(Object.keys(town.things ?? {})).toEqual(['block']);
  });
});
