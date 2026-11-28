// 定格图的沙盘是单独的一小块（src/stage/still），页面那一边用动态 import 取它（src/stage/engines.ts）。这里查取它的那几处：
//   头一回要等它到：还没到，取它的那一处（loadStillEngine）不兑现；到了才兑现，交出来的就是那一小块里的那一个；
//   到了以后记着：再叫一次不再去取，交回的 Promise 是已经兑现的（一个微任务就到手），交出来的还是同一个；
//   比例尺取多长的那个函数（src/stage/scale.ts 的 chooseScale）在它到的时候交进去一遍（那个文件因此留在页面的程序里，见 engines.ts）；
//   没取到的那一回忘掉：取它的那一处拒绝，先去要的那一处（warmStill）不出声；下一回再叫，重新去取；
//   正在路上的时候再叫，不多取一回。
// 那一小块在这里换成一个替身：取它的每一回先压着，由测试放行、或者说取不到（真的那一小块怎么摆图片在 tests/unit/still-fit.test.ts，
// 到了以后不等在 tests/stage/made-up-labels.test.ts，沙盘栏怎么等在 tests/unit/page/still-chunk-pane.test.tsx）。在 Node 里跑。
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** 那一小块的替身：取了几回；每一回怎么了结由测试说（放行、取不到）；交进来的比例尺函数记着。 */
const chunk = {
  asked: 0,
  settle: [] as { come: () => void; fail: () => void }[],
  scales: [] as unknown[],
  engine: { made: '定格图的沙盘的替身' } as unknown,
};
/** 取那一小块的一回：先压着，等测试说。取到过一回以后测试的工具自己记着它，不再叫这里；没取到的那一回它不记，下一回还叫这里。 */
const stillChunk = async (): Promise<Record<string, unknown>> => {
  chunk.asked += 1;
  await new Promise<void>((come, fail) => chunk.settle.push({ come, fail: () => fail(new Error('那一小块没有取到')) }));
  return { stillEngine: chunk.engine, provideScale: (choose: unknown) => void chunk.scales.push(choose) };
};

/** 等几轮微任务和一轮定时器：还没了结的 Promise 这时候照旧没有了结。 */
const breathe = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 20));
/** 一个 Promise 现在是什么样：兑现了、拒绝了，还是没了结。 */
async function stateOf(promise: Promise<unknown>): Promise<'兑现了' | '拒绝了' | '没了结'> {
  const mark = {};
  return Promise.race([promise, Promise.resolve(mark)]).then(
    (got) => (got === mark ? '没了结' : '兑现了'),
    () => '拒绝了',
  );
}
/** 等到那一小块被取到第 n 回（取它是要过几轮的事）。 */
async function asked(n: number): Promise<void> {
  const until = Date.now() + 10_000;
  while (chunk.settle.length < n && Date.now() < until) await breathe();
  expect(chunk.settle.length, '那一小块被取的回数').toBe(n);
}

describe('取定格图的沙盘那一小块（src/stage/engines.ts）', () => {
  beforeEach(() => {
    // 每一条从头来：engines.ts 记着的那一个忘掉（从头装），那一小块的替身重新挂一遍（上一条取到过的不留着）
    vi.resetModules();
    vi.doMock('../../src/stage/still', stillChunk);
    chunk.asked = 0;
    chunk.settle.length = 0;
    chunk.scales.length = 0;
  });

  it('头一回要等它到：还没到，取它的那一处不兑现；到了才兑现，交出来的是那一小块里的那一个，比例尺的函数交进去了一遍', { timeout: 30_000 }, async () => {
    const { loadStillEngine } = await import('../../src/stage/engines');
    const { chooseScale } = await import('../../src/stage/scale');
    const first = loadStillEngine('song-qinglv');
    await asked(1);
    await breathe();
    expect(await stateOf(first)).toBe('没了结');
    expect(chunk.scales).toEqual([]);
    chunk.settle[0].come();
    expect(await first).toBe(chunk.engine);
    expect(chunk.scales).toEqual([chooseScale]);
    expect(chunk.asked).toBe(1);
  });

  it('到了以后记着：再叫不再去取，交回的 Promise 是已经兑现的——和一个现成的值一样快（一个微任务就到手），交出来的还是同一个', { timeout: 30_000 }, async () => {
    const { loadStillEngine, warmStill } = await import('../../src/stage/engines');
    warmStill();
    await asked(1);
    chunk.settle[0].come();
    const own = await loadStillEngine();
    const order: string[] = [];
    const again = loadStillEngine('song-qinglv').then((got) => (order.push('取到了定格图的沙盘'), got));
    const ready = Promise.resolve(own).then(() => order.push('现成的'));
    await Promise.all([again, ready]);
    expect(order).toEqual(['取到了定格图的沙盘', '现成的']);
    expect(await again).toBe(own);
    // 再先去要一遍：什么也不做
    warmStill();
    await breathe();
    expect(chunk.asked).toBe(1);
    expect(chunk.scales).toHaveLength(1);
  });

  it('正在路上的时候再叫（先去要的、取它的，叫几回都一样）：不多取一回，到了一起兑现', { timeout: 30_000 }, async () => {
    const { loadStillEngine, warmStill } = await import('../../src/stage/engines');
    warmStill();
    const first = loadStillEngine();
    warmStill();
    const second = loadStillEngine('song-qinglv');
    await asked(1);
    await breathe();
    expect(chunk.asked).toBe(1);
    expect([await stateOf(first), await stateOf(second)]).toEqual(['没了结', '没了结']);
    chunk.settle[0].come();
    expect(await first).toBe(chunk.engine);
    expect(await second).toBe(chunk.engine);
    expect(chunk.asked).toBe(1);
  });

  it('没取到的那一回忘掉：先去要的那一处不出声，取它的那一处拒绝；下一回再叫重新去取，这一回到了；到了以后照旧记着', { timeout: 30_000 }, async () => {
    const unhandled: unknown[] = [];
    const note = (reason: unknown): void => void unhandled.push(reason);
    /** Node 自己的一样（这个项目没有装 Node 的类型声明，只写用到的）：没人管的错的通知。 */
    const { process } = globalThis as unknown as { process: { on(event: 'unhandledRejection', listener: (reason: unknown) => void): void; off(event: 'unhandledRejection', listener: (reason: unknown) => void): void } };
    process.on('unhandledRejection', note);
    try {
      const { loadStillEngine, warmStill } = await import('../../src/stage/engines');
      // 先去要的那一处：没取到，什么也不说（没有没人接的拒绝）
      warmStill();
      await asked(1);
      chunk.settle[0].fail();
      await breathe();
      expect(unhandled).toEqual([]);
      // 取它的那一处：重新去取（第二回）；又没取到，它拒绝
      const lost = loadStillEngine();
      await asked(2);
      chunk.settle[1].fail();
      const reason = await lost.then(
        () => null,
        (error: unknown) => error,
      );
      // 拒绝的缘故就是取它的那一回的错（测试的工具把替身抛的错包了一层，原来那一句在 cause 里）
      expect(reason).toBeInstanceOf(Error);
      expect(`${String(reason)} ${String((reason as { cause?: unknown }).cause)}`).toContain('那一小块没有取到');
      // 再叫：第三回，到了
      const got = loadStillEngine();
      await asked(3);
      expect(await stateOf(got)).toBe('没了结');
      chunk.settle[2].come();
      expect(await got).toBe(chunk.engine);
      // 从此记着
      expect(await loadStillEngine()).toBe(chunk.engine);
      warmStill();
      await breathe();
      expect(chunk.asked).toBe(3);
      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', note);
    }
  });
});
