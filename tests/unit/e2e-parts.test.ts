// 发布流程里浏览器端到端测试分成三份（tests/support/e2eParts.ts）。这里守的是一件事：
// 没有哪一个测试文件会在发布流程里一回也不跑、又没有哪一处报错。
// 先拿编出来的文件名和单子查分法自己，再照 tests/e2e/ 里真的文件、真的单子和发布流程的文件查一遍。不开浏览器。

import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { E2E_PART_LISTS, E2E_PARTS, e2ePartChoice, listProblems, partsInPipeline, specsOfPart } from '../support/e2eParts';
import type { E2ePartLists } from '../support/e2eParts';

/** 编出来的一套：六个文件，第 1 份一个，第 2 份两个。 */
const MADE_UP = ['a.spec.ts', 'b.spec.ts', 'c.spec.ts', 'd.spec.ts', 'e.spec.ts', 'f.spec.ts'];
const MADE_UP_LISTS: E2ePartLists = { first: ['c.spec.ts'], second: ['a.spec.ts', 'e.spec.ts'] };

/** 三份合起来，每个文件出现几回。 */
function timesHeld(all: readonly string[], lists: E2ePartLists): Map<string, number> {
  const times = new Map<string, number>(all.map((name) => [name, 0]));
  for (const part of E2E_PARTS) for (const name of specsOfPart(part, all, lists)) times.set(name, (times.get(name) ?? 0) + 1);
  return times;
}

describe('浏览器端到端测试的三份：分法（编出来的文件名和单子）', () => {
  it('第 1、第 2 份是单子里的，第 3 份是两张单子以外的；三份合起来每个文件正好一回', () => {
    expect(specsOfPart('1', MADE_UP, MADE_UP_LISTS)).toEqual(['c.spec.ts']);
    expect(specsOfPart('2', MADE_UP, MADE_UP_LISTS)).toEqual(['a.spec.ts', 'e.spec.ts']);
    expect(specsOfPart('3', MADE_UP, MADE_UP_LISTS)).toEqual(['b.spec.ts', 'd.spec.ts', 'f.spec.ts']);
    expect([...timesHeld(MADE_UP, MADE_UP_LISTS).values()]).toEqual([1, 1, 1, 1, 1, 1]);
    expect(listProblems(MADE_UP, MADE_UP_LISTS)).toEqual([]);
  });

  it('新添的文件哪张单子也没有写：它落在第 3 份里，别的两份不变', () => {
    const more = [...MADE_UP, 'new.spec.ts'];
    expect(specsOfPart('3', more, MADE_UP_LISTS)).toEqual(['b.spec.ts', 'd.spec.ts', 'f.spec.ts', 'new.spec.ts']);
    expect(specsOfPart('1', more, MADE_UP_LISTS)).toEqual(['c.spec.ts']);
    expect(specsOfPart('2', more, MADE_UP_LISTS)).toEqual(['a.spec.ts', 'e.spec.ts']);
    expect([...timesHeld(more, MADE_UP_LISTS).values()].every((times) => times === 1)).toBe(true);
  });

  it('单子的毛病一样一样说得出来：名字不在文件夹里、一个名字写了两回（两张单子里各一回、一张单子里两回）、有一份是空的', () => {
    expect(listProblems(MADE_UP, { first: ['c.spec.ts'], second: ['a.spec.ts', 'gone.spec.ts'] })).toEqual([
      '单子里的 gone.spec.ts 在 tests/e2e/ 里没有：文件改了名字或者删了，把单子里的名字改过来或者拿掉（改了名字的文件自己落到第 3 份里去跑，这一份就少了它；单子里要是只有这一个名字，那一段会因为“没有找到测试”而不过）',
    ]);
    const twice = '一个文件只归一份，留一处';
    expect(listProblems(MADE_UP, { first: ['c.spec.ts'], second: ['a.spec.ts', 'c.spec.ts'] }).filter((line) => line.includes(twice))).toEqual([`c.spec.ts 在单子里写了不止一回：${twice}`]);
    expect(listProblems(MADE_UP, { first: ['c.spec.ts', 'c.spec.ts'], second: ['a.spec.ts'] }).filter((line) => line.includes(twice))).toEqual([`c.spec.ts 在单子里写了不止一回：${twice}`]);
    // 一个名字在两张单子里：第 1、第 2 份都跑它，三份合起来它就是两回
    expect(timesHeld(MADE_UP, { first: ['c.spec.ts'], second: ['a.spec.ts', 'c.spec.ts'] }).get('c.spec.ts')).toBe(2);
    // 两张单子都空了：第 1、第 2 份是空的
    const emptied = listProblems(MADE_UP, { first: [], second: [] });
    expect(emptied.map((line) => line.slice(0, 12))).toEqual(['第 1 份一个文件也没有', '第 2 份一个文件也没有']);
    // 每个文件都写进了单子：第 3 份是空的
    expect(listProblems(MADE_UP, { first: ['a.spec.ts', 'b.spec.ts', 'c.spec.ts'], second: ['d.spec.ts', 'e.spec.ts', 'f.spec.ts'] }).map((line) => line.slice(0, 12))).toEqual(['第 3 份一个文件也没有']);
  });

  it('不认得的份抛错，话里说只有哪三份；没有写（undefined）是全部', () => {
    for (const wrong of ['4', '0', '', ' 1', '1 ', '01', 'all', '1,2', '１']) {
      expect(() => specsOfPart(wrong, MADE_UP, MADE_UP_LISTS), `specsOfPart(${JSON.stringify(wrong)})`).toThrow('只分 1、2、3 三份');
      expect(() => e2ePartChoice(wrong, MADE_UP_LISTS), `e2ePartChoice(${JSON.stringify(wrong)})`).toThrow('只分 1、2、3 三份');
    }
    expect(e2ePartChoice(undefined, MADE_UP_LISTS)).toEqual({});
    expect(Object.keys(e2ePartChoice(undefined))).toEqual([]);
  });

  it('交给测试工具的两项：第 1、第 2 份只给 testMatch（单子里的），第 3 份只给 testIgnore（两张单子合起来）', () => {
    expect(e2ePartChoice('1', MADE_UP_LISTS)).toEqual({ testMatch: ['**/c.spec.ts'] });
    expect(e2ePartChoice('2', MADE_UP_LISTS)).toEqual({ testMatch: ['**/a.spec.ts', '**/e.spec.ts'] });
    expect(e2ePartChoice('3', MADE_UP_LISTS)).toEqual({ testIgnore: ['**/c.spec.ts', '**/a.spec.ts', '**/e.spec.ts'] });
  });
});

describe('浏览器端到端测试的三份：发布流程的文件里的矩阵怎么读（编出来的几种写法）', () => {
  const pipeline = (matrix: string[], env = '      E2E_PART: ${{ matrix.part }}'): string =>
    ['jobs:', '  check:', '    steps:', '      - run: npm run check', '  e2e:', '    name: x', '    strategy:', '      fail-fast: false', '      matrix:', ...matrix, '    env:', env, '    steps:', '      - run: npm run test:e2e', '  build:', '    needs: [check, e2e]'].join('\n');

  it('一行写完、一行一个、带单引号、带双引号、空格多少、行尾带注释：读出来都是那三份', () => {
    const ways = [
      ['        part: [1, 2, 3]'],
      ['        part: [ 1,2 ,  3 ]   # 三份'],
      ["        part: ['1', '2', '3']"],
      ['        part: ["1","2","3"]'],
      ['        part :  [1, 2, 3]'],
      ['        part:', '          - 1', '          - 2', '          - 3'],
      ['        part:', "        - '1'", '        - "2"', '        -   3  # 第三份'],
      ['        # part: [1, 2]', '        part: [1, 2, 3]'],
    ];
    for (const way of ways) expect(partsInPipeline(pipeline(way)), way.join(' / ')).toEqual({ parts: ['1', '2', '3'], fromMatrix: true, problems: [] });
    expect(partsInPipeline(pipeline(['        part: [1, 2, 3]']).replace(/\n/g, '\r\n'))).toEqual({ parts: ['1', '2', '3'], fromMatrix: true, problems: [] });
  });

  it('矩阵里除了 part 还写了别的（exclude、include、另外一项，写在 part 前面后面都算）：读不懂，抛错——开出来的段数同写的份数不一样的写法不放过去', () => {
    const only = '矩阵只许写 part 这一项';
    expect(() => partsInPipeline(pipeline(['        part: [1, 2, 3]', '        exclude:', '          - part: 3']))).toThrow(only);
    expect(() => partsInPipeline(pipeline(['        part: [1, 2, 3]', '        include:', '          - part: 4']))).toThrow(only);
    expect(() => partsInPipeline(pipeline(['        part:', '          - 1', '          - 2', '          - 3', '        exclude:', '          - part: 3']))).toThrow(only);
    expect(() => partsInPipeline(pipeline(['        os: [ubuntu-latest, windows-latest]', '        part: [1, 2, 3]']))).toThrow(only);
    expect(() => partsInPipeline(pipeline(['        part: [1, 2, 3]', '        browser: [chromium]']))).toThrow(only);
    // 话里说出多出来的是哪一行
    expect(() => partsInPipeline(pipeline(['        part: [1, 2, 3]', '        exclude:   # 少跑一份', '          - part: 3']))).toThrow('这里还有“exclude:”');
  });

  it('跑测试的那一步守着三样，各说得出来：E2E_PART 在这一段里只写一回；跑测试的命令正好是一回 npm run test:e2e、不带参数；除了留记录那一步的 if: failure() 不带别的条件', () => {
    const job = (steps: string[], more: string[] = []): string =>
      ['jobs:', '  e2e:', '    name: x', ...more, '    strategy:', '      matrix:', '        part: [1, 2, 3]', '    env:', '      E2E_PART: ${{ matrix.part }}', '    steps:', ...steps, '  build:', '    needs: [check, e2e]'].join('\n');
    const good = ['      - name: t', '        run: npm run test:e2e', '      - name: keep', '        if: failure()   # 只在不过的时候', '        uses: x'];
    expect(partsInPipeline(job(good)).problems).toEqual([]);
    // 步骤里又写了一回 E2E_PART：那一步用的是步骤里的
    const twice = partsInPipeline(job(['      - name: t', '        run: npm run test:e2e', '        env:', '          E2E_PART: 1']));
    expect(twice.fromMatrix).toBe(true);
    expect(twice.problems.map((line) => line.slice(0, 24))).toEqual(['e2e 那一段里 E2E_PART 写了 2 回']);
    // 命令带了参数、换了命令、写成了多行、一回也没有、写了两回
    const command = 'e2e 那一段里跑测试的命令要正好是一回';
    for (const steps of [
      ['      - run: npm run test:e2e -- --pass-with-no-tests goethe-bar'],
      ['      - run: npx playwright test --shard=1/3'],
      ['      - run: |', '          npm run test:e2e'],
      ['      - run: npm run check'],
      ['      - run: npm run test:e2e', '      - run: npm run test:e2e'],
    ]) {
      expect(partsInPipeline(job(steps)).problems.filter((line) => line.startsWith(command)), steps.join(' / ')).toHaveLength(1);
    }
    // 跑测试的那一步带了条件；整段带了条件
    const cond = '这一段和它的步骤都不带条件';
    expect(partsInPipeline(job(['      - name: t', '        if: matrix.part != 3', '        run: npm run test:e2e'])).problems.filter((line) => line.includes(cond))).toHaveLength(1);
    expect(partsInPipeline(job(['      - if: ${{ always() }}', '        run: npm run test:e2e'])).problems.filter((line) => line.includes(cond))).toHaveLength(1);
    expect(partsInPipeline(job(good, ["    if: github.ref == 'refs/heads/main'"])).problems.filter((line) => line.includes(cond))).toHaveLength(1);
  });

  it('另外几种让一份少跑、不跑、不过也算过的写法，各说得出来：跑测试的那一步自己带着 if: failure()；键带着引号；continue-on-error；往 $GITHUB_ENV 里写 E2E_PART；working-directory、shell；build 不等 e2e、build 的条件里有 always()', () => {
    const job = (steps: string[], more: string[] = [], build: string[] = ['    needs: [check, e2e]']): string =>
      ['jobs:', '  e2e:', '    name: x', ...more, '    strategy:', '      matrix:', '        part: [1, 2, 3]', '    env:', '      E2E_PART: ${{ matrix.part }}', '    steps:', ...steps, '  build:', ...build, '    steps:', '      - run: npm run build'].join('\n');
    const keep = ['      - name: keep', '        if: failure()', '        uses: x'];
    const test = ['      - name: t', '        run: npm run test:e2e'];
    expect(partsInPipeline(job([...test, ...keep])).problems).toEqual([]);
    // 跑测试的那一步用自己的 env 写别的变量：不算毛病
    expect(partsInPipeline(job([...test, '        env:', '          CI: true', ...keep])).problems).toEqual([]);
    const only = '跑测试的那一步只许写 name、run 和 env，这里还有：';
    const said = (steps: string[], more: string[] = [], build?: string[]): string[] => partsInPipeline(job(steps, more, build)).problems;
    // “if: failure()”写在跑测试的那一步上（留记录那一步许写的那一句）：前面都过了，它一条也不跑
    expect(said(['      - name: t', '        if: failure()', '        run: npm run test:e2e', ...keep])).toEqual([expect.stringContaining(`${only}if`)]);
    expect(said(['      - if: failure()', '        run: npm run test:e2e'])).toEqual([expect.stringContaining(`${only}if`)]);
    // 键带着引号：照样认
    expect(said(['      - name: t', '        "if": failure()', '        run: npm run test:e2e'])).toEqual([expect.stringContaining(`${only}if`)]);
    expect(said([...test], ['    "if": github.ref == \'refs/heads/main\'']).filter((line) => line.includes('这一段和它的步骤都不带条件'))).toHaveLength(1);
    expect(said(['      - name: t', '        run: npm run test:e2e', '        env:', '          "E2E_PART": 1']).map((line) => line.slice(0, 24))).toEqual(['e2e 那一段里 E2E_PART 写了 2 回']);
    // 前面的一步往 $GITHUB_ENV 里写 E2E_PART
    expect(said(['      - run: echo "E2E_PART=1" >> "$GITHUB_ENV"', ...test]).map((line) => line.slice(0, 24))).toEqual(['e2e 那一段里 E2E_PART 写了 2 回']);
    // continue-on-error：写在那一步上、写在整段上
    const goOn = 'e2e 那一段里有 continue-on-error';
    expect(said(['      - name: t', '        continue-on-error: true', '        run: npm run test:e2e'])).toEqual([expect.stringContaining(`${only}continue-on-error`), expect.stringContaining(goOn)]);
    expect(said([...test], ['    continue-on-error: true'])).toEqual([expect.stringContaining(goOn)]);
    // 在别的文件夹里跑、换一个壳跑、换成 uses
    expect(said(['      - name: t', '        working-directory: docs', '        run: npm run test:e2e'])).toEqual([expect.stringContaining(`${only}working-directory`)]);
    expect(said(['      - name: t', '        shell: bash -c "true"', '        run: npm run test:e2e'])).toEqual([expect.stringContaining(`${only}shell`)]);
    // build 那一段：needs 里没有 e2e、没有 needs、没有这一段；一行一个地写、只写一个，认
    const needs = 'build 那一段的 needs 里没有 e2e';
    expect(said([...test], [], ['    needs: [check]'])).toEqual([expect.stringContaining(needs)]);
    expect(said([...test], [], ['    needs: check'])).toEqual([expect.stringContaining(needs)]);
    expect(said([...test], [], ['    runs-on: x'])).toEqual([expect.stringContaining(needs)]);
    expect(said([...test], [], ['    needs:', '      - check', '      - e2e'])).toEqual([]);
    expect(said([...test], [], ['    needs: e2e'])).toEqual([]);
    expect(said([...test], [], ["    needs: ['check', 'e2e']"])).toEqual([]);
    expect(said([...test], [], ['    needs: [check, e2e-old]'])).toEqual([expect.stringContaining(needs)]);
    expect(partsInPipeline(['jobs:', '  e2e:', '    strategy:', '      matrix:', '        part: [1, 2, 3]', '    env:', '      E2E_PART: ${{ matrix.part }}', '    steps:', ...test].join('\n')).problems).toEqual([expect.stringContaining('没有找到 build 那一段')]);
    // build 自己的条件里有 always()：前面的段不过它也跑
    expect(said([...test], [], ["    if: always() && github.ref == 'refs/heads/main'", '    needs: [check, e2e]'])).toEqual([expect.stringContaining('build 那一段的条件是')]);
    expect(said([...test], [], ["    if: github.ref == 'refs/heads/main'", '    needs: [check, e2e]'])).toEqual([]);
  });

  it('少了一份、多了一份，照写的读出来（下面拿真的文件同三份比）；环境变量不是从矩阵取的，读得出来', () => {
    expect(partsInPipeline(pipeline(['        part: [1, 2]'])).parts).toEqual(['1', '2']);
    expect(partsInPipeline(pipeline(['        part: [1, 2, 3, 4]'])).parts).toEqual(['1', '2', '3', '4']);
    expect(partsInPipeline(pipeline(['        part:', '          - 1', '          - 3'])).parts).toEqual(['1', '3']);
    expect(partsInPipeline(pipeline(['        part: [1, 2, 3]'], "      E2E_PART: '${{ matrix.part }}'")).fromMatrix).toBe(true);
    expect(partsInPipeline(pipeline(['        part: [1, 2, 3]'], '      E2E_PART:   ${{matrix.part}}')).fromMatrix).toBe(true);
    expect(partsInPipeline(pipeline(['        part: [1, 2, 3]'], "      E2E_PART: '1'")).fromMatrix).toBe(false);
    expect(partsInPipeline(pipeline(['        part: [1, 2, 3]'], '      OTHER: ${{ matrix.part }}')).fromMatrix).toBe(false);
    expect(partsInPipeline(pipeline(['        part: [1, 2, 3]'], '      # E2E_PART: ${{ matrix.part }}')).fromMatrix).toBe(false);
  });

  it('读不出来的时候抛错，话里说该写成什么样子：没有 e2e 那一段、那一段没有矩阵、矩阵写在了别的段里、那一行读不懂', () => {
    expect(() => partsInPipeline('jobs:\n  check:\n    steps: []\n')).toThrow('没有找到 e2e 那一段');
    expect(() => partsInPipeline('jobs:\n  e2e:\n    steps: []\n  build:\n    needs: [check, e2e]\n')).toThrow('strategy: matrix: part: [...]');
    expect(() => partsInPipeline('jobs:\n  e2e:\n    steps: []\n  other:\n    strategy:\n      matrix:\n        part: [1, 2, 3]\n')).toThrow('strategy: matrix: part: [...]');
    expect(() => partsInPipeline(pipeline(['        part: 1, 2, 3']))).toThrow('写成 part: [1, 2, 3]');
    expect(() => partsInPipeline(pipeline(['        part: [1, 2, 3']))).toThrow('写成 part: [1, 2, 3]');
  });
});

describe('浏览器端到端测试的三份：真的文件、真的单子、发布流程的文件', () => {
  /** tests/e2e/ 里测试工具当成测试文件的每一个（照它平常的认法：名字以 .spec 或者 .test 加扩展名收尾），带着子文件夹的路径。 */
  const paths = readdirSync('tests/e2e', { recursive: true })
    .map((path) => path.replace(/\\/g, '/'))
    .filter((path) => /\.(spec|test)\.[cm]?[jt]sx?$/.test(path))
    .sort();
  const all = paths.map((path) => path.split('/').pop()!);

  it('tests/e2e/ 里有测试文件，没有两个同名的（单子里只写文件名，同名的分不开）', () => {
    expect(all.length).toBeGreaterThan(0);
    expect(all.filter((name, i) => all.indexOf(name) !== i), '这几个文件名在 tests/e2e/ 的不同文件夹里各有一个：改一个的名字').toEqual([]);
  });

  it('两张单子没有毛病：每个名字在 tests/e2e/ 里都有，没有写了两回的，三份没有一份是空的', () => {
    expect(listProblems(all), '照每一句说的改 tests/support/e2eParts.ts 的单子').toEqual([]);
  });

  it('三份合起来，tests/e2e/ 里的每个测试文件正好一回', () => {
    const wrong = [...timesHeld(all, E2E_PART_LISTS)].filter(([, times]) => times !== 1).map(([name, times]) => `${name}：${times} 回`);
    expect(wrong, '这几个文件不是正好归一份：看 tests/support/e2eParts.ts 的两张单子').toEqual([]);
    expect(E2E_PARTS.map((part) => specsOfPart(part, all)).flat().sort()).toEqual([...all].sort());
  });

  it('发布流程的文件里 e2e 那一段的矩阵写的正好是这三份，环境变量 E2E_PART 是从矩阵取的', () => {
    const { parts, fromMatrix } = partsInPipeline(new TextDecoder().decode(readFileSync('.github/workflows/deploy.yml')));
    expect(
      [...parts].sort(),
      `发布流程的矩阵写的是 ${parts.join('、') || '（空的）'}，tests/support/e2eParts.ts 里是 ${E2E_PARTS.join('、')}：两处要一样。` +
        '矩阵里少一份，那一份的测试在发布流程里就一回也不跑；把 .github/workflows/deploy.yml 里 e2e 那一段的 matrix.part 改成同 E2E_PARTS 一样（或者两处一起改）',
    ).toEqual([...E2E_PARTS].sort());
    expect(
      fromMatrix,
      '发布流程的文件里 e2e 那一段要写“E2E_PART: ${{ matrix.part }}”（在那一段的 env 下面）：不然三段跑的不是各自的那一份',
    ).toBe(true);
  });

  it('发布流程的文件里 e2e 那一段跑测试的那一步没有毛病：E2E_PART 只写一回，命令正好是一回 npm run test:e2e，除了留记录那一步不带条件', () => {
    const { problems } = partsInPipeline(new TextDecoder().decode(readFileSync('.github/workflows/deploy.yml')));
    expect(problems, '照每一句说的改 .github/workflows/deploy.yml 里 e2e 那一段').toEqual([]);
  });

  it('换几种写法也读得出来、守得住：步骤的“-”同 steps 齐头、“-”自己占一行；哪一步里也读不到跑测试的命令算毛病；整段带着 if: failure() 算毛病；needs 里的 pre-e2e 不算 e2e；只在行尾注释里提到的 E2E_PART 不算；跑测试的那一步上许写 id 和 timeout-minutes；真的文件只把步骤往左挪齐，照样没有毛病', () => {
    const job = (steps: string[], more: string[] = [], build: string[] = ['    needs: [check, e2e]']): string =>
      ['jobs:', '  e2e:', '    name: x', ...more, '    strategy:', '      matrix:', '        part: [1, 2, 3]', '    env:', '      E2E_PART: ${{ matrix.part }}', '    steps:', ...steps, '  build:', ...build, '    steps:', '      - run: npm run build'].join('\n');
    const said = (steps: string[], more: string[] = [], build?: string[]): string[] => partsInPipeline(job(steps, more, build)).problems;
    const test = ['      - name: t', '        run: npm run test:e2e'];
    const keep = ['      - name: keep', '        if: failure()', '        uses: x'];
    const only = '跑测试的那一步只许写 name、run 和 env，这里还有：';
    /** 步骤往左挪两格：“-”同 steps 齐头。 */
    const left = (steps: string[]): string[] => steps.map((line) => line.slice(2));

    // 整段自己带着“if: failure()”（键带不带引号）：前面的段都过了，这一段整段跳过
    const whole = 'e2e 那一段自己带着';
    expect(said([...test, ...keep], ['    if: failure()'])).toEqual([expect.stringContaining(`${whole}“if: failure()”`)]);
    expect(said([...test, ...keep], ['    "if": failure()   # 只在不过的时候'])).toEqual([expect.stringContaining(`${whole}“"if": failure()”`)]);
    // 写在步骤后面也是这一段自己的
    expect(partsInPipeline(job([...left(test), '    if: failure()'])).problems).toEqual([expect.stringContaining(`${whole}“if: failure()”`)]);

    // build 的 needs 里一项要正好是 e2e：名字里带着 e2e 的另一段不算
    const needs = 'build 那一段的 needs 里没有 e2e';
    expect(said([...test], [], ['    needs: [check, pre-e2e]'])).toEqual([expect.stringContaining(needs)]);
    expect(said([...test], [], ['    needs:', '      - check', '      - pre-e2e'])).toEqual([expect.stringContaining(needs)]);
    expect(said([...test], [], ['    needs: pre-e2e'])).toEqual([expect.stringContaining(needs)]);
    expect(said([...test], [], ['    needs: [check, "e2e"]   # 两段都等'])).toEqual([]);
    expect(said([...test], [], ['    needs:', '    - check', "    - 'e2e'"])).toEqual([]);

    // “-”自己占一行，键写在下面：照样是一步
    expect(said(['      -', '        name: t', '        run: npm run test:e2e', ...keep])).toEqual([]);
    expect(said(['      -', '        name: t', '        if: failure()', '        run: npm run test:e2e', ...keep])).toEqual([expect.stringContaining(`${only}if`)]);
    expect(said(['      -   # 跑测试', '        name: t', '        continue-on-error: true', '        run: npm run test:e2e'])).toEqual([expect.stringContaining(`${only}continue-on-error`), expect.stringContaining('e2e 那一段里有 continue-on-error')]);

    // 步骤的“-”同 steps 齐头：照样一步一步读
    expect(partsInPipeline(job(left([...test, ...keep]))).problems).toEqual([]);
    expect(partsInPipeline(job(left(['      - name: t', '        if: failure()', '        run: npm run test:e2e', ...keep]))).problems).toEqual([expect.stringContaining(`${only}if`)]);
    expect(partsInPipeline(job(left(['      - name: t', "        shell: bash -c 'true'", '        working-directory: docs', '        run: npm run test:e2e']))).problems).toEqual([expect.stringContaining(`${only}shell、working-directory`)]);

    // 哪一步里也读不到跑测试的命令：算毛病，有它自己的一句
    const none = 'e2e 那一段的 steps 下面没有读到跑测试的那一步';
    // 命令写在了步骤外面（那一行自己挑不出毛病）
    expect(said(['      - run: npm ci'], ['    defaults:', '      run: npm run test:e2e'])).toEqual([expect.stringContaining(none)]);
    // 这一段没有 steps
    expect(partsInPipeline(['jobs:', '  e2e:', '    strategy:', '      matrix:', '        part: [1, 2, 3]', '    env:', '      E2E_PART: ${{ matrix.part }}', '    run: npm run test:e2e', '  build:', '    needs: e2e'].join('\n')).problems).toEqual([expect.stringContaining(none)]);
    // 步骤里一回也没有跑测试：两句都说
    expect(said(['      - run: npm run check'])).toEqual([expect.stringContaining('e2e 那一段里跑测试的命令要正好是一回'), expect.stringContaining(none)]);

    // 只在行尾的注释里提到 E2E_PART：不算一回；写在命令里的（这一行带着引号、反斜杠或者“$”）照样算
    expect(said(['      - run: npm ci   # E2E_PART 取哪一份', ...test])).toEqual([]);
    expect(said([...test], ['    timeout-minutes: 40 # 每一份（E2E_PART）各有四十分钟'])).toEqual([]);
    const twice = 'e2e 那一段里 E2E_PART 写了 2 回';
    expect(said(["      - run: echo 'a # b'; echo E2E_PART=1 >> $GITHUB_ENV", ...test]).map((line) => line.slice(0, 24))).toEqual([twice]);
    expect(said(['      - run: echo \\ # ; echo E2E_PART=1 >> /tmp/env', ...test]).map((line) => line.slice(0, 24))).toEqual([twice]);
    expect(said(['      - run: echo E2E_PART=1 >> env.txt   # 写进去', ...test]).map((line) => line.slice(0, 24))).toEqual([twice]);

    // 跑测试的那一步上许写 id 和 timeout-minutes；别的照旧不许
    expect(said(['      - name: t', '        id: e2e', '        timeout-minutes: 30', '        run: npm run test:e2e', '        env:', '          CI: true', ...keep])).toEqual([]);
    expect(said(['      - id: e2e', '        run: npm run test:e2e'])).toEqual([]);
    expect(said(['      - name: t', '        id: e2e', '        uses: x', '        run: npm run test:e2e'])).toEqual([expect.stringContaining(`${only}uses`)]);

    // 真的文件：e2e 那一段的步骤整个往左挪，“-”同 steps 齐头，别的一个字不动——照样三份、从矩阵取、没有毛病
    const real = new TextDecoder().decode(readFileSync('.github/workflows/deploy.yml')).split(/\r?\n/);
    const from = real.findIndex((line) => /^\s+e2e\s*:/.test(line));
    const stepsAt = real.findIndex((line, i) => i > from && /^\s+steps\s*:/.test(line));
    const indent = (line: string): number => line.length - line.trimStart().length;
    const shift = indent(real[stepsAt + 1]) - indent(real[stepsAt]);
    let moved = 0;
    for (let i = stepsAt + 1; i < real.length && (real[i].trim() === '' || indent(real[i]) > indent(real[stepsAt])); i += 1) {
      if (real[i].trim() === '') continue;
      real[i] = real[i].slice(shift);
      moved += 1;
    }
    expect(shift).toBeGreaterThan(0);
    expect(moved).toBeGreaterThan(10);
    expect(real[stepsAt + 1].startsWith(`${' '.repeat(indent(real[stepsAt]))}- `)).toBe(true);
    expect(partsInPipeline(real.join('\n'))).toEqual({ parts: [...E2E_PARTS], fromMatrix: true, problems: [] });
  });

  it('又收紧的四处：跑测试的命令接着往下写的一行算带了参数；一行里有“`”的，提到 E2E_PART 整行都算；e2e 那一段里提到 E2E_BASE_URL 的一行算毛病；needs 折到下一行的 [check, e2e] 照样认', () => {
    const job = (steps: string[], env: string[] = [], build: string[] = ['    needs: [check, e2e]']): string =>
      ['jobs:', '  e2e:', '    name: x', '    strategy:', '      matrix:', '        part: [1, 2, 3]', '    env:', '      E2E_PART: ${{ matrix.part }}', ...env, '    steps:', ...steps, '  build:', ...build, '    steps:', '      - run: npm run build'].join('\n');
    const said = (steps: string[], env: string[] = [], build?: string[]): string[] => partsInPipeline(job(steps, env, build)).problems;
    const test = ['      - name: t', '        run: npm run test:e2e'];
    const keep = ['      - name: keep', '        if: failure()', '        uses: x'];
    /** 步骤往左挪两格：“-”同 steps 齐头。 */
    const left = (steps: string[]): string[] => steps.map((line) => line.slice(2));

    // 一、命令那一行的下一行缩得比这一步的键深：是命令接着往下写的，算在说命令的那一句下面
    const command = 'e2e 那一段里跑测试的命令要正好是一回“run: npm run test:e2e”，不带别的参数';
    expect(said([...test, '          || true', ...keep])).toEqual([expect.stringContaining(`${command}（现在是：run: npm run test:e2e ｜ || true）`)]);
    expect(said([...test, '          -- --grep zzzz --pass-with-no-tests', ...keep])).toEqual([expect.stringContaining(`${command}（现在是：run: npm run test:e2e ｜ -- --grep zzzz --pass-with-no-tests）`)]);
    expect(said(['      - run: npm run test:e2e', '          -- --reporter=line   # 换一种报告', '        name: t'])).toEqual([expect.stringContaining(`${command}（现在是：- run: npm run test:e2e ｜ -- --reporter=line）`)]);
    // “-”自己占一行、“-”同 steps 齐头的写法上也一样
    expect(said(['      -', '        name: t', '        run: npm run test:e2e', '          || true'])).toEqual([expect.stringContaining(command)]);
    expect(partsInPipeline(job(left([...test, '          || true', ...keep]))).problems).toEqual([expect.stringContaining(command)]);
    // 命令后面同这一步的键齐头的一行是这一步的另一个键，不是接着写的
    expect(said([...test, '        env:', '          CI: true', ...keep])).toEqual([]);

    // 二、一行里有“`”：行尾的“#”看不准是不是注释，这一行提到 E2E_PART 就算一回
    expect(said(['      - uses: x', '        with:', '          script: |', '            /* # */ core.exportVariable(`E2E_PART`, `1`)', ...test]).map((line) => line.slice(0, 24))).toEqual(['e2e 那一段里 E2E_PART 写了 2 回']);

    // 三、这一段里提到 E2E_BASE_URL 的一行：写在这一段的 env、跑测试那一步的 env、别的一步的命令里都算，各有一句
    const other = 'e2e 那一段里有一行提到 E2E_BASE_URL';
    expect(said([...test], ['      E2E_BASE_URL: https://example.invalid/'])).toEqual([expect.stringContaining(`${other}（E2E_BASE_URL: https://example.invalid/）`)]);
    expect(said([...test, '        env:', '          E2E_BASE_URL: https://example.invalid/'])).toEqual([expect.stringContaining(other)]);
    expect(said(['      - run: echo E2E_BASE_URL=https://example.invalid/ >> $GITHUB_ENV', ...test])).toEqual([expect.stringContaining(other)]);
    expect(said([...test], ['      E2E_BASE_URL: https://example.invalid/'])[0]).toContain('打开的是变量里写的那个地址');

    // 四、needs 折到下一行的一个 […]：照样读成那张单子；里面没有 e2e 的照样算毛病
    const needs = 'build 那一段的 needs 里没有 e2e';
    expect(said([...test], [], ['    needs:', '      [check, e2e]'])).toEqual([]);
    expect(said([...test], [], ['    needs:', '      [check, "e2e"]   # 两段都等'])).toEqual([]);
    expect(said([...test], [], ['    needs:', '      [check, pre-e2e]'])).toEqual([expect.stringContaining(`${needs}（现在是：needs: [check, pre-e2e]）`)]);
    expect(said([...test], [], ['    needs:', '      [check]   # e2e'])).toEqual([expect.stringContaining(needs)]);
  });
});
