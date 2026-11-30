// 时间轴怎么动：拖、按、按键、播放的时候，圆钮到哪一天；什么时候叫沙盘栏换小节；什么时候算“停着”。
// 只算数，不碰页面：日子记在 ./barStore.ts 的那一份里；钟、下一帧、定时器、沙盘栏现在摆着什么、叫沙盘栏做什么，都是交进来的
//（真的页面上由 TimeBar.tsx 交真的，测试里交假的）。
//
// 镜头的规矩（时间轴从不直接同沙盘说话，只向沙盘栏报“该看哪一节”）：
//   一段落在哪一站讲的年月里，就看全程沙盘上那一站的那一节；不在哪一站里的看头一节（全程）；行迹里写了 wide 的一段
//   （那一节装不下他）停着的时候也看全程。
//   全程沙盘的一节只画到这一站为止的路；全程那一节画着所有的路。所以圆钮走出了摆着的那一节讲的年月，先叫沙盘退到全程，
//   不让小像走在一条这一节没有画的路上；停下来以后再换到停下的那一节。
//   拖：走出去的头一下报一次全程（摆着的就是全程、读者又自己动过镜头的，另按一下“回到全程”）；手不放不再报；放手报一次停下的那一节。
//   按键：同拖一样，头一下走出去马上报全程；连着按不再报；最后一下以后 350 毫秒报停下的那一节。
//   翻页键：往后到下一段的起头；往前先到这一段的起头，再按才到上一段的起头（“上一段”“下一段”两个按钮也一样）。
//   播放：只在圆钮走进另一截（挨着的、落在同一站讲的年月里的各段是一截）的那一下看要不要换——这一截播得满 PLAY_RUN_MIN_S 秒的
//   看它那一站的那一节；不满的，行迹里这一截头一段的 playIn 写的那一站的那一节正摆着就不换，不然看全程；走出各站的年月看全程；
//   一截里面从不换。要换的时候先报那一节，钟停下来等沙盘栏摆好；等了 3 秒还没好，摆着的是全程、或者沙盘上本来没有小像，接着走，
//   不然停下。读者一碰（stop）就停，停了不自己再播。
//   播放照钟走（每秒几个单位照行迹的 sizes.pace，没有写是 PLAY_UNITS_A_SECOND），不照画了几帧；只有两帧之间隔得比 gapMaxMs 给的那个数
//   还久的，那一帧只算这么久——圆钮一帧跨不过一整段，每一段都显示得出来。
// 没动过时间轴的不报：页面打开的时候同原来一模一样。

import type { ItineraryBar } from '../domain/itinerary';
import { barScale, dayAt, unitsAt } from './barScale';
import type { BarScale } from './barScale';
import type { BarStore } from './barStore';
import { stretchIndexAt, stretchStart } from './barWhere';

/** 播放的时候圆钮每秒走几个单位（行迹没有写 sizes 的时候；写了的照它的 sizes.pace）。 */
export const PLAY_UNITS_A_SECOND = 1.25;
/**
 * 播放的时候，两帧之间隔得再久也只算这么久（毫秒）。设备画得慢、画面停住了一阵，下一帧要是照钟把这一阵全补上，圆钮一步就跨过一整段，
 * 那一段的两行字一帧也没有显示。轴上最窄的一段是 1 个单位（barScale.ts 的 OTHER_MIN_UNITS），照每秒 1.25 个单位正好走 800 毫秒：
 * 所以是 800 差一毫秒——隔得最久的一帧圆钮走 0.99875 个单位，比最窄的一段短，哪一段都跨不过去。
 * 正好 800 不行：那样的一帧圆钮落在两段的交界上，落在哪一边由小数的零头定，连着几帧都迟到的时候照样会跨过一段。
 * 两帧之间隔不到 0.8 秒的设备上，播放仍然照钟走，这个数用不上。
 * 这是没有写 sizes 的行迹（最窄的一段 1 个单位，每秒 1.25 个单位）的数；程序用的那一个是照每一份行迹算的（下面的 gapMaxMs），
 * 没有写 sizes 的算出来就是它。
 */
export const PLAY_GAP_MAX_MS = 799;
/**
 * 这一份行迹播放的时候，两帧之间隔得再久也只算多久（毫秒）：轴上最窄的一段照每秒 pace 个单位走完要的时间，少一毫秒
 *（道理见上面那一条）。最窄的一段、每秒走多少都是照行迹来的，这个数也就跟着行迹。
 */
export function gapMaxMs(scale: Pick<BarScale, 'least'>, pace: number): number {
  return (scale.least * 1000) / pace - 1;
}
/** 最后一下按键以后过这么久（毫秒），算停了手。 */
export const KEYS_REST_MS = 350;
/** 播放到要换一节的地方，最多等沙盘栏这么久（毫秒）。 */
export const HOLD_MAX_MS = 3000;
/** 左右键一下走这一段的几分之一。 */
export const KEY_STEPS = 8;

/** 沙盘栏现在的样子（TimeBar.tsx 从栏上的属性读的）。 */
export interface PaneReport {
  /** 上面那一张画面现在摆着的小节；还没有是 null。 */
  section: string | null;
  /** 沙盘上摆得出小像：立体的沙盘摆好了、显出来了。放着图片、还没摆好的时候是 false。 */
  figure: boolean;
  /** 读者自己动过镜头（中间那个“回到……”的按钮点得了）。 */
  moved: boolean;
}

/** 交进来的东西。 */
export interface BarEnv {
  /** 钟：现在是第几毫秒。 */
  now(): number;
  /** 约下一帧；返回的号可以拿去取消。 */
  frame(run: () => void): number;
  cancelFrame(id: number): void;
  /** 过 ms 毫秒以后叫 run。 */
  later(run: () => void, ms: number): number;
  cancelLater(id: number): void;
  /** 系统设了“减少动态效果”：不播放，从不约下一帧。 */
  calm: boolean;
  /** 沙盘栏现在的样子。 */
  pane(): PaneReport;
  /** 向沙盘栏报：全程沙盘该看这一节。 */
  goal(heading: string): void;
  /** 按一下沙盘栏中间的“回到……”。 */
  reset(): void;
}

/** 时间轴能听的按键。 */
export type BarKey = 'ArrowRight' | 'ArrowUp' | 'ArrowLeft' | 'ArrowDown' | 'PageUp' | 'PageDown' | 'Home' | 'End';
export const BAR_KEYS: readonly string[] = ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'];

export interface BarControl {
  scale: BarScale;
  /** 播放的时候圆钮每秒走几个单位；两帧之间隔得再久也只算多久（毫秒）。都是照这一份行迹定的。 */
  pace: number;
  gapMax: number;
  /** 手指按在轴上的第 units 个单位（也是拖的开头）。 */
  press(units: number): void;
  /** 手指拖到了第 units 个单位。 */
  drag(units: number): void;
  /** 手指放开了。 */
  release(): void;
  /** 按了一下键。 */
  key(key: BarKey): void;
  /** 上一段、下一段的起头（“减少动态效果”时轴两头的两个按钮）。 */
  step(direction: 1 | -1): void;
  /** 开始播放（停在最后一天的从头播）。“减少动态效果”时什么也不做。 */
  play(): void;
  /** 停下播放（读者碰了别的东西、网页转到后台、栏收起来、沙盘画面断了……）。没在播放的时候什么也不做。 */
  stop(): void;
  /** 沙盘栏变了样（每一回重画以后叫一下）：播放等着的那一节摆好了就接着走。 */
  paneChanged(): void;
  /** 这一条拿走了：手上的定时器、约好的下一帧都取消；日子留在那一份里。 */
  dispose(): void;
}

/** 一节的标题，和它讲的是哪一站（头一节“全程”没有）。 */
export interface BarSection {
  heading: string;
  stop?: string;
}

/** 讲 stop 这一站的那一节的标题；没有这样的一节（或者 stop 没有给）是头一节：全程。 */
function headingOf(sections: readonly BarSection[], stop: string | undefined): string {
  return (sections.find((section) => stop !== undefined && section.stop === stop) ?? sections[0]).heading;
}

/**
 * 第 day 天落在行迹的哪一段，停在这一段的时候该看全程沙盘的哪一节（标题）：这一段落在哪一站讲的年月里，就是那一站的那一节；
 * 不在哪一站里的，和写了 wide 的一段（那一节装不下他），是头一节（全程）。
 */
export function sectionAt(bar: ItineraryBar, sections: readonly BarSection[], day: number): string {
  const stretch = bar.stretches[stretchIndexAt(bar, day)];
  return headingOf(sections, stretch.wide ? undefined : stretch.group);
}

/** 播放的时候，一截要播得满这么多秒才换到它那一站的那一节；不满的看那一截头一段的 playIn。 */
export const PLAY_RUN_MIN_S = 5;

/** 左右键走一下以后是第几天：这一段的八分之一；走到这一段的头，再走就是下一段（上一段）的八分之一。direction 是 1（往后）、-1（往前）。 */
export function keyStep(bar: ItineraryBar, day: number, direction: 1 | -1): number {
  const last = bar.stretches[bar.stretches.length - 1].until;
  const i = stretchIndexAt(bar, day);
  const from = stretchStart(bar, i);
  const eighth = (bar.stretches[i].until - from) / KEY_STEPS;
  // 现在在这一段的第几个八分之一上（不正好在格上的，往前走到下一格，往后走到上一格）
  const at = (day - from) / eighth;
  if (direction > 0) {
    const k = Math.floor(at + 1e-9) + 1;
    return Math.min(last, k >= KEY_STEPS ? bar.stretches[i].until : from + k * eighth);
  }
  const k = Math.ceil(at - 1e-9) - 1;
  if (k >= 0) return from + k * eighth;
  if (i === 0) return 0;
  const before = stretchStart(bar, i - 1);
  return before + ((KEY_STEPS - 1) * (from - before)) / KEY_STEPS;
}

/**
 * 往后（direction 是 1）：下一段的起头；已经在最后一段的是最后一天。
 * 往前（-1）：先到这一段的起头；已经停在起头上的，到上一段的起头；在头一段的是第 0 天。
 */
export function stretchStep(bar: ItineraryBar, day: number, direction: 1 | -1): number {
  const i = stretchIndexAt(bar, day);
  if (direction > 0) return bar.stretches[i].until;
  const from = stretchStart(bar, i);
  if (day > from + 1e-9) return from;
  return i === 0 ? 0 : stretchStart(bar, i - 1);
}

/** 接上一条时间轴。sections 是全程沙盘的各节（头一节是全程）；store 是记着日子的那一份。 */
export function barControl(bar: ItineraryBar, sections: readonly BarSection[], store: BarStore, env: BarEnv): BarControl {
  const scale = barScale(bar);
  const pace = bar.sizes?.pace ?? PLAY_UNITS_A_SECOND;
  const gapMax = gapMaxMs(scale, pace);
  const whole = sections[0].heading;
  const sectionOf = (day: number): string => sectionAt(bar, sections, day);
  /**
   * 每一段在第几截里（挨着的、落在同一站讲的年月里的各段是一截；不在哪一站里的是 -1），和每一截从第几段起、一共几个单位。
   * 播放只在圆钮走进另一截的时候换镜头。
   */
  const runOf: number[] = [];
  const runs: { first: number; units: number }[] = [];
  scale.blocks.forEach((block, i) => {
    if (block.group === undefined) runOf.push(-1);
    else {
      if (i === 0 || scale.blocks[i - 1].group !== block.group) runs.push({ first: i, units: 0 });
      runs[runs.length - 1].units += block.u1 - block.u0;
      runOf.push(runs.length - 1);
    }
  });
  /**
   * 播放走进第 index 段所在的那一截的时候该看哪一节；shown 是现在摆着的（上一回报的）那一节。
   * 不在哪一站里的看全程；这一截播得满 PLAY_RUN_MIN_S 秒的看它那一站的那一节；不满的，这一截头一段的 playIn 写的那一站的那一节正摆着就不换，
   * 不然看全程。写了 wide 的一段在这里不另算：一截里面播放不换镜头。
   */
  const playWants = (index: number, shown: string): string => {
    const run = runs[runOf[index]];
    if (!run) return whole;
    if (run.units / pace >= PLAY_RUN_MIN_S) return headingOf(sections, bar.stretches[index].group);
    const keep = bar.stretches[run.first].playIn;
    return keep !== undefined && keep !== 'whole' && headingOf(sections, keep) === shown ? shown : whole;
  };

  /** 这一回拖（这一串按键）里，已经叫沙盘退到过全程了。 */
  let backedOut = false;
  let dragging = false;
  let keyTimer: number | null = null;
  /**
   * 播放：从第几个单位、哪一刻播起；一路上停下来等沙盘栏一共等了多久；现在等着的那一节和从哪一刻等起（没在等是 null）；上一回报的是哪一节；
   * least 是圆钮至少在第几个单位——上一回等的地方。钟是带小数的毫秒，等完以后照钟算回来的位置会比等的地方少一丁点，
   * 那就落回上一段去了（又报一次上一节，沙盘来回换）：不许比它靠前。
   * last 是上一帧的那一刻：这一帧同它隔得比 PLAY_GAP_MAX_MS 久的，多出来的那一截记进 held（不算走过的）。
   */
  let play: { from: number; started: number; held: number; hold: { section: string; since: number } | null; told: string; run: number; frame: number | null; least: number; last: number } | null = null;

  /** 圆钮走出了摆着的那一节讲的年月：叫沙盘退到全程（一回只叫一次）。 */
  const backOut = (day: number): void => {
    if (backedOut) return;
    const { section, moved } = env.pane();
    if (sectionOf(day) === section) return;
    backedOut = true;
    env.goal(whole);
    // 摆着的就是全程，可读者自己动过镜头：报“全程”沙盘栏不会动，替读者按一下“回到全程”
    if (section === whole && moved) env.reset();
  };

  const endKeys = (): void => {
    if (keyTimer !== null) env.cancelLater(keyTimer);
    keyTimer = null;
  };

  /** 停下播放；rest 是停下以后算不算停着（接着就要拖、要按键的时候不算）。 */
  const halt = (rest: boolean): void => {
    if (!play) return;
    if (play.frame !== null) env.cancelFrame(play.frame);
    play = null;
    store.set({ playing: false, rest });
  };

  /** 读者自己动了圆钮：先把播放停下，把一串按键收掉。 */
  const take = (): void => {
    halt(false);
    endKeys();
  };

  const moveTo = (day: number): void => {
    const to = Math.min(Math.max(day, 0), scale.lastDay);
    backOut(to);
    store.set({ day: to, used: true, rest: false });
  };

  /** 播放的一帧：照钟算圆钮该在哪。 */
  const tick = (): void => {
    if (!play) return;
    play.frame = null;
    const now = env.now();
    // 这一帧来得太迟：只算 gapMax，多出来的不算走过的（等沙盘栏的那一阵另有 hold 记着，不在这里算）
    if (!play.hold && now - play.last > gapMax) play.held += now - play.last - gapMax;
    play.last = now;
    if (play.hold) {
      const { section, figure } = env.pane();
      if (section === play.hold.section) {
        // 那一节摆好了：接着走，等的这一阵不算
        play.held += now - play.hold.since;
        play.hold = null;
      } else if (now - play.hold.since >= HOLD_MAX_MS) {
        // 等够了还没好：摆着的是全程（每一趟路都画着），或者沙盘上本来没有小像，接着走；不然停下
        if (section !== whole && figure) {
          halt(true);
          return;
        }
        play.held += now - play.hold.since;
        play.hold = null;
      }
    }
    if (!play.hold) {
      const units = Math.max(play.least, play.from + (pace * (now - play.started - play.held)) / 1000);
      if (units >= scale.total) {
        store.set({ day: scale.lastDay });
        halt(true);
        return;
      }
      let day = dayAt(scale, units);
      const index = stretchIndexAt(bar, day);
      // 只在走进另一截（或者走出各站的年月）的那一下看要不要换；刚按“播放”的那一下，圆钮所在的那一截也算刚走进
      const entered = runOf[index] !== play.run;
      play.run = runOf[index];
      const wanted = entered ? playWants(index, play.told) : play.told;
      if (wanted !== play.told) {
        // 走进了要换一节的一截：报那一节，等沙盘栏摆好
        play.told = wanted;
        env.goal(wanted);
        if (env.pane().section !== wanted) {
          // 等的时候圆钮停在这一段的起头（刚按“播放”就要换的，停在原处）；钟拨回到那里，摆好了从那里接着走
          const wait = Math.max(stretchStart(bar, index), Math.min(store.get().day, day));
          play.least = unitsAt(scale, wait);
          play.held += ((unitsAt(scale, day) - play.least) * 1000) / pace;
          day = wait;
          play.hold = { section: wanted, since: now };
        }
      }
      store.set({ day });
    }
    play.frame = env.frame(tick);
  };

  return {
    scale,
    pace,
    gapMax,
    press(units) {
      take();
      dragging = true;
      backedOut = false;
      moveTo(dayAt(scale, units));
    },
    drag(units) {
      if (dragging) moveTo(dayAt(scale, units));
    },
    release() {
      if (!dragging) return;
      dragging = false;
      backedOut = false;
      env.goal(sectionOf(store.get().day));
      store.set({ rest: true });
    },
    key(key) {
      // 一串按键的头一下（上一串已经停了手）：这一串里还没有叫沙盘退过
      if (keyTimer === null) backedOut = false;
      take();
      const day = store.get().day;
      const forward = key === 'ArrowRight' || key === 'ArrowUp';
      moveTo(key === 'Home' ? 0 : key === 'End' ? scale.lastDay : key === 'PageUp' || key === 'PageDown' ? stretchStep(bar, day, key === 'PageUp' ? 1 : -1) : keyStep(bar, day, forward ? 1 : -1));
      keyTimer = env.later(() => {
        keyTimer = null;
        backedOut = false;
        env.goal(sectionOf(store.get().day));
        store.set({ rest: true });
      }, KEYS_REST_MS);
    },
    step(direction) {
      take();
      backedOut = false;
      const day = Math.min(Math.max(stretchStep(bar, store.get().day, direction), 0), scale.lastDay);
      // 一下就到，到了就停着：直接报那一节
      store.set({ day, used: true, rest: true });
      env.goal(sectionOf(day));
    },
    play() {
      if (env.calm || play) return;
      endKeys();
      dragging = false;
      const day = store.get().day >= scale.lastDay ? 0 : store.get().day;
      const now = env.now();
      // 摆着的那一节算已经报过：这一段就该看它的，不再报
      play = { from: unitsAt(scale, day), started: now, held: 0, hold: null, told: env.pane().section ?? '', run: -2, frame: null, least: unitsAt(scale, day), last: now };
      store.set({ day, used: true, rest: false, playing: true });
      tick();
    },
    stop() {
      halt(true);
    },
    paneChanged() {
      if (play?.hold && env.pane().section === play.hold.section) {
        if (play.frame !== null) env.cancelFrame(play.frame);
        tick();
      }
    },
    dispose() {
      halt(true);
      // 手还按着、一串按键还没停手就拿走了（读者点了一个链接、栏换成了一站自己的沙盘）：算停着——
      // 不然那个“停手以后才说停着”的定时器取消了，这一份里就一直记着“没停”，下一回摆上，他在路上题签也不让开他
      if (keyTimer !== null || dragging) store.set({ rest: true });
      endKeys();
      dragging = false;
    },
  };
}
