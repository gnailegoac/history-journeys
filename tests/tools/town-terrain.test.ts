// 做站点沙盘的地形文件的工具：
//   npm run town:terrain   地形文件   content/figures/<人物>/scenes/<站>.terrain.bin
// 做好以后放进仓库，随场景文件一起走；发布的流程不重新做。这个文件不手改。
// 文件是什么样子、怎么做的，写在 tests/tools/town/terrainTool.ts 的开头；河怎么放平写在 tests/tools/town/levelRiver.ts 的开头。
//
// 给哪一座沙盘做：环境变量 TOWN_TABLE=<人物>/<场景文件的名字>（那张表 tests/tools/town/tables.ts 里只有一座的时候可以不写）。
// 这座沙盘自己的东西从两处来：那张表里它的一行（用哪几张瓦片，河照哪一条放平，顺手量哪几处的高），
// 和它的场景文件（范围、地形文件的格子和名字、河的中线）。
//
// 高程从磁盘上的地形瓦片里取样。瓦片是事先取好的，不进仓库，工具不连任何外面的服务：
//   TOWN_TILES  瓦片所在的文件夹（一个完整的路径，或者相对项目的根目录）；必须写。文件名是 <层>-<x>-<y>.png。
//   TOWN_OUT    做出来的文件放到这个文件夹，不动 content/。试做的时候用。
//
// 它是一个测试文件，因为这个项目是靠 vitest 在 Node 里跑 TypeScript 的（和 npm run bake、npm run route:terrain 一样）。
// 最下面“工具自己”那一组随 npm test 跑（package.json 的 test 里列着这个文件），用的是编出来的小瓦片，什么也不写；
// 上面真的做文件的那一组，只有用它自己的模式跑才做（vitest --mode town-terrain，或者环境变量 TOWN_MODE=terrain）。
//
// 步骤：读瓦片 → 拼 → 照格子取样 →（表里写了的话）量河面、把河放平 → 对一遍（大小、读回来一样、河放平了没有）→ 印出量到的数 →
// 和磁盘上的那一份比，字节一样就说“已经是新的”，什么也不写；不一样才写。

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contentKey } from '../../src/domain/contentKey';
import type { StopScene } from '../../src/domain/scene';
import { frameCoords } from '../../src/domain/sceneGeo';
import { decodePng, encodeRgbPng } from '../support/png';
import { LEVELLING, RIVER_READING, evenOut, fitPlane, levelRiver, lowestAround, neverRising, planeAt, planeLeaves, riverProfile } from './town/levelRiver';
import type { RiverPoint } from './town/levelRiver';
import { TOWN_TABLES, townTable } from './town/tables';
import type { TownTable } from './town/tables';
import { alongLine, gridAround, gridHeightAt, insideBox, latOf, lngOf, metresBetween, mosaicBounds, mosaicHeightAt, mosaicOf, mosaicPixel, offsetM, readTerrain, resample, takeOff, terrainBytes, terrariumHeights, thinLine } from './town/terrainTool';
import type { LatLngGrid, LngLat, Tile } from './town/terrainTool';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};

/** 这一次是不是来做文件的；随 npm test 跑的时候不是。 */
const MAKING = import.meta.env.MODE === 'town-terrain' || env.TOWN_MODE === 'terrain';

/** 项目的根目录：这个文件在 tests/tools/ 里，往上两层。 */
const ROOT = new URL('../../', import.meta.url);

const withCommas = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const m1 = (v: number): string => v.toFixed(1);

/** 一个文件夹的地址（以“/”结尾）：完整的路径照写，别的相对项目的根目录。 */
function folderUrl(path: string): URL {
  const tidy = path.split('\\').join('/').replace(/\/*$/, '/');
  return /^[A-Za-z]:\//.test(tidy) ? new URL(`file:///${tidy}`) : tidy.startsWith('/') ? new URL(`file://${tidy}`) : new URL(tidy, ROOT);
}

const scenesFolder = (table: TownTable): string => `content/figures/${table.figure}/scenes/`;

function readScene(table: TownTable): StopScene {
  return JSON.parse(new TextDecoder().decode(readFileSync(new URL(`${scenesFolder(table)}${table.scene}.json`, ROOT)))) as StopScene;
}

const gridOfScene = (scene: StopScene): LatLngGrid => {
  const { cols, rows, west, east, south, north } = scene.terrain;
  return { cols, rows, west, east, south, north };
};

/** 沙盘的范围，写成经纬度的四边。 */
function frameBox(scene: StopScene): { west: number; east: number; south: number; north: number } {
  const coords = frameCoords(scene.frame);
  const [west, north] = coords.toLngLat(coords.x0, coords.z0);
  const [east, south] = coords.toLngLat(coords.x1, coords.z1);
  return { west, east, south, north };
}

/** 一条河落在沙盘里的那一段，在 profile 里是第几点到第几点（都含）。 */
function insideFrame(profile: readonly RiverPoint[], box: { west: number; east: number; south: number; north: number }): { first: number; last: number } {
  const inside = (p: RiverPoint): boolean => p.at[0] >= box.west && p.at[0] <= box.east && p.at[1] >= box.south && p.at[1] <= box.north;
  const first = profile.findIndex(inside);
  let last = first;
  profile.forEach((p, i) => {
    if (inside(p)) last = i;
  });
  return { first, last };
}

/** 把一张小瓦片写成 Terrarium 的 PNG（编数据用）：高 + 32768 拆成红、绿、蓝三个字节。 */
function terrariumPng(heights: readonly number[], size: number): Uint8Array {
  const pixels = new Uint8Array(size * size * 3);
  heights.forEach((h, i) => {
    const v = h + 32768;
    pixels[i * 3] = Math.floor(v / 256);
    pixels[i * 3 + 1] = Math.floor(v) % 256;
    pixels[i * 3 + 2] = Math.round((v - Math.floor(v)) * 256);
  });
  return encodeRgbPng(pixels, size, size);
}

// ---------------------------------------------------------------- npm run town:terrain

describe.skipIf(!MAKING)('做站点沙盘的地形文件（npm run town:terrain）', () => {
  it('这座沙盘的 scenes/ 里的地形文件（TOWN_TABLE 说是哪一座；瓦片在 TOWN_TILES 说的文件夹里）', { timeout: 120_000 }, () => {
    const tag = '[站点沙盘·地形]';
    const say = (line: string): void => console.log(line);
    const { key, table } = townTable(env.TOWN_TABLE);
    if (!env.TOWN_TILES) throw new Error('没有写 TOWN_TILES：地形瓦片在哪个文件夹（瓦片是事先取好的，这个工具不去取）');
    const tilesDir = folderUrl(env.TOWN_TILES);
    const scene = readScene(table);
    const grid = gridOfScene(scene);
    const box = frameBox(scene);

    // 读瓦片，拼起来
    const tiles: Tile[] = [];
    for (let y = table.tiles.y[0]; y <= table.tiles.y[1]; y++) {
      for (let x = table.tiles.x[0]; x <= table.tiles.x[1]; x++) {
        const file = new URL(`${table.tiles.zoom}-${x}-${y}.png`, tilesDir);
        if (!existsSync(file)) throw new Error(`TOWN_TILES 说的文件夹里没有 ${table.tiles.zoom}-${x}-${y}.png`);
        const png = decodePng(readFileSync(file));
        if (png.width !== png.height) throw new Error(`瓦片 ${x}/${y} 不是正方形（${png.width} × ${png.height}）`);
        tiles.push({ x, y, size: png.width, heights: terrariumHeights(png.pixels, png.channels) });
      }
    }
    const mosaic = mosaicOf(table.tiles.zoom, tiles);
    const todayAt = mosaicHeightAt(mosaic);
    const covered = mosaicBounds(mosaic);
    expect(grid.west, '地形文件的西边要在瓦片盖住的范围里').toBeGreaterThanOrEqual(covered.west);
    expect(grid.east, '地形文件的东边要在瓦片盖住的范围里').toBeLessThanOrEqual(covered.east);
    expect(grid.south, '地形文件的南边要在瓦片盖住的范围里').toBeGreaterThanOrEqual(covered.south);
    expect(grid.north, '地形文件的北边要在瓦片盖住的范围里').toBeLessThanOrEqual(covered.north);

    const today = resample(grid, todayAt);
    const cellEast = metresBetween([lngOf(grid, 0), grid.south], [lngOf(grid, 1), grid.south]);
    const cellNorth = metresBetween([grid.west, latOf(grid, 0)], [grid.west, latOf(grid, 1)]);
    say(`${tag} 给 ${key} 做，格子照 ${scenesFolder(table)}${table.scene}.json 里 terrain 写的`);
    say(`  瓦片　　　第 ${mosaic.zoom} 层 ${tiles.length} 张（x ${table.tiles.x[0]}–${table.tiles.x[1]}，y ${table.tiles.y[0]}–${table.tiles.y[1]}），拼起来 ${mosaic.width} × ${mosaic.height} 点`);
    say(`  做出来　　${grid.cols} 列 × ${grid.rows} 行，每格东西 ${m1(cellEast)} 米、南北 ${m1(cellNorth)} 米；西 ${grid.west}、东 ${grid.east}、南 ${grid.south}、北 ${grid.north}；分米，低位在前，第 0 行最北`);

    // 今天的高：沙盘里最低、最高的一格，四条边上最高的一点
    let low = { m: Infinity, at: [0, 0] as LngLat };
    let high = { m: -Infinity, at: [0, 0] as LngLat };
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const at: LngLat = [lngOf(grid, c), latOf(grid, r)];
        if (at[0] < box.west || at[0] > box.east || at[1] < box.south || at[1] > box.north) continue;
        const m = today[r * grid.cols + c];
        if (m < low.m) low = { m, at };
        if (m > high.m) high = { m, at };
      }
    }
    const where = (at: LngLat): string => `东经 ${at[0].toFixed(4)}、北纬 ${at[1].toFixed(4)}`;
    say(`  今天的高　沙盘里最低的一格 ${m1(low.m)} 米（${where(low.at)}），最高的一格 ${m1(high.m)} 米（${where(high.at)}）`);
    const edges: [string, LngLat, LngLat][] = [
      ['西边', [box.west, box.north], [box.west, box.south]],
      ['北边', [box.west, box.north], [box.east, box.north]],
      ['东边', [box.east, box.north], [box.east, box.south]],
      ['南边', [box.west, box.south], [box.east, box.south]],
    ];
    for (const [name, a, b] of edges) {
      const along = alongLine([a, b], 50).map((p) => ({ at: p.at, m: todayAt(p.at[0], p.at[1]) }));
      const top = along.reduce((best, p) => (p.m > best.m ? p : best));
      const bottom = along.reduce((best, p) => (p.m < best.m ? p : best));
      say(`  　　　　　${name}上最高 ${m1(top.m)} 米（${where(top.at)}），最低 ${m1(bottom.m)} 米`);
    }

    // 河：量河面，放平
    let heights = today;
    let takenAt: (lng: number, lat: number) => number = () => 0;
    if (table.level) {
      const river = scene.water.rivers.find((r) => r.id === table.level?.river);
      if (!river) throw new Error(`那张表里写的河 ${table.level.river}，场景文件里没有`);
      const line = insideBox(river.line, { west: grid.west, east: grid.east, south: grid.south, north: grid.north });
      const profile = riverProfile(line, todayAt);
      const { first, last } = insideFrame(profile, box);
      expect(first, '河的中线要有一段在沙盘里').toBeGreaterThanOrEqual(0);
      const s0 = profile[first].s;
      const enter = profile[first];
      const leave = profile[last];
      say(`  河（${river.id}）中线在地形文件的范围里 ${m1(profile[profile.length - 1].s / 1000)} 公里，在沙盘里 ${m1((leave.s - s0) / 1000)} 公里；量法：每 ${RIVER_READING.stepM} 米一点，取四周 ${RIVER_READING.aroundM} 米里最低的，顺成一路不升，匀 ${RIVER_READING.evenM} 米`);
      say(`  河面　　　进沙盘 ${m1(enter.riverM)} 米，出沙盘 ${m1(leave.riverM)} 米，落了 ${m1(enter.riverM - leave.riverM)} 米（中线上直接读：${m1(enter.centreM)} 到 ${m1(leave.centreM)} 米）`);
      say('  纵剖面　　从进沙盘的地方量起每 250 米：米数　东经　北纬　中线上的高　四周最低　河面');
      const every = Math.round(250 / RIVER_READING.stepM);
      for (let i = first; i <= last; i += every) {
        const p = profile[i];
        say(`  　　　　　${String(Math.round(p.s - s0)).padStart(6)}　${p.at[0].toFixed(5)}　${p.at[1].toFixed(5)}　${m1(p.centreM)}　${m1(p.lowM)}　${m1(p.riverM)}`);
      }
      const plane = planeLeaves(profile.slice(first, last + 1));
      say(`  一个平面　照沙盘里的河面配一个平面减掉，河面还差 ${m1(plane.lowM)} 到 +${m1(plane.highM)} 米：放不平`);
      const levelled = levelRiver(profile, table.level.near);
      const { report } = levelled;
      takenAt = levelled.takenAt;
      say(`  放平　　　高度 ${m1(report.levelM)} 米（河上离 ${where(table.level.near)} 最近的一点，在 ${where(report.levelAt.at)}）；权重的半径 ${LEVELLING.radiusM} 米，匀了 ${report.rounds} 遍`);
      say(`  　　　　　放平以后河面离这个高度 ${report.after.lowM.toFixed(2)} 到 +${report.after.highM.toFixed(2)} 米（要在 ±${table.level.withinM} 米以内）`);
      expect(Math.max(-report.after.lowM, report.after.highM), '放平以后河面离那个高度差得太多').toBeLessThanOrEqual(table.level.withinM);
      say(`  减掉的　　河进沙盘的地方减 ${m1(report.taken[first])} 米，出沙盘的地方${report.taken[last] < 0 ? `垫高 ${m1(-report.taken[last])}` : `减 ${m1(report.taken[last])}`} 米；河上减得最多 ${m1(report.mostTakenM)} 米，垫得最多 ${m1(report.mostRaisedM)} 米`);
      const corner = (name: string, at: LngLat): string => `${name} ${m1(takenAt(at[0], at[1]))}`;
      say(`  　　　　　沙盘四个角（正数是减，负数是垫高）：${corner('西北', [box.west, box.north])}、${corner('东北', [box.east, box.north])}、${corner('西南', [box.west, box.south])}、${corner('东南', [box.east, box.south])} 米`);
      heights = takeOff(grid, today, takenAt);
      // 减掉的那张面最陡的地方
      let steepest = 0;
      for (let r = 1; r < grid.rows - 1; r++) {
        for (let c = 1; c < grid.cols - 1; c++) {
          const k = r * grid.cols + c;
          const dx = (today[k + 1] - heights[k + 1] - (today[k - 1] - heights[k - 1])) / (2 * cellEast);
          const dy = (today[k + grid.cols] - heights[k + grid.cols] - (today[k - grid.cols] - heights[k - grid.cols])) / (2 * cellNorth);
          steepest = Math.max(steepest, Math.hypot(dx, dy));
        }
      }
      say(`  　　　　　这张面最陡的地方每公里 ${m1(steepest * 1000)} 米`);
    }

    const bytes = terrainBytes(heights);
    // 对一遍
    expect(bytes.length).toBe(grid.cols * grid.rows * 2);
    const back = readTerrain(grid, bytes);
    for (let k = 0; k < heights.length; k++) if (Math.abs(back[k] - heights[k]) > 0.0501) expect.fail(`第 ${k} 格：算出来 ${heights[k]} 米，写进文件再读回来是 ${back[k]} 米`);
    const fileAt = gridHeightAt(grid, back);
    say('  量的几处　名字　今天的高　减掉的（负数是垫高）　文件里的高');
    for (const reading of table.readings) {
      const [lng, lat] = reading.at;
      say(`  　　　　　${reading.name}　${m1(todayAt(lng, lat))}　${m1(takenAt(lng, lat))}　${m1(fileAt(lng, lat))}`);
    }
    let min = Infinity;
    let max = -Infinity;
    for (const v of back) {
      if (v < min) min = v;
      if (v > max) max = v;
    }
    say(`  文件　　　${withCommas(bytes.length)} 字节，里面最低 ${m1(min)} 米、最高 ${m1(max)} 米，记号 ${contentKey(bytes)}`);

    const outDir = env.TOWN_OUT ? folderUrl(env.TOWN_OUT) : new URL(scenesFolder(table), ROOT);
    const target = new URL(scene.terrain.file, outDir);
    const old = existsSync(target) ? readFileSync(target) : null;
    const fresh = old !== null && old.length === bytes.length && old.every((byte, i) => byte === bytes[i]);
    if (!fresh) {
      mkdirSync(outDir, { recursive: true });
      writeFileSync(target, bytes);
    }
    say(`${tag} ${env.TOWN_OUT ? 'TOWN_OUT 指的文件夹里的 ' : scenesFolder(table)}${scene.terrain.file}：${fresh ? '已经是新的，什么也没写' : old ? '写好了（换掉了旧的）' : '写好了（以前没有）'}。`);
  });
});

// ---------------------------------------------------------------- 工具自己

describe('做站点沙盘的地形文件的工具自己（用编出来的小瓦片，什么也不写）', () => {
  it('只有用自己的模式跑（--mode town-terrain，或者 TOWN_MODE=terrain）才真的做', () => {
    expect(typeof import.meta.env.MODE).toBe('string');
    if (import.meta.env.MODE !== 'town-terrain' && env.TOWN_MODE !== 'terrain') expect(MAKING).toBe(false);
    if (import.meta.env.MODE === 'town-terrain') expect(MAKING).toBe(true);
  });

  describe('瓦片', () => {
    it('一张 Terrarium 瓦片：高 = 红 × 256 + 绿 + 蓝 ÷ 256 − 32768；写成 PNG 再读回来是原来的高', () => {
      const heights = [0, 1, 255.5, 256, 214.25, 482.75, -7.5, 8848, 193.71875, 300, 301, 302, 303, 304, 305, 306];
      const png = decodePng(terrariumPng(heights, 4));
      expect(png.channels).toBe(3);
      expect([...terrariumHeights(png.pixels, png.channels)]).toEqual(heights);
      // 带透明的彩色也读得了；灰度的不是地形瓦片
      const rgba = new Uint8Array([128, 214, 64, 255]);
      expect([...terrariumHeights(rgba, 4)]).toEqual([214.25]);
      expect(() => terrariumHeights(new Uint8Array(16), 1)).toThrow(/彩色/);
    });

    it('拼：瓦片各在自己的位置上；缺一张、多一张、边长不一样都停下来说', () => {
      const tile = (x: number, y: number, base: number): Tile => ({ x, y, size: 2, heights: Float32Array.from([base, base + 1, base + 2, base + 3]) });
      const mosaic = mosaicOf(12, [tile(2176, 1371, 20), tile(2175, 1370, 0), tile(2176, 1370, 10), tile(2175, 1371, 30)]);
      expect([mosaic.x0, mosaic.y0, mosaic.cols, mosaic.rows, mosaic.width, mosaic.height]).toEqual([2175, 1370, 2, 2, 4, 4]);
      expect([...mosaic.heights]).toEqual([0, 1, 10, 11, 2, 3, 12, 13, 30, 31, 20, 21, 32, 33, 22, 23]);
      expect(() => mosaicOf(12, [tile(2175, 1370, 0), tile(2176, 1371, 0)])).toThrow(/排不成一个长方形/);
      expect(() => mosaicOf(12, [tile(2175, 1370, 0), tile(2175, 1370, 0)])).toThrow(/排不成一个长方形|有两张/);
      expect(() => mosaicOf(12, [tile(2175, 1370, 0), { x: 2176, y: 1370, size: 4, heights: new Float32Array(16) }])).toThrow(/边长/);
      expect(() => mosaicOf(12, [])).toThrow(/一张地形瓦片也没有/);
    });

    it('经纬度落在哪个点上：第 12 层的 2176/1371 这一张盖着魏玛；点的正中读到的就是那一点，两点之间匀开，出了图停下来说', () => {
      // 一张 4 × 4 的小瓦片：高 = 100 + 10 × 列 + 行
      const heights = Float32Array.from({ length: 16 }, (_, i) => 100 + 10 * (i % 4) + Math.floor(i / 4));
      const mosaic = mosaicOf(12, [{ x: 2176, y: 1371, size: 4, heights }]);
      const bounds = mosaicBounds(mosaic);
      // 一张瓦片在这一层是 360 ÷ 4096 度宽；魏玛的集市广场（东经 11.3292、北纬 50.9793）在这一张里
      const tileWest = (2176 / 4096) * 360 - 180;
      const tileEast = (2177 / 4096) * 360 - 180;
      expect(tileWest).toBeLessThan(11.3292);
      expect(tileEast).toBeGreaterThan(11.3292);
      const [marketX, marketY] = mosaicPixel(mosaic, 11.3292, 50.9793);
      expect(marketX).toBeGreaterThan(0);
      expect(marketX).toBeLessThan(4);
      expect(marketY).toBeGreaterThan(0);
      expect(marketY).toBeLessThan(4);
      // 盖住的范围量到最外一圈点的正中：比瓦片的边往里半个点
      expect(bounds.west).toBeCloseTo(tileWest + (tileEast - tileWest) / 8, 9);
      expect(bounds.east).toBeCloseTo(tileEast - (tileEast - tileWest) / 8, 9);
      const [px] = mosaicPixel(mosaic, tileWest + (360 / 4096) * 0.375, bounds.north);
      expect(px).toBeCloseTo(1.5, 6);
      const at = mosaicHeightAt(mosaic);
      // 最西北那一点的正中：bounds 的西北角
      expect(at(bounds.west, bounds.north)).toBeCloseTo(100, 4);
      expect(at(bounds.east, bounds.south)).toBeCloseTo(133, 4);
      // 东西正中：列 1.5 → 115；这一行是第 0 行
      expect(at((bounds.west + bounds.east) / 2, bounds.north)).toBeCloseTo(115, 3);
      expect(() => at(bounds.west - 0.01, bounds.north)).toThrow(/不在这几张地形瓦片里/);
    });
  });

  describe('地形文件的格子', () => {
    it('一个范围四边各多出 900 米、每格 60 米：魏玛那座沙盘的格子就是这样来的，和场景文件里写的一样', () => {
      const box = { west: 11.267, east: 11.376, south: 50.9403, north: 51.0397 };
      const grid = gridAround(box, 900, 60);
      expect(grid).toEqual({ cols: 158, rows: 215, west: 11.2542, east: 11.3888, south: 50.9322, north: 51.0478 });
      expect(lngOf(grid, 0)).toBe(grid.west);
      expect(lngOf(grid, grid.cols - 1)).toBeCloseTo(grid.east, 10);
      expect(latOf(grid, 0)).toBe(grid.north);
      expect(latOf(grid, grid.rows - 1)).toBeCloseTo(grid.south, 10);
      // 每格 60 米上下
      expect(metresBetween([lngOf(grid, 0), 50.99], [lngOf(grid, 1), 50.99])).toBeGreaterThan(59);
      expect(metresBetween([lngOf(grid, 0), 50.99], [lngOf(grid, 1), 50.99])).toBeLessThan(61);
      const scene = readScene(TOWN_TABLES['goethe/weimar-1']);
      expect(gridOfScene(scene)).toEqual(grid);
      // 上面写的那个范围就是场景文件里沙盘的四边，取到小数点后四位（差不出十来米）：场景里的范围改了，这里通不过，跟着改
      const frame = frameBox(scene);
      expect(Math.abs(frame.west - box.west)).toBeLessThan(0.00015);
      expect(Math.abs(frame.east - box.east)).toBeLessThan(0.00015);
      expect(Math.abs(frame.south - box.south)).toBeLessThan(0.00015);
      expect(Math.abs(frame.north - box.north)).toBeLessThan(0.00015);
    });

    it('取样、写成字节、读回来：分米，低位在前，第 0 行最北；装不下的高停下来说', () => {
      const grid: LatLngGrid = { cols: 3, rows: 2, west: 11, east: 11.002, south: 51, north: 51.001 };
      const heights = resample(grid, (lng, lat) => 200 + (lng - 11) * 10_000 + (lat - 51) * 100_000);
      expect([...heights].map((v) => Math.round(v))).toEqual([300, 310, 320, 200, 210, 220]);
      const bytes = terrainBytes(Float32Array.from([214.44, 214.46, -3.21, 0, 3276.7, -3276.8]));
      expect(bytes.length).toBe(12);
      expect([bytes[0], bytes[1]]).toEqual([2144 & 0xff, 2144 >> 8]);
      expect([...readTerrain(grid, bytes)].map((v) => Math.round(v * 10))).toEqual([2144, 2145, -32, 0, 32767, -32768]);
      expect(() => terrainBytes(Float32Array.from([3276.8]))).toThrow(/装不下/);
      expect(() => readTerrain(grid, new Uint8Array(10))).toThrow(/应该是 12 字节/);
      // 在格子上取数：格点上是那一格，两格正中是平均，出了格子取边上的值
      const at = gridHeightAt(grid, Float32Array.from([0, 10, 20, 100, 110, 120]));
      expect(at(11, 51.001)).toBeCloseTo(0, 6);
      expect(at(11.0005, 51.001)).toBeCloseTo(5, 4);
      expect(at(11.001, 51.0005)).toBeCloseTo(60, 4);
      expect(at(10.9, 51.5)).toBeCloseTo(0, 6);
      // 减掉一张面
      expect([...takeOff(grid, Float32Array.from([10, 10, 10, 10, 10, 10]), (lng) => (lng - 11) * 1000)].map((v) => Math.round(v * 10) / 10)).toEqual([10, 9, 8, 10, 9, 8]);
    });
  });

  describe('线', () => {
    const line: LngLat[] = [[11.3, 50.9], [11.3, 50.91], [11.3, 50.92], [11.31, 50.92], [11.32, 50.92]];

    it('两点之间多少米；一点比另一点往东、往北多少米', () => {
      expect(metresBetween([11.3, 50.9], [11.3, 50.91])).toBeCloseTo(1109.5, 1);
      const [east, north] = offsetM([11.3, 50.9], [11.31, 50.91]);
      expect(north).toBeCloseTo(1109.5, 1);
      expect(east).toBeCloseTo(1113.2 * Math.cos((50.9 * Math.PI) / 180), 1);
    });

    it('落在一个范围里的那一段：从头一次进去到最后一次出来', () => {
      expect(insideBox(line, { west: 11.29, east: 11.305, south: 50.905, north: 50.93 })).toEqual([[11.3, 50.91], [11.3, 50.92]]);
      expect(insideBox(line, { west: 12, east: 13, south: 50, north: 51 })).toEqual([]);
    });

    it('沿着线每隔一段取一点：头一点是起点，最后一点是终点，中间隔得一样远', () => {
      const points = alongLine(line, 500);
      expect(points[0]).toEqual({ s: 0, at: [11.3, 50.9] });
      expect(points[1].s).toBe(500);
      expect(points[1].at[1]).toBeCloseTo(50.9 + 500 / 110_950, 8);
      const total = 2 * 1109.5 + 2 * metresBetween([11.3, 50.92], [11.31, 50.92]);
      expect(points[points.length - 1].s).toBeCloseTo(total, 1);
      expect(points[points.length - 1].at).toEqual([11.32, 50.92]);
      for (let i = 2; i < points.length - 1; i++) expect(points[i].s - points[i - 1].s).toBe(500);
      expect(alongLine([], 100)).toEqual([]);
    });

    it('抽稀：一条直线上的点去掉，拐角留着，头尾留着；离原来的线不超过说的那么多米', () => {
      expect(thinLine(line, 5)).toEqual([[11.3, 50.9], [11.3, 50.92], [11.32, 50.92]]);
      const wavy: LngLat[] = Array.from({ length: 41 }, (_, i): LngLat => [11.3 + i * 0.0005, 50.9 + 0.0001 * Math.sin(i / 3)]);
      const thin = thinLine(wavy, 4);
      expect(thin.length).toBeLessThan(wavy.length);
      expect(thin[0]).toEqual(wavy[0]);
      expect(thin[thin.length - 1]).toEqual(wavy[wavy.length - 1]);
      // 原来的每一点离抽稀以后的线都不超过 4 米（照最近的一段量）
      const [ox, oy] = [wavy[0][0], wavy[0][1]];
      const local = (p: LngLat): [number, number] => offsetM([ox, oy], p);
      for (const p of wavy) {
        const [px, py] = local(p);
        let nearest = Infinity;
        for (let i = 1; i < thin.length; i++) {
          const [ax, ay] = local(thin[i - 1]);
          const [bx, by] = local(thin[i]);
          const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
          nearest = Math.min(nearest, Math.hypot(px - (ax + (bx - ax) * t), py - (ay + (by - ay) * t)));
        }
        expect(nearest).toBeLessThanOrEqual(4.01);
      }
    });
  });

  describe('把河放平（用编出来的一条河谷）', () => {
    // 一条拐了直角的河：先往北 3 公里，再往东 3 公里；河面从 220 米落到 200 米。河谷是一个 V 字：离河每远 1 米高 0.1 米。
    const A: LngLat = [11.3, 50.95];
    const kLat = 1 / 110_950;
    const kLng = 1 / (111_320 * Math.cos((50.95 * Math.PI) / 180));
    const corner: LngLat = [A[0], A[1] + 3000 * kLat];
    const end: LngLat = [A[0] + 3000 * kLng, corner[1]];
    const river: LngLat[] = [A, corner, end];
    /** 离河多远、最近的那一点从起点量过来多少米。 */
    const nearestOnRiver = (lng: number, lat: number): { d: number; s: number } => {
      const [x, y] = offsetM(A, [lng, lat]);
      // 第一段：x = 0，y 从 0 到 3000；第二段：y = 3000，x 从 0 到 3000
      const y1 = Math.max(0, Math.min(3000, y));
      const d1 = Math.hypot(x, y - y1);
      const x2 = Math.max(0, Math.min(3000, x));
      const d2 = Math.hypot(x - x2, y - 3000);
      return d1 <= d2 ? { d: d1, s: y1 } : { d: d2, s: 3000 + x2 };
    };
    const valley = (lng: number, lat: number): number => {
      const { d, s } = nearestOnRiver(lng, lat);
      return 220 - (20 * s) / 6000 + 0.1 * d;
    };

    it('一点四周最低的高；一串数顺成一路不升；匀过以后还是一路不升', () => {
      // 河岸上 60 米远的一点，四周 90 米里最低的是河
      const beside: LngLat = [A[0] + 60 * kLng, A[1] + 1000 * kLat];
      expect(valley(beside[0], beside[1])).toBeCloseTo(220 - 20 / 6 + 6, 1);
      expect(lowestAround(beside, valley, 90, 30)).toBeCloseTo(220 - 20 / 6, 0);
      expect(neverRising([5, 4, 6, 3])).toEqual([5, 5, 5, 3]);
      expect(neverRising([3, 2, 1])).toEqual([3, 2, 1]);
      expect(neverRising([1, 2, 3])).toEqual([2, 2, 2]);
      const even = evenOut([10, 10, 10, 4, 4, 4, 1], 1);
      expect(even[0]).toBe(10);
      expect(even[even.length - 1]).toBe(1);
      for (let i = 1; i < even.length; i++) expect(even[i]).toBeLessThanOrEqual(even[i - 1]);
    });

    it('量出来的河面一路不升，两头差二十米；一个平面放得平拐一个弯的河，放不平又拐回来的河', () => {
      const profile = riverProfile(river, valley);
      expect(profile.length).toBe(121);
      for (let i = 1; i < profile.length; i++) expect(profile[i].riverM).toBeLessThanOrEqual(profile[i - 1].riverM + 1e-9);
      expect(profile[0].riverM - profile[profile.length - 1].riverM).toBeGreaterThan(18);
      expect(profile[0].riverM - profile[profile.length - 1].riverM).toBeLessThan(20.01);
      // 往北一段、往东一段：往北每米落多少、往东每米落多少各是一个数，一个平面正好放得平
      const plane = planeLeaves(profile);
      expect(Math.max(-plane.lowM, plane.highM)).toBeLessThan(1);
      // 往北 2 公里、往东 2 公里、再往南 2 公里，一路往下落：往北的一段和往南的一段要平面朝两个相反的方向斜，放不平
      const back: RiverPoint[] = Array.from({ length: 121 }, (_, i): RiverPoint => {
        const s = i * 50;
        const east = s <= 2000 ? 0 : s <= 4000 ? s - 2000 : 2000;
        const north = s <= 2000 ? s : s <= 4000 ? 2000 : 6000 - s;
        const level = 220 - s / 300;
        return { s, at: [A[0] + east * kLng, A[1] + north * kLat], centreM: level, lowM: level, riverM: level };
      });
      const second = planeLeaves(back);
      expect(Math.max(-second.lowM, second.highM)).toBeGreaterThan(1.5);
    });

    it('放平以后：河面都在一个高度上下一米以内，定高度的那一点上一米也不减，河谷的横断面是原来的样子', () => {
      const profile = riverProfile(river, valley);
      const near: LngLat = [A[0], A[1] + 1500 * kLat];
      const { takenAt, report } = levelRiver(profile, near);
      expect(report.levelM).toBeCloseTo(215, 0);
      expect(Math.max(-report.after.lowM, report.after.highM)).toBeLessThanOrEqual(LEVELLING.withinM);
      expect(report.rounds).toBeLessThanOrEqual(LEVELLING.maxRounds);
      expect(Math.abs(takenAt(near[0], near[1]))).toBeLessThan(1);
      // 上游减，下游垫
      expect(takenAt(A[0], A[1])).toBeGreaterThan(3.5);
      expect(takenAt(end[0], end[1])).toBeLessThan(-13.5);
      // 减掉的数最多不超过河上最大的那个数
      expect(report.mostTakenM).toBeLessThanOrEqual(5 + LEVELLING.withinM);
      expect(report.mostRaisedM).toBeLessThanOrEqual(15 + LEVELLING.withinM);
      // 河上每一点：减掉以后离 levelM 不到一米多一点（河面是顺过、匀过的，中线上直接读的差不到哪去）
      for (const p of profile) expect(Math.abs(valley(p.at[0], p.at[1]) - takenAt(p.at[0], p.at[1]) - report.levelM)).toBeLessThan(1.6);
      // 横断面：河上一点和它正东 300 米的坡上一点，本来差 30 米；放平以后还差 30 米上下（这张面平缓，300 米里变不了两米）
      for (const metres of [500, 1500, 2500]) {
        const onRiver: LngLat = [A[0], A[1] + metres * kLat];
        const onSlope: LngLat = [A[0] - 300 * kLng, onRiver[1]];
        const before = valley(onSlope[0], onSlope[1]) - valley(onRiver[0], onRiver[1]);
        const after = before - (takenAt(onSlope[0], onSlope[1]) - takenAt(onRiver[0], onRiver[1]));
        expect(before).toBeCloseTo(30, 6);
        expect(Math.abs(after - 30)).toBeLessThan(2);
      }
      // 不放平（一遍也不匀，就是什么也不减）的话，河上两头差着二十米：上面那几条一条也过不了
      const flat = profile.map((p) => valley(p.at[0], p.at[1]));
      expect(Math.max(...flat) - Math.min(...flat)).toBeGreaterThan(18);
    });

    it('配平面：点正好在一个平面上时配出来就是它；点都在一条直线上配不出来', () => {
      const origin: LngLat = [11.3, 50.95];
      const truth = { origin, a: 210, east: -0.002, north: 0.003 };
      const points = [[11.3, 50.95], [11.31, 50.95], [11.3, 50.96], [11.32, 50.97], [11.29, 50.94]].map((p) => ({ at: p as LngLat, h: planeAt(truth, p as LngLat) }));
      const plane = fitPlane(origin, points);
      expect(plane.a).toBeCloseTo(210, 6);
      expect(plane.east).toBeCloseTo(-0.002, 8);
      expect(plane.north).toBeCloseTo(0.003, 8);
      expect(() => fitPlane(origin, [{ at: [11.3, 50.95], h: 1 }, { at: [11.31, 50.95], h: 2 }, { at: [11.32, 50.95], h: 3 }])).toThrow(/配不出一个平面/);
    });
  });

  describe('给哪一座沙盘做（TOWN_TABLE 和那张表）', () => {
    const row: TownTable = { figure: 'someone', scene: 'town', tiles: { zoom: 12, x: [1, 1], y: [2, 2] }, readings: [] };

    it('写了就用它；没写而表里只有一座，就是它；没写而表里不止一座、写的不在表里，都停下来说', () => {
      expect(townTable('a/town', { 'a/town': row }).key).toBe('a/town');
      expect(townTable(undefined, { 'a/town': row }).key).toBe('a/town');
      expect(() => townTable(undefined, { 'a/town': row, 'b/town': row })).toThrow(/用 TOWN_TABLE 说给哪一座做/);
      expect(() => townTable('c/town', { 'a/town': row })).toThrow(/表里没有它/);
    });

    it.each(Object.keys(TOWN_TABLES))('那张表里的 %s：场景文件在，名字对得上；要放平的那条河场景里有，定高度的那一点、量的几处都在沙盘里', (key) => {
      const table = TOWN_TABLES[key];
      expect(key).toBe(`${table.figure}/${table.scene}`);
      const scene = readScene(table);
      expect(scene.stopId).toBe(table.scene);
      const coords = frameCoords(scene.frame);
      if (table.level) {
        expect(scene.water.rivers.map((r) => r.id)).toContain(table.level.river);
        expect(coords.inside(table.level.near)).toBe(true);
        expect(table.level.withinM).toBeGreaterThan(0);
      }
      for (const reading of table.readings) expect(coords.inside(reading.at), reading.name).toBe(true);
      expect(table.tiles.x[0]).toBeLessThanOrEqual(table.tiles.x[1]);
      expect(table.tiles.y[0]).toBeLessThanOrEqual(table.tiles.y[1]);
    });

    it.each(Object.keys(TOWN_TABLES).filter((key) => TOWN_TABLES[key].level))('content/ 里 %s 做好的地形文件：照它量，河在沙盘里是放平了的', (key) => {
      const table = TOWN_TABLES[key];
      const scene = readScene(table);
      const grid = gridOfScene(scene);
      const bytes = readFileSync(new URL(`${scenesFolder(table)}${scene.terrain.file}`, ROOT));
      const at = gridHeightAt(grid, readTerrain(grid, bytes));
      const river = scene.water.rivers.find((r) => r.id === table.level?.river);
      if (!river || !table.level) throw new Error('没有那条河');
      const profile = riverProfile(insideBox(river.line, grid), at);
      const { first, last } = insideFrame(profile, frameBox(scene));
      const inFrame = profile.slice(first, last + 1);
      // 河面（顺过、匀过的）从进沙盘到出沙盘：最高最低差不过放平的时候自己守的那个数（LEVELLING.withinM）的两倍，
      // 表里这座沙盘写的 withinM 要是更小，照更小的算
      const levels = inFrame.map((p) => p.riverM);
      expect(Math.max(...levels) - Math.min(...levels)).toBeLessThanOrEqual(2 * Math.min(LEVELLING.withinM, table.level.withinM));
      // 平时的水位在这条河面下面：河上哪一点四周最低的地面都不在水位以下一米多
      const normal = scene.water.levels.values.normal;
      expect(normal).toBeLessThan(Math.min(...levels));
      expect(Math.min(...levels) - normal).toBeLessThanOrEqual(3);
    });
  });
});
