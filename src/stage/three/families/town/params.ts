// town 这一家的摆件各认哪些参数。表的样子同 src/domain/sceneKinds.ts 里的 THING_PARAMS（那边给这五种各留着一行空的）：
// 这一家的程序（../town.ts）照这张表读参数，校验（tests/content/sceneRules.ts）也照它查。
// 放在这一家自己的文件夹里：添一个参数、改一个名字只动这一家，哪一座别的沙盘的程序都不跟着变。
// 这个文件里注释以外不写汉字，也不写 ASCII 以外的字符（缘故见 ../town.ts 的开头）。

import type { ParamType } from '../../../../domain/sceneKinds';

/** 屋顶铺的什么：tile 瓦，slate 石板，shingle 木瓦。 */
const COVER = ['tile', 'slate', 'shingle'] as const;

export type TownKind = 'house-row' | 'block' | 'church' | 'round-tower' | 'stone-bridge';

/**
 * 各种零件认哪些参数。大小是场景里写的（米）：lengthM 是长的一边，depthM 是短的一边，storeys 是几层。
 *   block 单座的房屋。roof：saddle 两面坡，hipped 四面坡，none 没有屋顶（只剩墙）；alone：独自立在一块地上的小屋
 *     （远了连同挨着它的东西整组放大；不写是城里的大房子）。
 *   house-row 沿街成排的房屋：线是临街的那一面。
 *   church 教堂：tower 是塔顶的样子（spire 尖的，cap 圆的），towerM 是塔连顶多高。
 *   round-tower 圆塔：cap 是顶的样子（cone 圆锥，curved 弯的）。
 *   stone-bridge 石桥：arches 是几孔。
 */
export const TOWN_PARAMS = {
  'house-row': { depthM: 'number', storeys: 'number', cover: COVER, seed: 'number' },
  block: { lengthM: 'number', depthM: 'number', storeys: 'number', roof: ['saddle', 'hipped', 'none'], cover: COVER, alone: 'boolean' },
  church: { lengthM: 'number', depthM: 'number', tower: ['spire', 'cap'], towerM: 'number', cover: COVER },
  'round-tower': { widthM: 'number', heightM: 'number', cap: ['cone', 'curved'], cover: COVER },
  'stone-bridge': { widthM: 'number', arches: 'number' },
} as const satisfies Record<TownKind, Record<string, ParamType>>;

/**
 * 现在造得出来的。things：哪几种摆件；must 是这一种非写不可的参数（大小没有默认的），words 是“几个词里选一个”的参数里
 * 造得出来的那几个词。trees：这一家的树里种得出来的那几种（名字在 src/domain/sceneKinds.ts 里点缀 trees 的 type 里）。
 * 起了名字、这里没有的，是还没有造的：校验不让它摆上沙盘，造的程序碰到了也说清楚，不悄悄造成别的样子。
 * 造出一样，就在这里添上它。
 */
export const TOWN_BUILT: {
  things: Partial<Record<TownKind, { must: readonly string[]; words: Record<string, readonly string[]> }>>;
  trees: readonly string[];
} = {
  things: {
    block: { must: ['lengthM', 'depthM', 'storeys'], words: { roof: ['saddle', 'hipped'], cover: ['tile'] } },
  },
  trees: ['orchard'],
};
