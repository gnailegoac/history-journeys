// 做站点沙盘的地形文件的工具（npm run town:terrain）给哪一座沙盘做，和这座沙盘自己的那几样：
// 用哪几张地形瓦片，河要不要放平、照哪条河、哪一点上一米也不减，工具顺手量哪几处的高（给考证记录用）。一座沙盘一行。
//
// 怎么说给哪一座做：环境变量 TOWN_TABLE=<人物>/<场景文件的名字>（如 goethe/weimar-1）。
//   表里只有一座的时候可以不写，做的就是它；有两座以上就得写，不写工具停下来说表里有谁。
// 不写在这张表里、从场景文件自己读的：范围（frame）、地形文件的格子（terrain 的 cols、rows、west、east、north、south）、
//   地形文件叫什么（terrain.file）、河的中线（water.rivers 里那条河的 line）。
// 瓦片在哪个文件夹：环境变量 TOWN_TILES（一个完整的路径，或者相对项目的根目录）。文件名是 <层>-<x>-<y>.png。
//   瓦片是事先取好的，不进仓库；工具只读文件，不连任何外面的服务。
// 只有常数和一个只算数的函数，不碰磁盘。

import type { LngLat } from './terrainTool';

/** 表里的一行：一座站点沙盘的地形文件照什么做。 */
export interface TownTable {
  /** 人物的文件夹名，场景文件的名字（不带 .json）。 */
  figure: string;
  scene: string;
  /** 地形瓦片：哪一层，x、y 各从几到几（两头都含）。 */
  tiles: { zoom: number; x: [number, number]; y: [number, number] };
  /**
   * 河要放平的沙盘写这一项（做法见 ./levelRiver.ts）：river 是场景里那条河的 id；near 是定高度的那一点
   * （河上离它最近的一点的河面就是放平以后河在的高度，那里一米也不减）；withinM 是放平以后河面离那个高度最多差多少米，
   * 差得比它多，工具停下来说，什么也不写。不写这一项就不放平。
   */
  level?: { river: string; near: LngLat; withinM: number };
  /** 工具顺手量的几处：名字和坐标。量到的是今天的高和做出来的文件里的高，印出来，不写进文件。 */
  readings: readonly { name: string; at: LngLat }[];
}

export const TOWN_TABLES: Record<string, TownTable> = {
  // 歌德的魏玛：九张瓦片；伊尔姆河从进沙盘到出沙盘落了二十多米，照它放平，集市广场旁边的河面那个高度上一米也不减。
  // 量的几处是考证记录（docs/research/weimar-scene.md）里那张表上的；坐标是各处今天的位置。
  'goethe/weimar-1': {
    figure: 'goethe',
    scene: 'weimar-1',
    tiles: { zoom: 12, x: [2175, 2177], y: [1370, 1372] },
    level: { river: 'ilm', near: [11.3292, 50.9793], withinM: 1.5 },
    readings: [
      { name: '集市广场', at: [11.3292, 50.9793] },
      { name: '宫殿的旧址', at: [11.3322, 50.9806] },
      { name: '河边的草地（园中小屋西边）', at: [11.3352, 50.9762] },
      { name: '园中小屋', at: [11.3369, 50.9761] },
      { name: '美景宫', at: [11.3486, 50.9486] },
      { name: '蒂福尔特', at: [11.3636, 50.9939] },
      { name: '埃特斯堡', at: [11.274, 51.0324] },
    ],
  },
};

/**
 * 这一次给哪一座做。asked 是 TOWN_TABLE 的值：写了就用它（表里没有，停下来说）；
 * 没写而表里只有一座，就是它；没写而表里不止一座，停下来说表里有谁。
 */
export function townTable(asked: string | undefined, tables: Record<string, TownTable> = TOWN_TABLES): { key: string; table: TownTable } {
  const keys = Object.keys(tables);
  if (asked) {
    const table = tables[asked];
    if (!table) throw new Error(`TOWN_TABLE 写的是 ${asked}，做站点沙盘地形文件的那张表里没有它（表里有：${keys.join('、')}）`);
    return { key: asked, table };
  }
  if (keys.length === 1) return { key: keys[0], table: tables[keys[0]] };
  throw new Error(`做站点沙盘地形文件的那张表里有 ${keys.length} 座沙盘（${keys.join('、')}），用 TOWN_TABLE 说给哪一座做`);
}
