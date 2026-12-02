// 彩绘地形模型（'painted-relief'）这一种时代样式，整套：颜色、地面的分带、模型跟着远近怎么变、题签抬多高、灯。
// 这个文件里是站点沙盘才用的那一半（地面的颜色和分带，小模型的颜色，题签抬多高；模型跟着远近怎么变的那张表在 ./figure.ts）；
// 每一座沙盘都用的那一半（灯、匣子、全程沙盘的那一份、小像）在 ./painted-relief-route.ts，这里引进来合成整套。
// 站点沙盘取这个文件（连它引的那一半，两小块一起下载）；全程沙盘只取那一半。登记在 src/stage/styles.ts，怎么取见 ../index.ts。
//
// 样子是一座上了色的地形模型：河谷和河谷两边的坡是淡淡的麦秆黄，高处才转成橄榄绿，河是灰蓝的一道；
// 颜色就是这位人物的全程沙盘上的那几种（做图的工具里的那张色表，tests/tools/route/paintRelief.ts）。
// 只有白天：没有夜，没有云气，没有雾（那一半里写着），河上不画水纹。
//
// 给地面上色的程序是哪一种样式都共用的那一个（src/stage/ground/paint.ts），它本来是照青绿山水的画法写的：
// 山脚一带画赭色、顺着坡画一道一道的皴、沟里压深、山脊提亮、四边留出空绢。这种样式不要这些，都是用数和颜色盖掉的，程序没有动：
//   转成橄榄绿用的是原来山顶的那一带（blue）：这一带只上颜色，不带笔触。最高处再深一层的那一带（deepBlue）不用；
//   山腰那一带（green）起在比哪里都高的地方：山脊上提亮的那一层跟着它走，不画；
//   山脚那一带（foot）和橄榄绿那一带起在一处、上足在一处，它的两种颜色（山脚的、皴和沟里的）都写成橄榄绿：
//     橄榄绿上再画橄榄绿，看不出来。要它，是因为四边的空绢只画在这一带以外：有了它，高处的颜色一直到沙盘的边上；
//   四边的空绢写成麦秆黄：低处的边上看不出来；
//   田的三种颜色、河边的草色，都写成和平地一样的麦秆黄。
// 盖不掉的有两样（颜色是共用的程序里写死的，不是样式的）：高处坡陡的地方，皴里留的那一道一道浅色还在，最多两成，
// 贴近了看是很淡的细纹；高处和低处之间那一截伸到沙盘边上的地方，边上几百米会往麦秆黄淡下去一些。
// 这些颜色的名字是共用的程序认的名字（照头一种样式的颜料起的），在这里只是几个格子的名字。

import type { ThingKind } from '../../../../domain/scene';
import type { GroundColour } from '../../../ground/types';
import type { StageStyle } from '../../internal';
import { PAINTED_RELIEF_FIGURE } from './figure';
import { style as common } from './painted-relief-route';
// 这一句只为打包（缘故见 ./painted-relief-route.ts 里同样的一句）。
import '../../engine';

/** 哪一层的沙盘都要的那几种颜色，写在 ./painted-relief-route.ts 里：下面那张表接着它写，不另写一遍。 */
const COMMON = common.palette;

// ---------------------------------------------------------------- 颜色

/** 全程沙盘上的那几种：耕地的麦秆黄两种，谷底的黄绿，丘陵的橄榄绿和它的暗面，岸边的浅色。 */
const STRAW = '#dfd9b0';
const STRAW_PALE = '#e6e0bd';
const MEADOW = '#cfd3a3';
const OLIVE = '#8a9a64';
const OLIVE_SHADE = '#748659';
const BANK = '#eef0de';

/** 地面上色用的颜色。 */
const GROUND_COLOURS: Record<GroundColour, string> = {
  // 河谷和坡：麦秆黄，两种轮着
  tea: STRAW,
  teaWarm: STRAW_PALE,
  // 比河面还低的洼地带一点黄绿
  meadow: MEADOW,
  // 田：头一版不画田，三种都是麦秆黄
  fieldA: STRAW,
  fieldB: STRAW,
  fieldC: STRAW,
  // 这两种是山脚和皴用的：那一带只在上足了橄榄绿的高处才起，写成橄榄绿就看不出来（平地上零星掺的那一成也是它：一点不匀）
  ochre: OLIVE,
  ochreDeep: OLIVE,
  // 山腰那一带关掉了：用不到
  shilu: OLIVE,
  shiluDeep: OLIVE,
  // 高处：橄榄绿。最高处再深一层的那一带关掉了，那一种颜色用不到
  shiqing: OLIVE,
  shiqingDeep: OLIVE,
  // 河岸的一道浅色，水底
  sand: BANK,
  bed: '#9fbccb',
  // 四边
  blank: STRAW,
  // 路和城里的地面：还没有用到
  road: BANK,
  path: '#c9bf9a',
  cityGround: STRAW_PALE,
  court: BANK,
  sprout: MEADOW,
};

/** 全部颜色。前面是地面的；水、小模型的几种是共用的零件库和水面要的名字，一种不能少。 */
const PALETTE: Record<string, string> = {
  ...COMMON,
  ...GROUND_COLOURS,
  // 水：灰蓝的一道，深浅两种；这种样式没有大水，两套写成一样
  water: '#7da0b6',
  waterDeep: '#4f7f9e',
  waterCalm: '#7da0b6',
  waterCalmDeep: '#4f7f9e',
  // 小模型：浅色的墙，红褐的瓦，灰蓝的石板，深色的木头，浅灰黄的石头。现在一样模型也没有摆；零件库要这些名字
  tile: '#a5553f',
  plaster: '#ebe4d2',
  vermilion: '#a5553f',
  earthYellow: '#ebe4d2',
  timber: '#4a3a30',
  brick: '#c9c0aa',
  stone: '#c9c0aa',
  earth: '#cfc6a4',
  thatch: '#857763',
  boat: '#4a3a30',
  mat: '#cfc6a4',
  tree: OLIVE_SHADE,
  treeBlue: '#6b7f5c',
  treeOlive: OLIVE,
  willow: '#9aa878',
  rock: '#a79a86',
  rockPale: '#d8d5cc',
  rammedEarth: '#c9c0aa',
  bankEarth: '#cfc6a4',
};

// ---------------------------------------------------------------- 题签抬多高

/**
 * 题签指着一样摆件时，比它脚下的地面高出多少（沙盘里的米，模型是本来的大小时）。
 * 这十五种是共用的零件库里现有的摆件，模型多高是零件库定的，不跟着样式变：数同头一种样式里的一样。
 * 这种样式的沙盘上现在一样也没有摆；自己的房屋做出来以后在这里添它们的数。
 */
const STRIP_LIFT: Record<ThingKind, number> = {
  wall: 62,
  gate: 8,
  tower: 76,
  pavilion: 38,
  'hall-group': 40,
  house: 28,
  dike: 30,
  bank: 6,
  'timber-bank': 10,
  cliff: 100,
  'earth-wall': 12,
  'small-gate': 24,
  'pontoon-bridge': 8,
  pool: 5,
  'grave-mound': 15,
};

// ---------------------------------------------------------------- 合起来

/** 这一带起在比哪里都高的地方：就是不画。 */
const OFF: [number, number] = [90_000, 90_001];

/** 这种样式，整套：每一座沙盘都用的那一半，加上站点沙盘才用的。登记表（src/stage/styles.ts 的 load）取到这个文件以后，拿的就是它。 */
export const style: StageStyle = {
  ...common,
  palette: PALETTE,
  ground: {
    colours: GROUND_COLOURS,
    // 比“平地”（场景里 terrain.recipe.plainBaseM）高出多少米起转成橄榄绿、到多少米上足（blue）；
    // 山脚那一带和它一起起、一起上足（缘故见文件开头）：两带的数要一样，不然沙盘边上会有一道齐齐的印子
    bands: { foot: [60, 115], green: OFF, blue: [60, 115], deepBlue: OFF },
  },
  figure: PAINTED_RELIEF_FIGURE,
  stripLift: STRIP_LIFT,
};
