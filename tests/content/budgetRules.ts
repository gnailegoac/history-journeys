// 文件大小的上限：每个数只在这里写一次。校验规则（sceneRules.ts 的规则 16、17、18）、拍定格图的工具、
// 先画好地面的工具、做字体的工具和查字体文件的测试（tests/fonts/font-files.test.ts）、
// 查构建结果有多大的测试（tests/build/dist-size.test.ts）都从这里取，不各记一遍。
// 一个画面的三角形数、画几批这两个上限不是文件大小，写在 tests/stage/support/budgets.ts。
//
// 照这些数查大小的函数也在这里。全是算数：不读磁盘，不压缩，不依赖测试框架；
// 文件多大、压缩以后多大，由调用的人量好了给进来。
//
// 一条规矩处处一样：正好等于上限算合格，超过才算不合格。

// ---------------------------------------------------------------- 内容里的文件

/** 一张定格图最大多少字节：300 KB。人物页的那一张（规则 16）和每一小节的（规则 18）都是这个数。 */
export const STILL_MAX_BYTES = 300 * 1024;

/** 一座沙盘的文件（地形文件、先画好的颜色、田的标记）加起来最大多少字节：1.5 MB。 */
export const TABLE_FILES_MAX_BYTES = 1536 * 1024;
/** 一座沙盘的文件加起来过了上限的这么多成，提醒一句（还算合格）。 */
export const TABLE_FILES_WARN_SHARE = 0.8;

/** 图片（先画好的地面、定格图）和沙盘程序现做的贴图，宽和高最大多少像素。 */
export const PICTURE_EDGE_MAX = 2048;

/** 先画好的颜色压成 JPEG 以后，和原来比的清晰度（psnr，分贝）最低多少。 */
export const COLOUR_PSNR_MIN = 40;
/**
 * 全程沙盘的那一张另有一个数。它有三百多万个点，山上是两个点宽的细纹：要到 40 分贝，文件得有 1.5 MB 上下，一座沙盘的文件就放不下了。
 * 所以定在“浏览器照定下的质量压出来的清晰度，再低一分贝”：质量 0.90 时量到 37.05 分贝
 *（实测的数写在 tests/tools/bake-ground.test.ts 的 JPEG_QUALITY_ROUTE 上面）。
 */
export const COLOUR_PSNR_MIN_ROUTE = 36;

// ---------------------------------------------------------------- 随站的字体

// 字体文件是按范围分的（一页显示什么，就给它哪几个文件；tests/support/fontTool.ts 第五段）。字体的大小都按放进仓库的 .woff2 文件
// 自己的字节数算（它本身就是压缩过的），不另外压。做字体的工具、查字体的测试、查构建结果的测试都照 fontScopeReport 查。
// （文件还是全站共用的四个的时候，另有一条“首次打开合计 450 KB”：2026-11-28 起换成了下面每一种页面各算各的 360 KB，那一条没有了。）
/** 任何一个字体文件最大多少字节：300 KB。 */
export const FONT_FILE_MAX_BYTES = 300 * 1024;
/** 一个字体文件过了这么多字节，提醒一句（还算合格）：280 KB。到了这条线的要是点开才要的文件，就照折着的那几块再分开，不抬上限。 */
export const FONT_FILE_WARN_BYTES = 280 * 1024;
/** 一种页面首次打开要下载的字体（框架的两个，加上这一页自己那个范围不用点开就要的）合计最大多少字节：360 KB。每一种页面各算各的。 */
export const FONT_PAGE_FIRST_MAX_BYTES = 360 * 1024;
/** 一种页面首次打开的合计过了这么多字节，提醒一句：330 KB。到了这条线，把这位人物的黑体和楷体也按站分开。 */
export const FONT_PAGE_FIRST_WARN_BYTES = 330 * 1024;
/** 框架的两个文件（哪一页都要下载的）合计最大多少字节：170 KB。 */
export const FONT_FRAME_MAX_BYTES = 170 * 1024;
/** 框架的两个文件合计过了这么多字节，提醒一句：160 KB。到了这条线，把人物卡片上的字从框架里挪到首页自己的一个文件里。 */
export const FONT_FRAME_WARN_BYTES = 160 * 1024;
/** 一个范围点开才要的文件的样式表（逐个列着它里面的字），压缩以后最大多少字节，过了多少提醒一句。 */
export const FONT_SHEET_GZIP_MAX = 4096;
export const FONT_SHEET_GZIP_WARN = 3584;

// ---------------------------------------------------------------- 程序自己的下载量

/**
 * 沙盘程序（摆立体的沙盘时才下载的那几块）压缩以后最大多少字节；过了多少提醒一句。
 * 这个数说的是“摆一座沙盘，读者要下载多少程序”：沙盘程序，加上这座沙盘自己的时代样式（全程沙盘只算它取的那一半），全程沙盘再加上全程沙盘另外的那一块，
 * 站点沙盘再加上场景里写到的那几家零件。时代样式原来在沙盘程序里面，2026-11-26 起是单独的一块：数没有动，算进去的东西照旧是这些。
 */
export const ENGINE_GZIP_MAX = 230_000;
export const ENGINE_GZIP_WARN = 215_000;
/**
 * 页面的程序（一打开就下载的那几块）压缩以后最大多少字节；过了多少提醒一句。
 * 上限原来是 95,000。2026-11-23 加“从全程沙盘潜到一站自己的沙盘”时量到 95,340 字节，照事先定的规矩挪到
 * “量到的数加 1,500、往上取到整五百”，就是 97,000（缘故和量到的数在 docs/technical-plan.md 第七节）。
 * 2026-11-26 给题签添“是哪一种”时又挪了一次，还是那条规矩：页面的程序里只留了接另一种题签的那几行（它自己是用到时才下载的一小块），
 * 量到 97,088 字节（上一次发布是 96,858，多了 230），加 1,500、往上取到整五百，就是 99,000。提醒的线没有动。
 */
export const PAGE_GZIP_MAX = 99_000;
export const PAGE_GZIP_WARN = 90_000;
/** 样式表压缩以后最大多少字节；过了多少提醒一句。 */
export const STYLE_GZIP_MAX = 15_000;
// 提醒的线原来是 10,000。随站的字体里，点开才下载的那个文件有哪些字要逐个列在样式表里（每个字压缩以后约三个字节），
// 字越写越多，这一截跟着长：线挪到 13,000，免得每次都提醒。上限没有动。
export const STYLE_GZIP_WARN = 13_000;
/**
 * 内容的清单那一块（LISTS_ENTRY）压缩以后最大多少字节；过了多少提醒一句。这一块每位读者一打开都要下载，里面一个内容文件一项，
 * 人物越多、站越多越长：2026-11-27 定这个数的时候量到 2,334 字节（两位人物，91 个网址，里面只有网址——content/ 里的文件不许塞进程序里，
 * 见 vite.config.ts）。到了提醒的线，就该想怎么把清单按人物分开，不抬上限。
 */
export const LISTS_GZIP_MAX = 4_000;
export const LISTS_GZIP_WARN = 3_500;
/**
 * 时间轴的那一块（BAR_ENTRY）压缩以后最大多少字节；过了多少提醒一句。它里面只有程序：哪一位人物的行迹都不在里面（2026-11-30 起，
 * 每位人物时间轴用的那一份行迹是他自己的一小块，见下面的 MADE_GZIP_MAX），多一位人物它不长。
 * 2026-11-27 定的数是 17,000（过了 16,000 提醒），那时它带着一位人物的行迹，量到 15,027 字节。2026-11-30 把行迹搬出去以后往下重定：
 * 那一天量到的程序是 BAR_PROGRAM_MEASURED 字节（行迹刚搬出去的时候是 7,371；学会一站分几截、照行迹自己的数排、另一种画法、
 * 公历的第一行、“图例”里行迹自己的句子、播放时换不换镜头以后是这个数），上限是它加一成、往上取到整五百；提醒的线在上限下面五百。
 * 到了提醒的线先想程序里什么可以不要，不抬上限。
 */
export const BAR_PROGRAM_MEASURED = 8_607;
export const BAR_GZIP_MAX = 9_500;
export const BAR_GZIP_WARN = 9_000;
/**
 * 一位人物时间轴用的那一份行迹（itinerary.bar.json）那一小块压缩以后最大多少字节；过了多少提醒一句。一位人物一块，各查各的。
 * 量的是段数最多的一份——歌德的，二百七十六段——构建出来的那一小块，MADE_MEASURED 字节：2026-11-30 定上限的时候它还没有进仓库，
 * 在仓库外面照同样的办法构建出来量到 27,298；2026-12-01 它进了仓库，照进来的那一份量是 27,588（定稿的时候改了几处字，
 * 工具又添了 wide、playIn 两样）；2026-12-02 工具给他会站到按钮后面的九段也写了 wide，量到 27,604。
 * 上限是量到的数加一成、取到整一千（三个数算出来都是三万）；提醒的线在上限下面一千。
 * 苏轼的那一份（六十一段）是 7,311 字节。到了提醒的线先看那一份里什么是时间轴用不着的（说不准的话最占地方），不抬上限。
 */
export const MADE_MEASURED = 27_604;
export const MADE_GZIP_MAX = 30_000;
export const MADE_GZIP_WARN = 29_000;
/**
 * MADE_MEASURED 是一个记下来的数，不是每回量出来的：构建出来的最大的那一小块同它差多少字节以内还算“就是这个数”（它的百分之一；
 * 压缩在不同的机器上会差几个字节）。差出去了，check:size 不过——那个数照现在量到的改，上面那一段话跟着改；上限不跟着动。
 */
export const MADE_MEASURED_SLACK = Math.round(MADE_MEASURED / 100);
/** largest 是构建出来的各位人物的那一小块里最大的一块压缩以后的字节数：同 MADE_MEASURED 差在 MADE_MEASURED_SLACK 以内不说话，差出去了说一句。 */
export function madeMeasuredProblem(largest: number, measured: number = MADE_MEASURED, slack: number = MADE_MEASURED_SLACK): string | undefined {
  if (Math.abs(largest - measured) <= slack) return undefined;
  return `时间轴用的那一份行迹里最大的一小块现在量到 ${withCommas(largest)} 字节，tests/content/budgetRules.ts 的 MADE_MEASURED 记的是 ${withCommas(measured)}（差了 ${withCommas(Math.abs(largest - measured))}，许差 ${withCommas(slack)}）：把 MADE_MEASURED 改成现在量到的数，它上面的那一段话跟着改；上限不跟着动`;
}
/**
 * 定格图的沙盘那一块（STILL_ENTRY）压缩以后最大多少字节；过了多少提醒一句。有沙盘栏的页面一打开就去要它（和内容的清单同时要）。
 * 2026-11-28 把它从页面的程序里搬出来、定这个数的时候量到 4,073 字节；上限照页面的程序那一条的规矩定：
 * 量到的数加 1,500、往上取到整五百，就是 6,000；提醒的线在它下面五百，同内容的清单那一块。到了提醒的线先想它里面什么可以不要，不抬上限。
 */
export const STILL_GZIP_MAX = 6_000;
export const STILL_GZIP_WARN = 5_500;
/**
 * 平着的纸条（另一种题签）的那一块（SLIPS_ENTRY）压缩以后最大多少字节；过了多少提醒一句。写了这一种题签的沙盘才下载
 *（现在是歌德的全程沙盘：读他的人物页、他每一站的页面的人都要下载它）。它不在哪一座沙盘“要下载的程序”的那一笔合计里，
 * 2026-12-01 以前也没有自己的上限，只把大小印出来。2026-12-01 小像上了他的沙盘、定这个数的时候量到 5,682 字节
 *（题签让开小像时“整个重摆是找出来的”那一段就在这一块里）；上限 6,500，提醒的线在它下面五百，同定格图的沙盘那一块。
 * 到了提醒的线先想它里面什么可以不要，不抬上限。
 */
export const SLIPS_MEASURED = 5_682;
export const SLIPS_GZIP_MAX = 6_500;
export const SLIPS_GZIP_WARN = 6_000;
/** 整个 dist/ 最大多少字节：900 MB（发布的地方最多放 1 GB）；过了 500 MB 提醒一句。 */
export const DIST_MAX_BYTES = 900 * 1024 * 1024;
export const DIST_WARN_BYTES = 500 * 1024 * 1024;

/** 构建清单里，页面的入口和沙盘程序各叫什么（清单的键是源文件的路径）。 */
export const PAGE_ENTRY = 'index.html';
export const ENGINE_ENTRY = 'src/stage/three/engine.ts';
/**
 * 全程沙盘才用的那一块程序在清单里叫什么。摆全程沙盘时才用动态 import 取它（src/stage/engines.ts），所以它不在沙盘程序静态引入的东西里；
 * 不另算的话，全程沙盘的程序就挪到了哪一条上限都看不见的地方。
 */
export const ROUTE_ENTRY = 'src/stage/three/routeLevel.ts';
/** 按家分块的零件（src/stage/families.ts 的登记表）里叫 name 的那一家，它的程序在构建清单里的名字。 */
export const familyEntry = (name: string): string => `src/stage/three/families/${name}.ts`;
/**
 * 时代样式（src/stage/styles.ts 的登记表）里叫 id 的那一种，它的程序在构建清单里的名字：它自己的文件夹里和它同名的那个文件。
 * 一种样式是单独的一块，摆写着它的沙盘时才下载；不在沙盘程序里。
 */
export const styleEntry = (id: string): string => `src/stage/three/style/${id}/${id}.ts`;
/**
 * 一种样式里每一座沙盘都用的那一半在构建清单里的名字。全程沙盘只取这一半（单独的一块）；整套的那一块静态引着它，站点沙盘两块都下载。
 */
export const styleRouteEntry = (id: string): string => `src/stage/three/style/${id}/${id}-route.ts`;
/** 构建清单的一个键是不是一种样式的入口；是的话，第一组是样式的名字。 */
const STYLE_KEY = /^src\/stage\/three\/style\/([^/]+)\/\1\.ts$/;
/**
 * 构建清单的一个键是不是一种样式里全程沙盘取的那一半；是的话，第一组是样式的名字。
 * 只有全程沙盘用的样式（登记表里那一行没有 load）在清单里只有这一项，没有整套的入口：照这一项认它。
 */
const STYLE_HALF_KEY = /^src\/stage\/three\/style\/([^/]+)\/\1-route\.ts$/;
/**
 * 内容的清单那一块在构建清单里叫什么：每位人物的每个文件怎么读（各站的文件、图片、场景文件、两种清单、行迹的出处），
 * 连同沙盘用到的文件（地形文件、先画好的地面、定格图）的网址。页面的程序一开始跑就用动态 import 去要它，但它不能进页面那一块：
 * 页面那一块里只留首页的卡片和每位人物的 figure.json（一位人物一项）。
 * 2026-11-25 以前这一块里只有网址，叫 src/domain/sceneFileUrls.ts；多大由 check:size 印出来，2026-11-27 起有它自己的上限（LISTS_GZIP_MAX）。
 */
export const LISTS_ENTRY = 'src/domain/contentLists.ts';
/**
 * 时间轴的那一段程序（src/timebar/）在清单里叫什么。栏里摆上有行迹的人物的全程沙盘才用动态 import 取它（src/ui/StagePane.tsx），不能进页面那一块。
 * 它多大由 check:size 印出来，2026-11-27 起有它自己的上限（BAR_GZIP_MAX）。
 */
export const BAR_ENTRY = 'src/timebar/TimeBar.tsx';
/**
 * 另一种题签（平着的纸条）的那一小块程序在清单里叫什么。样式的登记表里写了 labels: 'slip' 的沙盘才用动态 import 取它（src/stage/engines.ts），
 * 不能进页面那一块，也不在沙盘程序、全程沙盘那一块里。它多大由 check:size 印出来，没有单独的上限。
 */
export const SLIPS_ENTRY = 'src/stage/overlay/slips.ts';
/**
 * 定格图的沙盘那一小块程序在清单里叫什么。2026-11-28 以前它在页面的程序里；现在页面用动态 import 取它（src/stage/engines.ts，写的是文件夹 ./still：
 * 构建出来的文件叫 still-….js），不能回到页面那一块，也不在沙盘程序、全程沙盘那一块里。它有自己的上限（STILL_GZIP_MAX）。
 */
export const STILL_ENTRY = 'src/stage/still/index.ts';
/**
 * 从全程沙盘潜到一站自己的沙盘的那一小块程序（规矩和先后）在清单里叫什么。2026-11-28 以前它在页面的程序里；现在摆全程沙盘的栏和沙盘程序一起取它
 *（src/ui/StagePane.tsx 的动态 import）。它多大由 check:size 印出来，没有单独的上限。
 */
export const DIVE_ENTRY = 'src/ui/dive.ts';
/**
 * 地址里带 ?debug=1 时沙盘栏里那一行读数怎么写的那一小块在清单里叫什么。2026-11-28 以前它在页面的程序里；现在带着 ?debug=1 才取
 *（src/ui/StagePane.tsx 的动态 import）。它多大由 check:size 印出来，没有单独的上限。
 */
export const DEBUG_LINE_ENTRY = 'src/ui/debugLine.ts';

// ---------------------------------------------------------------- 一个数查下来怎么样

/** ok 合格；warn 合格，但是快到上限了；fail 超了。 */
export type Verdict = 'ok' | 'warn' | 'fail';

/** 一个数对着上限查：超过 max 是 fail，没超但是过了 warnAbove 是 warn。正好等于 max 算合格。 */
export function verdict(value: number, max: number, warnAbove: number = max): Verdict {
  if (value > max) return 'fail';
  return value > warnAbove ? 'warn' : 'ok';
}

/** 字节数写成“多少 KB”（往上取整：301 KB 就是超了 300 KB）。 */
export function kilobytes(bytes: number): string {
  return `${Math.ceil(bytes / 1024)} KB`;
}

/** 字节数写成“多少 MB”，两位小数。 */
export function megabytes(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

/** 整数加上千位的逗号。 */
export function withCommas(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// ---------------------------------------------------------------- 定格图、图片的边长、一座沙盘的文件

/** 一张定格图是不是太大了（超过 300 KB）。 */
export function stillTooBig(bytes: number): boolean {
  return bytes > STILL_MAX_BYTES;
}

/** 一张图片的宽或高是不是超过了 2048 像素。 */
export function edgeTooLong(width: number, height: number): boolean {
  return width > PICTURE_EDGE_MAX || height > PICTURE_EDGE_MAX;
}

/** 颜色那张图压得是不是太狠了（清晰度不到最低的数；不写是站点沙盘的 40 分贝，全程沙盘写 COLOUR_PSNR_MIN_ROUTE）。 */
export function psnrTooLow(psnr: number, min: number = COLOUR_PSNR_MIN): boolean {
  return psnr < min;
}

/** 一座沙盘的三个文件加起来多大，超没超 1.5 MB（过了八成是 warn）。 */
export function tableFiles(bytes: { terrain: number; colour: number; fields: number }): { total: number; verdict: Verdict } {
  const total = bytes.terrain + bytes.colour + bytes.fields;
  return { total, verdict: verdict(total, TABLE_FILES_MAX_BYTES, TABLE_FILES_MAX_BYTES * TABLE_FILES_WARN_SHARE) };
}

// ---------------------------------------------------------------- 随站的字体

/** 字体文件对着上限查，要给的东西：每个文件多大、是不是框架的；每一种页面不用点开就要哪几个文件、点开以后还会取哪几个；点开才要的文件的样式表压缩以后多大。 */
export interface FontScopeSizes {
  files: { file: string; bytes: number; frame: boolean }[];
  pages: { name: string; rest: string[]; pressed: string[] }[];
  sheets: { file: string; gzip: number }[];
}

/**
 * 字体文件（按范围分的，tests/support/fontTool.ts 第五段）对着上限查一遍：
 *   每个文件      300 KB，过了 280 KB 提醒；怎么办只对点开才要的文件说（名字末尾是 -more 的：照折着的那几块再分开）；
 *   每一种页面    首次打开要下载的（这一页不用点开就要的那几个文件）合计 360 KB，过了 330 KB 提醒——每一种页面各算各的，
 *                 不是取最大的一种：哪一页超了说哪一页；
 *   框架的两个    合计 170 KB，过了 160 KB 提醒；
 *   样式表        点开才要的文件的样式表，压缩以后 4,096 字节，过了 3,584 提醒。
 * 另外印两个没有上限的数：全部文件合计，每一种页面把每一折都点开一共多少。
 * 一种页面要的文件要是不在 files 里（名字对不上），算一条不合格：不把它当成 0 字节。
 */
export function fontScopeReport(sizes: FontScopeSizes): SizeReport {
  const report: SizeReport = { lines: [], fails: [], warns: [] };
  const bytesOf = new Map(sizes.files.map((item) => [item.file, item.bytes]));
  const sum = (files: string[]): number => files.reduce((total, file) => total + (bytesOf.get(file) ?? 0), 0);
  const check = (what: string, value: number, max: number, warnAbove: number, advice: string, unit = '字节'): void => {
    const result = verdict(value, max, warnAbove);
    if (result === 'fail') report.fails.push(`${what}有 ${withCommas(value)} ${unit}，超过了上限 ${withCommas(max)}`);
    if (result === 'warn') report.warns.push(`${what}有 ${withCommas(value)} ${unit}，快到上限 ${withCommas(max)} 了（过了 ${withCommas(warnAbove)} 就提醒）${advice}`);
  };
  for (const { file, bytes } of sizes.files) {
    report.lines.push(`${file}：${withCommas(bytes)} 字节，上限 ${withCommas(FONT_FILE_MAX_BYTES)}（用了 ${Math.round((bytes / FONT_FILE_MAX_BYTES) * 100)}%）`);
    // 怎么办只对点开才要的文件说：别的文件大了，只提醒
    check(`字体文件 ${file} `, bytes, FONT_FILE_MAX_BYTES, FONT_FILE_WARN_BYTES, /-more\.woff2$/.test(file) ? '：点开才要的文件照折着的那几块再分开' : '');
  }
  const frame = sizes.files.filter((item) => item.frame);
  const frameBytes = frame.reduce((total, item) => total + item.bytes, 0);
  report.lines.push(`框架的字体（${frame.map((item) => item.file).join('、')}，哪一页都要下载）：${withCommas(frameBytes)} 字节，上限 ${withCommas(FONT_FRAME_MAX_BYTES)}（用了 ${Math.round((frameBytes / FONT_FRAME_MAX_BYTES) * 100)}%）`);
  check('框架的字体合计', frameBytes, FONT_FRAME_MAX_BYTES, FONT_FRAME_WARN_BYTES, '：把人物卡片上的字从框架里挪到首页自己的一个文件里');
  for (const page of sizes.pages) {
    // 这一页要的文件，量过大小的文件里没有（名字拼得不一样）：它的字节算不进去，不能当成 0 字节放过去
    for (const file of [...page.rest, ...page.pressed]) {
      if (!bytesOf.has(file)) report.fails.push(`${page.name}要的字体文件 ${file} 不在量过大小的文件里（名字对不上）：它的字节没有算进这一页的合计`);
    }
    const first = sum(page.rest);
    report.lines.push(`${page.name}首次打开要下载的字体（${page.rest.length} 个文件）：${withCommas(first)} 字节，上限 ${withCommas(FONT_PAGE_FIRST_MAX_BYTES)}（用了 ${Math.round((first / FONT_PAGE_FIRST_MAX_BYTES) * 100)}%）；每一折都点开一共 ${withCommas(first + sum(page.pressed))} 字节（没有上限）`);
    check(`${page.name}首次打开要下载的字体合计`, first, FONT_PAGE_FIRST_MAX_BYTES, FONT_PAGE_FIRST_WARN_BYTES, '：把这位人物的黑体和楷体也按站分开');
  }
  for (const { file, gzip } of sizes.sheets) {
    report.lines.push(`${file}（压缩以后）：${withCommas(gzip)} 字节，上限 ${withCommas(FONT_SHEET_GZIP_MAX)}`);
    check(`点开才要的字的样式表 ${file} 压缩以后`, gzip, FONT_SHEET_GZIP_MAX, FONT_SHEET_GZIP_WARN, '');
  }
  report.lines.push(`全部字体文件合计：${withCommas(sizes.files.reduce((total, item) => total + item.bytes, 0))} 字节（没有上限）`);
  return report;
}

// ---------------------------------------------------------------- 构建出来的程序

/** 构建清单（dist/.vite/manifest.json）里的一项：一个源文件构建成了哪个文件，它又引入了谁。 */
export interface BuildChunk {
  /** 构建出来的文件，相对 dist/。 */
  file: string;
  isEntry?: boolean;
  isDynamicEntry?: boolean;
  /** 一起下载的（静态引入的）别的项：清单里的键。 */
  imports?: string[];
  /** 用到时才下载的（动态引入的）别的项。 */
  dynamicImports?: string[];
  /** 跟着这一项一起下载的样式表，相对 dist/。 */
  css?: string[];
  /** 这一项的程序里写着网址的图片和别的文件，相对 dist/。 */
  assets?: string[];
}

export type BuildManifest = Record<string, BuildChunk>;

/** 从清单里的一项出发，它自己连同一层一层静态引入的各项（清单里的键，按碰到的先后）。清单里没有的键不算。 */
export function staticClosure(manifest: BuildManifest, from: string): string[] {
  const seen: string[] = [];
  const visit = (key: string): void => {
    if (seen.includes(key) || !Object.hasOwn(manifest, key)) return;
    seen.push(key);
    for (const next of manifest[key].imports ?? []) visit(next);
  };
  visit(from);
  return seen;
}

/** 几个文件合起来：是哪几个，压缩以后一共多少字节。 */
export interface FileGroup {
  files: string[];
  gzip: number;
}

/** 一种时代样式另外要下载的程序。 */
export interface StyleSize extends FileGroup {
  /** 样式的名字。 */
  id: string;
  /** 它在清单里是不是标着“用到时才下载”。 */
  isDynamic: boolean;
  /** 它是不是成了页面、沙盘程序或者全程沙盘那一块一来就带着的东西（它们静态引入了它）：不写着它的沙盘也白下载了它。 */
  inOthers: boolean;
  /**
   * 全程沙盘只取的那一半（styleRouteEntry）：它那一块和它静态引入的各块，页面和沙盘程序已经带着的不重复算。
   * 这种样式没有分两半时是 null：全程沙盘下载的就是整套。files、gzip 是整套的（站点沙盘下载的），连这一半在内。
   */
  route: FileGroup | null;
  /** 那一半在清单里是不是标着“用到时才下载”（没有分两半时是 true）。 */
  routeIsDynamic: boolean;
  /**
   * 只有全程沙盘用的样式（清单里只有那一半，没有整套的入口）才写，写 true：files、gzip 就是那一半的（它没有整套），route 和它一样；
   * 站点沙盘下载不到它，“摆站点沙盘要下载的程序”那一行不算它。整套的样式没有这一项。
   */
  halfOnly?: true;
}

export interface ProgramSizes {
  /** 页面一打开就要下载的程序：入口和它静态引入的各块。清单里没有入口时是 null。 */
  page: FileGroup | null;
  /** 页面一打开就要下载的样式表。 */
  style: FileGroup;
  /**
   * 摆立体的沙盘时另外要下载的程序：沙盘程序那一块和它静态引入的各块，页面已经带着的不重复算。
   * 清单里没有沙盘程序这一项时是 null。
   */
  engine: FileGroup | null;
  /**
   * 全程沙盘另外要下载的程序：全程沙盘那一块和它静态引入的各块，页面和沙盘程序已经带着的不重复算。
   * 清单里没有这一项时是 null（还没有全程沙盘的程序，或者它被打进了别的块）。
   */
  route: FileGroup | null;
  /**
   * 时代样式：清单里有几种就是几项（照名字排），每一种是它那一块和它静态引入的各块，页面和沙盘程序已经带着的不重复算。
   * 清单里一种也没有时是空的（查真的构建时另有一项管登记表里的每一种在不在）。
   */
  styles: StyleSize[];
  /** 全程沙盘那一块在清单里是不是标着“用到时才下载”。 */
  routeIsDynamic: boolean;
  /** 全程沙盘那一块是不是成了沙盘程序一来就带着的东西（沙盘程序静态引入了它）：站点沙盘的页面就白下载了它。 */
  routeInEngine: boolean;
  /** 沙盘程序是不是成了页面一打开就下载的东西（页面静态引入了它）。 */
  engineInPage: boolean;
  /** 沙盘程序在清单里是不是标着“用到时才下载”。 */
  engineIsDynamic: boolean;
}

/**
 * 照构建清单量出页面、样式表、沙盘程序各多大。gzipOf 给出一个构建出来的文件（相对 dist/）压缩以后的字节数，
 * 由调用的人从磁盘读了、压了给进来。
 */
export function programSizes(manifest: BuildManifest, gzipOf: (file: string) => number): ProgramSizes {
  const group = (files: string[]): FileGroup => ({ files, gzip: files.reduce((sum, file) => sum + gzipOf(file), 0) });
  const unique = (files: string[]): string[] => files.filter((file, i) => files.indexOf(file) === i);

  const pageKeys = staticClosure(manifest, PAGE_ENTRY);
  const engineKeys = staticClosure(manifest, ENGINE_ENTRY);
  const pageFiles = unique(pageKeys.map((key) => manifest[key].file));
  const styleFiles = unique(pageKeys.flatMap((key) => manifest[key].css ?? []));
  const engineFiles = unique(engineKeys.filter((key) => !pageKeys.includes(key)).map((key) => manifest[key].file));
  const routeKeys = staticClosure(manifest, ROUTE_ENTRY);
  const routeFiles = unique(routeKeys.filter((key) => !pageKeys.includes(key) && !engineKeys.includes(key)).map((key) => manifest[key].file)).filter((file) => !pageFiles.includes(file) && !engineFiles.includes(file));

  // 一种样式在清单里：有整套的入口的照它认；只有那一半的（只有全程沙盘用的样式）照那一半认。照样式的名字排
  const idOf = (key: string): string => (STYLE_KEY.exec(key) ?? STYLE_HALF_KEY.exec(key))?.[1] ?? key;
  const styles = Object.keys(manifest)
    .filter((key) => STYLE_KEY.test(key) || (STYLE_HALF_KEY.test(key) && !manifest[styleEntry(idOf(key))]))
    .sort((a, b) => (idOf(a) < idOf(b) ? -1 : idOf(a) > idOf(b) ? 1 : 0))
    .map((key): StyleSize => {
      const keys = staticClosure(manifest, key);
      const files = unique(keys.filter((one) => !pageKeys.includes(one) && !engineKeys.includes(one)).map((one) => manifest[one].file)).filter((file) => !pageFiles.includes(file) && !engineFiles.includes(file));
      const id = idOf(key);
      const halfKey = styleRouteEntry(id);
      // 只有全程沙盘用的样式：它的一组就是那一半
      if (key === halfKey) {
        const isDynamic = manifest[key].isDynamicEntry === true;
        return { id, ...group(files), isDynamic, inOthers: engineKeys.includes(key) || pageKeys.includes(key) || routeKeys.includes(key), route: group(files), routeIsDynamic: isDynamic, halfOnly: true };
      }
      const halfFiles = unique(staticClosure(manifest, halfKey).filter((one) => !pageKeys.includes(one) && !engineKeys.includes(one)).map((one) => manifest[one].file)).filter((file) => !pageFiles.includes(file) && !engineFiles.includes(file));
      return {
        id,
        ...group(files),
        isDynamic: manifest[key].isDynamicEntry === true,
        inOthers: [key, halfKey].some((one) => engineKeys.includes(one) || pageKeys.includes(one) || routeKeys.includes(one)),
        route: manifest[halfKey] ? group(halfFiles) : null,
        routeIsDynamic: manifest[halfKey] ? manifest[halfKey].isDynamicEntry === true : true,
      };
    });

  return {
    page: pageKeys.length > 0 ? group(pageFiles) : null,
    style: group(styleFiles),
    engine: engineKeys.length > 0 ? group(engineFiles) : null,
    route: routeKeys.length > 0 ? group(routeFiles) : null,
    styles,
    routeIsDynamic: manifest[ROUTE_ENTRY]?.isDynamicEntry === true,
    routeInEngine: engineKeys.includes(ROUTE_ENTRY) || pageKeys.includes(ROUTE_ENTRY),
    engineInPage: pageKeys.includes(ENGINE_ENTRY),
    engineIsDynamic: manifest[ENGINE_ENTRY]?.isDynamicEntry === true,
  };
}

/** 查下来的结果：lines 是给人看的一张表（每次都印），fails 是不合格的，warns 是快到上限的。 */
export interface SizeReport {
  lines: string[];
  fails: string[];
  warns: string[];
}

/** 程序自己的下载量对着上限查一遍。distBytes 是整个 dist/ 有多少字节。 */
export function programReport(sizes: ProgramSizes, distBytes: number): SizeReport {
  const report: SizeReport = { lines: [], fails: [], warns: [] };
  const row = (what: string, value: number, max: number, warnAbove: number, unit: string, files?: string[]): void => {
    const share = Math.round((value / max) * 100);
    const line = `${what}：${withCommas(value)} ${unit}，上限 ${withCommas(max)}（用了 ${share}%）`;
    report.lines.push(files ? `${line}　${files.join('、')}` : line);
    const result = verdict(value, max, warnAbove);
    if (result === 'fail') report.fails.push(`${what}有 ${withCommas(value)} ${unit}，超过了上限 ${withCommas(max)}`);
    if (result === 'warn') report.warns.push(`${what}有 ${withCommas(value)} ${unit}，快到上限 ${withCommas(max)} 了（过了 ${withCommas(warnAbove)} 就提醒）`);
  };

  if (!sizes.page) report.fails.push(`构建清单里没有页面的入口（${PAGE_ENTRY}）`);
  else row('页面的程序（压缩以后）', sizes.page.gzip, PAGE_GZIP_MAX, PAGE_GZIP_WARN, '字节', sizes.page.files);

  row('样式表（压缩以后）', sizes.style.gzip, STYLE_GZIP_MAX, STYLE_GZIP_WARN, '字节', sizes.style.files);

  if (sizes.engineInPage) {
    report.fails.push(`沙盘程序（${ENGINE_ENTRY}）成了页面一打开就下载的东西：页面只能用动态 import 取它（src/stage/engines.ts 的 loadStageEngine）`);
  } else if (!sizes.engine) {
    report.fails.push(`构建清单里没有沙盘程序这一项（${ENGINE_ENTRY}）：它要么被打进了页面那一块，要么挪了地方（挪了就改 tests/content/budgetRules.ts 的 ENGINE_ENTRY）`);
  } else {
    if (!sizes.engineIsDynamic) report.fails.push(`沙盘程序（${ENGINE_ENTRY}）在构建清单里没有标成“用到时才下载”`);
    row('沙盘程序（压缩以后）', sizes.engine.gzip, ENGINE_GZIP_MAX, ENGINE_GZIP_WARN, '字节', sizes.engine.files);
    // 时代样式：一种一块，各印一行（它自己没有上限）。摆一座沙盘要下载沙盘程序加上它自己的那一种：这里不看内容，照最大的一种查
    // （content/ 里每一座沙盘照它自己的样式、自己的那几家零件再查一遍，在 tests/build/dist-size.test.ts）。清单里一种也没有时不添这几行
    // 只有全程沙盘用的样式（halfOnly）站点沙盘下载不到：这一行不算它
    const largestStyle = sizes.styles.reduce((most, one) => Math.max(most, one.halfOnly ? 0 : one.gzip), 0);
    // 全程沙盘只取样式的一半（分了两半的样式）：照各种样式的那一半里最大的查；没有分两半的样式，全程沙盘下载的是整套
    const largestRouteStyle = sizes.styles.reduce((most, one) => Math.max(most, one.route ? one.route.gzip : one.gzip), 0);
    for (const one of sizes.styles) {
      if (one.halfOnly) {
        // 只有全程沙盘用的样式：它只有那一半，一行，照那一半的名字说
        if (one.inOthers) report.fails.push(`时代样式“${one.id}”（只有全程沙盘用的那一半，${styleRouteEntry(one.id)}）成了页面、沙盘程序或者全程沙盘那一块一来就带着的东西：只能用动态 import 取它（src/stage/styles.ts 的登记表）`);
        else if (!one.isDynamic) report.fails.push(`时代样式“${one.id}”里全程沙盘取的那一半（${styleRouteEntry(one.id)}）在构建清单里没有标成“用到时才下载”`);
        report.lines.push(`时代样式“${one.id}”只有全程沙盘用的那一半（压缩以后）：${withCommas(one.gzip)} 字节（没有单独的上限，和沙盘程序、全程沙盘那一块加在一起查）　${one.files.join('、')}`);
        continue;
      }
      if (one.inOthers) report.fails.push(`时代样式“${one.id}”那一块程序（${styleEntry(one.id)}）成了页面、沙盘程序或者全程沙盘那一块一来就带着的东西：只能用动态 import 取它（src/stage/styles.ts 的登记表）`);
      else if (!one.isDynamic) report.fails.push(`时代样式“${one.id}”那一块程序（${styleEntry(one.id)}）在构建清单里没有标成“用到时才下载”`);
      report.lines.push(`时代样式“${one.id}”的程序（压缩以后）：${withCommas(one.gzip)} 字节（没有单独的上限，和沙盘程序加在一起查）　${one.files.join('、')}`);
      if (one.route) {
        if (!one.routeIsDynamic) report.fails.push(`时代样式“${one.id}”里全程沙盘取的那一半（${styleRouteEntry(one.id)}）在构建清单里没有标成“用到时才下载”`);
        report.lines.push(`时代样式“${one.id}”里全程沙盘取的那一半（压缩以后）：${withCommas(one.route.gzip)} 字节　${one.route.files.join('、')}`);
      }
    }
    if (sizes.styles.length > 0) row('摆站点沙盘要下载的程序：沙盘程序加上最大的一种时代样式（压缩以后）', sizes.engine.gzip + largestStyle, ENGINE_GZIP_MAX, ENGINE_GZIP_WARN, '字节');
    // 全程沙盘另外的程序：单印一行（它自己没有上限），再和沙盘程序加在一起查——上限说的是“摆一座沙盘，读者要下载多少程序”：
    // 站点沙盘是沙盘程序（加上它的样式），全程沙盘是沙盘程序加上这一块（再加上它的样式），两样都不能超过同一个数
    if (sizes.routeInEngine) {
      report.fails.push(`全程沙盘那一块程序（${ROUTE_ENTRY}）成了沙盘程序一来就带着的东西：只能用动态 import 取它（src/stage/engines.ts 的 loadStageEngine）`);
    } else if (sizes.route) {
      if (!sizes.routeIsDynamic) report.fails.push(`全程沙盘那一块程序（${ROUTE_ENTRY}）在构建清单里没有标成“用到时才下载”`);
      report.lines.push(`全程沙盘另外的程序（压缩以后）：${withCommas(sizes.route.gzip)} 字节（没有单独的上限，和沙盘程序加在一起查）　${sizes.route.files.join('、')}`);
      if (sizes.styles.length > 0) row('摆全程沙盘要下载的程序：沙盘程序加上全程沙盘另外的，再加上最大的一种时代样式（压缩以后）', sizes.engine.gzip + sizes.route.gzip + largestRouteStyle, ENGINE_GZIP_MAX, ENGINE_GZIP_WARN, '字节');
      else row('摆全程沙盘要下载的程序：沙盘程序加上全程沙盘另外的（压缩以后）', sizes.engine.gzip + sizes.route.gzip, ENGINE_GZIP_MAX, ENGINE_GZIP_WARN, '字节');
    }
  }

  row('整个 dist/', distBytes, DIST_MAX_BYTES, DIST_WARN_BYTES, '字节');
  return report;
}

/**
 * 自己有上限的几小块：内容的清单那一块，时间轴的那一块，定格图的沙盘那一块（2026-11-28 添的），一位人物时间轴用的那一份行迹（2026-11-30 添的），
 * 平着的纸条的那一块（2026-12-01 添的）。
 */
export const SMALL_CHUNKS = {
  lists: { what: '内容的清单那一块（压缩以后）', max: LISTS_GZIP_MAX, warnAbove: LISTS_GZIP_WARN },
  bar: { what: '时间轴的那一块（压缩以后）', max: BAR_GZIP_MAX, warnAbove: BAR_GZIP_WARN },
  made: { what: '这位人物时间轴用的那一份行迹（压缩以后）', max: MADE_GZIP_MAX, warnAbove: MADE_GZIP_WARN },
  still: { what: '定格图的沙盘那一块（压缩以后）', max: STILL_GZIP_MAX, warnAbove: STILL_GZIP_WARN },
  slips: { what: '平着的纸条（另一种题签）的那一块（压缩以后）', max: SLIPS_GZIP_MAX, warnAbove: SLIPS_GZIP_WARN },
} as const;

/**
 * 自己有上限的一小块对着上限查一遍（which 是上面几种里的哪一种，gzip 是它压缩以后的字节数，file 是构建出来的文件）：
 * 一行给人看的；超了一句不合格的，没超但是过了提醒的线一句提醒。和别的数一样，正好等于上限算合格。
 */
export function smallChunkReport(which: keyof typeof SMALL_CHUNKS, gzip: number, file: string): SizeReport {
  const { what, max, warnAbove } = SMALL_CHUNKS[which];
  const report: SizeReport = { lines: [`${what}：${withCommas(gzip)} 字节，上限 ${withCommas(max)}（用了 ${Math.round((gzip / max) * 100)}%）　${file}`], fails: [], warns: [] };
  const result = verdict(gzip, max, warnAbove);
  if (result === 'fail') report.fails.push(`${what}有 ${withCommas(gzip)} 字节，超过了上限 ${withCommas(max)}`);
  if (result === 'warn') report.warns.push(`${what}有 ${withCommas(gzip)} 字节，快到上限 ${withCommas(max)} 了（过了 ${withCommas(warnAbove)} 就提醒）`);
  return report;
}
