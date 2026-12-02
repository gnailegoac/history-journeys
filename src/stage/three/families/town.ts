// 小城这一家：一座十八世纪小城的房屋。现在造得出来的是单座的房屋（摆件 block）和园子里的小果树（点缀 trees 的 type: orchard）；
// 成排的房屋、教堂、圆塔、石桥先起了名字（src/domain/sceneKinds.ts），还没有造（哪些造得出来记在 ./town/params.ts 的 TOWN_BUILT）。
// 按家分块：场景里写到了这一家的东西，造模型以前才下载这个文件（登记在 src/stage/families.ts，规矩见 ../kit/families.ts）。
// 只算形状，不碰页面。
//
// 这个文件和 ./town/ 里的文件，注释以外不写汉字，也不写 ASCII 以外的字符：做字体的工具把 src/ 里每一句写在引号里的字
// 都当成页面上要显示的字，写了就会进框架的字体文件（tests/stage/styles.test.ts 查）。报错的话因此是英文的。
//
// 单座的房屋是一个素的盒子：四面墙，一个屋顶，没有门窗、烟囱。大小全是场景里写的（长、宽、几层），这里一个默认也没有。
// 高度从它的脚量起：脚在它那一点的地面下面一点（样式说埋多深，../internal.ts 的 KindFigure.sink），模型绕着脚放大；
// 一层多高、屋顶多陡是下面两个数——样式里算题签抬多高用的是同样的两个数（../style/painted-relief/figure.ts），
// 两边要一起改（tests/stage/kit-town.test.ts 拿造出来的模型去对题签的那一点）。
// 墙往下接到地面以下：坡上的房子四个角的地面不一样高，模型远了还要放大好几倍，墙脚照“放大的一路上四个角和四条边的中点
// 脚下最低的地面”再往下留一截，哪个远近上都不悬空。

import * as THREE from 'three';
import type { SceneThing } from '../../../domain/scene';
import { readParams } from '../../../domain/sceneParams';
import type { Vec3 } from '../../ground/types';
import type { KitFamily } from '../kit/families';
import { kindFigure } from '../kit/figure';
import { FB } from '../kit/geo';
import type { FigureTag } from '../kit/geo';
import { facingRy, groundY, groupPoint, joinedTo, local } from '../kit/pass';
import type { Pass } from '../kit/pass';
import { hex } from '../kit/util';
import { meshHeightAt } from '../meshHeight';
// 这一句只为打包：这一家的程序只在沙盘程序已经下载了以后才取。写了这一句，打包的工具就知道沙盘程序那一块一定在，
// 两边共用的东西（three 的核心、零件库的批次和小工具）留在那一块里直接用（和另外几家一样）。
import '../engine';
import { TOWN_PARAMS } from './town/params';

/** 这一家自己的材质：白的，没有贴图，颜色全写在顶点上（从样式的颜色里取）。 */
const MAT = 'town';

/** 一层多高（米）。 */
const STOREY_M = 3.2;
/**
 * 屋顶每一米进深升多高，照屋顶的样子：两面坡和四面坡一样陡。没有列在这里的样子是还没有造的。
 * 0.64 是对着图片定的：两层、进深七米的一座小屋，屋顶的高是墙高的七成上下（1777 年画它的那一幅画上是这样）。
 */
const ROOF_RISE: Partial<Record<string, number>> = { saddle: 0.64, hipped: 0.64 };
/** 屋顶铺的什么用样式里的哪一种颜色。没有列在这里的是还没有造的。 */
const COVER_COLOUR: Partial<Record<string, string>> = { tile: 'tile' };
/** 墙用样式里的哪一种颜色。 */
const WALL_COLOUR = 'plaster';
/** 墙脚比算出来的最低的地面再低多少（米）。 */
const SKIRT_SPARE_M = 0.5;
/** 放大的一路上取几处量墙脚下的地面。 */
const SKIRT_STEPS = 8;

/** 样式里的一种颜色写成顶点上的数（线性的光，0 到 1）。 */
function vertexColour(pass: Pass, name: string): Vec3 {
  const [r, g, b] = hex(pass.ctx.style.palette[name]);
  const c = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
  return [c.r, c.g, c.b];
}

/** 一个朝外的方向，长度是 1（每个面自己的法线）。 */
function unit(x: number, y: number, z: number): Vec3 {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

/**
 * 单座的房屋：四面墙从地面以下到檐口，上面一个屋顶，屋脊顺着长的一边。
 * 两面坡（saddle）：两头是墙的颜色的山墙。四面坡（hipped）：屋脊两头各收进半个进深，两头也是坡。
 * 它自己的坐标里，x 顺着长的一边，z 是进深，正面是 +z（和零件库别的零件一样）；facing 是正面朝哪边。
 */
function buildBlock(pass: Pass, thing: SceneThing): void {
  if (!thing.at) return;
  const { ctx } = pass;
  const p = readParams(TOWN_PARAMS.block, thing.params);
  const { lengthM, depthM, storeys } = p;
  if (lengthM === undefined || depthM === undefined || storeys === undefined) {
    throw new Error(`town: block "${thing.id}" must write lengthM, depthM and storeys; no size is made up here`);
  }
  const roof = p.roof ?? 'saddle';
  const rise = ROOF_RISE[roof];
  const cover = COVER_COLOUR[p.cover ?? 'tile'];
  if (rise === undefined || cover === undefined) {
    throw new Error(`town: block "${thing.id}" asks for roof "${roof}" and cover "${p.cover ?? 'tile'}"; one of them is not built yet`);
  }

  const a = lengthM / 2;
  const b = depthM / 2;
  /** 檐口、屋脊比脚高多少；屋脊的一半多长。 */
  const eaves = storeys * STOREY_M;
  const top = eaves + depthM * rise;
  const ridge = roof === 'hipped' ? Math.max(0, a - b) : a;

  const [x, z] = local(pass, thing.at);
  const own = kindFigure(thing, ctx.style);
  const sink = own?.sink ?? 1;
  const foot: Vec3 = [x, groundY(pass, x, z) - sink, z];
  const ry = facingRy(thing.facing);
  const cos = Math.cos(ry);
  const sin = Math.sin(ry);
  /** 它自己的坐标里的一点（u 顺着长边，h 比脚高多少，w 是进深），放大 times 倍以后在沙盘上哪里。 */
  const at = (u: number, h: number, w: number, times = 1): Vec3 => [x + (u * cos + w * sin) * times, foot[1] + h * times, z + (-u * sin + w * cos) * times];
  /** 它自己的坐标里的一个方向，在沙盘上朝哪边。 */
  const dir = (u: number, h: number, w: number): Vec3 => unit(u * cos + w * sin, h, -u * sin + w * cos);

  // 墙脚往下接多深：放大的一路上，四个角和四条边的中点脚下的地面都在墙脚上面。地面取两样里低的那个：东西立的那一面（groundY）
  // 和画出来的地形板。样式写了 onPlate 的沙盘上这两样是同一面（地形板在这里问了两回）；没有写的沙盘上是高程和地形板
  const joined = joinedTo(pass, thing.id);
  const cls = joined ? joined.cls : (own?.cls ?? null);
  const most = cls ? Math.max(1, ctx.style.figure.rules[cls].maxTimes) : 1;
  const mesh = meshHeightAt(ctx.samplers, ctx.coords);
  let skirt = sink;
  for (let k = 0; k <= SKIRT_STEPS; k++) {
    const times = 1 + ((most - 1) * k) / SKIRT_STEPS;
    for (const [u, w] of [[-a, -b], [0, -b], [a, -b], [a, 0], [a, b], [0, b], [-a, b], [-a, 0]]) {
      const [px, , pz] = at(u, 0, w, times);
      const low = Math.min(groundY(pass, px, pz), ctx.coords.y(mesh(px, pz)));
      skirt = Math.max(skirt, (foot[1] - low) / times);
    }
  }
  skirt += SKIRT_SPARE_M;

  const wall = vertexColour(pass, WALL_COLOUR);
  const tiles = vertexColour(pass, cover);
  const walls = [wall, wall, wall, wall];
  const roofs = [tiles, tiles, tiles, tiles];
  const fb = new FB();
  for (const s of [-1, 1]) {
    // 长的两面墙，短的两面墙
    fb.quad(at(-a, -skirt, s * b), at(a, -skirt, s * b), at(a, eaves, s * b), at(-a, eaves, s * b), dir(0, 0, s), null, walls);
    fb.quad(at(s * a, -skirt, -b), at(s * a, -skirt, b), at(s * a, eaves, b), at(s * a, eaves, -b), dir(s, 0, 0), null, walls);
    // 长的两面坡
    fb.quad(at(-a, eaves, s * b), at(a, eaves, s * b), at(ridge, top, 0), at(-ridge, top, 0), dir(0, b, s * (top - eaves)), null, roofs);
    // 两头：两面坡的是山墙（墙的颜色），四面坡的是坡
    const end = at(s * ridge, top, 0);
    fb.quad(at(s * a, eaves, -b), at(s * a, eaves, b), end, end, roof === 'hipped' ? dir(s * (top - eaves), a - ridge, 0) : dir(s, 0, 0), null, roof === 'hipped' ? roofs : walls);
  }

  // 记号：自己是一组的主角（独自立着的小屋）绕着自己的脚放大；挨着别的小建筑的跟着那一组；别的照样式说的那一类
  const tag: FigureTag = joined && !joined.main ? { pivot: foot, group: groupPoint(pass, joined, foot, sink), cls: joined.cls } : { pivot: foot, cls };
  const B = pass.bucket(thing.when).main;
  B.tagged(tag, () => B.add(MAT, fb.geo()));
}

export const family: KitFamily = {
  things: { block: buildBlock },
  trees: {
    /**
     * 园子里的小果树：宽 5 到 7 米，露在地面上三米多到七米高（宽的七成到一倍上下）；一处一棵。橄榄绿。
     * 下面的两个数是那一粒横着、竖着各放大多少：零件库的那一粒半径是 1，所以横着的数是半径（2.5 到 3.5）；
     * 它的顶在竖着的数的 1.42 倍的地方，种的时候埋下去 2 米。
     */
    orchard: {
      colour: 'treeOlive',
      size: (rnd) => {
        const s = 2.5 + rnd();
        return [s, s * (1.5 + rnd() * 0.3)];
      },
    },
  },
  materials: [MAT],
};
