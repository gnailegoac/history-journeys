// 全程沙盘上“让开小像”的那一个（src/stage/overlay/placeAround.ts）拿着平着的纸条的摆法（src/stage/overlay/slips.ts）的时候多走的两条路，
// 和给他旁边的名字找位置时少算的那些。都是编出来的方块，在 Node 里跑，不用浏览器、不用哪一座真的沙盘：
//   没有点的名字（一座山脉、一片海的名字，摆出来没有引线）压着他占的那一块：在它自己那一圈里（48 像素）挪开；一圈里没有空位：他停在这里的时候不摆，
//   他走开了回到原处；
//   他旁边立出的名字压着的没有点的名字也这样让；
//   有点的一条碰着他、别的都不动的时候又找不到位置：整个重摆；整个重摆也摆不下：不摆，留空心的圈——
//   只有他脚下那个地名点自己的题签不许这样（它指的那一点在他占的那一块里面）：那一回不整个重摆，它留在原处；
//   读者的手按着沙盘的时候，挪到绕着一圈找出来的位置上（号从 1000 起）的名字、站在这种位置上的有点的题签都留得住；
//   同样的方块交给竖着的纸条的摆法：摆出来的同这两条路没有的时候一个数不差（数是照没有这两条路的程序摆出来抄下的）；
//   给他旁边的名字一个号一个号试的时候，别的题签不跟着重新算；手还在动、留在原来号上的一条只算那一个位置——查的是算了几回，不是用了多久；
//   平着的纸条的整个重摆是找出来的（slips.ts 的 searchSlips）：从没有他的那一份起，只挪非挪不可的几条——一小片挤着的地名，
//   照先后从头挑会把一条甩到一百像素以外，找出来的一份里每一条都在自己那一点 70 像素以内，他脚下那一条紧挨着他；
//   他和挪了的题签都没有碰着的名字留在原处；同样的东西摆两遍是同一份；照同一种算法比，不比从头挑的差（编出来的一批挤着的画面）；
//   找的工夫有上限（数的是试了几步）；读者的手按着沙盘的时候不找；没有不许压的那一块的时候不找；竖着的纸条的摆法不找；
//   实在摆不全的时候，找出来的一份要是不摆他脚下那个地名点自己的题签、照先后从头挑的那一份里指着他占的那一块里面的都摆着，
//   用从头挑的那一份（它在他旁边，不压着他）；这一样在程序里是三问，各有一个画面：只看没有他的时候摆着的几条的那一问
//  （他占的那一块里面另有一个地名点，它的题签哪一份里都摆不下），每一条都看的那一问（指着他占的那一块里面的一条没有他的时候
//   没摆下，从头挑的那一份把它摆出来了），他旁边立出的名字的那一问（找到的一份不摆名字，从头挑的那一份摆着它）；
//   找到的一份里没摆的有点的题签不在他脚下的，用找到的那一份，那一条留空心的圈；
//   几个数各管着什么：挪了的一条比 45 像素长出来的那一截另算（宁可多挪一条近处的），指着他占的那一块里面一点的一条算得更重；
//   从头挑的那一份也照同一种算法算（交叉的引线照样数，两条都留在原处的不算）；最后明着数的时候他旁边立出的名字认的是 40 像素；
//   要得紧的那一下找不到的时候只用一遍一半的工夫。
// 真的沙盘上摆出来怎么样，照行迹一座一座查的在 tests/stage/piece-tables.test.ts。

import { describe, expect, it } from 'vitest';
import { placeStrips } from '../../src/stage/overlay';
import type { StripInput, StripPlacement, StripPlacer } from '../../src/stage/overlay';
import { LEADER_MAX_PX, NAME_LEADER_MAX_PX, PIECE_NAME, SLOTS, aroundPiece } from '../../src/stage/overlay/placeAround';
import { AREA_REACH_PX, SEARCH_FAR_PX, SEARCH_NAME_FAR_PX, SEARCH_STEPS, placeSlips, searchSlips, slipKit } from '../../src/stage/overlay/slips';
import type { StageInsets } from '../../src/stage/types';

const BIG = { width: 800, height: 600 };
/** 只有一行高的画面：纸条高 28，上下各留 4，中心只能在 18 到 26 之间——每一条都排在这一行里，左右挪。 */
const ROW = { width: 800, height: 44 };
const NONE: StageInsets = { top: 0, right: 0, bottom: 0, left: 0 };
type Strip = StripInput['strips'][number];
type Box = NonNullable<StripInput['avoid']>[number];
const slip = (id: string, more: Partial<Strip> = {}): Strip => ({ id, w: 90, h: 28, rank: 0, ...more });
const at = (id: string, x: number, y: number): StripInput['anchors'][number] => ({ id, x, y, visible: true });
/** 平着的纸条的那一层用的摆法：让开小像的那一个套在平着的纸条的摆法外面（slips.ts 的 slipKit 就是这样接的）。一层用一个。 */
const flat = (): StripPlacer => slipKit({ dataset: {} } as unknown as HTMLElement).place(aroundPiece());
/** 竖着的纸条的那一层用的：让开小像的那一个，手里是 placeStrips。 */
const upright = (): StripPlacer => aroundPiece();
const boxOf = (p: StripPlacement, s: Strip): Box => ({ x0: p.x - s.w / 2, y0: p.y - s.h / 2, x1: p.x + s.w / 2, y1: p.y + s.h / 2 });
const overlap = (a: Box, b: Box): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

describe('平着的纸条：没有点的名字让开小像', () => {
  /** 一个镇（有点），一座山脉（没有点，写在 400、300）。 */
  const input: StripInput = { strips: [slip('town'), slip('range', { rank: 1, area: true })], anchors: [at('town', 150, 300), at('range', 400, 300)], size: BIG, insets: NONE };
  const town = { id: 'town', x: 209, y: 300, hidden: false, leader: [150, 300, 164, 300], slot: 100 };
  const home = { id: 'range', x: 400, y: 300, hidden: false, leader: null, slot: 0 };

  it('没有小像的时候：山脉的名字正中摆在写的那个位置上，没有引线', () => {
    expect(flat()(input)).toEqual([town, home]);
  });

  it('他占的那一块压着这个名字的一头：名字挪开——还在它自己那一圈里（离写的地方不超过 48 像素），不压着他，还是没有引线；镇的题签一个数没动', () => {
    const stand: Box = { x0: 430, y0: 280, x1: 450, y1: 320 };
    // 先看清楚：不挪的话是压着的
    expect(overlap(boxOf(home, input.strips[1]), stand)).toBe(true);
    const [first, range] = flat()({ ...input, avoid: [stand] });
    expect(first).toEqual(town);
    expect(range).toEqual({ id: 'range', x: 380, y: 320, hidden: false, leader: null, slot: 1022 });
    expect(Math.hypot(range.x - 400, range.y - 300)).toBeLessThanOrEqual(AREA_REACH_PX);
    expect(overlap(boxOf(range, input.strips[1]), stand)).toBe(false);
  });

  it('他占的那一块把这一圈都盖住了：他停在这里的时候不摆它（缘故是 area：什么也不画，不留空心的圈）；读者的手按着沙盘的时候也不摆；他走开了、挪远了，名字回到写的那个位置', () => {
    const all: Box = { x0: 300, y0: 200, x1: 500, y1: 400 };
    const place = flat();
    const before = place(input);
    const resting = place({ ...input, avoid: [all] }, before);
    expect(resting).toEqual([town, { id: 'range', x: 400, y: 300, hidden: true, leader: null, why: 'area' }]);
    // 一上来就停在这里（题签层刚换了一批）也一样
    expect(flat()({ ...input, avoid: [all] })).toEqual(resting);
    const held = place({ ...input, avoid: [all] }, resting, { moving: true });
    expect(held[1].hidden).toBe(true);
    expect(held[1].why).toBe('area');
    expect(held[0]).toEqual(town);
    // 他走开了（不交 avoid）
    expect(place(input, held)).toEqual([town, home]);
    // 他挪到远处
    expect(place({ ...input, avoid: [{ x0: 700, y0: 500, x1: 720, y1: 540 }] }, resting)).toEqual([town, home]);
  });

  // 2026-12-01 以前这一条的名字是“没有点的名字没处让的那一回不整个重摆：旁边那条有点的题签还在原处（整个重摆的话，它会挪到名字腾出来的地方去）”，
  // 对照的那一句是直接叫平着的纸条的摆法、躲着他摆一遍。那时整个重摆是每一条照先后从头挑；现在是找出来的（它也不动这条镇的题签了），
  // 所以“没有整个重摆”改成直接数：让开小像的那一个一回也没有叫平着的纸条的摆法去整个重摆。照先后从头挑会怎样，对照的那一句照旧查着
  it('没有点的名字没处让的那一回不整个重摆：旁边那条有点的题签还在原处，平着的纸条的摆法一回也没有被叫去整个重摆（每一条都躲着他照先后从头挑的话，它会挪到名字腾出来的地方去）', () => {
    // 山脉的名字先摆（写在 400、300），镇在它左边（290、300）：镇想站的右边挨着山脉的名字，所以站在左边
    const crowded: StripInput = { strips: [slip('range', { area: true }), slip('town', { rank: 1 })], anchors: [at('range', 400, 300), at('town', 290, 300)], size: BIG, insets: NONE };
    const left = { id: 'town', x: 231, y: 300, hidden: false, leader: [290, 300, 276, 300], slot: 200 };
    expect(flat()(crowded)).toEqual([home, left]);
    // 他占的那一块窄而高，正在名字的中间：名字那一圈里的每一个位置都压着它；镇的题签碰不着它
    const stand: Box = { x0: 396, y0: 270, x1: 404, y1: 330 };
    const [range, town2] = flat()({ ...crowded, avoid: [stand] });
    expect(range).toEqual({ id: 'range', x: 400, y: 300, hidden: true, leader: null, why: 'area' });
    expect(town2).toEqual(left);
    // 数一数：躲着他、手又没有在动的那一种叫法（就是整个重摆）一回也没有
    let wholes = 0;
    const counting: StripPlacer = (input, prev, opts) => {
      if (input.avoid?.length && !opts?.moving) wholes++;
      return placeSlips(input, prev, opts);
    };
    const around = aroundPiece() as (input: StripInput, prev: StripPlacement[] | undefined, opts: { moving?: boolean } | undefined, place: StripPlacer) => StripPlacement[];
    expect(around({ ...crowded, avoid: [stand] }, undefined, undefined, counting)).toEqual([range, town2]);
    expect(wholes).toBe(0);
    // 对照：每一条都躲着他照先后从头挑的话（原来的整个重摆就是这样；读者的手按着沙盘、又还没有摆过的那一回现在也还是这样挑），名字不在了，镇会站到右边去
    expect(placeSlips({ ...crowded, avoid: [stand] }, undefined, { moving: true })[1]).toEqual({ id: 'town', x: 349, y: 300, hidden: false, leader: [290, 300, 304, 300], slot: 100 });
    // 现在的整个重摆（找出来的）也不动它：它没有碰着他，也没有哪一条挪了的题签要它腾地方
    expect(placeSlips({ ...crowded, avoid: [stand] })).toEqual([range, town2]);
  });

  it('他旁边立出的名字压着的没有点的名字也让：一行里他站在 400，他的名字只能站在他右边，那里写着一片海的名字——海的名字挪到他的名字的右边去（还在它自己那一圈里），两个名字谁也不压着谁', () => {
    const sea = slip('sea', { area: true });
    const name = slip(PIECE_NAME, { rank: 1 });
    const stand: Box = { x0: 390, y0: 0, x1: 410, y1: 44 };
    const row: StripInput = { strips: [sea, name], anchors: [at('sea', 540, 22), at(PIECE_NAME, 400, 22)], size: ROW, insets: { top: 0, right: 0, bottom: 0, left: 330 }, avoid: [stand] };
    const written = { id: 'sea', x: 540, y: 22, hidden: false, leader: null, slot: 0 };
    // 没有他的时候：海的名字在写的那个位置上
    expect(flat()({ ...row, strips: [sea], anchors: [row.anchors[0]], avoid: undefined })).toEqual([written]);
    const [moved, mine] = flat()(row);
    expect(mine).toEqual({ id: PIECE_NAME, x: 459, y: 22, hidden: false, leader: [400, 22, 414, 22], slot: 100, from: 10 / 14 });
    // 先看清楚：海的名字不让的话，他的名字是压着它的；它碰不着他占的那一块（让的是他的名字，不是他）
    expect(overlap(boxOf(written, sea), boxOf(mine, name))).toBe(true);
    expect(overlap(boxOf(written, sea), stand)).toBe(false);
    expect(moved).toEqual({ id: 'sea', x: 554, y: 22, hidden: false, leader: null, slot: 1000 });
    expect(Math.hypot(moved.x - 540, moved.y - 22)).toBeLessThanOrEqual(AREA_REACH_PX);
    expect(overlap(boxOf(moved, sea), boxOf(mine, name))).toBe(false);
  });

  it('同样的方块交给竖着的纸条的摆法：它不认“没有点”，这一条照旧有引线，同别的题签一样挪开——摆出来的同原来一个数不差', () => {
    const all: Box = { x0: 300, y0: 200, x1: 500, y1: 400 };
    const place = upright();
    expect(place(input)).toEqual([
      { id: 'town', x: 150, y: 260, hidden: false, leader: [150, 300, 150, 274], slot: 0 },
      { id: 'range', x: 400, y: 260, hidden: false, leader: [400, 300, 400, 274], slot: 0 },
    ]);
    expect(place({ ...input, avoid: [all] })).toEqual([
      { id: 'town', x: 150, y: 260, hidden: false, leader: [150, 300, 150, 274], slot: 0 },
      { id: 'range', x: 449, y: 417, hidden: false, leader: [400, 300, 404, 403], slot: 1067, from: 0.970873786407767 },
    ]);
  });
});

describe('平着的纸条：有点的一条没处让，整个重摆', () => {
  /**
   * 一行里两条，都想站在自己那一点的左边：甲在 300，乙在 500。没有小像的时候甲在左（196 到 286），乙在左（396 到 486）。
   * 他占的那一块盖住 310 以左：甲碰着他；甲能去的只有自己那一点的右边，可那里（314 起）挨着乙——乙不动的话甲没处让。
   */
  const input: StripInput = { strips: [slip('a', { side: 'left' }), slip('b', { rank: 1, side: 'left' })], anchors: [at('a', 300, 22), at('b', 500, 22)], size: ROW, insets: NONE };
  const stand: Box = { x0: 0, y0: 0, x1: 310, y1: 44 };
  const without = [
    { id: 'a', x: 241, y: 22, hidden: false, leader: [300, 22, 286, 22], slot: 200 },
    { id: 'b', x: 441, y: 22, hidden: false, leader: [500, 22, 486, 22], slot: 200 },
  ];

  it('没有小像的时候两条各在自己那一点的左边', () => {
    expect(flat()(input)).toEqual(without);
  });

  it('甲没处让：整个重摆——甲到了自己那一点的右边，乙给它腾地方、也到了右边；两条都摆出来了，都不压着他；甲的引线从他占的那一块的边上起', () => {
    const [a, b] = flat()({ ...input, avoid: [stand] });
    expect(a).toEqual({ id: 'a', x: 359, y: 22, hidden: false, leader: [300, 22, 314, 22], slot: 100, from: 10 / 14 });
    expect(b).toEqual({ id: 'b', x: 559, y: 22, hidden: false, leader: [500, 22, 514, 22], slot: 100 });
    expect(overlap(boxOf(a, input.strips[0]), stand)).toBe(false);
    expect(overlap(boxOf(b, input.strips[1]), stand)).toBe(false);
  });

  it('先摆过没有他的一回、他才到的（时间轴停到这一天）：一样；读者的手按着沙盘的时候留在重摆过的位置上；他走开了，两条回到原处', () => {
    const place = flat();
    const before = place(input);
    expect(before).toEqual(without);
    const resting = place({ ...input, avoid: [stand] }, before);
    expect(resting).toEqual(flat()({ ...input, avoid: [stand] }));
    expect(place({ ...input, avoid: [stand] }, resting, { moving: true })).toEqual(resting);
    expect(place(input, resting)).toEqual(without);
  });

  it('整个重摆也摆不下的（不许压的几块把两条能站的地方都盖住了，只露出两条指的那两点）：这一回不摆，缘故是 room（题签层在那一点上留一个空心的圈），不留在原处压着', () => {
    // 三块：295 以左、305 到 495、505 以右——甲指的 300、乙指的 500 都在这几块外面，哪一条也站不下
    const bars: Box[] = [
      { x0: 0, y0: 0, x1: 295, y1: 44 },
      { x0: 305, y0: 0, x1: 495, y1: 44 },
      { x0: 505, y0: 0, x1: 800, y1: 44 },
    ];
    const placed = flat()({ ...input, avoid: bars });
    expect(placed.map((p) => [p.id, p.hidden, p.why, p.leader])).toEqual([
      ['a', true, 'room', null],
      ['b', true, 'room', null],
    ]);
  });

  it('他脚下那个地名点自己的题签不许这样：留出来的地方很窄，他站在这条题签指的点上，它只有一个位置、压着他占的那一块的边——没处让，整个重摆也摆不下，这一回就不整个重摆：它留在原处（引线整条在他身上，不画），不是不摆；读者的手按着沙盘也一样；他走开了，引线回来', () => {
    // 留出来的只有 240 到 396；点在 300，纸条 90 宽：只有右边摆得下（306 到 396），压着他占的那一块（290 到 310）4 像素
    const narrow: StripInput = { strips: [slip('own')], anchors: [at('own', 300, 22)], size: ROW, insets: { top: 0, right: 400, bottom: 0, left: 236 } };
    const feet: Box = { x0: 290, y0: 0, x1: 310, y1: 44 };
    const home: StripPlacement = { id: 'own', x: 351, y: 22, hidden: false, leader: [300, 22, 306, 22], slot: 100 };
    expect(flat()(narrow)).toEqual([home]);
    expect(overlap(boxOf(home, narrow.strips[0]), feet)).toBe(true);
    // 每一条都躲着他从头摆（整个重摆就是这样摆的）是摆不下它的
    expect(placeSlips({ ...narrow, avoid: [feet] })).toEqual([{ id: 'own', x: 300, y: 22, hidden: true, leader: null, why: 'room' }]);
    expect(flat()({ ...narrow, avoid: [feet] })).toEqual([{ ...home, from: 1 }]);
    const place = flat();
    const resting = place({ ...narrow, avoid: [feet] }, place(narrow));
    expect(resting).toEqual([{ ...home, from: 1 }]);
    expect(place({ ...narrow, avoid: [feet] }, resting, { moving: true })).toEqual(resting);
    expect(place(narrow, resting)).toEqual([home]);
    // 上面那一行的两条：他占的那一块盖住整个画面、两条指的点都在里面的时候，两条都留在原处（同竖着的纸条的摆法摆出来的一个样）
    expect(flat()({ ...input, avoid: [{ x0: 0, y0: 0, x1: 800, y1: 44 }] })).toEqual([
      { ...without[0], from: 1 },
      { ...without[1], from: 1 },
    ]);
  });

  it('“他脚下那个地名点自己的题签不许不摆”这一条，竖着的纸条的摆法不走：让开以后引线太长、整个重摆的那一回，指着他脚下那一点的一条摆不下就是不摆（留空心的圈）——同原来一个数不差', () => {
    // 画面 200 × 100。他站在左上那一条指的点上（20、20，占 10 到 30、28 以上）；右下另有一块不许压的（100 到 170、50 以下）
    const small: StripInput = { strips: [slip('near'), slip('own', { h: 60, rank: 1 })], anchors: [at('near', 50, 90), at('own', 20, 20)], size: { width: 200, height: 100 }, insets: NONE };
    const boxes: Box[] = [
      { x0: 10, y0: -10, x1: 30, y1: 28 },
      { x0: 100, y0: 50, x1: 170, y1: 120 },
    ];
    // 没有他的时候两条都摆得出来
    expect(upright()(small).map((p) => p.hidden)).toEqual([false, false]);
    expect(upright()({ ...small, avoid: boxes })).toEqual([
      { id: 'near', x: 50, y: 63, hidden: false, leader: [50, 90, 50, 77], slot: 0 },
      { id: 'own', x: 20, y: 20, hidden: true, leader: null, why: 'room' },
    ]);
  });

  it('同样的方块交给竖着的纸条的摆法：没处让的一条留在原处（引线整条落在他身上，不画），别的一条不动，不整个重摆——同原来一个数不差', () => {
    const base = [
      { id: 'a', x: 229, y: 22, hidden: false, leader: [300, 22, 274, 22], slot: 200 },
      { id: 'b', x: 429, y: 22, hidden: false, leader: [500, 22, 474, 22], slot: 200 },
    ];
    expect(upright()(input)).toEqual(base);
    expect(upright()({ ...input, avoid: [stand] })).toEqual([{ ...base[0], from: 1 }, base[1]]);
    // 盖住整个画面：两条都留在原处
    expect(upright()({ ...input, avoid: [{ x0: 0, y0: 0, x1: 800, y1: 44 }] })).toEqual([
      { ...base[0], from: 1 },
      { ...base[1], from: 1 },
    ]);
    // 直接把 placeStrips 当第四样交进去，也是这一份（认的是它手里拿的是不是竖着的纸条的摆法）
    const handed = aroundPiece() as (input: StripInput, prev: StripPlacement[] | undefined, opts: { moving?: boolean } | undefined, place: typeof placeStrips) => StripPlacement[];
    expect(handed({ ...input, avoid: [stand] }, undefined, undefined, placeStrips)).toEqual([{ ...base[0], from: 1 }, base[1]]);
  });
});

describe('平着的纸条：读者的手按着沙盘的时候，绕着一圈找出来的位置（号从 1000 起）也留得住', () => {
  it('没有点的名字让开他、挪到了一圈里的位置上：手还在动的那一回它留在那里，不是不摆了——让开小像的那一个和平着的纸条的摆法自己都这样', () => {
    const input: StripInput = { strips: [slip('town'), slip('range', { rank: 1, area: true })], anchors: [at('town', 150, 300), at('range', 400, 300)], size: BIG, insets: NONE };
    const stand: Box = { x0: 430, y0: 280, x1: 450, y1: 320 };
    const place = flat();
    const resting = place({ ...input, avoid: [stand] });
    expect(resting[1]).toEqual({ id: 'range', x: 380, y: 320, hidden: false, leader: null, slot: 1022 });
    expect(place({ ...input, avoid: [stand] }, resting, { moving: true })).toEqual(resting);
    const direct = placeSlips({ ...input, avoid: [stand] });
    expect(direct[1].slot).toBeGreaterThanOrEqual(1000);
    expect(placeSlips({ ...input, avoid: [stand] }, direct, { moving: true })).toEqual(direct);
  });

  it('有点的一条四边都站不下、站到了一圈里的位置上（他占的那一块把它那一点的四边都盖住了）：手还在动的那一回它也留在那里', () => {
    const input: StripInput = { strips: [slip('town')], anchors: [at('town', 400, 300)], size: BIG, insets: NONE };
    const all: Box = { x0: 300, y0: 200, x1: 500, y1: 400 };
    const ring = { id: 'town', x: 400, y: 415, hidden: false, leader: [400, 300, 400, 401], slot: 1068 };
    const direct = placeSlips({ ...input, avoid: [all] });
    expect(direct).toEqual([ring]);
    expect(placeSlips({ ...input, avoid: [all] }, direct, { moving: true })).toEqual(direct);
    // 经过让开小像的那一个也一样（引线在他身上的那一截不画：101 像素里的 100）
    const place = flat();
    const resting = place({ ...input, avoid: [all] });
    expect(resting).toEqual([{ ...ring, from: 100 / 101 }]);
    expect(place({ ...input, avoid: [all] }, resting, { moving: true })).toEqual(resting);
  });
});

describe('平着的纸条：整个重摆是找出来的', () => {
  /**
   * 一小片挤着的地名（编的）：画面 900 × 700，留出来的一块是 270 到 620、108 到 460。他站在“home”那一点上（380、170），
   * 占 370 到 390、138 到 178。“home”的题签本来在它那一点的上边，压着他；他上面只剩 26 像素，一条 28 高的纸条摆不进去。
   */
  const strips: Strip[] = [
    slip('home', { w: 112, side: 'above' }),
    slip('spa', { w: 130, rank: 1, side: 'above' }),
    slip('court', { w: 98, rank: 2 }),
    slip('field', { w: 94, rank: 3 }),
    slip('minster', { w: 130, rank: 4 }),
    slip('south', { w: 76, rank: 5, side: 'left' }),
    slip('range', { w: 120, rank: 6, area: true }),
    slip('sea', { w: 120, rank: 7, area: true }),
  ];
  const anchors = [at('home', 380, 170), at('spa', 458, 168), at('court', 430, 154), at('field', 304, 185), at('minster', 358, 197), at('south', 452, 334), at('range', 416, 242), at('sea', 520, 320)];
  const scene: StripInput = { strips, anchors, size: { width: 900, height: 700 }, insets: { top: 108, right: 280, bottom: 240, left: 270 } };
  const stand: Box = { x0: 370, y0: 138, x1: 390, y1: 178 };
  const without: StripPlacement[] = [
    { id: 'home', x: 380, y: 132, hidden: false, leader: [380, 170, 380, 146], slot: 10 },
    { id: 'spa', x: 537, y: 168, hidden: false, leader: [458, 168, 472, 168], slot: 100 },
    { id: 'court', x: 493, y: 133, hidden: false, leader: [430, 154, 444, 147], slot: 104 },
    { id: 'field', x: 324, y: 223, hidden: false, leader: [304, 185, 304, 209], slot: 311 },
    { id: 'minster', x: 447, y: 211, hidden: false, leader: [358, 197, 382, 197], slot: 111 },
    { id: 'south', x: 400, y: 334, hidden: false, leader: [452, 334, 438, 334], slot: 200 },
    { id: 'range', x: 421, y: 255, hidden: false, leader: null, slot: 1003 },
    { id: 'sea', x: 520, y: 320, hidden: false, leader: null, slot: 0 },
  ];
  /** 找出来的一份：挪了三条（“home”“field”“minster”），别的同没有他的时候一个数不差。 */
  const found: StripPlacement[] = [
    { id: 'home', x: 471, y: 208, hidden: false, leader: [380, 170, 415, 194], slot: 1033 },
    without[1],
    without[2],
    { id: 'field', x: 321, y: 157, hidden: false, leader: [304, 185, 304, 171], slot: 0 },
    { id: 'minster', x: 339, y: 218, hidden: false, leader: [358, 197, 358, 204], slot: 203 },
    without[5],
    without[6],
    without[7],
  ];
  /** 上面那一小片地名找一回试的步数。 */
  const STEPS_USUAL = 444;
  /** 每一条都躲着他照要紧的先后从头挑（原来的整个重摆）摆出来的一份：“court”被挤到了 105 像素以外。 */
  const scratch: StripPlacement[] = [
    { id: 'home', x: 472, y: 191, hidden: false, leader: [380, 170, 416, 177], slot: 123 },
    { id: 'spa', x: 458, y: 130, hidden: false, leader: [458, 168, 458, 144], slot: 10 },
    { id: 'court', x: 326, y: 258, hidden: false, leader: [430, 154, 375, 244], slot: 1102 },
    { id: 'field', x: 321, y: 157, hidden: false, leader: [304, 185, 304, 171], slot: 0 },
    { id: 'minster', x: 457, y: 238, hidden: false, leader: [358, 197, 392, 224], slot: 1033 },
    without[5],
    { id: 'range', x: 446, y: 272, hidden: false, leader: null, slot: 1034 },
    without[7],
  ];
  const reach = (p: StripPlacement): number => (p.leader ? Math.hypot(p.leader[2] - p.leader[0], p.leader[3] - p.leader[1]) : 0);
  /** 让开小像的那一个摆出来的：“home”的引线在他身上的那一截不画（横着 35 像素的一段里头 10 像素在他占的那一块里）。 */
  const yielded = found.map((p) => (p.id === 'home' ? { ...p, from: 10 / 35 } : p));

  it('认“太远”的两个数同让开小像的那一个里的是一样的（70 像素；他旁边立出的名字 40 像素）', () => {
    expect(SEARCH_FAR_PX).toBe(LEADER_MAX_PX);
    expect(SEARCH_NAME_FAR_PX).toBe(NAME_LEADER_MAX_PX);
  });

  it('没有小像的时候：八条都摆着，“home”的题签在它那一点的上边', () => {
    expect(flat()(scene)).toEqual(without);
    expect(overlap(boxOf(without[0], strips[0]), stand)).toBe(true);
  });

  it('他站在“home”上：照先后从头挑，会把“court”挤到 105 像素以外；找出来的一份里每一条有点的题签都摆着、都在自己那一点 45 像素以内，“home”的题签在他旁边（露在他外面的引线 30 像素），只挪了三条，没有两条引线交叉，没有一条压着他', () => {
    // 对照：照先后从头挑的那一份（读者的手按着沙盘、又还没有摆过的那一回还是这样挑）
    expect(placeSlips({ ...scene, avoid: [stand] }, undefined, { moving: true })).toEqual(scratch);
    expect(reach(scratch[2])).toBeGreaterThan(100);
    const placed = flat()({ ...scene, avoid: [stand] });
    expect(placed).toEqual(yielded);
    placed.forEach((p, i) => {
      expect(p.hidden, p.id).toBe(false);
      expect(reach(p), p.id).toBeLessThanOrEqual(45);
      expect(overlap(boxOf(p, strips[i]), stand), p.id).toBe(false);
    });
    expect(reach(placed[0]) * (1 - (placed[0].from ?? 0))).toBeLessThan(31);
    expect(placed.flatMap((p, i) => (p.x !== without[i].x || p.y !== without[i].y ? [p.id] : []))).toEqual(['home', 'field', 'minster']);
    // 没有两条引线交叉（各自的两头分在对方的两边）
    const turn = (l: number[], x: number, y: number): number => (l[2] - l[0]) * (y - l[1]) - (l[3] - l[1]) * (x - l[0]);
    placed.forEach((p, i) => {
      placed.forEach((q, j) => {
        if (j <= i || !p.leader || !q.leader) return;
        const cut = turn(p.leader, q.leader[0], q.leader[1]) * turn(p.leader, q.leader[2], q.leader[3]) < 0 && turn(q.leader, p.leader[0], p.leader[1]) * turn(q.leader, p.leader[2], p.leader[3]) < 0;
        expect(cut, `${p.id} ${q.id}`).toBe(false);
      });
    });
    // 没有点的名字（这一回哪一个也不用挪）还在它自己那一圈里，不压着哪一条
    expect(Math.hypot(placed[6].x - 416, placed[6].y - 242)).toBeLessThanOrEqual(AREA_REACH_PX);
    placed.forEach((p, i) => {
      if (i !== 6) expect(overlap(boxOf(p, strips[i]), boxOf(placed[6], strips[6])), p.id).toBe(false);
    });
  });

  it('先摆过没有他的一回、他才到的：一样；同样的东西再摆一遍、换一个新造的再摆一遍，都是同一份；直接叫平着的纸条的摆法——交没有他的那一份、不交——也是这一份；读者的手按着沙盘的时候每一条留在找出来的号上；他走开了，都回到原处', () => {
    const place = flat();
    const before = place(scene);
    expect(before).toEqual(without);
    const resting = place({ ...scene, avoid: [stand] }, before);
    expect(resting).toEqual(yielded);
    expect(place({ ...scene, avoid: [stand] }, resting)).toEqual(yielded);
    expect(flat()({ ...scene, avoid: [stand] })).toEqual(yielded);
    expect(placeSlips({ ...scene, avoid: [stand] }, without)).toEqual(found);
    expect(placeSlips({ ...scene, avoid: [stand] })).toEqual(found);
    expect(searchSlips({ ...scene, avoid: [stand] }, without)).toEqual(found);
    expect(place({ ...scene, avoid: [stand] }, resting, { moving: true })).toEqual(yielded);
    expect(place(scene, resting)).toEqual(without);
  });

  it('没有点的名字，他和挪了的题签都没有碰着的，留在原处——哪怕它写的那个位置空出来了（照先后从头挑的话它会换地方）', () => {
    // 镇的题签在它那一点的右边，正压着一片沼地的名字写的位置：名字站在右下一圈里的位置上
    const moor: StripInput = { strips: [slip('town'), slip('moor', { rank: 1, area: true })], anchors: [at('town', 300, 300), at('moor', 359, 300)], size: BIG, insets: NONE };
    const base = [
      { id: 'town', x: 359, y: 300, hidden: false, leader: [300, 300, 314, 300], slot: 100 },
      { id: 'moor', x: 375, y: 339, hidden: false, leader: null, slot: 1035 },
    ];
    expect(placeSlips(moor)).toEqual(base);
    // 他站在镇的题签上（330 到 350、272 到 318）：镇的题签挪到左边去；名字站的地方他碰不着，挪了的那一条也碰不着
    const feet: Box = { x0: 330, y0: 272, x1: 350, y1: 318 };
    expect(overlap(boxOf(base[1] as StripPlacement, moor.strips[1]), feet)).toBe(false);
    const left = { id: 'town', x: 241, y: 300, hidden: false, leader: [300, 300, 286, 300], slot: 200 };
    expect(placeSlips({ ...moor, avoid: [feet] }, base as StripPlacement[])).toEqual([left, base[1]]);
    expect(placeSlips({ ...moor, avoid: [feet] })).toEqual([left, base[1]]);
    // 对照：照先后从头挑，名字换到了它那一圈里先数到的另一个空位上
    expect(placeSlips({ ...moor, avoid: [feet] }, undefined, { moving: true })).toEqual([left, { id: 'moor', x: 401, y: 300, hidden: false, leader: null, slot: 1032 }]);
  });

  /** 编一个挤着的画面：n 个镇围着画面中间随手撒开（一个小小的取数的办法，每回给同一个 seed 出同一批），两个没有点的名字，他站在头一个镇上。 */
  const crowd = (seed: number, n: number, spread: number): StripInput => {
    let s = seed;
    const next = (): number => {
      s = (s * 1103515245 + 12345) % 2147483648;
      return s / 2147483648;
    };
    const towns: Strip[] = [];
    const points: StripInput['anchors'] = [];
    for (let i = 0; i < n; i++) {
      const x = Math.round(400 + (next() - 0.5) * spread * 2);
      const y = Math.round(300 + (next() - 0.5) * spread);
      towns.push(slip(`t${i}`, { w: 80 + Math.round(next() * 5) * 10, rank: i }));
      points.push(at(`t${i}`, x, y));
    }
    for (let i = 0; i < 2; i++) {
      towns.push(slip(`a${i}`, { w: 110, rank: n + i, area: true }));
      points.push(at(`a${i}`, Math.round(400 + (next() - 0.5) * spread * 2), Math.round(300 + (next() - 0.5) * spread)));
    }
    const foot = points[0];
    return { strips: towns, anchors: points, size: BIG, insets: NONE, avoid: [{ x0: foot.x - 10, y0: foot.y - 32, x1: foot.x + 10, y1: foot.y + 8 }] };
  };
  /** 明着数：一份摆好的里面，有点的题签没摆出来的几条、引线超过 70 像素的几条——不管没有他的时候它们怎样。 */
  const tale = (input: StripInput, placed: StripPlacement[]): [number, number] => {
    let lost = 0;
    let far = 0;
    placed.forEach((p, k) => {
      if (input.strips[k].area) return;
      if (p.hidden) lost++;
      else if (reach(p) > LEADER_MAX_PX) far++;
    });
    return [lost, far];
  };

  it('照同一种算法比，找出来的不比照先后从头挑的差：编出来的六十个挤着的画面，没有一个里头没摆出来的有点的题签更多，一样多的时候没有一个里头太远的更多；有十几个画面是真的好了', { timeout: 30_000 }, () => {
    let better = 0;
    for (const [n, spread, seeds] of [
      [9, 110, 40],
      [12, 90, 20],
    ]) {
      for (let seed = 1; seed <= seeds; seed++) {
        const input = crowd(seed, n, spread);
        const base = placeSlips({ ...input, avoid: undefined });
        const picked = placeSlips(input, undefined, { moving: true });
        const tally: { steps: number; found?: number; greedy?: number } = { steps: 0 };
        const searched = searchSlips(input, base, tally);
        expect(placeSlips(input, base)).toEqual(searched);
        const [lostPicked, farPicked] = tale(input, picked);
        const [lost, far] = tale(input, searched);
        const where = `${n} 个镇、seed ${seed}`;
        expect(lost, where).toBeLessThanOrEqual(lostPicked);
        if (lost === lostPicked) expect(far, where).toBeLessThanOrEqual(farPicked);
        if (lost < lostPicked || far < farPicked) better++;
        // 它自己算的那两个数也是这样：找到了更好的才用找到的，不然就是从头挑的那一份
        if (tally.found === undefined) expect(searched, where).toEqual(picked);
        else expect(tally.found, where).toBeLessThan(tally.greedy as number);
        // 找出来的一份里没有一条压着他，也没有两条压在一起
        searched.forEach((p, k) => {
          if (p.hidden) return;
          expect(overlap(boxOf(p, input.strips[k]), (input.avoid as Box[])[0]), `${where} ${p.id}`).toBe(false);
          searched.forEach((q, j) => {
            if (j > k && !q.hidden) expect(overlap(boxOf(p, input.strips[k]), boxOf(q, input.strips[j])), `${where} ${p.id} ${q.id}`).toBe(false);
          });
        });
      }
    }
    expect(better).toBeGreaterThan(12);
  });

  it('没有他的时候就有站得远的、没摆下的题签的画面：找的时候不碰它们，照先后从头挑会把它们重新摆一遍——明着数，找到的一份多一条没摆的、或者一样多而多一条太远的，用的就还是从头挑的那一份', () => {
    // 头一个画面：没有他的时候有五条的引线超过 70 像素；从头挑的那一份里是四条。第二个：没有他的时候有一条没摆下；从头挑的那一份里都摆着
    for (const [seed, n, spread, lostBase, farBase] of [
      [1, 12, 90, 0, 5],
      [22, 14, 70, 1, 5],
    ]) {
      const input = crowd(seed, n, spread);
      const base = placeSlips({ ...input, avoid: undefined });
      expect(tale(input, base), `seed ${seed}`).toEqual([lostBase, farBase]);
      const picked = placeSlips(input, undefined, { moving: true });
      const [lostPicked, farPicked] = tale(input, picked);
      expect(lostPicked < lostBase || farPicked < farBase, `seed ${seed}`).toBe(true);
      const tally: { steps: number; found?: number; greedy?: number } = { steps: 0 };
      // 照它自己的算法找到了一份更便宜的（只算他弄出来的），明着数却不如从头挑的：用从头挑的那一份
      expect(searchSlips(input, base, tally), `seed ${seed}`).toEqual(picked);
      expect(tally.found, `seed ${seed}`).toBeLessThan(tally.greedy as number);
      expect(placeSlips(input, base), `seed ${seed}`).toEqual(picked);
    }
  });

  it(`找的工夫有上限：一遍最多试 ${SEARCH_STEPS} 步，一共最多两遍——平常的画面用不到（上面那一小片地名 ${STEPS_USUAL} 步），挤得厉害的一个画面到了上限就停，用已经找到的那一份；头一遍一份也找不到的一个画面再找第二遍，两遍都到了上限也就停`, () => {
    const usual: { steps: number; found?: number } = { steps: 0 };
    searchSlips({ ...scene, avoid: [stand] }, without, usual);
    expect(usual.steps).toBe(STEPS_USUAL);
    expect(usual.steps).toBeLessThan(SEARCH_STEPS);
    const hard = crowd(94, 12, 90);
    const tally: { steps: number; found?: number; greedy?: number } = { steps: 0 };
    const placed = searchSlips(hard, undefined, tally);
    // 到了上限：试的步数正好是一遍的上限（头一遍就找到了，不找第二遍）
    expect(tally.steps).toBe(SEARCH_STEPS);
    // 停下来的时候手里已经有一份比从头挑的好的
    expect(tally.found).toBeLessThan(tally.greedy as number);
    expect(placed.every((p, k) => hard.strips[k].area || !p.hidden)).toBe(true);
    // 头一遍（只要没有一条不摆、没有一条太远的）到了上限一份也没找到：再找第二遍（只要比从头挑的好）。两遍都到了上限：正好两倍，不再找
    const harder = crowd(15, 14, 70);
    const twice: { steps: number; found?: number; greedy?: number } = { steps: 0 };
    const second = searchSlips(harder, undefined, twice);
    expect(twice.steps).toBe(2 * SEARCH_STEPS);
    expect(twice.found).toBeLessThan(twice.greedy as number);
    // 第二遍找到的一份里有太远的（头一遍不要这样的），可是明着数比从头挑的好
    const picked = placeSlips(harder, undefined, { moving: true });
    expect(tale(harder, second)[0]).toBeLessThanOrEqual(tale(harder, picked)[0]);
    expect(tale(harder, second)[1]).toBeLessThan(tale(harder, picked)[1]);
    // 两遍都到了上限、一份也没找到的一个画面：正好两倍就停（没有第三遍），用的是从头挑的那一份
    const hardest = crowd(10, 14, 70);
    const none: { steps: number; found?: number; greedy?: number } = { steps: 0 };
    const kept = searchSlips(hardest, undefined, none);
    expect(none.steps).toBe(2 * SEARCH_STEPS);
    expect(none.found).toBeUndefined();
    expect(kept).toEqual(placeSlips(hardest, undefined, { moving: true }));
  });

  it('一遍起头只要算下来便宜的一份（要得紧，走不通的路断得早）：起头就要得松的话两遍都到了上限也找不到的一个画面，这样头一遍里就找到了一份，明着数比从头挑的少一条太远的', () => {
    const input = crowd(4, 12, 90);
    const tally: { steps: number; found?: number; greedy?: number } = { steps: 0 };
    const placed = searchSlips(input, undefined, tally);
    // 头一遍里找到的（不到两遍的步数），算下来不到 400
    expect(tally.steps).toBe(SEARCH_STEPS);
    expect(tally.found).toBeLessThan(400);
    // 明着数比从头挑的那一份少一条太远的
    const picked = placeSlips(input, undefined, { moving: true });
    expect(tale(input, placed)[0]).toBe(tale(input, picked)[0]);
    expect(tale(input, placed)[1]).toBeLessThan(tale(input, picked)[1]);
  });

  it('他旁边立出的名字在找的时候也认“太远”（从他占的那一块的边上量，超过 40 像素）：近处要挪开好几条别的题签才站得下的一个画面上，名字还是站在他近处，有点的题签一条不少', () => {
    // 他站在头两个镇中间（哪一条题签指的点上都不是），他的名字排在最前头（rank 小于 0），指着他脚下
    const made = crowd(8, 12, 90);
    const [a, b] = made.anchors;
    const foot = { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) };
    const box: Box = { x0: foot.x - 10, y0: foot.y - 32, x1: foot.x + 10, y1: foot.y + 8 };
    const base = placeSlips({ ...made, avoid: undefined });
    const input: StripInput = { ...made, strips: [...made.strips, slip(PIECE_NAME, { w: 100, rank: -1 })], anchors: [...made.anchors, at(PIECE_NAME, foot.x, foot.y)], avoid: [box] };
    const placed = searchSlips(input, base);
    const name = placed[placed.length - 1];
    expect(name.hidden).toBe(false);
    // 引线露在他占的那一块外面的一截
    const [ax, ay, bx, by] = name.leader as [number, number, number, number];
    const tx = bx === ax ? 1 : ((bx > ax ? box.x1 : box.x0) - ax) / (bx - ax);
    const ty = by === ay ? 1 : ((by > ay ? box.y1 : box.y0) - ay) / (by - ay);
    const outside = reach(name) * (1 - Math.min(1, tx, ty));
    expect(outside).toBeLessThanOrEqual(NAME_LEADER_MAX_PX);
    // 为了它挪开了别的题签（不认“太远”的话它会站到 46 像素以外去，只挪三条）
    expect(placed.slice(0, -1).filter((p, k) => !p.hidden && (p.x !== base[k].x || p.y !== base[k].y)).length).toBeGreaterThan(3);
    placed.slice(0, -1).forEach((p, k) => {
      if (!made.strips[k].area && !base[k].hidden) expect(p.hidden, p.id).toBe(false);
    });
  });

  it('参加找的题签最多三十条（一条一位地记）：三十条的画面照样找，三十一条的不找——照先后从头挑，同原来一样', () => {
    /** n 个镇排成一格一格的（一行六个，隔得开，没有他的时候个个摆得下），他站在头一个镇上，连它右边的题签一起压着。 */
    const grid = (n: number): StripInput => {
      const towns = Array.from({ length: n }, (_, i) => slip(`g${i}`, { w: 80, rank: i }));
      const points = towns.map((town, i) => at(town.id, 90 + (i % 6) * 125, 60 + Math.floor(i / 6) * 80));
      return { strips: towns, anchors: points, size: BIG, insets: NONE, avoid: [{ x0: 80, y0: 28, x1: 130, y1: 68 }] };
    };
    for (const [n, searched] of [
      [30, true],
      [31, false],
    ] as const) {
      const input = grid(n);
      const base = placeSlips({ ...input, avoid: undefined });
      expect(base.every((p) => !p.hidden), `${n}`).toBe(true);
      const tally: { steps: number; found?: number; greedy?: number } = { steps: 0 };
      const placed = searchSlips(input, base, tally);
      // 找过的一回会把从头挑的那一份算多少记下来；不找的一回什么也不记
      expect(tally.greedy !== undefined, `${n}`).toBe(searched);
      if (!searched) expect(placed).toEqual(placeSlips(input, undefined, { moving: true }));
      // 找过的一回里只挪了他压着的那一条
      else expect(placed.flatMap((p, i) => (p.x !== base[i].x || p.y !== base[i].y ? [p.id] : []))).toEqual(['g0']);
    }
  });

  it('找是从让开小像的那一个交来的那一份（没有他的时候摆的、带着上一回的号的）起的，不是自己从头另摆一份：上一回站在另一个号上的一条，他来了以后还在那个号上', () => {
    // 上一回“south”站在它左边偏下一格的号上（201）：没有他的那一份里它留在这个号上（转动沙盘时能不换就不换）
    const last = without.map((p) => (p.id === 'south' ? { ...p, slot: 201 } : p));
    const place = flat();
    const placed = place({ ...scene, avoid: [stand] }, last);
    const south = placed[5];
    expect(south.slot).toBe(201);
    expect([south.x, south.y]).not.toEqual([without[5].x, without[5].y]);
    // 别的各条同没有上一回的时候找出来的一样
    expect(placed.map((p, i) => (i === 5 ? yielded[5] : p))).toEqual(yielded);
    // 对照：没有上一回，它在平常的号上
    expect(flat()({ ...scene, avoid: [stand] })[5].slot).toBe(200);
  });

  it('读者的手按着沙盘、又还没有摆过的那一回不找（照先后从头挑，同原来一样）；没有不许压的那一块的时候不找（不许压的是空的一批也一样），摆出来的同没有这一条路的时候一个数不差', () => {
    expect(placeSlips({ ...scene, avoid: [stand] }, undefined, { moving: true })).toEqual(scratch);
    expect(placeSlips(scene)).toEqual(without);
    expect(placeSlips({ ...scene, avoid: [] })).toEqual(without);
    expect(placeSlips({ ...scene, avoid: [] }, scratch)).toEqual(placeSlips(scene, scratch));
  });

  it('同样的方块交给竖着的纸条的摆法：不找——没处让的“home”留在原处（引线整条落在他身上，不画），别的一条不动，同原来一个数不差（数是照没有这一条路的程序摆出来抄下的）', () => {
    const uprightWithout = [
      { id: 'home', x: 380, y: 130, hidden: false, leader: [380, 170, 380, 144], slot: 0 },
      { id: 'spa', x: 525, y: 128, hidden: false, leader: [458, 168, 460, 142], slot: 1 },
      { id: 'court', x: 523, y: 163, hidden: false, leader: [430, 154, 474, 154], slot: 111 },
      { id: 'field', x: 419, y: 194, hidden: false, leader: [304, 185, 372, 185], slot: 121 },
      { id: 'minster', x: 358, y: 279, hidden: false, leader: [358, 197, 358, 265], slot: 320 },
      { id: 'south', x: 388, y: 334, hidden: false, leader: [452, 334, 426, 334], slot: 200 },
      { id: 'range', x: 502, y: 242, hidden: false, leader: [416, 242, 442, 242], slot: 100 },
      { id: 'sea', x: 520, y: 280, hidden: false, leader: [520, 320, 520, 294], slot: 0 },
    ];
    expect(upright()(scene)).toEqual(uprightWithout);
    expect(upright()({ ...scene, avoid: [stand] })).toEqual([{ ...uprightWithout[0], from: 1 }, ...uprightWithout.slice(1)]);
  });

  // ---- 实在摆不全的时候取哪一份；几个数各管着什么（都是编出来的画面，数是照现在的程序摆出来抄下的）

  /** 一份摆好的里面哪几对引线交叉（各自的两头分在对方的两边）；第三样是这一对里有没有挪了的（同 base 比）。 */
  const cuts = (placed: StripPlacement[], base: StripPlacement[]): [string, string, boolean][] => {
    const turn = (l: number[], x: number, y: number): number => (l[2] - l[0]) * (y - l[1]) - (l[3] - l[1]) * (x - l[0]);
    const moved = (k: number): boolean => placed[k].x !== base[k].x || placed[k].y !== base[k].y;
    const out: [string, string, boolean][] = [];
    placed.forEach((p, i) => {
      placed.forEach((q, j) => {
        if (j <= i || !p.leader || !q.leader) return;
        if (turn(p.leader, q.leader[0], q.leader[1]) * turn(p.leader, q.leader[2], q.leader[3]) < 0 && turn(q.leader, p.leader[0], p.leader[1]) * turn(q.leader, p.leader[2], p.leader[3]) < 0) out.push([p.id, q.id, moved(i) || moved(j)]);
      });
    });
    return out;
  };
  /** 同没有他的那一份比，挪了地方的是哪几条。 */
  const movedIds = (placed: StripPlacement[], base: StripPlacement[]): string[] => placed.flatMap((p, k) => (!p.hidden && (p.x !== base[k].x || p.y !== base[k].y) ? [p.id] : []));

  it('实在摆不全的时候（一行高的一块里四个镇，他站在头一个镇的点上）：找出来最便宜的一份是“不摆他脚下那个地名点自己的题签、别的都不动”——不用它，用照先后从头挑的那一份：他脚下那一条挪到他左边、紧挨着他，不压着他，另一条不摆（留空心的圈）', () => {
    // 留出来的一块只有一条纸条高（282 到 318）。没有他的时候 t0 的题签在它那一点的右边，正压着他要站的地方；t3 本来就摆不下
    const tight: StripInput = {
      strips: [slip('t0', { w: 70 }), slip('t1', { w: 70, rank: 1 }), slip('t2', { w: 100, rank: 2 }), slip('t3', { w: 110, rank: 3 })],
      anchors: [at('t0', 528, 295), at('t1', 266, 299), at('t2', 364, 307), at('t3', 371, 310)],
      size: BIG,
      insets: { top: 282, right: 190, bottom: 282, left: 190 },
    };
    const feet: Box = { x0: 518, y0: 263, x1: 538, y1: 303 };
    const base: StripPlacement[] = [
      { id: 't0', x: 571, y: 300, hidden: false, leader: [528, 295, 536, 295], slot: 100 },
      { id: 't1', x: 315, y: 300, hidden: false, leader: [266, 299, 280, 299], slot: 100 },
      { id: 't2', x: 428, y: 300, hidden: false, leader: [364, 307, 378, 307], slot: 100 },
      { id: 't3', x: 371, y: 310, hidden: true, leader: null, why: 'room' },
    ];
    expect(flat()(tight)).toEqual(base);
    expect(overlap(boxOf(base[0], tight.strips[0]), feet)).toBe(true);
    const beside: StripPlacement = { id: 't0', x: 479, y: 300, hidden: false, leader: [528, 295, 514, 295], slot: 200 };
    const ring: StripPlacement = { id: 't2', x: 364, y: 307, hidden: true, leader: null, why: 'room' };
    const picked = [beside, base[1], ring, base[3]];
    // 照先后从头挑的那一份：t0 挪到左边，t2 让出地方、不摆
    expect(placeSlips({ ...tight, avoid: [feet] }, undefined, { moving: true })).toEqual(picked);
    // 找：照它自己的算法找到了一份更便宜的（不摆 t0，别的都不动：1,000,000；从头挑的那一份是不摆 t2、另加 t0 挪了的 20.2）——
    // 交回来的却是从头挑的那一份：找到的那一份里没摆的一条指着他占的那一块里面，让开小像的那一个见了会不要整个重摆，它就留在原处压着他
    const tally: { steps: number; found?: number; greedy?: number } = { steps: 0 };
    expect(searchSlips({ ...tight, avoid: [feet] }, base, tally)).toEqual(picked);
    expect(tally.found).toBe(1_000_000);
    expect(tally.greedy).toBeCloseTo(1_000_020.2, 6);
    expect(tally.found).toBeLessThan(tally.greedy as number);
    // 经过让开小像的那一个：t0 在他左边（14 像素的引线里头 10 像素在他身上，不画），不压着他；t2 不摆，缘故是 room
    const placed = flat()({ ...tight, avoid: [feet] });
    expect(placed).toEqual([{ ...beside, from: 10 / 14 }, base[1], ring, base[3]]);
    expect(overlap(boxOf(placed[0], tight.strips[0]), feet)).toBe(false);
    // 先摆过没有他的一回、他才到的也一样；读者的手按着沙盘的时候留在那里；他走开了，都回到原处
    const place = flat();
    const resting = place({ ...tight, avoid: [feet] }, place(tight));
    expect(resting).toEqual(placed);
    expect(place({ ...tight, avoid: [feet] }, resting, { moving: true })).toEqual(placed);
    expect(place(tight, resting)).toEqual(base);
  });

  it('他占的那一块里面有两个地名点（一行高的一块里五个镇，他站在 t1 的点上，t4 的点也在里面），t4 的题签没有他的时候就没摆下、照先后从头挑的那一份里也没摆：找出来最便宜的一份还是“不摆他脚下的 t1、别的都不动”——照样不用它（只看没有他的时候摆着的几条：从头挑的那一份里指着他占的那一块里面的都摆着），t1 挪到他右边、不压着他，t3 不摆（留空心的圈）', () => {
    const tight: StripInput = {
      strips: [slip('t0', { w: 100 }), slip('t1', { w: 90, rank: 1 }), slip('t2', { w: 100, rank: 2 }), slip('t3', { w: 80, rank: 3 }), slip('t4', { w: 110, rank: 4 })],
      anchors: [at('t0', 582, 294), at('t1', 298, 298), at('t2', 297, 309), at('t3', 511, 306), at('t4', 270, 291)],
      size: BIG,
      insets: { top: 282, right: 140, bottom: 282, left: 140 },
    };
    // 他占的这一块宽 60：t1 的点（298、298）和 t4 的点（270、291）都在里面
    const feet: Box = { x0: 268, y0: 266, x1: 328, y1: 306 };
    const base: StripPlacement[] = [
      { id: 't0', x: 582, y: 294, hidden: true, leader: null, why: 'room' },
      { id: 't1', x: 357, y: 300, hidden: false, leader: [298, 298, 312, 298], slot: 100 },
      { id: 't2', x: 211, y: 300, hidden: false, leader: [297, 309, 261, 309], slot: 220 },
      { id: 't3', x: 457, y: 300, hidden: false, leader: [511, 306, 497, 306], slot: 200 },
      { id: 't4', x: 270, y: 291, hidden: true, leader: null, why: 'room' },
    ];
    expect(flat()(tight)).toEqual(base);
    expect(overlap(boxOf(base[1], tight.strips[1]), feet)).toBe(true);
    const beside: StripPlacement = { id: 't1', x: 379, y: 300, hidden: false, leader: [298, 298, 334, 298], slot: 120 };
    const ring: StripPlacement = { id: 't3', x: 511, y: 306, hidden: true, leader: null, why: 'room' };
    // 照先后从头挑的那一份：t1 挪到他右边，t3 让出地方、不摆；t4 还是摆不下
    const picked = [base[0], beside, base[2], ring, base[4]];
    expect(placeSlips({ ...tight, avoid: [feet] }, undefined, { moving: true })).toEqual(picked);
    // 找到的一份更便宜（不摆 t1，别的都不动：1,000,000），交回来的是从头挑的那一份。两份里指着他占的那一块里面的都有没摆的
    //（找到的是 t1 和 t4，从头挑的是 t4），所以每一条都看的那一问不中；只看没有他的时候摆着的几条的那一问中了
    const tally: { steps: number; found?: number; greedy?: number } = { steps: 0 };
    expect(searchSlips({ ...tight, avoid: [feet] }, base, tally)).toEqual(picked);
    expect(tally.found).toBe(1_000_000);
    expect(tally.greedy).toBeCloseTo(1_000_024.4, 6);
    // 经过让开小像的那一个：t1 在他右边（36 像素的引线里头 30 像素在他身上，不画），不压着他；t3 不摆，缘故是 room
    const placed = flat()({ ...tight, avoid: [feet] });
    expect(placed).toEqual([base[0], { ...beside, from: 30 / 36 }, base[2], ring, base[4]]);
    expect(overlap(boxOf(placed[1], tight.strips[1]), feet)).toBe(false);
    // 先摆过没有他的一回、他才到的也一样；读者的手按着沙盘的时候留在那里；他走开了，都回到原处
    const place = flat();
    const resting = place({ ...tight, avoid: [feet] }, place(tight));
    expect(resting).toEqual(placed);
    expect(place({ ...tight, avoid: [feet] }, resting, { moving: true })).toEqual(placed);
    expect(place(tight, resting)).toEqual(base);
  });

  it('没有他的时候就没摆下的一条也看（两行高的一块里四个镇，他站在 t0 的点上，t1、t2 的点也在他占的那一块里面，t2 的题签没有他的时候没摆下）：找的时候不碰它，找到的一份里它还是没摆；照先后从头挑的那一份把它摆出来了，不摆的是远处的 t3——明着数一样多，用的是从头挑的那一份：指着他占的那一块里面的三条都摆着', () => {
    const input: StripInput = {
      strips: [slip('t0', { w: 90 }), slip('t1', { w: 80, rank: 1 }), slip('t2', { w: 100, rank: 2 }), slip('t3', { w: 100, rank: 3 })],
      anchors: [at('t0', 417, 303), at('t1', 441, 299), at('t2', 410, 276), at('t3', 297, 274)],
      size: BIG,
      insets: { top: 264, right: 250, bottom: 264, left: 250 },
    };
    const feet: Box = { x0: 387, y0: 271, x1: 447, y1: 311 };
    const base: StripPlacement[] = [
      { id: 't0', x: 358, y: 282, hidden: false, leader: [417, 303, 403, 296], slot: 204 },
      { id: 't1', x: 495, y: 299, hidden: false, leader: [441, 299, 455, 299], slot: 100 },
      { id: 't2', x: 410, y: 276, hidden: true, leader: null, why: 'room' },
      { id: 't3', x: 304, y: 318, hidden: false, leader: [297, 274, 297, 304], slot: 320 },
    ];
    expect(flat()(input)).toEqual(base);
    // 照先后从头挑的那一份：t0、t1 挪到他右边，t2 摆在他左边，t3 让出地方、不摆
    const picked: StripPlacement[] = [
      { id: 't0', x: 498, y: 317, hidden: false, leader: [417, 303, 453, 303], slot: 121 },
      { id: 't1', x: 495, y: 285, hidden: false, leader: [441, 299, 455, 299], slot: 102 },
      { id: 't2', x: 336, y: 297, hidden: false, leader: [410, 276, 386, 283], slot: 213 },
      { id: 't3', x: 297, y: 274, hidden: true, leader: null, why: 'room' },
    ];
    expect(placeSlips({ ...input, avoid: [feet] }, undefined, { moving: true })).toEqual(picked);
    // 找到的一份：t0、t1 挪到同样的地方，t3 留在原处，t2 还是没摆（它不参加找，照它自己的算法这一份只算 47.5；从头挑的那一份不摆 t3，
    // 多算 1,000,000）。明着数两份都是一条没摆、没有太远的。找到的一份里没摆的 t2 指着他占的那一块里面，从头挑的那一份里这样的都摆着——
    // 没有他的时候摆着的 t0、t1 两份里都摆着，所以只看那几条的那一问不中，中的是每一条都看的那一问
    const tally: { steps: number; found?: number; greedy?: number } = { steps: 0 };
    expect(searchSlips({ ...input, avoid: [feet] }, base, tally)).toEqual(picked);
    expect(tally.found).toBeCloseTo(47.5, 6);
    expect(tally.greedy).toBeCloseTo(1_000_047.5, 6);
    // 经过让开小像的那一个：整个重摆的这一份留着，三条的引线落在他身上的那一截不画
    expect(flat()({ ...input, avoid: [feet] })).toEqual([{ ...picked[0], from: 30 / 36 }, { ...picked[1], from: 6 / 14 }, { ...picked[2], from: 23 / 24 }, picked[3]]);
  });

  it('他旁边立出的名字也这样守着（一行高的一块里两个镇，他站在自己的一处，t1 的点也在他占的那一块里面，它的题签哪一份里都摆不下）：找出来最便宜的一份是“不摆他的名字、别的都不动”——不用它，用照先后从头挑的那一份：名字在他右边、紧挨着他，t0 让出地方、不摆', () => {
    const towns: StripInput = {
      strips: [slip('t0', { w: 70 }), slip('t1', { w: 100, rank: 1 })],
      anchors: [at('t0', 484, 300), at('t1', 320, 302)],
      size: BIG,
      insets: { top: 282, right: 240, bottom: 282, left: 240 },
    };
    const base: StripPlacement[] = [
      { id: 't0', x: 435, y: 300, hidden: false, leader: [484, 300, 470, 300], slot: 200 },
      { id: 't1', x: 320, y: 302, hidden: true, leader: null, why: 'room' },
    ];
    expect(flat()(towns)).toEqual(base);
    // 他站在 329、296（哪一条题签指的点上都不是），占 319 到 339、264 到 304；t1 的点（320、302）在里面
    const feet: Box = { x0: 319, y0: 264, x1: 339, y1: 304 };
    const name = slip(PIECE_NAME, { w: 90, rank: 2 });
    const resting: StripInput = { ...towns, strips: [...towns.strips, name], anchors: [...towns.anchors, at(PIECE_NAME, 329, 296)], avoid: [feet] };
    // 整个重摆的时候名字排在最前头（rank 小于 0）
    const lead: StripInput = { ...resting, strips: [...towns.strips, { ...name, rank: -1 }] };
    const beside: StripPlacement = { id: PIECE_NAME, x: 388, y: 300, hidden: false, leader: [329, 296, 343, 296], slot: 100 };
    const picked: StripPlacement[] = [{ id: 't0', x: 484, y: 300, hidden: true, leader: null, why: 'room' }, base[1], beside];
    expect(placeSlips(lead, undefined, { moving: true })).toEqual(picked);
    // 找到的一份更便宜（不摆名字，t0 留在原处：1,000,000；从头挑的那一份不摆 t0，另加名字站的地方的 11.9），交回来的是从头挑的那一份。
    // 指着他占的那一块里面的 t1 两份里都没摆，前两问都不中；中的是名字的那一问
    const tally: { steps: number; found?: number; greedy?: number } = { steps: 0 };
    expect(searchSlips(lead, base, tally)).toEqual(picked);
    expect(tally.found).toBe(1_000_000);
    expect(tally.greedy).toBeCloseTo(1_000_011.9, 6);
    // 经过让开小像的那一个：名字摆出来了，在他右边（14 像素的引线里头 10 像素在他身上，不画），不压着他
    const placed = flat()(resting);
    expect(placed).toEqual([picked[0], base[1], { ...beside, from: 10 / 14 }]);
    expect(overlap(boxOf(placed[2], name), feet)).toBe(false);
  });

  it('找到的一份里没摆的有点的题签不在他脚下的：用的就是找到的这一份——那一条的缘故是 room（题签层在那一点上留一个空心的圈），记着它指的那一点；别的一条没动（照先后从头挑也是不摆它，还多挪一条）', () => {
    // 两行高的一块里六个镇，他站在 t0 的点上。压着他的是 t2 的题签（它指的那一点在他右上，不在他占的那一块里面），它没有别的位置
    const input: StripInput = {
      strips: [slip('t0', { w: 70 }), slip('t1', { rank: 1 }), slip('t2', { w: 100, rank: 2 }), slip('t3', { w: 70, rank: 3 }), slip('t4', { rank: 4 }), slip('t5', { w: 80, rank: 5 })],
      anchors: [at('t0', 490, 301), at('t1', 307, 303), at('t2', 585, 273), at('t3', 484, 281), at('t4', 241, 313), at('t5', 472, 314)],
      size: BIG,
      insets: { top: 264, right: 200, bottom: 264, left: 200 },
    };
    const feet: Box = { x0: 480, y0: 269, x1: 500, y1: 309 };
    const base: StripPlacement[] = [
      { id: 't0', x: 539, y: 282, hidden: false, leader: [490, 301, 504, 296], slot: 104 },
      { id: 't1', x: 347, y: 282, hidden: false, leader: [307, 303, 307, 296], slot: 3 },
      { id: 't2', x: 546, y: 318, hidden: false, leader: [585, 273, 585, 304], slot: 320 },
      { id: 't3', x: 435, y: 282, hidden: false, leader: [484, 281, 470, 281], slot: 200 },
      { id: 't4', x: 249, y: 285, hidden: false, leader: [241, 313, 241, 299], slot: 0 },
      { id: 't5', x: 418, y: 314, hidden: false, leader: [472, 314, 458, 314], slot: 200 },
    ];
    expect(placeSlips(input)).toEqual(base);
    expect(overlap(boxOf(base[2], input.strips[2]), feet)).toBe(true);
    const ring: StripPlacement = { id: 't2', x: 585, y: 273, hidden: true, leader: null, why: 'room' };
    const found = base.map((p) => (p.id === 't2' ? ring : p));
    const tally: { steps: number; found?: number; greedy?: number } = { steps: 0 };
    expect(searchSlips({ ...input, avoid: [feet] }, base, tally)).toEqual(found);
    expect(tally.found).toBe(1_000_000);
    expect(tally.greedy).toBeCloseTo(1_000_010.7, 6);
    // 对照：照先后从头挑的那一份也不摆 t2，还把 t0 挪了一格
    const picked = placeSlips({ ...input, avoid: [feet] }, undefined, { moving: true });
    expect(picked[2]).toEqual(ring);
    expect(picked[0]).toEqual({ id: 't0', x: 539, y: 301, hidden: false, leader: [490, 301, 504, 301], slot: 100 });
    // 经过让开小像的那一个：整个重摆的这一份留着（没摆的一条指的不是他脚下），引线落在他身上的两截不画
    expect(flat()({ ...input, avoid: [feet] })).toEqual([{ ...base[0], from: 10 / 14 }, base[1], ring, { ...base[3], from: 4 / 14 }, base[4], base[5]]);
  });

  it('挪了的一条，引线比 45 像素还长的那一截另算：六个镇的一个画面上，只挪碰着他的那一条的话它站到 53 像素以外；找出来的一份多挪了一条近处的，挪了的两条都在自己那一点 45 像素以内', () => {
    const input: StripInput = {
      strips: [slip('t0'), slip('t1', { w: 130, rank: 1 }), slip('t2', { rank: 2 }), slip('t3', { rank: 3 }), slip('t4', { rank: 4 }), slip('t5', { rank: 5 })],
      anchors: [at('t0', 445, 309), at('t1', 336, 296), at('t2', 434, 288), at('t3', 434, 300), at('t4', 346, 271), at('t5', 461, 293)],
      size: BIG,
      insets: NONE,
    };
    const feet: Box = { x0: 435, y0: 277, x1: 455, y1: 317 };
    const base: StripPlacement[] = [
      { id: 't0', x: 504, y: 323, hidden: false, leader: [445, 309, 459, 309], slot: 101 },
      { id: 't1', x: 257, y: 296, hidden: false, leader: [336, 296, 322, 296], slot: 200 },
      { id: 't2', x: 515, y: 288, hidden: false, leader: [434, 288, 470, 288], slot: 120 },
      { id: 't3', x: 375, y: 321, hidden: false, leader: [434, 300, 420, 307], slot: 203 },
      { id: 't4', x: 405, y: 257, hidden: false, leader: [346, 271, 360, 271], slot: 102 },
      { id: 't5', x: 501, y: 255, hidden: false, leader: [461, 293, 461, 269], slot: 13 },
    ];
    expect(placeSlips(input)).toEqual(base);
    // 只挪碰着他的那一条（t2）：让开小像的那一个的头一步就是这样摆的（不到 70 像素，它不整个重摆）
    const aside = flat()({ ...input, avoid: [feet] });
    expect(movedIds(aside, base)).toEqual(['t2']);
    expect(aside[2]).toEqual({ id: 't2', x: 434, y: 355, hidden: false, leader: [434, 288, 434, 341], slot: 330 });
    expect(reach(aside[2])).toBe(53);
    // 找出来的一份：t4 给 t2 腾了地方
    const placed = placeSlips({ ...input, avoid: [feet] }, base);
    expect(placed).toEqual([
      base[0],
      base[1],
      { id: 't2', x: 394, y: 250, hidden: false, leader: [434, 288, 434, 264], slot: 14 },
      base[3],
      { id: 't4', x: 287, y: 257, hidden: false, leader: [346, 271, 332, 271], slot: 202 },
      base[5],
    ]);
    expect(movedIds(placed, base)).toEqual(['t2', 't4']);
    expect(Math.max(reach(placed[2]), reach(placed[4]))).toBeLessThanOrEqual(45);
  });

  it('指着他占的那一块里面一点的一条，长出来的那一截算得更重：十二个镇的一个画面上，这样的一条（t1）留在原处、紧挨着他，挪的是别的三条；同别的题签一样算的话，它会被挪到五十多像素以外', () => {
    const input = crowd(9, 12, 90);
    const box = (input.avoid as Box[])[0];
    const base = placeSlips({ ...input, avoid: undefined });
    // t1 指的那一点在他占的那一块里面（他站在 t0 的点上，两个点挨着）
    const point = input.anchors[1];
    expect(point.x > box.x0 && point.x < box.x1 && point.y > box.y0 && point.y < box.y1).toBe(true);
    const placed = searchSlips(input, base);
    expect(movedIds(placed, base)).toEqual(['t3', 't5', 't9']);
    expect(placed[1]).toEqual(base[1]);
    expect(reach(placed[1])).toBeLessThanOrEqual(45);
  });

  it('照先后从头挑的那一份也照同一种算法算，交叉的引线照样数——两条都留在原处的不算：六个镇的一个画面上，它里头有两处交叉，一处两条都没动（没有他的时候就有），一处里头有一条挪了的，只这一处算 40', () => {
    const input: StripInput = {
      strips: [slip('t0'), slip('t1', { w: 100, rank: 1 }), slip('t2', { rank: 2 }), slip('t3', { w: 100, rank: 3 }), slip('t4', { w: 110, rank: 4 }), slip('t5', { rank: 5 })],
      anchors: [at('t0', 404, 296), at('t1', 419, 328), at('t2', 400, 326), at('t3', 374, 284), at('t4', 359, 324), at('t5', 422, 310)],
      size: BIG,
      insets: NONE,
    };
    const feet: Box = { x0: 394, y0: 264, x1: 414, y1: 304 };
    const base = placeSlips(input);
    const picked = placeSlips({ ...input, avoid: [feet] }, undefined, { moving: true });
    // 从头挑的那一份里只挪了 t4：站到绕着一圈找出来的位置上，引线 68 像素
    expect(movedIds(picked, base)).toEqual(['t4']);
    expect(picked[4]).toEqual({ id: 't4', x: 437, y: 246, hidden: false, leader: [359, 324, 382, 260], slot: 1062 });
    expect(cuts(picked, base)).toEqual([
      ['t1', 't5', false],
      ['t3', 't4', true],
    ]);
    const tally: { steps: number; found?: number; greedy?: number } = { steps: 0 };
    const placed = searchSlips({ ...input, avoid: [feet] }, base, tally);
    // 挪了 6；绕着一圈找出来的位置 24，加引线每像素 0.6；比 45 像素长出来的一截每像素 3；一处交叉 40（两处都算是 219.8，一处不算是 139.8）
    const long = Math.hypot(382 - 359, 260 - 324);
    expect(tally.greedy).toBeCloseTo(6 + 24 + long * 0.6 + (long - 45) * 3 + 40, 6);
    expect(tally.greedy).toBeCloseTo(179.8265, 3);
    // 找出来的一份便宜得多：挪两条，都紧挨着自己的点，挪了的没有同谁交叉
    expect(tally.found).toBeCloseTo(41.4, 6);
    expect(movedIds(placed, base)).toEqual(['t3', 't4']);
    expect(cuts(placed, base)).toEqual([['t1', 't5', false]]);
  });

  it('最后明着数的时候，他旁边立出的名字是从他占的那一块的边上量、超过 40 像素算太远：七个镇的一个画面上，照先后从头挑的那一份里名字离他 43 像素（整条引线 53 像素，不到 70）——算它一条太远，同找到的那一份一样多（那一份里是一条没有他的时候就站得远的），所以用找到的那一份，名字紧挨着他', () => {
    const towns: StripInput = {
      strips: [slip('t0', { w: 120 }), slip('t1', { w: 130, rank: 1 }), slip('t2', { w: 120, rank: 2 }), slip('t3', { w: 110, rank: 3 }), slip('t4', { w: 110, rank: 4 }), slip('t5', { w: 110, rank: 5 }), slip('t6', { w: 120, rank: 6 })],
      anchors: [at('t0', 378, 275), at('t1', 448, 283), at('t2', 475, 285), at('t3', 476, 262), at('t4', 339, 336), at('t5', 382, 302), at('t6', 470, 266)],
      size: BIG,
      insets: NONE,
    };
    const base = placeSlips(towns);
    // 没有他的时候 t6 就站在 154 像素以外（近处都被先摆的占了）
    expect(base[6]).toEqual({ id: 't6', x: 684, y: 266, hidden: false, leader: [470, 266, 624, 266], slot: 1160 });
    // 他站在头两个镇中间，哪一条题签指的点上都不是；他的名字排在最前头
    const feet: Box = { x0: 403, y0: 247, x1: 423, y1: 287 };
    const input: StripInput = { ...towns, strips: [...towns.strips, slip(PIECE_NAME, { w: 100, rank: -1 })], anchors: [...towns.anchors, at(PIECE_NAME, 413, 279)], avoid: [feet] };
    // 照先后从头挑的那一份：名字在他左边，引线 53 像素、里头 10 像素在他身上；有点的题签（t6 也重新摆了）都不超过 70 像素
    const picked = placeSlips(input, undefined, { moving: true });
    expect(picked[7]).toEqual({ id: PIECE_NAME, x: 310, y: 279, hidden: false, leader: [413, 279, 360, 279], slot: 230 });
    expect(reach(picked[7]) - (413 - feet.x0)).toBe(43);
    expect(picked.slice(0, 7).every((p) => !p.hidden && reach(p) <= LEADER_MAX_PX)).toBe(true);
    // 找到的那一份：名字在他正上面（露在他外面的引线 4 像素）；t6 留在原处（找的时候不碰它），它是这一份里唯一太远的一条
    const placed = searchSlips(input, base);
    expect(placed[7]).toEqual({ id: PIECE_NAME, x: 413, y: 229, hidden: false, leader: [413, 279, 413, 243], slot: 20 });
    expect(placed[6]).toEqual(base[6]);
    expect(placed.slice(0, 6).every((p) => !p.hidden && reach(p) <= LEADER_MAX_PX)).toBe(true);
    expect(movedIds(placed.slice(0, 7), base)).toEqual(['t2', 't3']);
  });

  it(`要得紧的那一下一份也找不到的时候只用这一遍一半的工夫，剩下的放开了找：十四个镇的一个画面上，头一遍里就这样找到了一份（算下来比 400 贵，要得紧的时候碰不上；不留这一半的话两遍都找不到），正好用完一遍的 ${SEARCH_STEPS} 步，明着数比从头挑的那一份少几条太远的`, () => {
    const input = crowd(4, 14, 70);
    const tally: { steps: number; found?: number; greedy?: number } = { steps: 0 };
    const placed = searchSlips(input, undefined, tally);
    expect(tally.steps).toBe(SEARCH_STEPS);
    expect(tally.found).toBeGreaterThan(400);
    expect(tally.found).toBeLessThan(10_000);
    const picked = placeSlips(input, undefined, { moving: true });
    expect(placed).not.toEqual(picked);
    expect(tale(input, placed)[0]).toBe(tale(input, picked)[0]);
    expect(tale(input, placed)[1]).toBeLessThan(tale(input, picked)[1]);
  });
});

describe('给他旁边的名字找位置：算了几回', () => {
  /** 数一数交给让开小像的那一个的摆法被叫了几回，每一回里有几条题签是“从头算一遍候选位置”的（手没有在动的一回每一条都是；手在动的一回，没有带着原来的号、也没有记成“上一回摆不下”的才是）。 */
  const counted = (): { place: StripPlacer; calls: () => number; whole: () => number } => {
    let calls = 0;
    let whole = 0;
    const place: StripPlacer = (input, prev, opts) => {
      calls++;
      const had = new Map((prev ?? []).map((p) => [p.id, p]));
      const moving = opts?.moving === true && prev !== undefined;
      whole += input.strips.filter((s) => {
        if (!moving) return true;
        const was = had.get(s.id);
        return !was || (was.slot === undefined && was.why !== 'room' && was.why !== 'area');
      }).length;
      return placeSlips(input, prev, opts);
    };
    return { place, calls: () => calls, whole: () => whole };
  };

  it('他旁边的名字哪一个号都站不上去（两边都没有地方）：四百个号一个一个试过了，别的题签没有一回跟着重新算——从头算的题签加起来不到三遍；名字最后没有摆出来，别的题签同没有它的时候一样', () => {
    // 一行里：留出来的只有 300 到 500，他站在正中（390 到 410），名字 90 宽，两边各只有 86，站不下
    const others = [slip('west', { w: 40 }), slip('east', { w: 40, rank: 1 }), slip('near', { w: 40, rank: 2 })];
    const input: StripInput = {
      strips: [...others, slip(PIECE_NAME, { rank: 3 })],
      anchors: [at('west', 320, 22), at('east', 440, 22), at('near', 330, 22), at(PIECE_NAME, 400, 22)],
      size: ROW,
      insets: { top: 0, right: 300, bottom: 0, left: 300 },
      avoid: [{ x0: 390, y0: 0, x1: 410, y1: 44 }],
    };
    const count = counted();
    const around = aroundPiece() as (input: StripInput, prev: StripPlacement[] | undefined, opts: { moving?: boolean } | undefined, place: StripPlacer) => StripPlacement[];
    const placed = around(input, undefined, undefined, count.place);
    expect(placed[3]).toEqual({ id: PIECE_NAME, x: 400, y: 22, hidden: true, leader: null, why: 'room' });
    expect(placed.slice(0, 3)).toEqual(placeSlips({ ...input, strips: others, anchors: input.anchors.slice(0, 3) }));
    // 每一个号都试过（让它先挑的那一轮）
    expect(count.calls()).toBeGreaterThan(SLOTS.length);
    // 从头算的：没有他的那一遍三条，让开的那一遍没有，最后才摆的那一回一条（名字自己），整个重摆四条——试号的四百回一条也没有
    expect(count.whole()).toBe(3 + 1 + 4);
    expect(count.whole()).toBeLessThan(3 * input.strips.length);
  });

  it('手还在动、留在原来号上的一条只算那一个位置：从头摆一条要量它那一点几百回，留在原号上只量十几回；摆出来的同从头摆的那一个一个数不差', () => {
    /** 一个点，量了它的 x 几回记着（每算一个候选的位置都要量）。 */
    const watched = (id: string, x: number, y: number): { anchor: StripInput['anchors'][number]; reads: () => number; reset: () => void } => {
      let reads = 0;
      const anchor = { id, y, visible: true } as StripInput['anchors'][number];
      Object.defineProperty(anchor, 'x', {
        enumerable: true,
        get: () => {
          reads++;
          return x;
        },
      });
      return { anchor, reads: () => reads, reset: () => (reads = 0) };
    };
    const town = watched('town', 300, 300);
    const range = watched('range', 500, 200);
    const input: StripInput = { strips: [slip('town'), slip('range', { rank: 1, area: true })], anchors: [town.anchor, range.anchor], size: BIG, insets: NONE };
    const fresh = placeSlips(input);
    const whole = [town.reads(), range.reads()];
    expect(whole[0]).toBeGreaterThan(200);
    expect(whole[1]).toBeGreaterThan(40);
    town.reset();
    range.reset();
    const kept = placeSlips(input, fresh, { moving: true });
    expect(kept).toEqual(fresh);
    expect(town.reads()).toBeLessThan(20);
    expect(range.reads()).toBeLessThan(20);
    // 上一回摆不下的一条，手还在动的时候不给它挑位置：一个候选的位置也不算
    town.reset();
    const none = placeSlips(input, [{ id: 'town', x: 0, y: 0, hidden: true, leader: null, why: 'room' }, fresh[1]], { moving: true });
    expect(none[0].hidden).toBe(true);
    expect(town.reads()).toBeLessThan(10);
  });
});
