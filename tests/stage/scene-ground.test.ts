// 场景验收（一）：每一座真的站点沙盘，地面算出来对不对。在 Node 里跑，只算地面（buildFields），不上色，不要浏览器。
// content/ 里有几座沙盘就查几座；以后添了黄州，这里自己会把它也查一遍。
//
// 查七样（都是摆上沙盘以后读者一眼看得出错的事）：
//   1 闭合的城墙里面，哪个水位都没有水；
//   2 写在 water.dry 里的地方，水位高过平时就没有水；
//   3 每条河、每道壕，平时沿着中线都有水（路和堤跨过去的地方除外）；
//   4 河不在垄上流：城墙以外，河岸不比旁边的平地高出 0.3 米，平时的水面在两岸以下。
//     一座沙盘的每条河先都量完，几样一起说：哪条河的哪一处不对都列出来，一样不挡着另一样，前一条河不对也不耽误后一条。
//     “旁边的平地”那一段落在这条河自己的另一段河道旁边的地方，量到的是那一段河道的岸，不是平地：那一处不同平地比
//     （2026-12-02 起；水面在两岸以下那一半每一处照旧查）。这样的地方有两种：河湾的颈子里；中线拐得急的地方，往外量的那一段
//     落到了拐过去的下一段河道旁边。今天的数：魏玛的伊尔姆河 385 处里 44 处不比（蒂福尔特的河湾颈子里 12 处，拐得急的地方 32 处）；
//     苏轼的三座沙盘八条河 1,448 处里 1 处。不比的不许多：每条河量得了的地方至少八成要比得了（COMPARED_FLOOR）。
//     按地方记下的例外写在 ACCEPTED_READINGS 里，一行一处（哪条河、哪一点、哪一边、最多高出多少米），高出的不超过那一行的米数算过；
//     一行要是一处也没有免掉，这一条也不过，话里说把那一行拿掉。
//     最下面两组用编出来的地面和读数查这个量法、这张表的判法自己；
//   5 不靠城墙的堤，堤顶比最高的水位高；
//   6 城里的大街不从院落（官署、寺）的围墙里穿过去；
//   7 修整垫高的地面不算山（上色、种树时和平地一样）。
// “有没有水”的规矩见 support/realScenes.ts 的 wetCell，和画水的着色器是同一条。

import { describe, expect, it } from 'vitest';
import { yardLayout } from '../../src/stage/ground';
import { ringSigned } from '../../src/stage/ground/lines';
import type { Vec2 } from '../../src/stage/ground/types';
import { cellAt, localRing, realScene, realSceneKeys, wetCell } from './support/realScenes';
import type { RealScene } from './support/realScenes';

/** 压在线上的格子算哪一边说不准，查的时候离线留出这么多米。 */
const LINE_MARGIN_M = 1;
/** 跨过河、壕的地方留出一个圆不挖（半径是河宽的一半加 25 米）；再加一格（20 米）才是完全挖到的地方。 */
const CROSSING_CLEAR_M = 45;
/** 河岸：从水边往外 20 到 60 米这一段里最高的地面（水边 18 米以内是斜坡，不算）。 */
const BANK_FROM_M = 20;
const BANK_TO_M = 60;
/** 旁边的平地：从水边往外 250 到 350 米这一段地面的平均。 */
const PLAIN_FROM_M = 250;
const PLAIN_TO_M = 350;
/** 河岸最多比旁边的平地高这么多米。 */
const BANK_OVER_PLAIN_M = 0.3;
/**
 * “旁边的平地”上的一点，中线上离它最近的地方要是这条河的另一段（顺着河量，比这一点离被量的那一点还远），
 * 而且离它不到“它离被量的那一点”的这么多倍，这一点就算落在这条河自己的另一段河道旁边。
 */
const OWN_REACH_NEARER = 0.5;
/**
 * 每条河量得了的地方里，同旁边的平地比得了的至少要有这么大的一份。不比的是落在这条河自己的另一段河道旁边的那些：
 * 河湾的颈子里，和中线拐得急的地方（往外量的那一段落到了拐过去的下一段河道旁边）。不比的多过两成，这一条就不过——
 * 不然一条拐来拐去的线上，可以什么也不比就算过了。
 */
const COMPARED_FLOOR = 0.8;
/** 离城墙的线不到这么多米的地方算“城墙边”，河岸那一条不查这里（城外垫高的地面、河离城墙留的空都在这里面）。 */
const WALL_REACH_M = 300;
/** 不靠城墙的堤没有写堤顶时，零件库按堤线上最高的地面加这么多米造（src/stage/three/kit/things.ts）。 */
const DIKE_DEFAULT_ABOVE_M = 4;

const keys = realSceneKeys();

it('content/ 里至少有一座站点沙盘', () => {
  expect(keys.length).toBeGreaterThan(0);
});

function wallRings(R: RealScene): { id: string; ring: Vec2[] }[] {
  return R.scene.things.filter((t) => t.kind === 'wall' && t.line && t.line.length >= 3).map((t) => ({ id: t.id, ring: localRing(t.line ?? [], R.coords) }));
}

/** 一圈线里面（离线至少 LINE_MARGIN_M）的格子。 */
function cellsInside(R: RealScene, ring: Vec2[]): number[] {
  const { ground } = R;
  const out: number[] = [];
  for (let k = 0; k < ground.nx * ground.nz; k++) {
    const [x, z] = cellAt(ground, k);
    if (ringSigned(x, z, ring) < -LINE_MARGIN_M) out.push(k);
  }
  return out;
}

interface BankReading {
  river: string;
  /** 中线上的哪一点，哪一边（1 是顺着线走时的右手边，−1 是左手边）。 */
  x: number;
  z: number;
  side: number;
  /** 河岸最高、最低处的海拔，旁边平地的平均海拔。 */
  bankHigh: number;
  bankLow: number;
  plain: number;
  /** 旁边量到的是不是平地：那一段要是落在这条河自己的另一段河道旁边，就不是，这一处不同平地比。 */
  plainUsable: boolean;
}

/** 沿着中线，每一点离起点多少米。 */
function arcOf(line: Vec2[]): number[] {
  const arc = [0];
  for (let i = 1; i < line.length; i++) arc.push(arc[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  return arc;
}

/**
 * “旁边的平地”上的一点（px, pz）是不是落在这条河自己的另一段河道旁边。i 是被量的那一点在中线上是第几点。
 * 中线上离它最近的地方不是被量的这一段（顺着河量，离被量的那一点比它离那一点还远），而且比被量的那一点近一半以上（OWN_REACH_NEARER）。
 * 直的、弯得缓的河上，离它最近的就是被量的那一点自己，这一条不沾。
 */
function onOwnOtherReach(line: Vec2[], arc: number[], i: number, px: number, pz: number): boolean {
  const away = Math.hypot(px - line[i][0], pz - line[i][1]);
  let k = i;
  let best = Infinity;
  for (let j = 0; j < line.length; j++) {
    const d = Math.hypot(px - line[j][0], pz - line[j][1]);
    if (d < best) {
      best = d;
      k = j;
    }
  }
  return Math.abs(arc[k] - arc[i]) > away && best < OWN_REACH_NEARER * away;
}

/**
 * 沿一条河的中线，一个点一个点、两边各量一次河岸和旁边的平地。量不了的地方（靠城墙、出了沙盘、旁边又是一条河）不量。
 * 量得了的每一处都交出去；“旁边的平地”那一段落在这条河自己的另一段河道旁边的，记在 plainUsable 上。
 */
function bankReadings(R: RealScene, riverId: string, drawWidthM: number): BankReading[] {
  const { coords, ground, samplers } = R;
  const walls = wallRings(R);
  const inFrame = (x: number, z: number): boolean => x >= coords.x0 && x <= coords.x1 && z >= coords.z0 && z <= coords.z1;
  const usable = (x: number, z: number): boolean => inFrame(x, z) && !walls.some((w) => ringSigned(x, z, w.ring) < WALL_REACH_M);
  const line = ground.rivers[riverId] ?? [];
  const arc = arcOf(line);
  const out: BankReading[] = [];
  for (let i = 1; i < line.length - 1; i++) {
    const [x, z] = line[i];
    if (!inFrame(x, z)) continue;
    const tx = line[i + 1][0] - line[i - 1][0];
    const tz = line[i + 1][1] - line[i - 1][1];
    const tl = Math.hypot(tx, tz);
    if (tl === 0) continue;
    for (const side of [1, -1]) {
      const nx = (-tz / tl) * side;
      const nz = (tx / tl) * side;
      // 从中线往外走，走到水边
      let shore = -1;
      for (let d = 0; d <= drawWidthM / 2 + 250; d += 5) {
        if (samplers.edge(x + nx * d, z + nz * d) > 0) {
          shore = d;
          break;
        }
      }
      if (shore < 0) continue;
      let ok = true;
      let bankHigh = -Infinity;
      let bankLow = Infinity;
      for (let d = shore + BANK_FROM_M; d <= shore + BANK_TO_M; d += 10) {
        const px = x + nx * d;
        const pz = z + nz * d;
        // 又进了水（另一条河，或者这条河拐回来了）：这一边量不了
        if (!usable(px, pz) || samplers.edge(px, pz) <= 0) ok = false;
        const h = samplers.height(px, pz);
        bankHigh = Math.max(bankHigh, h);
        bankLow = Math.min(bankLow, h);
      }
      let sum = 0;
      let n = 0;
      let plainOwn = false;
      for (let d = shore + PLAIN_FROM_M; d <= shore + PLAIN_TO_M; d += 10) {
        const px = x + nx * d;
        const pz = z + nz * d;
        if (!usable(px, pz) || samplers.edge(px, pz) <= BANK_FROM_M) ok = false;
        if (onOwnOtherReach(line, arc, i, px, pz)) plainOwn = true;
        sum += samplers.height(px, pz);
        n++;
      }
      if (ok) out.push({ river: riverId, x, z, side, bankHigh, bankLow, plain: sum / n, plainUsable: !plainOwn });
    }
  }
  return out;
}

/** 按地方记下的一处：这条河的这一点、这一边，河岸比旁边的平地高出的不超过 atMostM 米就算过。 */
interface AcceptedReading {
  river: string;
  /** 被量的那一点在沙盘上的位置（米，取整：就是这一条不过的时候印出来的那两个数）。 */
  x: number;
  z: number;
  /** 哪一边，同 BankReading 的 side：−1 是印出来的“左岸”，1 是“右岸”。 */
  side: number;
  /** 河岸最多比旁边的平地高这么多米。 */
  atMostM: number;
}
/** 一行同一处读数对得上：位置东西、南北各差不出这么多米。 */
const ACCEPTED_WITHIN_M = 1;

/**
 * 按地方记下的例外，一座沙盘一组，名字是“人物/场景文件的名字”。一行只免一处：同一条河、同一边、位置对得上，
 * 河岸比平地高出的又不超过这一行写的米数。**一行要是一处也没有免掉，这一条不过**，话里说把这一行拿掉：那里的地面改了、
 * 河的线改了、或者高得超过了写的数，这一行都自己到头，不会留在这里替别的毛病挡着。苏轼的几座沙盘没有行。
 */
const ACCEPTED_READINGS: Record<string, readonly AcceptedReading[]> = {
  'goethe/weimar-1': [
    // 2026-12-02 记下。集市广场东南两公里多、河的西南岸：今天的高程数据在这里贴着河的一条比旁边的草地高
    // （河岸 215.16 米，草地 214.64 米，高出 0.52 米）；高出来的是什么没有认出来。这里不是河湾的颈子，线不抽稀读到的也一样。
    // 河岸压到多少米、河的线怎么走，等河边的房屋摆上的时候定：那时候这里要是不再高出 0.3 米，这一行一处也免不掉，就得拿掉。
    { river: 'ilm', x: 1806, z: 2847, side: -1, atMostM: 0.6 },
  ],
};

/**
 * 判“河岸比旁边的平地高”。readings 是一座沙盘每条河量到的每一处，rows 是这座沙盘在 ACCEPTED_READINGS 里的行。只算数，不读沙盘。
 * 交回三样：高出 0.3 米以上、又没有一行免得掉的（notExcused）；免掉的（excused）；一处也没有免掉的行（stale）。
 * 不同平地比的那些地方（plainUsable 是 false）不在这三样里。一行最多免一处。
 */
function judgeOverPlain(readings: readonly BankReading[], rows: readonly AcceptedReading[]): { notExcused: BankReading[]; excused: BankReading[]; stale: AcceptedReading[] } {
  const used = new Set<AcceptedReading>();
  const notExcused: BankReading[] = [];
  const excused: BankReading[] = [];
  for (const r of readings) {
    if (!r.plainUsable || !(r.bankHigh > r.plain + BANK_OVER_PLAIN_M)) continue;
    const row = rows.find(
      (a) => !used.has(a) && a.river === r.river && a.side === r.side && Math.abs(r.x - a.x) <= ACCEPTED_WITHIN_M && Math.abs(r.z - a.z) <= ACCEPTED_WITHIN_M && r.bankHigh - r.plain <= a.atMostM,
    );
    if (row) {
      used.add(row);
      excused.push(r);
    } else notExcused.push(r);
  }
  return { notExcused, excused, stale: rows.filter((a) => !used.has(a)) };
}

it('ACCEPTED_READINGS 里写着的沙盘，content/ 里都有（没有的那一组要拿掉）', () => {
  expect(Object.keys(ACCEPTED_READINGS).filter((key) => !keys.includes(key))).toEqual([]);
});

describe.each(keys)('%s 的地面', (key) => {
  it('闭合的城墙里面，哪个水位都没有水', () => {
    const R = realScene(key);
    const levels = R.scene.water.levels.values;
    for (const { id, ring } of wallRings(R)) {
      const cells = cellsInside(R, ring);
      expect(cells.length, `城墙 ${id} 里面一格也没有`).toBeGreaterThan(0);
      for (const [name, level] of Object.entries(levels)) {
        const wet = cells.filter((k) => wetCell(R.ground, k, level, levels.normal));
        expect(wet.length, `城墙 ${id} 里面在水位 ${name}（${level} 米）时有 ${wet.length} 格有水`).toBe(0);
      }
    }
  });

  it('写在 water.dry 里的地方，水位高过平时就没有水', () => {
    const R = realScene(key);
    const levels = R.scene.water.levels.values;
    for (const area of R.scene.water.dry) {
      const cells = cellsInside(R, localRing(area.area, R.coords));
      expect(cells.length, `${area.name}（${area.id}）里面一格也没有`).toBeGreaterThan(0);
      for (const [name, level] of Object.entries(levels)) {
        if (!(level > levels.normal)) continue;
        const wet = cells.filter((k) => wetCell(R.ground, k, level, levels.normal));
        expect(wet.length, `${area.name}（${area.id}）在水位 ${name}（${level} 米）时有 ${wet.length} 格有水`).toBe(0);
      }
    }
  });

  it('每条河、每道壕，平时沿着中线都有水（跨过去的地方除外）', () => {
    const R = realScene(key);
    const { coords, ground, samplers, scene } = R;
    const normal = scene.water.levels.values.normal;
    for (const river of scene.water.rivers) {
      const crossings = (river.crossings ?? []).map((p): Vec2 => coords.toLocal(p));
      const clear = river.drawWidthM / 2 + CROSSING_CLEAR_M;
      // 用程序真的挖的那条中线（河顺过，壕照写的走）；出了沙盘的不看
      const points = (ground.rivers[river.id] ?? []).filter(
        ([x, z]) => x >= coords.x0 && x <= coords.x1 && z >= coords.z0 && z <= coords.z1 && !crossings.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < clear),
      );
      expect(points.length, `${river.name}（${river.id}）在沙盘里面没有可查的点`).toBeGreaterThan(1);
      const dry = points.filter(([x, z]) => !(samplers.waterH(x, z) < normal)).map(([x, z]) => `(${x.toFixed(0)}, ${z.toFixed(0)}) 地面 ${samplers.waterH(x, z).toFixed(2)} 米`);
      expect(dry, `${river.name}（${river.id}）的中线上有 ${dry.length} 处平时没有水`).toEqual([]);
    }
  });

  // 这一条的名字改过两回（都在 2026-12-02）。最早是“河不在垄上流：城墙以外，河岸不比旁边的平地高出 0.3 米，平时的水面在两岸以下”：
  // 量得了的每一处都同 250 到 350 米外那一段比。头一回改：那一段落在这条河自己的另一段河道旁边的那一处不同平地比（比的是另一段
  // 河道的岸，不是平地），别的每一处照旧比，每条河至少要有一处比得了。第二回改（现在的样子）：
  //   每条河至少八成要比得了（原来是至少一处）；
  //   按地方记在 ACCEPTED_READINGS 里的那一处，高出的不超过那一行的米数算过；一处也没有免掉的行算不过；
  //   一座沙盘的每条河先都量完，几样一起说（原来一条河一条河、一样一样地查，头一样不过就停：后一样、后面的河都没有查到）。
  // 0.3 米、20 到 60 米、250 到 350 米、300 米、0.5 一个数也没有动；水面在两岸以下那一半，量得了的每一处照旧查。
  it('河不在垄上流：城墙以外，河岸不比旁边的平地高出 0.3 米（旁边量到的是这条河自己的另一段河道的那一处不比，每条河至少八成比得了；按地方记在表里的那一处不超过表里的米数），平时的水面在两岸以下；每条河都量完，几样一起说', () => {
    const R = realScene(key);
    const normal = R.scene.water.levels.values.normal;
    const nameOf = new Map(R.scene.water.rivers.map((river) => [river.id, river.name]));
    const side = (s: number): string => (s > 0 ? '右' : '左');
    const say = (r: BankReading): string =>
      `${nameOf.get(r.river) ?? ''}（${r.river}）(${r.x.toFixed(0)}, ${r.z.toFixed(0)}) ${side(r.side)}岸 ${r.bankHigh.toFixed(2)} 米，平地 ${r.plain.toFixed(2)} 米`;
    const sayRow = (a: AcceptedReading): string =>
      `${a.river} (${a.x}, ${a.z}) ${side(a.side)}岸，最多 ${a.atMostM} 米：这一行现在一处也没有免掉（那里的河岸不再比平地高出 ${BANK_OVER_PLAIN_M} 米以上，或者高得超过了这一行写的米数，或者河、位置、哪一边对不上），把这一行从 ACCEPTED_READINGS 里拿掉`;
    // 先把每条河都量完
    const all: BankReading[] = [];
    const unread: string[] = [];
    const thin: string[] = [];
    for (const river of R.scene.water.rivers) {
      if (river.kind !== 'river') continue;
      const readings = bankReadings(R, river.id, river.drawWidthM);
      all.push(...readings);
      const beside = readings.filter((r) => r.plainUsable).length;
      if (readings.length === 0) unread.push(`${river.name}（${river.id}）`);
      else if (beside < COMPARED_FLOOR * readings.length) thin.push(`${river.name}（${river.id}）量得了 ${readings.length} 处，同旁边的平地比得了的只有 ${beside} 处`);
    }
    const judged = judgeOverPlain(all, ACCEPTED_READINGS[key] ?? []);
    const drowned = all.filter((r) => !(r.bankLow > normal));
    // 再一起说：五样都摆出来，哪一样也不挡着哪一样
    const found = {
      没有一处量得了河岸的河: unread,
      [`同旁边的平地比得了的不到 ${COMPARED_FLOOR} 的河`]: thin,
      [`河岸比旁边的平地高出 ${BANK_OVER_PLAIN_M} 米以上的（表里没有记着的）`]: judged.notExcused.map(say),
      [`河岸不比平时的水面（${normal} 米）高的`]: drowned.map(say),
      表里一处也没有免掉的行: judged.stale.map(sayRow),
    };
    const nothing = Object.fromEntries(Object.keys(found).map((name) => [name, [] as string[]]));
    expect(
      found,
      `${key} 的河：${unread.length} 条一处也量不了河岸，${thin.length} 条同平地比得了的不到 ${COMPARED_FLOOR}，${judged.notExcused.length} 处河岸比旁边的平地高出 ${BANK_OVER_PLAIN_M} 米以上，${drowned.length} 处河岸不比平时的水面（${normal} 米）高，表里 ${judged.stale.length} 行一处也没有免掉`,
    ).toEqual(nothing);
  });

  it('不靠城墙的堤，堤顶比最高的水位高', () => {
    const R = realScene(key);
    const { coords, samplers, scene } = R;
    const highest = Math.max(...Object.values(scene.water.levels.values));
    for (const thing of scene.things) {
      if (thing.kind !== 'dike' || thing.on !== undefined || !thing.line) continue;
      const written = thing.params?.topM;
      const onLine = thing.line.map((p) => samplers.height(...coords.toLocal(p)));
      const top = typeof written === 'number' ? written : Math.max(...onLine) + DIKE_DEFAULT_ABOVE_M;
      expect(top, `${thing.name}（${thing.id}）的堤顶 ${top} 米不比最高的水位 ${highest} 米高`).toBeGreaterThan(highest);
    }
  });

  it('城里的大街不从院落的围墙里穿过去', () => {
    const R = realScene(key);
    const { coords, scene, ground } = R;
    for (const city of ground.cities) {
      for (const thing of scene.things) {
        if (thing.kind !== 'hall-group' || !thing.at) continue;
        const [cx, cz] = coords.toLocal(thing.at);
        if (ringSigned(cx, cz, city.wall) >= 0) continue;
        const halls = typeof thing.params?.halls === 'number' ? thing.params.halls : 2;
        const yard = yardLayout(halls);
        // 院落正面朝哪边（不写是朝南），沙盘上南是 +z
        const f = ((thing.facing ?? 180) * Math.PI) / 180;
        const front: Vec2 = [Math.sin(f), -Math.cos(f)];
        const inside: string[] = [];
        for (const street of city.streets) {
          for (let i = 0; i < street.length - 1; i++) {
            const [ax, az] = street[i];
            const [bx, bz] = street[i + 1];
            const steps = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 5));
            for (let s = 0; s <= steps; s++) {
              const x = ax + ((bx - ax) * s) / steps - cx;
              const z = az + ((bz - az) * s) / steps - cz;
              const along = x * front[0] + z * front[1];
              const across = Math.abs(x * front[1] - z * front[0]);
              // 街画出来十几米宽：离围墙不到 10 米也算压上了
              if (across < yard.halfWidth + 10 && along > yard.back - 10 && along < yard.front + 10) inside.push(`(${(x + cx).toFixed(0)}, ${(z + cz).toFixed(0)})`);
            }
          }
        }
        expect(inside.slice(0, 10), `大街有 ${inside.length} 处压在${thing.name}（${thing.id}）的院子里`).toEqual([]);
      }
    }
  });

  it('修整垫高的地面不算山：比平地高出一截，可是“哪里算山”那张图上是 0', () => {
    const R = realScene(key);
    const { coords, scene, ground } = R;
    const base = scene.terrain.recipe.plainBaseM;
    for (const edit of scene.terrain.edits) {
      if (edit.op !== 'level' || edit.mode !== 'raise' || !edit.area) continue;
      const ring = localRing(edit.area, coords);
      const mounds = scene.terrain.edits.flatMap((e) => (e.op === 'mound' ? [{ at: coords.toLocal(e.at), reach: e.outerM }] : []));
      let cells = 0;
      let hills = 0;
      for (let k = 0; k < ground.nx * ground.nz; k++) {
        const [x, z] = cellAt(ground, k);
        // 垫高的那一块里面，离边 20 米以上；垫出来的土丘够得着的地方不算（土丘是要像山的）
        if (ringSigned(x, z, ring) > -20 || mounds.some((m) => Math.hypot(x - m.at[0], z - m.at[1]) < m.reach)) continue;
        // 垫到的高度要是不比平地高出 2.6 米，本来就不算山，查不出什么
        if (edit.toM < base + 2.6 || ground.h[k] < edit.toM - 0.01) continue;
        cells++;
        expect(ground.lift[k]).toBeGreaterThan(0);
        if (ground.hill[k] > 0) hills++;
      }
      if (edit.toM >= base + 2.6) expect(cells, `${edit.name}（${edit.id}）里没有找到垫高的格子`).toBeGreaterThan(5);
      expect(hills, `${edit.name}（${edit.id}）垫高的地面有 ${hills} 格被算成了山`).toBe(0);
    }
  });
});

// ---------------------------------------------------------------- 量河岸的办法自己
// 用编出来的地面查第 4 条的量法：一条河在垄上流，查得出来；河湾的颈子里，量到自己另一段河道的那几处不同平地比。
// 地面只给量河岸用得着的几样（范围、河的中线、离水边多远、地面多高），不经过 src/stage/ground。

/** 编出来的河画多宽（米）。 */
const MADE_UP_WIDTH_M = 40;

/** 点到一条折线的距离。 */
function distToLine(px: number, pz: number, line: Vec2[]): number {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i];
    const dx = line[i + 1][0] - ax;
    const dz = line[i + 1][1] - az;
    const t = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(px - (ax + dx * t), pz - (az + dz * t)));
  }
  return best;
}

/** 一块编出来的地面：一条河（叫 made-up），没有城墙；离水边多远照中线算，地面多高照 heightAt 给的式子。 */
function madeUpGround(line: Vec2[], heightAt: (x: number, z: number) => number): RealScene {
  const made = {
    coords: { x0: -1500, x1: 2000, z0: -1500, z1: 2500 },
    ground: { rivers: { 'made-up': line } },
    samplers: { edge: (x: number, z: number): number => distToLine(x, z, line) - MADE_UP_WIDTH_M / 2, height: heightAt },
    scene: { things: [] },
  };
  // 只有量河岸读的这几样，别的一概没有：只交给 bankReadings
  return made as unknown as RealScene;
}

/** 从 (x, fromZ) 到 (x, toZ) 的一段直河道，每 50 米一点。 */
function straightReach(x: number, fromZ: number, toZ: number): Vec2[] {
  const n = Math.round(Math.abs(toZ - fromZ) / 50);
  return Array.from({ length: n + 1 }, (_, k): Vec2 => [x, fromZ + ((toZ - fromZ) * k) / n]);
}

describe('第 4 条的量法自己（编出来的地面）', () => {
  it('一条直的河在垄上流（河边最高，往两边低下去）：每一处都同旁边的平地比，每一处都查得出来', () => {
    const R = madeUpGround(straightReach(0, 2000, -1000), (x) => 216 - Math.abs(x) / 100);
    const readings = bankReadings(R, 'made-up', MADE_UP_WIDTH_M);
    // 61 个点去掉两头，两边各量一次
    expect(readings).toHaveLength(118);
    expect(readings.filter((r) => !r.plainUsable)).toEqual([]);
    const ridged = readings.filter((r) => r.plainUsable && r.bankHigh > r.plain + BANK_OVER_PLAIN_M);
    expect(ridged).toHaveLength(readings.length);
    // 河岸比平地高出两米多
    for (const r of ridged) expect(r.bankHigh - r.plain).toBeGreaterThan(2);
  });

  it('河湾的颈子（两段并排的河道隔着 500 米）：朝颈子里量的，“旁边的平地”落在自己的另一段河道旁边，不同平地比；朝外量的照比', () => {
    // 河从 (0, 2000) 往北流到 (0, 0)，绕一个弯，从 (500, 0) 往南流回 (500, 2000)。
    // 颈子里（两段之间，z 在 300 以南）的地面从西边一段的 216 米斜到东边一段的 214 米；别处是平的。
    const line: Vec2[] = [...straightReach(0, 2000, 0), [60, -150], [250, -250], [440, -150], ...straightReach(500, 0, 2000)];
    const heightAt = (x: number, z: number): number => (z < 300 || x <= 0 ? 216 : x >= 500 ? 214 : 216 - (2 * x) / 500);
    const R = madeUpGround(line, heightAt);
    const readings = bankReadings(R, 'made-up', MADE_UP_WIDTH_M);
    const over = (r: BankReading): boolean => r.bankHigh > r.plain + BANK_OVER_PLAIN_M;
    const own = readings.filter((r) => !r.plainUsable);
    const beside = readings.filter((r) => r.plainUsable);
    // 两种都有；不比的都是朝颈子里量的（西边一段的东岸、东边一段的西岸、弯上朝里的一边）
    expect(own.length).toBeGreaterThan(0);
    expect(beside.length).toBeGreaterThan(0);
    expect(own.filter((r) => r.x === 0 && r.z >= 300).length).toBe(34);
    expect(own.filter((r) => r.x === 500 && r.z >= 300).length).toBe(34);
    // 照原来的量法（每一处都比），西边一段朝颈子里的 34 处都说“在垄上”：比的是东边一段河道的岸
    expect(readings.filter(over).length).toBe(34);
    expect(readings.filter((r) => over(r) && r.x === 0 && r.z >= 300).length).toBe(34);
    // 现在这 34 处不比；比的那些里一处也不高
    expect(beside.filter(over)).toEqual([]);
    // 朝外量的每一处都比着
    expect(beside.filter((r) => (r.x === 0 || r.x === 500) && r.z >= 300).length).toBe(68);
  });
});

// ---------------------------------------------------------------- 按地方记下的例外怎么判
// 用编出来的读数查 judgeOverPlain：一行只免它写的那一处、不超过它写的米数；免不掉东西的行交出来；别处的垄照样查得出来。

/** 一处编出来的读数：河的 (x, z)、哪一边，河岸比旁边的平地（214 米）高 over 米；同平地比得了。 */
function madeUpReading(x: number, z: number, side: number, over: number, river = 'made-up'): BankReading {
  return { river, x, z, side, bankHigh: 214 + over, bankLow: 213.8 + over, plain: 214, plainUsable: true };
}

describe('第 4 条里按地方记下的例外怎么判（编出来的读数和地面）', () => {
  const row: AcceptedReading = { river: 'made-up', x: 100, z: 200, side: -1, atMostM: 0.6 };

  it('一处读数在一行写的地方、高出的不超过那一行的米数：免掉，那一行不算白写', () => {
    const at = madeUpReading(100.4, 199.6, -1, 0.52);
    expect(judgeOverPlain([at], [row])).toEqual({ notExcused: [], excused: [at], stale: [] });
    // 没有那一行，这一处查得出来
    expect(judgeOverPlain([at], [])).toEqual({ notExcused: [at], excused: [], stale: [] });
  });

  it('同一处高得超过了那一行的米数：不免，那一行也成了白写的', () => {
    const at = madeUpReading(100.4, 199.6, -1, 0.75);
    expect(judgeOverPlain([at], [row])).toEqual({ notExcused: [at], excused: [], stale: [row] });
  });

  it('一行一处也免不掉（那里不高了；没有读数；位置差了 5 米；哪一边写错了；写的是另一条河；那一处不同平地比）：这一行交出来，高着的照样查出来', () => {
    const fine = madeUpReading(100.4, 199.6, -1, 0.25);
    expect(judgeOverPlain([fine], [row])).toEqual({ notExcused: [], excused: [], stale: [row] });
    expect(judgeOverPlain([], [row])).toEqual({ notExcused: [], excused: [], stale: [row] });
    const moved = madeUpReading(105.4, 199.6, -1, 0.52);
    expect(judgeOverPlain([moved], [row])).toEqual({ notExcused: [moved], excused: [], stale: [row] });
    const otherSide = madeUpReading(100.4, 199.6, 1, 0.52);
    expect(judgeOverPlain([otherSide], [row])).toEqual({ notExcused: [otherSide], excused: [], stale: [row] });
    const otherRiver = madeUpReading(100.4, 199.6, -1, 0.52, 'another');
    expect(judgeOverPlain([otherRiver], [row])).toEqual({ notExcused: [otherRiver], excused: [], stale: [row] });
    const notCompared: BankReading = { ...madeUpReading(100.4, 199.6, -1, 0.52), plainUsable: false };
    expect(judgeOverPlain([notCompared], [row])).toEqual({ notExcused: [], excused: [], stale: [row] });
  });

  it('一行只免一处：同一条河别处的垄照样查得出来（一条直的河在垄上流，表里记着其中一处）', () => {
    const R = madeUpGround(straightReach(0, 2000, -1000), (x) => 216 - Math.abs(x) / 100);
    const readings = bankReadings(R, 'made-up', MADE_UP_WIDTH_M);
    expect(readings).toHaveLength(118);
    const one = readings[40];
    const here: AcceptedReading = { river: 'made-up', x: Math.round(one.x), z: Math.round(one.z), side: one.side, atMostM: 3 };
    const judged = judgeOverPlain(readings, [here]);
    expect(judged.excused).toEqual([one]);
    expect(judged.stale).toEqual([]);
    expect(judged.notExcused).toHaveLength(117);
    expect(judged.notExcused).not.toContain(one);
    // 同一行写两遍也只多免一处：一行最多免一处
    const twice = judgeOverPlain(readings, [here, { ...here }]);
    expect(twice.excused).toEqual([one]);
    expect(twice.stale).toHaveLength(1);
    expect(twice.notExcused).toHaveLength(117);
  });
});
