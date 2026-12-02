// 彩绘地形模型这一种样式里，模型跟着镜头远近怎么变：每一类从多远起不再变小、最多放大几倍、放大到头时留几成、摊开几倍；
// 和这种样式的沙盘上摆得了的房屋各算哪一类、题签抬多高、占多大一块地（PAINTED_RELIEF_KINDS）。
// “远近”都是折算过的远近 D（见 ../../kit/figure.ts 的 equivalentDistance）。怎么用这些数也在那个文件里。
//
// 这种样式的站点沙盘上摆的是 town 这一家的房屋（../../families/town.ts）。表里的数是照着“一座一两公里见方的小城摆在
// 十来公里的沙盘上”起的头；单座的小屋那一类（hut）是对着图片定的，别的类摆上房屋以后对着图片重定。
// 类的名字是沙盘程序里共用的那十四个（../../internal.ts 的 FigureClass），一类不能少；这种样式用不到的类也写着数。

import type { SceneThing, ThingKind } from '../../../../domain/scene';
import type { FigureStyle, KindFigure } from '../../internal';

export const PAINTED_RELIEF_FIGURE: FigureStyle = {
  rules: {
    // 这种样式的沙盘上没有城墙：这一类用不到
    wallH: { holdFromM: 16000, maxTimes: 1.5 },
    // 教堂的塔、宫殿的塔这样立在地上的高东西
    tower: { holdFromM: 9000, maxTimes: 2.25 },
    wallTop: { holdFromM: 6000, maxTimes: 2.25 },
    // 城里成组的大房子，整组绕着中心放大
    yardCity: { holdFromM: 12000, maxTimes: 1.5, spreadAtMax: 1.5 },
    // 城外成组的房子
    yardOut: { holdFromM: 12000, maxTimes: 2, spreadAtMax: 2 },
    // 沿街成排的房屋：放大到头时五座留一座
    cityHouse: { holdFromM: 12000, maxTimes: 2, keepAtMax: 0.2, spreadAtMax: 2 },
    // 村子里的屋
    village: { holdFromM: 10000, maxTimes: 2, keepAtMax: 0.6, spreadAtMax: 1.5 },
    // 这种样式的沙盘上没有船，石头也不单摆：三类用不到，一样也不去掉
    boat: { holdFromM: 10000, maxTimes: 1.3, keepAtMax: 1 },
    smallBoat: { holdFromM: 4000, maxTimes: 2, keepAtMax: 1 },
    rock: { holdFromM: 8000, maxTimes: 1.5, keepAtMax: 1 },
    // 树：放大到头时三棵留一棵
    tree: { holdFromM: 14000, maxTimes: 2, keepAtMax: 0.335 },
    // 地上单座的小屋，连同挨着它的东西整组放大。一座小屋只有十来米长：镜头拉到最近（900 米）它同真的差不多大，
    // 再退远就不跟着变小了——从 1600 起它在画面上一直是十五六个像素长，退到 6400 放大到四倍为止。
    // 1600 是对着图片定的，也是这个数现在能取的最小的一头：
    // 放大是圆着起头的（../../kit/figure.ts 的 sat）：比这个数近一些的地方已经大了一点点——1300 的话，D = 800 上是 1.0017 倍。
    // 每一座沙盘在 D = 800 上每个顶点都要在本来的地方（差不到 5 毫米，tests/stage/scene-figures.test.ts）：
    // 屋角离脚十一二米的一座小屋，这个数要到 1550 上下才过得去（1300 的话，那个角挪了两厘米）；更大的房屋要更大的数
    hut: { holdFromM: 1600, maxTimes: 4, spreadAtMax: 4 },
    shed: { holdFromM: 3000, maxTimes: 2.5 },
    pavilion: { holdFromM: 4500, maxTimes: 3.5, spreadAtMax: 3.5 },
  },
  detailFadeM: [17000, 24000],
  closeTreesM: [3000, 4500],
};

// ---------------------------------------------------------------- 这种样式的房屋

/** 一层多高（米）；屋顶每一米进深升多高。同造模型的那一边（../../families/town.ts）是一样的两个数，两边要一起改。 */
const STOREY_M = 3.2;
const ROOF_RISE = 0.64;
/** 题签的那个点比屋脊高多少（米，模型是本来的大小时）。 */
const OVER_M = 1.5;
/** 独自立着的小屋占的那一块地，比它自己的四边各多出多少（米）。挨着它的东西（园子里的树）落在这一块里才跟着它整组放大。 */
const PLOT_MARGIN_M = 10;

/** 场景里写的一个数；没有写就是 0——大小没有默认的，没写大小的房屋校验不放行。 */
const written = (thing: SceneThing, name: string): number => {
  const v = thing.params?.[name];
  return typeof v === 'number' ? v : 0;
};

/**
 * 这种样式的沙盘上摆得了的、沙盘程序自己不造的摆件：只写造得出来的那几种（造出一种，在这里添它）。
 * 没有列在这里的种类，这种样式的沙盘上摆不了：校验不放行（题签没有地方落）。
 *
 * block（单座的房屋）题签抬多高，只有这一条算法：几层 × 一层的高 + 进深 × 屋顶的陡 + 屋脊上面留的那一截。
 * 这个高是从模型的脚量起的——模型的高也从脚量起，脚埋在它那一点的地面下面 1 米（不悬空）；而题签的那个点是从地面起算的。
 * 所以模型是本来的大小时，那个点在屋脊上面 1 + 1.5 米；模型放大到几倍，这个数的后一半也放大到几倍，前一半不变。
 * 独自立着的（alone）算 hut 一类，占它自己的长方形四边各多出十米的一块，是一组的主角；别的算城里的大房子。
 */
export const PAINTED_RELIEF_KINDS: Partial<Record<ThingKind, (thing: SceneThing) => KindFigure>> = {
  block: (thing) => {
    const depth = written(thing, 'depthM');
    const lift = written(thing, 'storeys') * STOREY_M + depth * ROOF_RISE + OVER_M;
    if (thing.params?.alone !== true) return { cls: 'yardCity', lift };
    const back = depth / 2 + PLOT_MARGIN_M;
    return { cls: 'hut', lift, plot: { halfX: written(thing, 'lengthM') / 2 + PLOT_MARGIN_M, back: -back, front: back } };
  },
};
