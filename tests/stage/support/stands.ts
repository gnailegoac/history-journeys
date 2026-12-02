// 每一种时代样式的装裱和座子，数三角形的测试怎么拿到：样式的名字 → 它的座子多少个三角形（那种样式自己的定数）、怎么造、
// 木头上的反光白天是几成。一座沙盘的预算数的是它自己的样式的座子（读者在这座沙盘上真的看到的那一只），不是哪一种写死的。
// 登记表（src/stage/styles.ts）里有几种样式，这里就有几行：少了一行，tests/stage/styles.test.ts 不通过。

import type { MeshStandardMaterial } from 'three';
import type { FrameCoords } from '../../../src/domain/sceneGeo';
import type { Stand } from '../../../src/stage/three/internal';
import { STAND_TRIANGLES as RELIEF_TRIANGLES, buildCase } from '../../../src/stage/three/style/painted-relief/stand';
import { STAND_TRIANGLES as SONG_TRIANGLES, buildTable } from '../../../src/stage/three/style/song-qinglv/stand';

/** 造出来的座子，连它木头的材质（测试看它的反光）。 */
export type BuiltStand = Stand & { wood: MeshStandardMaterial };

export interface StandFacts {
  /** 这种样式的座子多少个三角形。 */
  triangles: number;
  /** 照沙盘的范围造出来（就是样式里 stand.build 的那个函数）。 */
  build(coords: FrameCoords, palette: Record<string, string>): BuiltStand;
  /** 木头上的环境反光白天是几成（压暗到 1 时的数）。 */
  shine: number;
  /** 它的材质上至少挂着几张现做的贴图（装裱和座子：锦、木头……；匣子：木头、衬条）。 */
  textures: number;
}

export const STANDS: Readonly<Record<string, StandFacts>> = {
  'song-qinglv': { triangles: SONG_TRIANGLES, build: buildTable, shine: 0.55, textures: 3 },
  'painted-relief': { triangles: RELIEF_TRIANGLES, build: buildCase, shine: 0.4, textures: 2 },
};

/** id 这种样式的座子。这里没有它那一行的，说一句就停（不拿别的样式的座子顶着数）。 */
export function standFor(id: string): StandFacts {
  const facts = STANDS[id];
  if (!facts) throw new Error(`样式“${id}”的座子没有写进 tests/stage/support/stands.ts：数三角形要用它自己的座子`);
  return facts;
}
