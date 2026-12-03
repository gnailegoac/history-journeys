// 发布流程里，浏览器端到端测试分成三份并排着跑；哪一份跑哪几个文件，只写在这里。
//
// 分法：第 1 份、第 2 份各有一张单子（tests/e2e/ 里的文件名）；第 3 份是两张单子里都没有的每一个文件。
// 所以新添一个测试文件不用登记，它自己落在第 3 份里，发布流程照样跑它。要挪一个文件，把名字写进（或者拿出）一张单子。
// 单子是照发布流程上量到的工夫排的（每一份十分钟上下）：真的沙盘的测试再添，哪一份长了，就挪。
//
// 读它的有三处：playwright.config.ts 照环境变量 E2E_PART 取这一回跑哪一份（没有这个变量就是全部，自己的机器上照旧）；
// 发布流程的文件（.github/workflows/deploy.yml）里 e2e 那一段的矩阵一份开一段；tests/unit/e2e-parts.test.ts 查三份合起来
// 正好是 tests/e2e/ 里的每一个文件各一回、矩阵写的就是这里的三份。
// 只有常数和几个只算数的函数，不读磁盘，也不读环境变量。

/** 三份的名字（环境变量 E2E_PART 里写的、发布流程的矩阵里写的，都是它）。 */
export const E2E_PARTS = ['1', '2', '3'] as const;
export type E2ePart = (typeof E2E_PARTS)[number];

/** 两张单子：第 1 份、第 2 份各跑哪几个文件。第 3 份没有单子。 */
export interface E2ePartLists {
  readonly first: readonly string[];
  readonly second: readonly string[];
}

export const E2E_PART_LISTS: E2ePartLists = {
  // 歌德的时间轴和小像：里面真的沙盘的四条最慢，自己占一份
  first: ['goethe-bar.spec.ts'],
  second: ['dive.spec.ts', 'font-scopes.spec.ts', 'fonts.spec.ts', 'goethe-route.spec.ts', 'large-upright.spec.ts'],
};

/** 这个名字是不是三份里的一份。 */
export function isE2ePart(part: string): part is E2ePart {
  return (E2E_PARTS as readonly string[]).includes(part);
}

function mustBePart(part: string): E2ePart {
  if (!isE2ePart(part)) {
    throw new Error(`E2E_PART 写的是“${part}”：浏览器端到端测试只分 ${E2E_PARTS.join('、')} 三份（见 tests/support/e2eParts.ts）；要跑全部，就不要设这个变量`);
  }
  return part;
}

/**
 * 一份里有哪几个文件。all 是 tests/e2e/ 里的每一个测试文件的名字；返回的照 all 的先后。
 * 第 1、第 2 份是单子里的（all 里有的）；第 3 份是两张单子里都没有的。不认得的名字抛错。
 */
export function specsOfPart(part: string, all: readonly string[], lists: E2ePartLists = E2E_PART_LISTS): string[] {
  const which = mustBePart(part);
  if (which === '1') return all.filter((name) => lists.first.includes(name));
  if (which === '2') return all.filter((name) => lists.second.includes(name));
  return all.filter((name) => !lists.first.includes(name) && !lists.second.includes(name));
}

/** 一个文件名写成测试工具认的样子：不管它在哪个文件夹里，名字整个对上才算。 */
const glob = (name: string): string => `**/${name}`;

/**
 * 交给测试工具的那两项。part 是环境变量 E2E_PART 的值：
 * 没有（undefined）是全部，两项都不给，同没有分份的时候一样；'1'、'2' 只跑单子里的（testMatch）；
 * '3' 跑两张单子以外的（testIgnore）；别的（空的也算）抛错，话里说只有哪三份。
 */
export function e2ePartChoice(part: string | undefined, lists: E2ePartLists = E2E_PART_LISTS): { testMatch?: string[]; testIgnore?: string[] } {
  if (part === undefined) return {};
  const which = mustBePart(part);
  if (which === '1') return { testMatch: lists.first.map(glob) };
  if (which === '2') return { testMatch: lists.second.map(glob) };
  return { testIgnore: [...lists.first, ...lists.second].map(glob) };
}

/** 两张单子自己有没有毛病（照 tests/e2e/ 里现有的文件名查）：返回一句一句的话，没有毛病是空的。 */
export function listProblems(all: readonly string[], lists: E2ePartLists = E2E_PART_LISTS): string[] {
  const problems: string[] = [];
  const listed = [...lists.first, ...lists.second];
  for (const name of new Set(listed)) {
    if (listed.filter((one) => one === name).length > 1) problems.push(`${name} 在单子里写了不止一回：一个文件只归一份，留一处`);
    if (!all.includes(name)) problems.push(`单子里的 ${name} 在 tests/e2e/ 里没有：文件改了名字或者删了，把单子里的名字改过来或者拿掉（改了名字的文件自己落到第 3 份里去跑，这一份就少了它；单子里要是只有这一个名字，那一段会因为“没有找到测试”而不过）`);
  }
  for (const part of E2E_PARTS) {
    if (specsOfPart(part, all, lists).length === 0) problems.push(`第 ${part} 份一个文件也没有：发布流程里那一段会因为“没有找到测试”而不过；挪一个文件给它，或者把份数减掉（这里、发布流程的矩阵一起改）`);
  }
  return problems;
}

/**
 * 发布流程的文件里，e2e 那一段的矩阵写了哪几份、环境变量 E2E_PART 是不是从矩阵取的、跑测试的那一步有没有毛病。
 * 照文字读（不装读 YAML 的库）：整行的注释不算；值写成一行（[1, 2, 3]）还是一行一个（- 1）都认，带不带引号、空格多少都认。
 * 矩阵里只许有 part 这一项：exclude、include 或者另外一项会让开出来的段数同写的份数不一样，这里读不懂，所以抛错，不放过去。
 * 读不出来的时候抛错，话里说该是什么样子。problems 是这一段里另外三样的毛病，一句一句的话，没有毛病是空的：
 * E2E_PART 在这一段里只许写一回（步骤里再写一回，那一步用的是步骤里的）；跑测试的命令正好是一回“run: npm run test:e2e”，不带别的参数
 * （命令那一行的下一行要是缩得比这一步的键深，是命令接着往下写的，同带了参数一样算）；
 * 除了留记录那一步的“if: failure()”，这一段和它的步骤都不带条件（带了条件，一份可以一条测试也不跑还算过）。
 * 另外几样也算毛病：跑测试的那一步自己只许写 name、run 和 env，另外许写 id 和 timeout-minutes（“if: failure()”写在它上面不行）；
 * 这一段里不许有 continue-on-error；键带着引号的（"if"、"E2E_PART"）照样认；
 * 这一段里提到 E2E_PART 的每一行都算一回（只在行尾的注释里提到的不算；一行里有引号、反斜杠、“$”或者“`”的，整行都算）；
 * 这一段里哪一行提到 E2E_BASE_URL 都算毛病（设了它，测试打开的是另一个地址上的网站，不是这一回提交构建出来的）；
 * build 那一段的 needs 里要有正好叫 e2e 的一项（pre-e2e、e2e-old 不算；写成一行、一行一个、折到下一行的一个 […] 都认），
 * 它自己的条件里不许有 always()、failure()、cancelled()。
 * 步骤是一步一步读的：“-”缩得比 steps 深、同 steps 齐头，“-”自己占一行、键写在下面，都认。
 * 哪一步里也读不到跑测试的命令，算毛病（那一步上的毛病就查不到，所以不放过去）。
 * “if: failure()”只许写在不跑测试的一步上；写在这一段自己身上（键带不带引号）算毛病：前面的段都过了，这一段整段跳过。
 * 守不住的还有（照文字读不出来）：在跑测试以前删掉测试文件的一步；从那一步外面换掉跑命令的壳或者文件夹
 * （这一段、整个文件的 defaults，env 里给 npm 写的设置）；改 package.json 里 test:e2e 那一行，改 playwright.config.ts。
 * 照文字读，也守不住存心绕过它的写法（键藏在一段多行的文字里，键换一种写法，拿单独一个回车符当换行）：
 * 它防的是改流程文件的时候不小心，不是一把锁。
 */
export function partsInPipeline(text: string): { parts: string[]; fromMatrix: boolean; problems: string[] } {
  const lines = text.split(/\r?\n/).filter((line) => !/^\s*#/.test(line) && line.trim() !== '');
  const indentOf = (line: string): number => line.length - line.trimStart().length;
  const bare = (line: string): string => line.replace(/\s+#.*$/, '').trim();
  const value = (raw: string): string => bare(raw).replace(/^(['"])(.*)\1$/, '$2').trim();
  const start = lines.findIndex((line) => /^\s+e2e\s*:\s*(#.*)?$/.test(line));
  if (start < 0) throw new Error('发布流程的文件里没有找到 e2e 那一段（jobs 下面的“e2e:”）：浏览器端到端测试的那一段要叫这个名字');
  let end = lines.findIndex((line, i) => i > start && indentOf(line) <= indentOf(lines[start]));
  if (end < 0) end = lines.length;
  const job = lines.slice(start, end);
  const noMatrix = '发布流程的文件里 e2e 那一段没有写“strategy: matrix: part: [...]”：三份要在矩阵里一份一份写出来';
  const matrixAt = job.findIndex((line) => /^\s*matrix\s*:/.test(line));
  if (matrixAt < 0) throw new Error(noMatrix);
  // 矩阵那一块：matrix: 下面缩得比它深的每一行
  let blockEnd = job.findIndex((line, i) => i > matrixAt && indentOf(line) <= indentOf(job[matrixAt]));
  if (blockEnd < 0) blockEnd = job.length;
  const block = job.slice(matrixAt + 1, blockEnd);
  if (!block.some((line) => /^\s*part\s*:/.test(line))) throw new Error(noMatrix);
  const onlyPart = (line: string): Error => new Error(`发布流程的文件里 e2e 那一段的矩阵只许写 part 这一项，这里还有“${bare(line)}”：exclude、include 和别的项会让开出来的段数同写的份数不一样，这里读不懂；要少一份多一份，改 part 那一行（同 tests/support/e2eParts.ts 一起改）`);
  if (!/^\s*part\s*:/.test(block[0])) throw onlyPart(block[0]);
  const after = bare(block[0].replace(/^\s*part\s*:/, ''));
  let parts: string[];
  let rest = block.slice(1);
  if (after.startsWith('[')) {
    if (!after.endsWith(']')) throw new Error(`发布流程的文件里矩阵的 part 那一行读不懂（${after}）：写成 part: [1, 2, 3]`);
    parts = after.slice(1, -1).split(',').map(value).filter((one) => one !== '');
  } else if (after === '') {
    const items = rest.findIndex((line) => !/^\s*-\s+\S/.test(line));
    const taken = items < 0 ? rest : rest.slice(0, items);
    parts = taken.map((line) => value(line.replace(/^\s*-\s+/, '')));
    rest = rest.slice(taken.length);
  } else {
    throw new Error(`发布流程的文件里矩阵的 part 那一行读不懂（${after}）：写成 part: [1, 2, 3]`);
  }
  if (rest.length > 0) throw onlyPart(rest[0]);
  const fromMatrix = job.some((line) => /^\s*E2E_PART\s*:\s*(['"]?)\$\{\{\s*matrix\.part\s*\}\}\1\s*(#.*)?$/.test(line));
  const problems: string[] = [];
  // 这一段里提到 E2E_PART 的每一行都算（带引号的键、往 $GITHUB_ENV 里写的一行也算）；只在行尾的注释里提到的不算。
  // 行尾的注释只在看得准的时候才去掉：这一行里没有引号、反斜杠、“$”和“`”（有的话，“#”可以是命令里的字，整行都算）
  const withoutComment = (line: string): string => (/['"\\$`]/.test(line) ? line : bare(line));
  const written = job.filter((line) => /E2E_PART/.test(withoutComment(line))).length;
  if (written > 1) problems.push(`e2e 那一段里 E2E_PART 写了 ${written} 回：只在这一段自己的 env 下面写一回（步骤里再写一回，那一步用的是步骤里的，三段跑的就不是各自的那一份）`);
  // 这一段里哪一行提到 E2E_BASE_URL 都算（写在行尾的注释里的也算）：设了它，测试工具不起服务，测试打开的是那个地址
  for (const line of job.filter((one) => /E2E_BASE_URL/.test(one))) {
    problems.push(`e2e 那一段里有一行提到 E2E_BASE_URL（${line.trim()}）：设了这个变量，测试就不去打开这一回提交构建出来的网站，打开的是变量里写的那个地址——测试可以全过，查的却不是要发布的这一份；把这一行拿掉（这个变量只给自己机器上开发的时候用）`);
  }
  const runs = job.filter((line) => /test:e2e|playwright\s+test/.test(line)).map(bare);
  const command = (now: string): string => `e2e 那一段里跑测试的命令要正好是一回“run: npm run test:e2e”，不带别的参数（现在是：${now}）：带了参数或者换了命令，一份可以少跑、不跑还算过`;
  const commandRight = runs.length === 1 && /^(-\s+)?run\s*:\s*npm run test:e2e$/.test(runs[0]);
  if (!commandRight) problems.push(command(runs.join(' ｜ ') || '没有'));
  for (const line of job.filter((one) => /^\s*(-\s+)?(['"]?)if\2\s*:/.test(one)).map(bare)) {
    if (!/^(-\s+)?(['"]?)if\2\s*:\s*failure\(\)$/.test(line)) problems.push(`e2e 那一段里有“${line}”：除了留记录那一步的“if: failure()”，这一段和它的步骤都不带条件（带了条件，一份可以一条测试也不跑还算过）`);
  }
  // 一行的键（带不带引号、前面有没有“- ”都认）；不是“键: …”的一行是 null
  const keyOf = (line: string): string | null => /^\s*(?:-\s+)?(['"]?)([A-Za-z_][\w-]*)\1\s*:/.exec(line)?.[2] ?? null;
  // 这一段自己的键缩多深；一行是不是以“-”起头（一张单子里的一项）
  const ownIndent = job.length > 1 ? indentOf(job[1]) : 0;
  const dashed = (line: string): boolean => /^\s*-(\s|$)/.test(line);
  // 这一段自己的条件（键带不带引号都认）：“if: failure()”也不许——前面的段都过了，这一段就整段跳过，三份一条测试也不跑。
  // 别的条件上面那一句已经说了
  for (const line of job.filter((one) => indentOf(one) === ownIndent && !dashed(one) && keyOf(one) === 'if').map(bare)) {
    if (/^(['"]?)if\1\s*:\s*failure\(\)$/.test(line)) problems.push(`e2e 那一段自己带着“${line}”：这一句只许写在留记录的那一步上；写在这一段上，前面的段都过了它就整段跳过，三份一条测试也不跑，这一回流程还算过`);
  }
  // 跑测试的那一步自己：只许写 name、run 和 env，另外许写 id 和 timeout-minutes。“if: failure()”写在它上面，前面都过了的时候它一条也不跑；
  // continue-on-error、working-directory、shell、uses 各有各的法子让它不跑、跑别的、不过也算过
  // steps 下面的每一行：缩得比 steps 深的，和同 steps 齐头、以“-”起头的（这样写也是一张单子），到头一行不是这样的为止
  const stepsAt = job.findIndex((line) => indentOf(line) === ownIndent && !dashed(line) && keyOf(line) === 'steps');
  const stepLines: string[] = [];
  for (const line of stepsAt < 0 ? [] : job.slice(stepsAt + 1)) {
    if (indentOf(line) > ownIndent || (indentOf(line) === ownIndent && dashed(line))) stepLines.push(line);
    else break;
  }
  const stepIndent = stepLines.length > 0 ? indentOf(stepLines[0]) : 0;
  const steps: string[][] = [];
  for (const line of stepLines) {
    if (indentOf(line) === stepIndent && dashed(line)) steps.push([line]);
    else if (steps.length > 0) steps[steps.length - 1].push(line);
  }
  const testSteps = steps.filter((one) => one.some((line) => /test:e2e|playwright\s+test/.test(line)));
  // 哪一步里也读不到跑测试的命令：那一步上的毛病（条件、别的键）就查不到，所以算毛病，不放过去
  if (testSteps.length === 0) problems.push('e2e 那一段的 steps 下面没有读到跑测试的那一步（一步一步读，哪一步里也没有“npm run test:e2e”）：步骤的单子写成了这里读不懂的样子，或者命令没有写在步骤里；那一步上的毛病这里就查不到，所以算不过——把步骤写成“- name: …”一步一步的样子');
  for (const step of testSteps) {
    // 这一步的键在哪一列：“- name: …”是“-”后面头一个字的那一列；“-”自己占一行的，是下一行缩到的那一列
    const alone = bare(step[0]) === '-';
    const keyColumn = alone ? (step.length > 1 ? indentOf(step[1]) : 0) : step[0].length - step[0].replace(/^\s*-\s*/, '').length;
    const keys = step.filter((line, i) => (i === 0 ? !alone : indentOf(line) <= keyColumn)).map(keyOf);
    // 命令那一行的下一行缩得比这一步的键深：是命令接着往下写的一行（一个值可以折到下一行），
    // 接上去的参数、“|| true”同写在一行里一样，所以算在说命令的那一句下面（命令自己已经不对的，上面说过了）
    const runAt = step.findIndex((line, i) => (i === 0 ? !alone : indentOf(line) <= keyColumn) && keyOf(line) === 'run');
    const next = runAt < 0 ? undefined : step[runAt + 1];
    if (commandRight && next !== undefined && indentOf(next) > keyColumn) problems.push(command(`${bare(step[runAt])} ｜ ${bare(next)}`));
    const extra = keys.filter((one): one is string => one !== null && !['name', 'run', 'env', 'id', 'timeout-minutes'].includes(one));
    if (extra.length > 0) problems.push(`跑测试的那一步只许写 name、run 和 env，这里还有：${extra.join('、')}（id 和 timeout-minutes 也许写，别的不许；“if: failure()”只许写在留记录的那一步上；写在跑测试的这一步上，前面都过了它就一条也不跑，这一段还算过）`);
  }
  if (job.some((line) => keyOf(line) === 'continue-on-error')) problems.push('e2e 那一段里有 continue-on-error：测试不过，这一段、这一步也算过，后面的构建和发布照样跑；拿掉它');
  // 构建的那一段要等 e2e：needs 里没有 e2e，或者它自己的条件里有 always()、failure()、cancelled()，浏览器测试不过也发布得出去
  const jobIndent = indentOf(lines[start]);
  const buildAt = lines.findIndex((line) => indentOf(line) === jobIndent && /^\s+build\s*:\s*(#.*)?$/.test(line));
  if (buildAt < 0) {
    problems.push('发布流程的文件里没有找到 build 那一段（jobs 下面的“build:”）：构建并上传的那一段要叫这个名字，它的 needs 里要有 e2e');
  } else {
    let buildEnd = lines.findIndex((line, i) => i > buildAt && indentOf(line) <= jobIndent);
    if (buildEnd < 0) buildEnd = lines.length;
    const build = lines.slice(buildAt + 1, buildEnd);
    const own = build.length > 0 ? indentOf(build[0]) : 0;
    const needsAt = build.findIndex((line) => indentOf(line) === own && keyOf(line) === 'needs');
    let needsEnd = needsAt < 0 ? -1 : build.findIndex((line, i) => i > needsAt && indentOf(line) <= own && !(indentOf(line) === own && dashed(line)));
    if (needsAt >= 0 && needsEnd < 0) needsEnd = build.length;
    const needsLines = needsAt < 0 ? [] : build.slice(needsAt, needsEnd).map(bare);
    const needs = needsLines.join(' ');
    // needs 里的每一项：写成一行（[check, e2e]、单写一个 e2e）、一行一个（- e2e）、
    // 折到下一行的一个 […]（“needs:”自己一行，下面只有一行 [check, e2e]）都认；一项要正好是 e2e 才算（pre-e2e、e2e-old 不算）
    const wrapped = needsLines.length === 2 && /^(['"]?)needs\1\s*:$/.test(needsLines[0]) && needsLines[1].startsWith('[') && needsLines[1].endsWith(']');
    const inLine = wrapped ? needsLines[1] : needsLines.length > 0 ? needsLines[0].replace(/^\s*(['"]?)needs\1\s*:/, '').trim() : '';
    const entries = (inLine.startsWith('[') && inLine.endsWith(']') ? inLine.slice(1, -1).split(',') : inLine !== '' ? [inLine] : needsLines.slice(1).map((line) => line.replace(/^-\s*/, ''))).map(value);
    if (!entries.includes('e2e')) problems.push(`build 那一段的 needs 里没有 e2e（现在是：${needs || '没有 needs'}）：浏览器端到端测试没有跑完、没有过，构建和发布也会跑`);
    for (const line of build.filter((one) => indentOf(one) === own && keyOf(one) === 'if').map(bare)) {
      if (/always\(\)|failure\(\)|cancelled\(\)/.test(line)) problems.push(`build 那一段的条件是“${line}”：带着 always()、failure() 或者 cancelled()，前面的段不过它也跑`);
    }
  }
  return { parts, fromMatrix, problems };
}
