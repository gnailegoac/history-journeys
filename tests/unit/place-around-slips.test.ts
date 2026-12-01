// 全程沙盘上“让开小像”的那一个（src/stage/overlay/placeAround.ts）拿着平着的纸条的摆法（src/stage/overlay/slips.ts）的时候多走的两条路，
// 和给他旁边的名字找位置时少算的那些。都是编出来的方块，在 Node 里跑，不用浏览器、不用哪一座真的沙盘：
//   没有点的名字（一座山脉、一片海的名字，摆出来没有引线）压着他占的那一块：在它自己那一圈里（48 像素）挪开；一圈里没有空位：他停在这里的时候不摆，
//   他走开了回到原处；
//   他旁边立出的名字压着的没有点的名字也这样让；
//   有点的一条碰着他、别的都不动的时候又找不到位置：整个重摆；整个重摆也摆不下：不摆，留空心的圈——
//   只有他脚下那个地名点自己的题签不许这样（它指的那一点在他占的那一块里面）：那一回不整个重摆，它留在原处；
//   读者的手按着沙盘的时候，挪到绕着一圈找出来的位置上（号从 1000 起）的名字、站在这种位置上的有点的题签都留得住；
//   同样的方块交给竖着的纸条的摆法：摆出来的同这两条路没有的时候一个数不差（数是照没有这两条路的程序摆出来抄下的）；
//   给他旁边的名字一个号一个号试的时候，别的题签不跟着重新算；手还在动、留在原来号上的一条只算那一个位置——查的是算了几回，不是用了多久。
// 真的沙盘上摆出来怎么样，照行迹一座一座查的在 tests/stage/piece-tables.test.ts。

import { describe, expect, it } from 'vitest';
import { placeStrips } from '../../src/stage/overlay';
import type { StripInput, StripPlacement, StripPlacer } from '../../src/stage/overlay';
import { PIECE_NAME, SLOTS, aroundPiece } from '../../src/stage/overlay/placeAround';
import { AREA_REACH_PX, placeSlips, slipKit } from '../../src/stage/overlay/slips';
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

  it('没有点的名字没处让的那一回不整个重摆：旁边那条有点的题签还在原处（整个重摆的话，它会挪到名字腾出来的地方去）', () => {
    // 山脉的名字先摆（写在 400、300），镇在它左边（290、300）：镇想站的右边挨着山脉的名字，所以站在左边
    const crowded: StripInput = { strips: [slip('range', { area: true }), slip('town', { rank: 1 })], anchors: [at('range', 400, 300), at('town', 290, 300)], size: BIG, insets: NONE };
    const left = { id: 'town', x: 231, y: 300, hidden: false, leader: [290, 300, 276, 300], slot: 200 };
    expect(flat()(crowded)).toEqual([home, left]);
    // 他占的那一块窄而高，正在名字的中间：名字那一圈里的每一个位置都压着它；镇的题签碰不着它
    const stand: Box = { x0: 396, y0: 270, x1: 404, y1: 330 };
    const [range, town2] = flat()({ ...crowded, avoid: [stand] });
    expect(range).toEqual({ id: 'range', x: 400, y: 300, hidden: true, leader: null, why: 'area' });
    expect(town2).toEqual(left);
    // 对照：每一条都躲着他从头摆的话（整个重摆就是这样），名字不在了，镇会站到右边去
    expect(placeSlips({ ...crowded, avoid: [stand] })[1]).toEqual({ id: 'town', x: 349, y: 300, hidden: false, leader: [290, 300, 304, 300], slot: 100 });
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
