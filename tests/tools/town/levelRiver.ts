// 把河整平：做站点沙盘的地形文件时的一步（tests/tools/town-terrain.test.ts，npm run town:terrain）。只算数，只在 Node 里跑。
//
// 沙盘的水面是一整片平面（src/stage/three/water.ts），挖河也比着一个水位挖（src/stage/ground/fields.ts）。
// 河在沙盘里要是一头高一头低：水位照低的一头定，高的一头就挖成一道深沟；照高的一头定，低的一头就漫成一片湖。
// 前几座沙盘没有遇到，是因为它们的平地在整理的时候抹平了。河谷两边的坡要留着的沙盘（一座城在坡上）不能那样抹，
// 所以在做地形文件的时候先把河放平：从整张格子上减掉一张平缓的面，河的中线就都在一个高度上下，河谷的横断面是原来的样子。
//
// 做法：
//   1 河有多高：沿着河的中线每隔一段取一点，那一点的“河面”取它四周一小圈里今天最低的高
//     （河只有八到十米宽，高程一格二三十米，中线上读到的常是岸上的树和坡）；
//   2 河只往下流：把这一串数顺成一路不升的（相邻的几点要是后面高过前面，就取它们的平均），再沿着河匀一匀；
//   3 定一个高度 levelM：河上离一个指定的点（城）最近的那一点的高。那里一米也不减；
//   4 每一格减多少：河上各点“河面 − levelM”的加权平均，离得近的点权重大（权重 = 1 ÷（距离² + 半径²）²）。
//     这样的面处处平缓：离河远的地方慢慢靠到整条河的平均上去，最多也不超过河上最大的那个数。
//     头一遍匀出来的面在河拐弯、落得急的地方差一点，把差的那一点照同样的办法再匀几遍补上，
//     到河上每一点离 levelM 都不超过 withinM 为止（或者匀到 maxRounds 遍）。
//   减掉了多少，工具印出来，写进考证记录和场景文件的依据里。
// 试过更简单的一种：顺着河谷减一个平面（fitPlane）。河在范围里拐了一个直角的话，一个平面放不平它；工具把平面差多少也印出来。

import { alongLine, metresBetween, offsetM } from './terrainTool';
import type { LngLat } from './terrainTool';

// ---------------------------------------------------------------- 河有多高

/** 河上的一点：从线的起点量过来多少米，在哪，中线上今天的高，四周一小圈里最低的高，顺过以后的河面。 */
export interface RiverPoint {
  s: number;
  at: LngLat;
  centreM: number;
  lowM: number;
  riverM: number;
}

/** 一点四周 radiusM 米以内（每隔 stepM 米取一点，连它自己）最低的高。 */
export function lowestAround(at: LngLat, heightAt: (lng: number, lat: number) => number, radiusM: number, stepM: number): number {
  const kLat = 1 / 110_950;
  const kLng = 1 / (111_320 * Math.cos((at[1] * Math.PI) / 180));
  let low = heightAt(at[0], at[1]);
  const n = Math.floor(radiusM / stepM);
  for (let j = -n; j <= n; j++) {
    for (let i = -n; i <= n; i++) {
      if (Math.hypot(i, j) * stepM > radiusM) continue;
      const h = heightAt(at[0] + i * stepM * kLng, at[1] + j * stepM * kLat);
      if (h < low) low = h;
    }
  }
  return low;
}

/** 把一串数顺成一路不升的：后面高过前面的几点合起来取平均（合到不再高过前面为止）。 */
export function neverRising(values: readonly number[]): number[] {
  const blocks: { sum: number; n: number }[] = [];
  for (const v of values) {
    blocks.push({ sum: v, n: 1 });
    while (blocks.length >= 2) {
      const b = blocks[blocks.length - 1];
      const a = blocks[blocks.length - 2];
      if (b.sum / b.n <= a.sum / a.n) break;
      a.sum += b.sum;
      a.n += b.n;
      blocks.pop();
    }
  }
  return blocks.flatMap((b) => new Array<number>(b.n).fill(b.sum / b.n));
}

/** 沿着线匀一匀：每一点取它前后各 half 点的平均（两头的点少取几点）。一路不升的数匀过以后还是一路不升。 */
export function evenOut(values: readonly number[], half: number): number[] {
  return values.map((_, i) => {
    const reach = Math.min(half, i, values.length - 1 - i);
    let sum = 0;
    for (let k = i - reach; k <= i + reach; k++) sum += values[k];
    return sum / (2 * reach + 1);
  });
}

/** 怎么量河面。 */
export interface RiverReading {
  /** 沿着河每隔多少米取一点。 */
  stepM: number;
  /** 一点的“河面”取它四周多少米以内最低的高，圈里每隔多少米取一点。 */
  aroundM: number;
  aroundStepM: number;
  /** 顺过以后沿着河匀多长的一段（米，前后各一半）。 */
  evenM: number;
}

/** 平常用的量法：50 米一点，四周 90 米（每 30 米一点）里最低的，匀 600 米。 */
export const RIVER_READING: RiverReading = { stepM: 50, aroundM: 90, aroundStepM: 30, evenM: 600 };

/** 沿着河的中线（照水流的方向）量出河面：一路不升。 */
export function riverProfile(line: readonly LngLat[], heightAt: (lng: number, lat: number) => number, reading: RiverReading = RIVER_READING): RiverPoint[] {
  const points = alongLine(line, reading.stepM);
  const centre = points.map((p) => heightAt(p.at[0], p.at[1]));
  const low = points.map((p) => lowestAround(p.at, heightAt, reading.aroundM, reading.aroundStepM));
  const river = evenOut(neverRising(low), Math.max(0, Math.round(reading.evenM / 2 / reading.stepM)));
  return points.map((p, i) => ({ s: p.s, at: p.at, centreM: centre[i], lowM: low[i], riverM: river[i] }));
}

// ---------------------------------------------------------------- 减掉的那张面

/** 一张平缓的面：在任意一点上要减掉多少米（负数是垫高）。 */
export type TakenAt = (lng: number, lat: number) => number;

/** 河上各点带着一个数，匀成一张面：离得近的点权重大（1 ÷（距离² + 半径²）²）。 */
function spread(points: readonly LngLat[], values: readonly number[], radiusM: number): TakenAt {
  const origin = points[0];
  const local = points.map((p) => offsetM(origin, p));
  const r2 = radiusM * radiusM;
  return (lng, lat) => {
    const [x, y] = offsetM(origin, [lng, lat]);
    let sum = 0;
    let weights = 0;
    for (let i = 0; i < local.length; i++) {
      const d2 = (x - local[i][0]) ** 2 + (y - local[i][1]) ** 2 + r2;
      const w = 1 / (d2 * d2);
      sum += w * values[i];
      weights += w;
    }
    return sum / weights;
  };
}

/** 怎么放平。 */
export interface Levelling {
  /** 权重里的半径（米）：越大，面越平缓，河上差得越多、要补的遍数越多。 */
  radiusM: number;
  /** 放平以后，河上每一点离 levelM 不超过多少米。 */
  withinM: number;
  /** 最多匀几遍。 */
  maxRounds: number;
}

export const LEVELLING: Levelling = { radiusM: 700, withinM: 1, maxRounds: 8 };

/** 放平量到的数。 */
export interface LevelReport {
  /** 放平以后河在的高度（米），和它取自河上的哪一点。 */
  levelM: number;
  levelAt: RiverPoint;
  /** 匀了几遍。 */
  rounds: number;
  /** 放平以后，河面（顺过的）离 levelM 最低低多少、最高高多少（米）。 */
  after: { lowM: number; highM: number };
  /** 河上各点减掉了多少（米；负数是垫高了），先后同 profile。 */
  taken: number[];
  /** 减得最多和垫得最多的各是多少米。 */
  mostTakenM: number;
  mostRaisedM: number;
}

/**
 * 照河面做出要减掉的那张面。profile 是 riverProfile 量出来的；levelNear 是定高度的那一点（河上离它最近的一点的河面就是 levelM）。
 * 匀到河上每一点都在 withinM 以内，或者匀满 maxRounds 遍；匀满了还不在以内的，report.after 里看得出，叫它的人自己停下来说。
 */
export function levelRiver(profile: readonly RiverPoint[], levelNear: LngLat, how: Levelling = LEVELLING): { takenAt: TakenAt; report: LevelReport } {
  if (profile.length < 2) throw new Error('河的中线上不到两点，放不平');
  let nearest = profile[0];
  for (const p of profile) if (metresBetween(p.at, levelNear) < metresBetween(nearest.at, levelNear)) nearest = p;
  const levelM = nearest.riverM;
  const points = profile.map((p) => p.at);
  const want = profile.map((p) => p.riverM - levelM);
  const layers: TakenAt[] = [];
  const got = new Array<number>(profile.length).fill(0);
  let rounds = 0;
  const worst = (): number => Math.max(...want.map((w, i) => Math.abs(w - got[i])));
  while (rounds < how.maxRounds && (rounds === 0 || worst() > how.withinM)) {
    const layer = spread(points, want.map((w, i) => w - got[i]), how.radiusM);
    layers.push(layer);
    for (let i = 0; i < points.length; i++) got[i] += layer(points[i][0], points[i][1]);
    rounds += 1;
  }
  const takenAt: TakenAt = (lng, lat) => layers.reduce((sum, layer) => sum + layer(lng, lat), 0);
  const left = want.map((w, i) => w - got[i]);
  return {
    takenAt,
    report: {
      levelM,
      levelAt: nearest,
      rounds,
      after: { lowM: Math.min(...left), highM: Math.max(...left) },
      taken: got,
      mostTakenM: Math.max(...got),
      mostRaisedM: Math.max(...got.map((v) => -v)),
    },
  };
}

// ---------------------------------------------------------------- 试过的那一种：一个平面

/** 一个平面：高 = a + east × 往东的米数 + north × 往北的米数（米数从 origin 量起）。 */
export interface Plane {
  origin: LngLat;
  a: number;
  east: number;
  north: number;
}

export const planeAt = (plane: Plane, at: LngLat): number => {
  const [x, y] = offsetM(plane.origin, at);
  return plane.a + plane.east * x + plane.north * y;
};

/** 照最小二乘配一个平面：这些点（各带一个高）到平面的高差的平方和最小。点不到三个、或者都在一条直线上，停下来说。 */
export function fitPlane(origin: LngLat, points: readonly { at: LngLat; h: number }[]): Plane {
  let sx = 0;
  let sy = 0;
  let sh = 0;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  let sxh = 0;
  let syh = 0;
  const n = points.length;
  for (const p of points) {
    const [x, y] = offsetM(origin, p.at);
    sx += x;
    sy += y;
    sh += p.h;
    sxx += x * x;
    sxy += x * y;
    syy += y * y;
    sxh += x * p.h;
    syh += y * p.h;
  }
  // 三个未知数的方程：[n sx sy; sx sxx sxy; sy sxy syy] · [a, east, north] = [sh, sxh, syh]
  const det = n * (sxx * syy - sxy * sxy) - sx * (sx * syy - sxy * sy) + sy * (sx * sxy - sxx * sy);
  if (n < 3 || Math.abs(det) < 1e-6) throw new Error('这些点配不出一个平面（不到三点，或者都在一条直线上）');
  const a = (sh * (sxx * syy - sxy * sxy) - sx * (sxh * syy - sxy * syh) + sy * (sxh * sxy - sxx * syh)) / det;
  const east = (n * (sxh * syy - sxy * syh) - sh * (sx * syy - sxy * sy) + sy * (sx * syh - sxh * sy)) / det;
  const north = (n * (sxx * syh - sxh * sxy) - sx * (sx * syh - sxh * sy) + sh * (sx * sxy - sxx * sy)) / det;
  return { origin, a, east, north };
}

/** 照河面配一个平面，量出减掉它以后河面离平面最低低多少、最高高多少（米）。 */
export function planeLeaves(profile: readonly RiverPoint[]): { plane: Plane; lowM: number; highM: number } {
  const plane = fitPlane(profile[Math.floor(profile.length / 2)].at, profile.map((p) => ({ at: p.at, h: p.riverM })));
  const left = profile.map((p) => p.riverM - planeAt(plane, p.at));
  return { plane, lowM: Math.min(...left), highM: Math.max(...left) };
}
