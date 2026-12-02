// 做站点沙盘的地形文件要用的几样。用它们的是 tests/tools/town-terrain.test.ts（npm run town:terrain）；只在 Node 里跑。
//
// 地形文件 content/figures/<人物>/scenes/<站>.terrain.bin 是一张经纬度的格子（docs/data-spec.md“地形（terrain）”）：
//   多少列、多少行、四边在哪，照场景文件里 terrain 那一块写的做；两头都正好落在格点上；
//   每格一个 16 位整数（低位在前），单位是分米；逐行存，第 0 行最北，第 0 列最西。
//
// 高程从磁盘上的地形瓦片里取样（Mapzen 的 Terrarium 瓦片，PNG：一个点的高 = 红 × 256 + 绿 + 蓝 ÷ 256 − 32768，米）。
// 瓦片是谁事先取好、放在一个文件夹里的（文件名 <层>-<x>-<y>.png），这里只读文件：不连任何外面的服务，瓦片也不进仓库。
//
// 还有一样：把河整平（沙盘的水面是一整片平面，河从进沙盘到出沙盘落得多的沙盘要先把河放平）。那一步在 ./levelRiver.ts。

export type LngLat = [number, number];

// ---------------------------------------------------------------- 瓦片

/** 一张瓦片：第几列、第几行（瓦片的 x、y），边长多少个点，每个点的高（米，逐行存，第 0 行最北）。 */
export interface Tile {
  x: number;
  y: number;
  size: number;
  heights: Float32Array;
}

/** 把一张 Terrarium 瓦片的像素读成高（米）。channels 是每个点几个字节（3 彩色，4 彩色带透明）；别的读不了。 */
export function terrariumHeights(pixels: Uint8Array, channels: number): Float32Array {
  if (channels !== 3 && channels !== 4) throw new Error(`地形瓦片要是彩色的 PNG（每个点 3 或 4 个字节），这一张每个点 ${channels} 个字节`);
  const n = pixels.length / channels;
  if (!Number.isInteger(n)) throw new Error('地形瓦片的像素不是整数个点');
  const heights = new Float32Array(n);
  for (let i = 0; i < n; i++) heights[i] = pixels[i * channels] * 256 + pixels[i * channels + 1] + pixels[i * channels + 2] / 256 - 32768;
  return heights;
}

/** 几张瓦片拼成的一张大图。x0、y0 是最西北那一张的 x、y；cols、rows 是横竖各几张。 */
export interface Mosaic {
  zoom: number;
  x0: number;
  y0: number;
  cols: number;
  rows: number;
  size: number;
  width: number;
  height: number;
  heights: Float32Array;
}

/** 把瓦片拼成一张大图。瓦片要正好排成一个长方形（一张不缺、一张不重），边长都一样；不是就停下来说。 */
export function mosaicOf(zoom: number, tiles: readonly Tile[]): Mosaic {
  if (tiles.length === 0) throw new Error('一张地形瓦片也没有');
  const size = tiles[0].size;
  const x0 = Math.min(...tiles.map((t) => t.x));
  const y0 = Math.min(...tiles.map((t) => t.y));
  const cols = Math.max(...tiles.map((t) => t.x)) - x0 + 1;
  const rows = Math.max(...tiles.map((t) => t.y)) - y0 + 1;
  if (tiles.length !== cols * rows) throw new Error(`地形瓦片排不成一个长方形：x 从 ${x0} 起 ${cols} 张、y 从 ${y0} 起 ${rows} 张，应该有 ${cols * rows} 张，实际 ${tiles.length} 张`);
  const width = cols * size;
  const height = rows * size;
  const heights = new Float32Array(width * height);
  const seen = new Set<string>();
  for (const tile of tiles) {
    if (tile.size !== size || tile.heights.length !== size * size) throw new Error(`地形瓦片 ${tile.x}/${tile.y} 的边长和别的不一样`);
    const key = `${tile.x}/${tile.y}`;
    if (seen.has(key)) throw new Error(`地形瓦片 ${key} 有两张`);
    seen.add(key);
    const left = (tile.x - x0) * size;
    const top = (tile.y - y0) * size;
    for (let r = 0; r < size; r++) heights.set(tile.heights.subarray(r * size, (r + 1) * size), (top + r) * width + left);
  }
  return { zoom, x0, y0, cols, rows, size, width, height, heights };
}

/** 经纬度落在大图上的哪个点（带小数；点的中心在整数加半个点上）。瓦片用的是网上地图通用的那种投影（球面墨卡托）。 */
export function mosaicPixel(mosaic: Mosaic, lng: number, lat: number): [number, number] {
  const world = 2 ** mosaic.zoom * mosaic.size;
  const phi = (lat * Math.PI) / 180;
  const px = ((lng + 180) / 360) * world - mosaic.x0 * mosaic.size;
  const py = ((1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2) * world - mosaic.y0 * mosaic.size;
  return [px, py];
}

/** 大图盖住的经纬度范围（最外一圈点的中心）。 */
export function mosaicBounds(mosaic: Mosaic): { west: number; east: number; south: number; north: number } {
  const world = 2 ** mosaic.zoom * mosaic.size;
  const lngAt = (px: number): number => ((px + mosaic.x0 * mosaic.size) / world) * 360 - 180;
  const latAt = (py: number): number => (Math.atan(Math.sinh(Math.PI * (1 - (2 * (py + mosaic.y0 * mosaic.size)) / world))) * 180) / Math.PI;
  return { west: lngAt(0.5), east: lngAt(mosaic.width - 0.5), north: latAt(0.5), south: latAt(mosaic.height - 0.5) };
}

/** 在任意一点取大图上的高（米）：四个点之间按远近匀开。那一点不在大图里就停下来说（瓦片没有取够）。 */
export function mosaicHeightAt(mosaic: Mosaic): (lng: number, lat: number) => number {
  const { width, height, heights } = mosaic;
  return (lng, lat) => {
    const [px, py] = mosaicPixel(mosaic, lng, lat);
    const fx = px - 0.5;
    const fy = py - 0.5;
    if (fx < 0 || fy < 0 || fx > width - 1 || fy > height - 1) throw new Error(`东经 ${lng}、北纬 ${lat} 不在这几张地形瓦片里`);
    const ix = Math.min(width - 2, Math.floor(fx));
    const iy = Math.min(height - 2, Math.floor(fy));
    const ax = fx - ix;
    const ay = fy - iy;
    const k = iy * width + ix;
    return heights[k] * (1 - ax) * (1 - ay) + heights[k + 1] * ax * (1 - ay) + heights[k + width] * (1 - ax) * ay + heights[k + width + 1] * ax * ay;
  };
}

// ---------------------------------------------------------------- 地形文件的格子

/** 地形文件的格子：多少列、多少行，四边的经纬度（场景文件里 terrain 的那六个数）。 */
export interface LatLngGrid {
  cols: number;
  rows: number;
  west: number;
  east: number;
  south: number;
  north: number;
}

export const lngOf = (grid: LatLngGrid, col: number): number => grid.west + ((grid.east - grid.west) * col) / (grid.cols - 1);
export const latOf = (grid: LatLngGrid, row: number): number => grid.north - ((grid.north - grid.south) * row) / (grid.rows - 1);

const RAD = Math.PI / 180;
/** 纬度 1 度多少米、赤道上经度 1 度多少米：和 src/domain/sceneGeo.ts 的换算是同样的两个数。 */
export const M_PER_DEG_LAT = 110_950;
export const M_PER_DEG_LNG = 111_320;

/** 两点之间多少米（范围只有十来公里，照平面算）。 */
export function metresBetween(a: LngLat, b: LngLat): number {
  const k = Math.cos(((a[1] + b[1]) / 2) * RAD);
  return Math.hypot((a[0] - b[0]) * M_PER_DEG_LNG * k, (a[1] - b[1]) * M_PER_DEG_LAT);
}

/** 一个范围四边各往外多出 marginM 米、每格 cellM 米上下的格子：四边取到小数点后四位，列数、行数取整。 */
export function gridAround(box: { west: number; east: number; south: number; north: number }, marginM: number, cellM: number): LatLngGrid {
  const midLat = (box.south + box.north) / 2;
  const dLat = marginM / M_PER_DEG_LAT;
  const dLng = marginM / (M_PER_DEG_LNG * Math.cos(midLat * RAD));
  const round4 = (v: number): number => Math.round(v * 1e4) / 1e4;
  const west = round4(box.west - dLng);
  const east = round4(box.east + dLng);
  const south = round4(box.south - dLat);
  const north = round4(box.north + dLat);
  const cols = Math.round(((east - west) * M_PER_DEG_LNG * Math.cos(midLat * RAD)) / cellM) + 1;
  const rows = Math.round(((north - south) * M_PER_DEG_LAT) / cellM) + 1;
  return { cols, rows, west, east, south, north };
}

/** 照格子取样：每一格取 heightAt 在那一点的数（米）。 */
export function resample(grid: LatLngGrid, heightAt: (lng: number, lat: number) => number): Float32Array {
  const out = new Float32Array(grid.cols * grid.rows);
  for (let r = 0; r < grid.rows; r++) {
    const lat = latOf(grid, r);
    for (let c = 0; c < grid.cols; c++) out[r * grid.cols + c] = heightAt(lngOf(grid, c), lat);
  }
  return out;
}

/** 写成地形文件的字节：每格一个 16 位整数（低位在前），分米。高出了 16 位整数装得下的范围就停下来说。 */
export function terrainBytes(heights: Float32Array): Uint8Array {
  const bytes = new Uint8Array(heights.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < heights.length; i++) {
    const dm = Math.round(heights[i] * 10);
    if (!(dm >= -32768 && dm <= 32767)) throw new Error(`第 ${i} 格的高是 ${heights[i]} 米，地形文件装不下`);
    view.setInt16(i * 2, dm, true);
  }
  return bytes;
}

/** 把地形文件的字节读回来（米）。 */
export function readTerrain(grid: LatLngGrid, bytes: Uint8Array): Float32Array {
  if (bytes.length !== grid.cols * grid.rows * 2) throw new Error(`地形文件应该是 ${grid.cols * grid.rows * 2} 字节，实际是 ${bytes.length} 字节`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Float32Array(grid.cols * grid.rows);
  for (let i = 0; i < out.length; i++) out[i] = view.getInt16(i * 2, true) / 10;
  return out;
}

/** 在格子上任意一点取数：四格之间按远近匀开；出了格子取边上的值。 */
export function gridHeightAt(grid: LatLngGrid, heights: Float32Array): (lng: number, lat: number) => number {
  const { cols, rows } = grid;
  return (lng, lat) => {
    const fx = Math.max(0, Math.min(cols - 1.001, ((lng - grid.west) / (grid.east - grid.west)) * (cols - 1)));
    const fy = Math.max(0, Math.min(rows - 1.001, ((grid.north - lat) / (grid.north - grid.south)) * (rows - 1)));
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const ax = fx - ix;
    const ay = fy - iy;
    const k = iy * cols + ix;
    return heights[k] * (1 - ax) * (1 - ay) + heights[k + 1] * ax * (1 - ay) + heights[k + cols] * (1 - ax) * ay + heights[k + cols + 1] * ax * ay;
  };
}

// ---------------------------------------------------------------- 河的纵剖面

/** 一条线落在一个范围里的那一段：从头一次进去到最后一次出来（中间出去又回来的也留着）。一点也不在里面是空的。 */
export function insideBox(line: readonly LngLat[], box: { west: number; east: number; south: number; north: number }): LngLat[] {
  const inside = (p: LngLat): boolean => p[0] >= box.west && p[0] <= box.east && p[1] >= box.south && p[1] <= box.north;
  const first = line.findIndex(inside);
  if (first < 0) return [];
  let last = first;
  for (let i = first; i < line.length; i++) if (inside(line[i])) last = i;
  return line.slice(first, last + 1);
}

/** 沿着一条线每隔 stepM 米取一点（头一点在线的起点，最后一点在线的终点）：s 是从起点量过来多少米。 */
export function alongLine(line: readonly LngLat[], stepM: number): { s: number; at: LngLat }[] {
  if (line.length === 0) return [];
  const out: { s: number; at: LngLat }[] = [{ s: 0, at: [line[0][0], line[0][1]] }];
  let walked = 0;
  let next = stepM;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const d = metresBetween(a, b);
    while (d > 0 && next <= walked + d) {
      const t = (next - walked) / d;
      out.push({ s: next, at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] });
      next += stepM;
    }
    walked += d;
  }
  const end = line[line.length - 1];
  if (walked - out[out.length - 1].s > 1) out.push({ s: walked, at: [end[0], end[1]] });
  return out;
}

/** 一条线抽稀（道格拉斯—普克）：离抽稀以后的线不超过 toleranceM 米的点去掉。头尾两点留着。 */
export function thinLine(line: readonly LngLat[], toleranceM: number): LngLat[] {
  if (line.length <= 2) return line.map((p): LngLat => [p[0], p[1]]);
  const k = Math.cos(line[0][1] * RAD) * M_PER_DEG_LNG;
  const pts = line.map((p): [number, number] => [p[0] * k, p[1] * M_PER_DEG_LAT]);
  const keep = new Uint8Array(line.length);
  keep[0] = 1;
  keep[line.length - 1] = 1;
  const stack: [number, number][] = [[0, line.length - 1]];
  while (stack.length) {
    const [from, to] = stack.pop() as [number, number];
    const [ax, ay] = pts[from];
    const [bx, by] = pts[to];
    const len = Math.hypot(bx - ax, by - ay);
    let worst = -1;
    let at = -1;
    for (let i = from + 1; i < to; i++) {
      const [px, py] = pts[i];
      const t = len > 0 ? Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / (len * len))) : 0;
      const d = Math.hypot(px - (ax + (bx - ax) * t), py - (ay + (by - ay) * t));
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (worst > toleranceM && at > 0) {
      keep[at] = 1;
      stack.push([from, at], [at, to]);
    }
  }
  return line.filter((_, i) => keep[i] === 1).map((p): LngLat => [p[0], p[1]]);
}

/** 一点比 origin 往东、往北各多少米。 */
export function offsetM(origin: LngLat, at: LngLat): [number, number] {
  return [(at[0] - origin[0]) * M_PER_DEG_LNG * Math.cos(origin[1] * RAD), (at[1] - origin[1]) * M_PER_DEG_LAT];
}

/** 从一张格子上减掉一张面（takenAt：每一点减多少米，负数是垫高）。返回新的格子。 */
export function takeOff(grid: LatLngGrid, heights: Float32Array, takenAt: (lng: number, lat: number) => number): Float32Array {
  const out = new Float32Array(heights.length);
  for (let r = 0; r < grid.rows; r++) {
    const lat = latOf(grid, r);
    for (let c = 0; c < grid.cols; c++) out[r * grid.cols + c] = heights[r * grid.cols + c] - takenAt(lngOf(grid, c), lat);
  }
  return out;
}
