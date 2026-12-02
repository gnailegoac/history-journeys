// 彩绘地形模型这一种样式里，模型跟着镜头远近怎么变：每一类从多远起不再变小、最多放大几倍、放大到头时留几成、摊开几倍。
// “远近”都是折算过的远近 D（见 ../../kit/figure.ts 的 equivalentDistance）。怎么用这些数也在那个文件里。
//
// 这张表现在只有样子：这种样式的站点沙盘上还一样模型也没有摆（头一座是魏玛，先只有地面）。
// 数是照着“一座一两公里见方的小城摆在十来公里的沙盘上”起的头，没有对着图片调过；摆上房屋以后对着图片重定。
// 类的名字是沙盘程序里共用的那十四个（../../internal.ts 的 FigureClass），一类不能少；这种样式用不到的类也写着数。

import type { FigureStyle } from '../../internal';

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
    // 地上单座的小屋，连同挨着它的东西整组放大
    hut: { holdFromM: 4000, maxTimes: 4, spreadAtMax: 4 },
    shed: { holdFromM: 3000, maxTimes: 2.5 },
    pavilion: { holdFromM: 4500, maxTimes: 3.5, spreadAtMax: 3.5 },
  },
  detailFadeM: [17000, 24000],
  closeTreesM: [3000, 4500],
};
