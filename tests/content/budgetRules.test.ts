// 大小的上限和照着它们查的函数（budgetRules.ts）自己的测试：每一条都用编出来的大小试一遍“超了查得出、正好等于上限算合格”。
// 真的文件有多大不在这里查：内容里的由 validate.test.ts（规则 16、17、18）查，构建出来的由 tests/build/dist-size.test.ts 查。

import { describe, expect, it } from 'vitest';
import {
  COLOUR_PSNR_MIN,
  COLOUR_PSNR_MIN_ROUTE,
  DIST_MAX_BYTES,
  DIST_WARN_BYTES,
  ENGINE_ENTRY,
  ROUTE_ENTRY,
  ENGINE_GZIP_MAX,
  ENGINE_GZIP_WARN,
  FONT_FILE_MAX_BYTES,
  FONT_FILE_WARN_BYTES,
  FONT_FRAME_MAX_BYTES,
  FONT_FRAME_WARN_BYTES,
  FONT_PAGE_FIRST_MAX_BYTES,
  FONT_PAGE_FIRST_WARN_BYTES,
  FONT_SHEET_GZIP_MAX,
  FONT_SHEET_GZIP_WARN,
  PAGE_ENTRY,
  PAGE_GZIP_MAX,
  PAGE_GZIP_WARN,
  PICTURE_EDGE_MAX,
  STILL_MAX_BYTES,
  STYLE_GZIP_MAX,
  STYLE_GZIP_WARN,
  TABLE_FILES_MAX_BYTES,
  edgeTooLong,
  fontScopeReport,
  kilobytes,
  megabytes,
  programReport,
  programSizes,
  psnrTooLow,
  BAR_GZIP_MAX,
  BAR_GZIP_WARN,
  BAR_PROGRAM_MEASURED,
  MADE_GZIP_MAX,
  MADE_GZIP_WARN,
  MADE_MEASURED,
  MADE_MEASURED_SLACK,
  madeMeasuredProblem,
  DEBUG_LINE_ENTRY,
  DIVE_ENTRY,
  STILL_ENTRY,
  STILL_GZIP_MAX,
  STILL_GZIP_WARN,
  SLIPS_ENTRY,
  SLIPS_GZIP_MAX,
  SLIPS_GZIP_WARN,
  SLIPS_MEASURED,
  LISTS_GZIP_MAX,
  LISTS_GZIP_WARN,
  SMALL_CHUNKS,
  smallChunkReport,
  staticClosure,
  stillTooBig,
  styleEntry,
  styleRouteEntry,
  tableFiles,
  verdict,
  withCommas,
} from './budgetRules';
import type { BuildManifest } from './budgetRules';

describe('上限是哪几个数', () => {
  it('内容里的文件：定格图 300 KB，一座沙盘的文件 1.5 MB，图片的边 2048 像素，颜色的清晰度 40', () => {
    expect(STILL_MAX_BYTES).toBe(307_200);
    expect(TABLE_FILES_MAX_BYTES).toBe(1_572_864);
    expect(PICTURE_EDGE_MAX).toBe(2048);
    expect(COLOUR_PSNR_MIN).toBe(40);
  });

  it('程序的下载量（压缩以后）：沙盘程序 230,000，页面 99,000，样式表 15,000；整个 dist/ 900 MB', () => {
    expect([ENGINE_GZIP_MAX, ENGINE_GZIP_WARN]).toEqual([230_000, 215_000]);
    expect([PAGE_GZIP_MAX, PAGE_GZIP_WARN]).toEqual([99_000, 90_000]);
    expect([STYLE_GZIP_MAX, STYLE_GZIP_WARN]).toEqual([15_000, 13_000]);
    expect([DIST_MAX_BYTES, DIST_WARN_BYTES]).toEqual([943_718_400, 524_288_000]);
  });

  it('随站的字体（字体文件自己的字节数）：每一种页面首次打开要下载的合计 360 KB、过了 330 KB 提醒（文件还是全站共用四个的时候是合计 450 KB，按范围分以后降下来了），框架的两个文件合计 170 KB、过了 160 KB 提醒，一个文件 300 KB、过了 280 KB 提醒，点开才要的字的样式表压缩以后 4,096、过了 3,584 提醒', () => {
    expect([FONT_PAGE_FIRST_MAX_BYTES, FONT_PAGE_FIRST_WARN_BYTES]).toEqual([368_640, 337_920]);
    // 降下来了：原来那一条是 460,800
    expect(FONT_PAGE_FIRST_MAX_BYTES).toBeLessThan(460_800);
    expect([FONT_FRAME_MAX_BYTES, FONT_FRAME_WARN_BYTES]).toEqual([174_080, 163_840]);
    expect([FONT_FILE_MAX_BYTES, FONT_FILE_WARN_BYTES]).toEqual([307_200, 286_720]);
    expect([FONT_SHEET_GZIP_MAX, FONT_SHEET_GZIP_WARN]).toEqual([4_096, 3_584]);
  });
});

describe('一个数对着上限查', () => {
  it('正好等于上限算合格，多一点就不行', () => {
    expect(verdict(100, 100)).toBe('ok');
    expect(verdict(100.001, 100)).toBe('fail');
    expect(verdict(0, 100)).toBe('ok');
  });

  it('没超，但是过了提醒的线：提醒', () => {
    expect(verdict(80, 100, 80)).toBe('ok');
    expect(verdict(81, 100, 80)).toBe('warn');
    expect(verdict(100, 100, 80)).toBe('warn');
    expect(verdict(101, 100, 80)).toBe('fail');
  });

  it('大小写给人看：KB 往上取整，MB 两位小数，整数带千位的逗号', () => {
    expect(kilobytes(STILL_MAX_BYTES)).toBe('300 KB');
    expect(kilobytes(STILL_MAX_BYTES + 1)).toBe('301 KB');
    expect(megabytes(TABLE_FILES_MAX_BYTES)).toBe('1.50 MB');
    expect(megabytes(2_000_000)).toBe('1.91 MB');
    expect(withCommas(197_198)).toBe('197,198');
    expect(withCommas(950)).toBe('950');
    expect(withCommas(1_234_567.4)).toBe('1,234,567');
  });
});

describe('定格图、图片的边、颜色的清晰度', () => {
  it('定格图超过 300 KB', () => {
    expect(stillTooBig(STILL_MAX_BYTES)).toBe(false);
    expect(stillTooBig(STILL_MAX_BYTES + 1)).toBe(true);
    expect(stillTooBig(1)).toBe(false);
  });

  it('图片的宽或高超过 2048 像素', () => {
    expect(edgeTooLong(2048, 2048)).toBe(false);
    expect(edgeTooLong(2049, 100)).toBe(true);
    expect(edgeTooLong(100, 2049)).toBe(true);
    expect(edgeTooLong(1800, 1350)).toBe(false);
    expect(edgeTooLong(1171, 971)).toBe(false);
  });

  it('颜色压完以后的清晰度不到 40', () => {
    expect(psnrTooLow(40)).toBe(false);
    expect(psnrTooLow(39.99)).toBe(true);
    expect(psnrTooLow(41.4)).toBe(false);
    // 全程沙盘的那一张另有一个数：浏览器照 0.90 压出来是 37.05 分贝，定在低一分贝
    expect(COLOUR_PSNR_MIN_ROUTE).toBe(36);
    expect(psnrTooLow(37.05, COLOUR_PSNR_MIN_ROUTE)).toBe(false);
    expect(psnrTooLow(36, COLOUR_PSNR_MIN_ROUTE)).toBe(false);
    expect(psnrTooLow(35.99, COLOUR_PSNR_MIN_ROUTE)).toBe(true);
    // 站点沙盘的数没有跟着松：37 分贝在站点沙盘上还是太狠
    expect(psnrTooLow(37.05)).toBe(true);
  });
});

describe('一座沙盘的文件合计', () => {
  it('徐州现在的三个文件：811,136 字节，一半多一点，合格', () => {
    expect(tableFiles({ terrain: 277_220, colour: 279_735, fields: 254_181 })).toEqual({ total: 811_136, verdict: 'ok' });
  });

  it('正好 1.5 MB 合格（已经过了八成，提醒）；多一个字节不行', () => {
    expect(tableFiles({ terrain: 1_000_000, colour: 500_000, fields: 72_864 })).toEqual({ total: TABLE_FILES_MAX_BYTES, verdict: 'warn' });
    expect(tableFiles({ terrain: 1_000_000, colour: 500_000, fields: 72_865 }).verdict).toBe('fail');
    expect(tableFiles({ terrain: TABLE_FILES_MAX_BYTES + 1, colour: 0, fields: 0 }).verdict).toBe('fail');
  });

  it('过了八成提醒一句，正好八成不提醒', () => {
    const eighty = TABLE_FILES_MAX_BYTES * 0.8;
    expect(tableFiles({ terrain: Math.floor(eighty), colour: 0, fields: 0 }).verdict).toBe('ok');
    expect(tableFiles({ terrain: Math.floor(eighty) + 1, colour: 0, fields: 0 }).verdict).toBe('warn');
    // 颜色压得轻一些（质量 0.99）以后的徐州：1,118,000 字节上下，七成，不提醒
    expect(tableFiles({ terrain: 277_220, colour: 586_307, fields: 254_181 }).verdict).toBe('ok');
  });
});

// ---------------------------------------------------------------- 构建出来的程序（编出来的清单）

/** 和现在的构建一个样子的清单：页面一块，沙盘程序一块，沙盘程序和替身共用的一小块，一个用到才下载的内容文件。 */
function manifestLikeToday(): BuildManifest {
  return {
    [PAGE_ENTRY]: { file: 'assets/index-a.js', isEntry: true, dynamicImports: ['content/figures/index.json', ENGINE_ENTRY, 'src/ui/dev/fakeStage.ts'], css: ['assets/index-a.css'] },
    [ENGINE_ENTRY]: { file: 'assets/engine-b.js', isDynamicEntry: true, imports: [PAGE_ENTRY, '_strips-c.js'] },
    '_strips-c.js': { file: 'assets/strips-c.js' },
    'src/ui/dev/fakeStage.ts': { file: 'assets/fakeStage-d.js', isDynamicEntry: true, imports: [PAGE_ENTRY, '_strips-c.js'], css: ['assets/fakeStage-d.css'] },
    'content/figures/index.json': { file: 'assets/figures-e.js', isDynamicEntry: true },
  };
}

/** 编出来的大小：每个文件压缩以后多少字节。没有列的文件算 0。 */
function sizesOf(table: Record<string, number>): (file: string) => number {
  return (file) => table[file] ?? 0;
}

const TODAY = { 'assets/index-a.js': 84_000, 'assets/index-a.css': 4_900, 'assets/engine-b.js': 197_200, 'assets/strips-c.js': 1_400, 'assets/fakeStage-d.js': 1_500, 'assets/fakeStage-d.css': 300 };
const DIST_TODAY = 2_000_000;

describe('照构建清单找出页面和沙盘程序各是哪几块', () => {
  it('一项连同它一层一层静态引入的；用到才下载的不算；互相引入也不会转圈', () => {
    const manifest = manifestLikeToday();
    expect(staticClosure(manifest, PAGE_ENTRY)).toEqual([PAGE_ENTRY]);
    expect(staticClosure(manifest, ENGINE_ENTRY)).toEqual([ENGINE_ENTRY, PAGE_ENTRY, '_strips-c.js']);
    expect(staticClosure(manifest, 'no-such-entry')).toEqual([]);
    const loop: BuildManifest = { a: { file: 'a.js', imports: ['b'] }, b: { file: 'b.js', imports: ['a', 'c', 'gone'] }, c: { file: 'c.js' } };
    expect(staticClosure(loop, 'a')).toEqual(['a', 'b', 'c']);
  });

  it('页面：入口那一块。沙盘程序：它自己和它另外带的小块，页面已经带着的不重复算。样式表：页面的那一份', () => {
    const sizes = programSizes(manifestLikeToday(), sizesOf(TODAY));
    expect(sizes.page).toEqual({ files: ['assets/index-a.js'], gzip: 84_000 });
    expect(sizes.engine).toEqual({ files: ['assets/engine-b.js', 'assets/strips-c.js'], gzip: 198_600 });
    expect(sizes.style).toEqual({ files: ['assets/index-a.css'], gzip: 4_900 });
    expect(sizes.engineInPage).toBe(false);
    expect(sizes.engineIsDynamic).toBe(true);
  });

  it('两边共用的一小块要是页面也静态引入了，就算在页面头上，沙盘程序不再算它', () => {
    const manifest = manifestLikeToday();
    manifest[PAGE_ENTRY].imports = ['_strips-c.js'];
    const sizes = programSizes(manifest, sizesOf(TODAY));
    expect(sizes.page).toEqual({ files: ['assets/index-a.js', 'assets/strips-c.js'], gzip: 85_400 });
    expect(sizes.engine).toEqual({ files: ['assets/engine-b.js'], gzip: 197_200 });
  });

  it('页面静态引入的块带着的样式表也算；用到才下载的块的样式表不算', () => {
    const manifest = manifestLikeToday();
    manifest[PAGE_ENTRY].imports = ['_still-f.js'];
    manifest['_still-f.js'] = { file: 'assets/still-f.js', css: ['assets/still-f.css', 'assets/index-a.css'] };
    const sizes = programSizes(manifest, sizesOf({ ...TODAY, 'assets/still-f.js': 5_000, 'assets/still-f.css': 600 }));
    expect(sizes.style).toEqual({ files: ['assets/index-a.css', 'assets/still-f.css'], gzip: 5_500 });
    expect(sizes.page?.gzip).toBe(89_000);
  });
});

describe('程序的下载量对着上限查', () => {
  const report = (manifest: BuildManifest, table: Record<string, number> = TODAY, distBytes = DIST_TODAY) => programReport(programSizes(manifest, sizesOf(table)), distBytes);

  it('现在这么大：都合格，不提醒；表里四行', () => {
    const today = report(manifestLikeToday());
    expect(today.fails).toEqual([]);
    expect(today.warns).toEqual([]);
    expect(today.lines).toEqual([
      '页面的程序（压缩以后）：84,000 字节，上限 99,000（用了 85%）　assets/index-a.js',
      '样式表（压缩以后）：4,900 字节，上限 15,000（用了 33%）　assets/index-a.css',
      '沙盘程序（压缩以后）：198,600 字节，上限 230,000（用了 86%）　assets/engine-b.js、assets/strips-c.js',
      '整个 dist/：2,000,000 字节，上限 943,718,400（用了 0%）',
    ]);
  });

  it('沙盘程序超过 230,000 字节（比如把 three 整个引进来了）；正好 230,000 合格', () => {
    const over = report(manifestLikeToday(), { ...TODAY, 'assets/engine-b.js': ENGINE_GZIP_MAX - 1_400 + 1 });
    expect(over.fails).toEqual(['沙盘程序（压缩以后）有 230,001 字节，超过了上限 230,000']);
    const exact = report(manifestLikeToday(), { ...TODAY, 'assets/engine-b.js': ENGINE_GZIP_MAX - 1_400 });
    expect(exact.fails).toEqual([]);
    expect(exact.warns).toEqual(['沙盘程序（压缩以后）有 230,000 字节，快到上限 230,000 了（过了 215,000 就提醒）']);
  });

  it('沙盘程序自己不大，它另外带的一块大了，合起来超了也查得出', () => {
    const over = report(manifestLikeToday(), { ...TODAY, 'assets/strips-c.js': 40_000 });
    expect(over.fails).toEqual(['沙盘程序（压缩以后）有 237,200 字节，超过了上限 230,000']);
  });

  it('页面的程序超过 99,000 字节；过了 90,000 提醒', () => {
    expect(report(manifestLikeToday(), { ...TODAY, 'assets/index-a.js': 99_001 }).fails).toEqual(['页面的程序（压缩以后）有 99,001 字节，超过了上限 99,000']);
    const near = report(manifestLikeToday(), { ...TODAY, 'assets/index-a.js': 90_001 });
    expect(near.fails).toEqual([]);
    expect(near.warns).toEqual(['页面的程序（压缩以后）有 90,001 字节，快到上限 99,000 了（过了 90,000 就提醒）']);
    expect(report(manifestLikeToday(), { ...TODAY, 'assets/index-a.js': 99_000 }).fails).toEqual([]);
  });

  it('样式表超过 15,000 字节；整个 dist/ 超过 900 MB', () => {
    expect(report(manifestLikeToday(), { ...TODAY, 'assets/index-a.css': 15_001 }).fails).toEqual(['样式表（压缩以后）有 15,001 字节，超过了上限 15,000']);
    expect(report(manifestLikeToday(), { ...TODAY, 'assets/index-a.css': 13_001 }).warns).toEqual(['样式表（压缩以后）有 13,001 字节，快到上限 15,000 了（过了 13,000 就提醒）']);
    expect(report(manifestLikeToday(), TODAY, DIST_MAX_BYTES + 1).fails).toEqual(['整个 dist/有 943,718,401 字节，超过了上限 943,718,400']);
    expect(report(manifestLikeToday(), TODAY, DIST_MAX_BYTES).fails).toEqual([]);
    expect(report(manifestLikeToday(), TODAY, DIST_WARN_BYTES + 1).warns).toHaveLength(1);
  });

  it('沙盘程序成了页面一打开就下载的东西', () => {
    const manifest = manifestLikeToday();
    manifest[PAGE_ENTRY].imports = [ENGINE_ENTRY];
    manifest[ENGINE_ENTRY].imports = ['_strips-c.js'];
    const found = report(manifest);
    expect(found.fails).toHaveLength(2);
    // 页面连同它带着的沙盘程序，也就超了页面的上限
    expect(found.fails[0]).toBe('页面的程序（压缩以后）有 282,600 字节，超过了上限 99,000');
    expect(found.fails[1]).toContain('成了页面一打开就下载的东西');
    // 就算小到没有超，也不行：定格图的沙盘是页面直接带着的，它不能把沙盘程序拖进来
    const small = report(manifest, { 'assets/index-a.js': 10, 'assets/engine-b.js': 10 });
    expect(small.fails).toHaveLength(1);
    expect(small.fails[0]).toContain('成了页面一打开就下载的东西');
  });

  it('隔着一块引进来的也算（页面 → 定格图的沙盘 → 沙盘程序）', () => {
    const manifest = manifestLikeToday();
    manifest[PAGE_ENTRY].imports = ['_still-f.js'];
    manifest['_still-f.js'] = { file: 'assets/still-f.js', imports: [ENGINE_ENTRY] };
    manifest[ENGINE_ENTRY].imports = ['_strips-c.js'];
    expect(programSizes(manifest, sizesOf(TODAY)).engineInPage).toBe(true);
  });

  it('清单里没有沙盘程序这一项（被打进了页面那一块，或者挪了地方）', () => {
    const manifest = manifestLikeToday();
    delete manifest[ENGINE_ENTRY];
    const found = report(manifest);
    expect(found.fails).toHaveLength(1);
    expect(found.fails[0]).toContain('构建清单里没有沙盘程序这一项（src/stage/three/engine.ts）');
  });

  it('沙盘程序没有标成“用到时才下载”；清单里没有页面的入口', () => {
    const notDynamic = manifestLikeToday();
    delete notDynamic[ENGINE_ENTRY].isDynamicEntry;
    expect(report(notDynamic).fails).toEqual(['沙盘程序（src/stage/three/engine.ts）在构建清单里没有标成“用到时才下载”']);
    const noPage = manifestLikeToday();
    delete noPage[PAGE_ENTRY];
    expect(report(noPage).fails).toEqual(['构建清单里没有页面的入口（index.html）']);
  });
});

describe('全程沙盘另外的那一块程序', () => {
  /** 和现在的构建一个样子，再添上全程沙盘那一块：沙盘程序用到时才取它；它静态引入沙盘程序（共用的东西在那边）和自己的一小块。 */
  function withRoute(): BuildManifest {
    const manifest = manifestLikeToday();
    manifest[ENGINE_ENTRY].dynamicImports = [ROUTE_ENTRY];
    manifest[ROUTE_ENTRY] = { file: 'assets/routeLevel-g.js', isDynamicEntry: true, imports: [ENGINE_ENTRY, '_lines-h.js'] };
    manifest['_lines-h.js'] = { file: 'assets/lines-h.js' };
    return manifest;
  }
  const WITH_ROUTE = { ...TODAY, 'assets/routeLevel-g.js': 2_100, 'assets/lines-h.js': 6_500 };
  const report = (manifest: BuildManifest, table: Record<string, number> = WITH_ROUTE) => programReport(programSizes(manifest, sizesOf(table)), DIST_TODAY);

  it('它自己和它另外带的小块算一组，页面和沙盘程序已经带着的不重复算；沙盘程序那一组不因为它变大', () => {
    const sizes = programSizes(withRoute(), sizesOf(WITH_ROUTE));
    expect(sizes.route).toEqual({ files: ['assets/routeLevel-g.js', 'assets/lines-h.js'], gzip: 8_600 });
    expect(sizes.engine).toEqual({ files: ['assets/engine-b.js', 'assets/strips-c.js'], gzip: 198_600 });
    expect(sizes.routeIsDynamic).toBe(true);
    expect(sizes.routeInEngine).toBe(false);
    // 清单里没有这一块：null，不算出错（查真的构建时另有一项管它在不在）
    expect(programSizes(manifestLikeToday(), sizesOf(TODAY)).route).toBeNull();
  });

  it('表里多两行：它自己多大，和沙盘程序加在一起多大；加在一起对着沙盘程序的上限查', () => {
    const found = report(withRoute());
    expect(found.fails).toEqual([]);
    expect(found.lines).toContain('全程沙盘另外的程序（压缩以后）：8,600 字节（没有单独的上限，和沙盘程序加在一起查）　assets/routeLevel-g.js、assets/lines-h.js');
    expect(found.lines).toContain('摆全程沙盘要下载的程序：沙盘程序加上全程沙盘另外的（压缩以后）：207,200 字节，上限 230,000（用了 90%）');
  });

  it('沙盘程序自己没有超，加上全程沙盘那一块超了：不合格；正好 230,000 合格', () => {
    const over = report(withRoute(), { ...WITH_ROUTE, 'assets/lines-h.js': 6_500 + (ENGINE_GZIP_MAX - 207_200) + 1 });
    expect(over.fails).toEqual(['摆全程沙盘要下载的程序：沙盘程序加上全程沙盘另外的（压缩以后）有 230,001 字节，超过了上限 230,000']);
    const exact = report(withRoute(), { ...WITH_ROUTE, 'assets/lines-h.js': 6_500 + (ENGINE_GZIP_MAX - 207_200) });
    expect(exact.fails).toEqual([]);
  });

  it('沙盘程序静态引入了它（站点沙盘的页面也得下载它）、它没有标成“用到时才下载”：都不合格', () => {
    const inEngine = withRoute();
    inEngine[ENGINE_ENTRY].imports = [PAGE_ENTRY, '_strips-c.js', ROUTE_ENTRY];
    inEngine[ROUTE_ENTRY].imports = ['_lines-h.js'];
    const found = report(inEngine);
    expect(found.fails).toHaveLength(1);
    expect(found.fails[0]).toContain('成了沙盘程序一来就带着的东西');
    const notDynamic = withRoute();
    delete notDynamic[ROUTE_ENTRY].isDynamicEntry;
    expect(report(notDynamic).fails).toEqual(['全程沙盘那一块程序（src/stage/three/routeLevel.ts）在构建清单里没有标成“用到时才下载”']);
  });
});

describe('时代样式：一种一块，和沙盘程序加在一起查', () => {
  /** 和现在的构建一个样子，添上全程沙盘那一块，再添上样式：页面那一边用到时才取它；它静态引入沙盘程序（共用的东西在那边）。名字都是编的。 */
  function withStyles(ids: string[] = ['style-a']): BuildManifest {
    const manifest = manifestLikeToday();
    manifest[ENGINE_ENTRY].dynamicImports = [ROUTE_ENTRY];
    manifest[ROUTE_ENTRY] = { file: 'assets/routeLevel-g.js', isDynamicEntry: true, imports: [ENGINE_ENTRY, '_lines-h.js'] };
    manifest['_lines-h.js'] = { file: 'assets/lines-h.js' };
    for (const id of ids) {
      manifest[PAGE_ENTRY].dynamicImports = [...(manifest[PAGE_ENTRY].dynamicImports ?? []), styleEntry(id)];
      manifest[styleEntry(id)] = { file: `assets/${id}-j.js`, isDynamicEntry: true, imports: [ENGINE_ENTRY] };
    }
    return manifest;
  }
  const WITH_STYLES = { ...TODAY, 'assets/routeLevel-g.js': 2_100, 'assets/lines-h.js': 6_500, 'assets/style-a-j.js': 2_000, 'assets/style-b-j.js': 3_000 };
  const report = (manifest: BuildManifest, table: Record<string, number> = WITH_STYLES) => programReport(programSizes(manifest, sizesOf(table)), DIST_TODAY);
  const STOP_ROW = '摆站点沙盘要下载的程序：沙盘程序加上最大的一种时代样式（压缩以后）';
  const ROUTE_ROW = '摆全程沙盘要下载的程序：沙盘程序加上全程沙盘另外的，再加上最大的一种时代样式（压缩以后）';

  it('一种样式在清单里叫什么：它自己的文件夹里和它同名的那个文件；文件夹里别的文件、别处的文件都不是', () => {
    expect(styleEntry('song-qinglv')).toBe('src/stage/three/style/song-qinglv/song-qinglv.ts');
    const manifest = withStyles();
    manifest['src/stage/three/style/style-a/figure.ts'] = { file: 'assets/figure-k.js', isDynamicEntry: true };
    manifest['src/stage/three/style/index.ts'] = { file: 'assets/index-l.js' };
    manifest['src/stage/three/style/style-c/style-d.ts'] = { file: 'assets/style-d-m.js', isDynamicEntry: true };
    expect(programSizes(manifest, sizesOf(WITH_STYLES)).styles.map((one) => one.id)).toEqual(['style-a']);
  });

  it('它自己那一块算一组，页面和沙盘程序已经带着的不重复算；沙盘程序、全程沙盘那一组不因为它变大；清单里没有样式时是空的', () => {
    const sizes = programSizes(withStyles(), sizesOf(WITH_STYLES));
    expect(sizes.styles).toEqual([{ id: 'style-a', files: ['assets/style-a-j.js'], gzip: 2_000, isDynamic: true, inOthers: false, route: null, routeIsDynamic: true }]);
    expect(sizes.engine).toEqual({ files: ['assets/engine-b.js', 'assets/strips-c.js'], gzip: 198_600 });
    expect(sizes.route).toEqual({ files: ['assets/routeLevel-g.js', 'assets/lines-h.js'], gzip: 8_600 });
    expect(programSizes(manifestLikeToday(), sizesOf(TODAY)).styles).toEqual([]);
    // 两种：照名字排，各算各的
    expect(programSizes(withStyles(['style-b', 'style-a']), sizesOf(WITH_STYLES)).styles.map((one) => [one.id, one.gzip])).toEqual([['style-a', 2_000], ['style-b', 3_000]]);
  });

  it('表里每一种样式一行；摆站点沙盘、摆全程沙盘各一行，都把样式加进去对着沙盘程序的上限查；原来不带样式的那一行换成了带样式的', () => {
    const found = report(withStyles());
    expect(found.fails).toEqual([]);
    expect(found.lines).toEqual([
      '页面的程序（压缩以后）：84,000 字节，上限 99,000（用了 85%）　assets/index-a.js',
      '样式表（压缩以后）：4,900 字节，上限 15,000（用了 33%）　assets/index-a.css',
      '沙盘程序（压缩以后）：198,600 字节，上限 230,000（用了 86%）　assets/engine-b.js、assets/strips-c.js',
      '时代样式“style-a”的程序（压缩以后）：2,000 字节（没有单独的上限，和沙盘程序加在一起查）　assets/style-a-j.js',
      `${STOP_ROW}：200,600 字节，上限 230,000（用了 87%）`,
      '全程沙盘另外的程序（压缩以后）：8,600 字节（没有单独的上限，和沙盘程序加在一起查）　assets/routeLevel-g.js、assets/lines-h.js',
      `${ROUTE_ROW}：209,200 字节，上限 230,000（用了 91%）`,
      '整个 dist/：2,000,000 字节，上限 943,718,400（用了 0%）',
    ]);
  });

  it('沙盘程序自己没有超，加上样式超了：不合格；正好 230,000 合格。全程沙盘：沙盘程序加上那一块没有超，再加上样式超了，也不合格', () => {
    const room = ENGINE_GZIP_MAX - 198_600;
    const over = report(withStyles(), { ...WITH_STYLES, 'assets/style-a-j.js': room + 1, 'assets/lines-h.js': 0, 'assets/routeLevel-g.js': 0 });
    expect(over.fails).toEqual([`${STOP_ROW}有 230,001 字节，超过了上限 230,000`, `${ROUTE_ROW}有 230,001 字节，超过了上限 230,000`]);
    const exact = report(withStyles(), { ...WITH_STYLES, 'assets/style-a-j.js': room, 'assets/lines-h.js': 0, 'assets/routeLevel-g.js': 0 });
    expect(exact.fails).toEqual([]);
    // 站点沙盘够，全程沙盘不够：只有全程沙盘那一行不合格（207,200 + 样式）
    const routeOver = report(withStyles(), { ...WITH_STYLES, 'assets/style-a-j.js': ENGINE_GZIP_MAX - 207_200 + 1 });
    expect(routeOver.fails).toEqual([`${ROUTE_ROW}有 230,001 字节，超过了上限 230,000`]);
    expect(report(withStyles(), { ...WITH_STYLES, 'assets/style-a-j.js': ENGINE_GZIP_MAX - 207_200 }).fails).toEqual([]);
  });

  it('有两种样式：照最大的一种查（一座沙盘只下载它自己的那一种，这里不看内容，取最坏的）', () => {
    const found = report(withStyles(['style-a', 'style-b']));
    expect(found.fails).toEqual([]);
    expect(found.lines).toContain('时代样式“style-a”的程序（压缩以后）：2,000 字节（没有单独的上限，和沙盘程序加在一起查）　assets/style-a-j.js');
    expect(found.lines).toContain('时代样式“style-b”的程序（压缩以后）：3,000 字节（没有单独的上限，和沙盘程序加在一起查）　assets/style-b-j.js');
    expect(found.lines).toContain(`${STOP_ROW}：201,600 字节，上限 230,000（用了 88%）`);
    expect(found.lines).toContain(`${ROUTE_ROW}：210,200 字节，上限 230,000（用了 91%）`);
    // 小的那一种再大也不算数，大的那一种超了才不合格
    const over = report(withStyles(['style-a', 'style-b']), { ...WITH_STYLES, 'assets/style-b-j.js': ENGINE_GZIP_MAX - 207_200 + 1 });
    expect(over.fails).toEqual([`${ROUTE_ROW}有 230,001 字节，超过了上限 230,000`]);
  });

  it('沙盘程序（或者页面、全程沙盘那一块）静态引入了它、它没有标成“用到时才下载”：都不合格', () => {
    for (const holder of [ENGINE_ENTRY, PAGE_ENTRY, ROUTE_ENTRY]) {
      const held = withStyles();
      held[styleEntry('style-a')].imports = [];
      held[holder].imports = [...(held[holder].imports ?? []), styleEntry('style-a')];
      const found = report(held);
      expect(found.fails.filter((line) => line.includes('时代样式“style-a”')), holder).toEqual([
        '时代样式“style-a”那一块程序（src/stage/three/style/style-a/style-a.ts）成了页面、沙盘程序或者全程沙盘那一块一来就带着的东西：只能用动态 import 取它（src/stage/styles.ts 的登记表）',
      ]);
    }
    const notDynamic = withStyles();
    delete notDynamic[styleEntry('style-a')].isDynamicEntry;
    expect(report(notDynamic).fails).toEqual(['时代样式“style-a”那一块程序（src/stage/three/style/style-a/style-a.ts）在构建清单里没有标成“用到时才下载”']);
  });
});

describe('时代样式分两半：全程沙盘只取每一座沙盘都用的那一半', () => {
  /** 和现在的构建一个样子：一种样式，整套的那一块静态引着那一半；页面那一边两块都是用到时才取。名字是编的。 */
  function withHalves(): BuildManifest {
    const manifest = manifestLikeToday();
    manifest[ENGINE_ENTRY].dynamicImports = [ROUTE_ENTRY];
    manifest[ROUTE_ENTRY] = { file: 'assets/routeLevel-g.js', isDynamicEntry: true, imports: [ENGINE_ENTRY, '_lines-h.js'] };
    manifest['_lines-h.js'] = { file: 'assets/lines-h.js' };
    manifest[PAGE_ENTRY].dynamicImports = [...(manifest[PAGE_ENTRY].dynamicImports ?? []), styleEntry('style-a'), styleRouteEntry('style-a')];
    manifest[styleEntry('style-a')] = { file: 'assets/style-a-j.js', isDynamicEntry: true, imports: [styleRouteEntry('style-a'), ENGINE_ENTRY] };
    manifest[styleRouteEntry('style-a')] = { file: 'assets/style-a-route-k.js', isDynamicEntry: true, imports: [ENGINE_ENTRY] };
    return manifest;
  }
  const HALVES = { ...TODAY, 'assets/routeLevel-g.js': 2_100, 'assets/lines-h.js': 6_500, 'assets/style-a-j.js': 1_200, 'assets/style-a-route-k.js': 3_800 };
  const report = (manifest: BuildManifest, table: Record<string, number> = HALVES) => programReport(programSizes(manifest, sizesOf(table)), DIST_TODAY);

  it('那一半在清单里叫什么；整套的一组是两块（站点沙盘都下载），那一半自己一组（全程沙盘只下载它）；那一半不另算成一种样式', () => {
    expect(styleRouteEntry('song-qinglv')).toBe('src/stage/three/style/song-qinglv/song-qinglv-route.ts');
    const sizes = programSizes(withHalves(), sizesOf(HALVES));
    expect(sizes.styles).toEqual([
      { id: 'style-a', files: ['assets/style-a-j.js', 'assets/style-a-route-k.js'], gzip: 5_000, isDynamic: true, inOthers: false, route: { files: ['assets/style-a-route-k.js'], gzip: 3_800 }, routeIsDynamic: true },
    ]);
  });

  it('摆站点沙盘照整套查，摆全程沙盘照那一半查；表里那一半另有一行', () => {
    const found = report(withHalves());
    expect(found.fails).toEqual([]);
    expect(found.lines).toContain('时代样式“style-a”的程序（压缩以后）：5,000 字节（没有单独的上限，和沙盘程序加在一起查）　assets/style-a-j.js、assets/style-a-route-k.js');
    expect(found.lines).toContain('时代样式“style-a”里全程沙盘取的那一半（压缩以后）：3,800 字节　assets/style-a-route-k.js');
    expect(found.lines).toContain('摆站点沙盘要下载的程序：沙盘程序加上最大的一种时代样式（压缩以后）：203,600 字节，上限 230,000（用了 89%）');
    expect(found.lines).toContain('摆全程沙盘要下载的程序：沙盘程序加上全程沙盘另外的，再加上最大的一种时代样式（压缩以后）：211,000 字节，上限 230,000（用了 92%）');
    // 那一半大到全程沙盘超了：不合格（207,200 + 那一半）；站点沙盘那一行跟着也超
    const over = report(withHalves(), { ...HALVES, 'assets/style-a-route-k.js': ENGINE_GZIP_MAX - 207_200 + 1 });
    expect(over.fails).toContain('摆全程沙盘要下载的程序：沙盘程序加上全程沙盘另外的，再加上最大的一种时代样式（压缩以后）有 230,001 字节，超过了上限 230,000');
    // 站点沙盘才用的那一半再大，全程沙盘那一行不动
    const stopHeavy = report(withHalves(), { ...HALVES, 'assets/style-a-j.js': 20_000 });
    expect(stopHeavy.lines).toContain('摆全程沙盘要下载的程序：沙盘程序加上全程沙盘另外的，再加上最大的一种时代样式（压缩以后）：211,000 字节，上限 230,000（用了 92%）');
  });

  it('那一半没有标成“用到时才下载”、沙盘程序静态引入了那一半：都不合格', () => {
    const notDynamic = withHalves();
    delete notDynamic[styleRouteEntry('style-a')].isDynamicEntry;
    expect(report(notDynamic).fails).toEqual(['时代样式“style-a”里全程沙盘取的那一半（src/stage/three/style/style-a/style-a-route.ts）在构建清单里没有标成“用到时才下载”']);
    const held = withHalves();
    held[ENGINE_ENTRY].imports = [...(held[ENGINE_ENTRY].imports ?? []), styleRouteEntry('style-a')];
    held[styleRouteEntry('style-a')].imports = [];
    held[styleEntry('style-a')].imports = [styleRouteEntry('style-a')];
    expect(report(held).fails.filter((line) => line.includes('时代样式“style-a”'))).toHaveLength(1);
    expect(report(held).fails.join('\n')).toContain('成了页面、沙盘程序或者全程沙盘那一块一来就带着的东西');
  });
});

describe('只有全程沙盘用的样式：清单里只有那一半，没有整套的入口', () => {
  /** 和现在的构建一个样子：一种整套的样式（style-a，两块），另一种只有全程沙盘用的那一半（style-half：登记表里那一行没有 load）。名字是编的。 */
  function withHalfOnly(): BuildManifest {
    const manifest = manifestLikeToday();
    manifest[ENGINE_ENTRY].dynamicImports = [ROUTE_ENTRY];
    manifest[ROUTE_ENTRY] = { file: 'assets/routeLevel-g.js', isDynamicEntry: true, imports: [ENGINE_ENTRY, '_lines-h.js'] };
    manifest['_lines-h.js'] = { file: 'assets/lines-h.js' };
    manifest[PAGE_ENTRY].dynamicImports = [...(manifest[PAGE_ENTRY].dynamicImports ?? []), styleEntry('style-a'), styleRouteEntry('style-a'), styleRouteEntry('style-half')];
    manifest[styleEntry('style-a')] = { file: 'assets/style-a-j.js', isDynamicEntry: true, imports: [styleRouteEntry('style-a'), ENGINE_ENTRY] };
    manifest[styleRouteEntry('style-a')] = { file: 'assets/style-a-route-k.js', isDynamicEntry: true, imports: [ENGINE_ENTRY] };
    manifest[styleRouteEntry('style-half')] = { file: 'assets/style-half-route-m.js', isDynamicEntry: true, imports: [ENGINE_ENTRY] };
    return manifest;
  }
  const SIZES = { ...TODAY, 'assets/routeLevel-g.js': 2_100, 'assets/lines-h.js': 6_500, 'assets/style-a-j.js': 1_200, 'assets/style-a-route-k.js': 3_800, 'assets/style-half-route-m.js': 2_500 };
  const report = (manifest: BuildManifest, table: Record<string, number> = SIZES) => programReport(programSizes(manifest, sizesOf(table)), DIST_TODAY);

  it('它算一种样式：照那一半认，一组就是那一半，标着 halfOnly；整套的那一种照旧，没有这个记号；那一半不另算成第三种', () => {
    const sizes = programSizes(withHalfOnly(), sizesOf(SIZES));
    expect(sizes.styles).toEqual([
      { id: 'style-a', files: ['assets/style-a-j.js', 'assets/style-a-route-k.js'], gzip: 5_000, isDynamic: true, inOthers: false, route: { files: ['assets/style-a-route-k.js'], gzip: 3_800 }, routeIsDynamic: true },
      { id: 'style-half', files: ['assets/style-half-route-m.js'], gzip: 2_500, isDynamic: true, inOthers: false, route: { files: ['assets/style-half-route-m.js'], gzip: 2_500 }, routeIsDynamic: true, halfOnly: true },
    ]);
    expect('halfOnly' in sizes.styles[0]).toBe(false);
    // 沙盘程序、全程沙盘那一组不因为它变大
    expect(sizes.engine).toEqual({ files: ['assets/engine-b.js', 'assets/strips-c.js'], gzip: 198_600 });
    expect(sizes.route).toEqual({ files: ['assets/routeLevel-g.js', 'assets/lines-h.js'], gzip: 8_600 });
  });

  it('表里它一行，说的是“只有全程沙盘用的那一半”；摆站点沙盘的那一行不算它，摆全程沙盘的那一行算', () => {
    const found = report(withHalfOnly());
    expect(found.fails).toEqual([]);
    expect(found.lines).toContain('时代样式“style-half”只有全程沙盘用的那一半（压缩以后）：2,500 字节（没有单独的上限，和沙盘程序、全程沙盘那一块加在一起查）　assets/style-half-route-m.js');
    expect(found.lines.filter((line) => line.includes('style-half'))).toHaveLength(1);
    expect(found.lines).toContain('摆站点沙盘要下载的程序：沙盘程序加上最大的一种时代样式（压缩以后）：203,600 字节，上限 230,000（用了 89%）');
    expect(found.lines).toContain('摆全程沙盘要下载的程序：沙盘程序加上全程沙盘另外的，再加上最大的一种时代样式（压缩以后）：211,000 字节，上限 230,000（用了 92%）');
    // 它那一半比整套的那一种还大：站点沙盘那一行不动（站点沙盘下载不到它），全程沙盘那一行照它查
    const heavy = report(withHalfOnly(), { ...SIZES, 'assets/style-half-route-m.js': 9_000 });
    expect(heavy.lines).toContain('摆站点沙盘要下载的程序：沙盘程序加上最大的一种时代样式（压缩以后）：203,600 字节，上限 230,000（用了 89%）');
    expect(heavy.lines).toContain('摆全程沙盘要下载的程序：沙盘程序加上全程沙盘另外的，再加上最大的一种时代样式（压缩以后）：216,200 字节，上限 230,000（用了 94%）');
    // 大到全程沙盘超了：不合格
    const over = report(withHalfOnly(), { ...SIZES, 'assets/style-half-route-m.js': ENGINE_GZIP_MAX - 207_200 + 1 });
    expect(over.fails).toContain('摆全程沙盘要下载的程序：沙盘程序加上全程沙盘另外的，再加上最大的一种时代样式（压缩以后）有 230,001 字节，超过了上限 230,000');
  });

  it('它没有标成“用到时才下载”、沙盘程序静态引入了它：都不合格，说的是那一半的名字', () => {
    const notDynamic = withHalfOnly();
    delete notDynamic[styleRouteEntry('style-half')].isDynamicEntry;
    expect(report(notDynamic).fails).toEqual(['时代样式“style-half”里全程沙盘取的那一半（src/stage/three/style/style-half/style-half-route.ts）在构建清单里没有标成“用到时才下载”']);
    const held = withHalfOnly();
    held[ENGINE_ENTRY].imports = [...(held[ENGINE_ENTRY].imports ?? []), styleRouteEntry('style-half')];
    held[styleRouteEntry('style-half')].imports = [];
    expect(report(held).fails.filter((line) => line.includes('时代样式“style-half”'))).toEqual([
      '时代样式“style-half”（只有全程沙盘用的那一半，src/stage/three/style/style-half/style-half-route.ts）成了页面、沙盘程序或者全程沙盘那一块一来就带着的东西：只能用动态 import 取它（src/stage/styles.ts 的登记表）',
    ]);
  });

  it('只有它一种样式的时候：摆站点沙盘的那一行查的是沙盘程序自己（没有哪一种样式站点沙盘下载得到）', () => {
    const manifest = withHalfOnly();
    delete manifest[styleEntry('style-a')];
    delete manifest[styleRouteEntry('style-a')];
    const sizes = programSizes(manifest, sizesOf(SIZES));
    expect(sizes.styles.map((one) => [one.id, one.halfOnly])).toEqual([['style-half', true]]);
    const found = programReport(sizes, DIST_TODAY);
    expect(found.fails).toEqual([]);
    expect(found.lines).toContain('摆站点沙盘要下载的程序：沙盘程序加上最大的一种时代样式（压缩以后）：198,600 字节，上限 230,000（用了 86%）');
  });
});

describe('自己有上限的两小块：内容的清单那一块，时间轴的那一块', () => {
  // 2026-11-30 以前这一条的名字末尾是“时间轴的那一块 17,000 字节（过了 16,000 提醒）”：那时那一块里带着一位人物的行迹（量到 15,027）。
  // 行迹搬出去以后上限往下重定，只管程序：量到的 8,607 加一成、往上取到整五百。内容的清单那一块的两个数没有动。
  it('上限是这几个数：内容的清单那一块 4,000 字节（过了 3,500 提醒），时间轴的那一块 9,500 字节（过了 9,000 提醒）——量到的程序 8,607 加一成、往上取到整五百，比原来带着行迹时的 17,000 低', () => {
    expect([LISTS_GZIP_MAX, LISTS_GZIP_WARN]).toEqual([4_000, 3_500]);
    expect([BAR_GZIP_MAX, BAR_GZIP_WARN]).toEqual([9_500, 9_000]);
    expect(BAR_PROGRAM_MEASURED).toBe(8_607);
    expect(Math.ceil((BAR_PROGRAM_MEASURED * 1.1) / 500) * 500).toBe(BAR_GZIP_MAX);
    expect(BAR_GZIP_MAX).toBeLessThan(17_000);
    expect(BAR_GZIP_WARN).toBe(BAR_GZIP_MAX - 500);
    expect(SMALL_CHUNKS.lists).toEqual({ what: '内容的清单那一块（压缩以后）', max: LISTS_GZIP_MAX, warnAbove: LISTS_GZIP_WARN });
    expect(SMALL_CHUNKS.bar).toEqual({ what: '时间轴的那一块（压缩以后）', max: BAR_GZIP_MAX, warnAbove: BAR_GZIP_WARN });
  });

  it('内容的清单那一块：定这个数的时候那么大（2,334 字节）合格、不提醒；过了 3,500 提醒；正好 4,000 合格，多一个字节不合格', () => {
    const now = smallChunkReport('lists', 2_334, 'assets/contentLists-x.js');
    expect(now).toEqual({ lines: ['内容的清单那一块（压缩以后）：2,334 字节，上限 4,000（用了 58%）　assets/contentLists-x.js'], fails: [], warns: [] });
    expect(smallChunkReport('lists', 3_500, 'a.js').warns).toEqual([]);
    expect(smallChunkReport('lists', 3_501, 'a.js')).toMatchObject({ fails: [], warns: ['内容的清单那一块（压缩以后）有 3,501 字节，快到上限 4,000 了（过了 3,500 就提醒）'] });
    expect(smallChunkReport('lists', 4_000, 'a.js').fails).toEqual([]);
    expect(smallChunkReport('lists', 4_001, 'a.js')).toMatchObject({ fails: ['内容的清单那一块（压缩以后）有 4,001 字节，超过了上限 4,000'], warns: [] });
  });

  // 2026-11-30 以前这一条的名字是“时间轴的那一块：定这个数的时候那么大（15,027 字节）合格、不提醒；过了 16,000 提醒；正好 17,000 合格，
  // 多一个字节不合格”：查法一样，数是往下重定以后的；原来带着行迹时那么大（15,027）现在不合格。
  it('时间轴的那一块：定这个数的时候那么大（8,607 字节）合格、不提醒；过了 9,000 提醒；正好 9,500 合格，多一个字节不合格；原来带着一位人物的行迹时那么大（15,027 字节）现在不合格', () => {
    const now = smallChunkReport('bar', 8_607, 'assets/TimeBar-x.js');
    expect(now).toEqual({ lines: ['时间轴的那一块（压缩以后）：8,607 字节，上限 9,500（用了 91%）　assets/TimeBar-x.js'], fails: [], warns: [] });
    expect(smallChunkReport('bar', 9_000, 'a.js').warns).toEqual([]);
    expect(smallChunkReport('bar', 9_001, 'a.js')).toMatchObject({ fails: [], warns: ['时间轴的那一块（压缩以后）有 9,001 字节，快到上限 9,500 了（过了 9,000 就提醒）'] });
    expect(smallChunkReport('bar', 9_500, 'a.js').fails).toEqual([]);
    expect(smallChunkReport('bar', 9_501, 'a.js')).toMatchObject({ fails: ['时间轴的那一块（压缩以后）有 9,501 字节，超过了上限 9,500'], warns: [] });
    expect(smallChunkReport('bar', 15_027, 'a.js').fails).toEqual(['时间轴的那一块（压缩以后）有 15,027 字节，超过了上限 9,500']);
  });
});

// 2026-11-30 添的第四小块：每位人物时间轴用的那一份行迹从时间轴的那一块里搬出来，一位人物一块（上面两组的名字照旧）
describe('自己有上限的第四种小块：一位人物时间轴用的那一份行迹', () => {
  // 2026-12-01 以前这两条的名字里写的是 27,298：那是这一份还没有进仓库、在仓库外面构建出来量到的数。进了仓库以后量到 27,588，
  // 两个数加一成、取到整一千都是三万：上限没有动。2026-12-02 工具给九段添了 wide，量到 27,604：名字里的数跟着换，算出来还是三万
  it('上限是这两个数：30,000 字节（过了 29,000 提醒）——量到的段数最多的一份 27,604 加一成，取到整一千（2026-12-01 进仓库的时候量到的 27,588、进仓库以前在外面量到的 27,298 算出来也是这个数）', () => {
    expect([MADE_GZIP_MAX, MADE_GZIP_WARN]).toEqual([30_000, 29_000]);
    expect(MADE_MEASURED).toBe(27_604);
    expect(Math.round((MADE_MEASURED * 1.1) / 1000) * 1000).toBe(MADE_GZIP_MAX);
    expect(Math.round((27_588 * 1.1) / 1000) * 1000).toBe(MADE_GZIP_MAX);
    expect(Math.round((27_298 * 1.1) / 1000) * 1000).toBe(MADE_GZIP_MAX);
    expect(MADE_MEASURED).toBeLessThan(MADE_GZIP_WARN);
    expect(MADE_GZIP_WARN).toBe(MADE_GZIP_MAX - 1000);
    expect(SMALL_CHUNKS.made).toEqual({ what: '这位人物时间轴用的那一份行迹（压缩以后）', max: MADE_GZIP_MAX, warnAbove: MADE_GZIP_WARN });
  });

  it('量到的那么大（27,604 字节；2026-12-01 量到的 27,588、进仓库以前在外面量到的 27,298 也一样）合格、不提醒，苏轼的那一份（7,311 字节）也是；过了 29,000 提醒；正好 30,000 合格，多一个字节不合格', () => {
    expect(smallChunkReport('made', 27_604, 'assets/itinerary.bar-x.js')).toEqual({ lines: ['这位人物时间轴用的那一份行迹（压缩以后）：27,604 字节，上限 30,000（用了 92%）　assets/itinerary.bar-x.js'], fails: [], warns: [] });
    expect(smallChunkReport('made', 27_588, 'assets/itinerary.bar-x.js')).toEqual({ lines: ['这位人物时间轴用的那一份行迹（压缩以后）：27,588 字节，上限 30,000（用了 92%）　assets/itinerary.bar-x.js'], fails: [], warns: [] });
    expect(smallChunkReport('made', 27_298, 'assets/itinerary.bar-x.js')).toEqual({ lines: ['这位人物时间轴用的那一份行迹（压缩以后）：27,298 字节，上限 30,000（用了 91%）　assets/itinerary.bar-x.js'], fails: [], warns: [] });
    expect(smallChunkReport('made', 7_311, 'a.js')).toMatchObject({ fails: [], warns: [] });
    expect(smallChunkReport('made', 29_000, 'a.js').warns).toEqual([]);
    expect(smallChunkReport('made', 29_001, 'a.js')).toMatchObject({ fails: [], warns: ['这位人物时间轴用的那一份行迹（压缩以后）有 29,001 字节，快到上限 30,000 了（过了 29,000 就提醒）'] });
    expect(smallChunkReport('made', 30_000, 'a.js').fails).toEqual([]);
    expect(smallChunkReport('made', 30_001, 'a.js')).toMatchObject({ fails: ['这位人物时间轴用的那一份行迹（压缩以后）有 30,001 字节，超过了上限 30,000'], warns: [] });
  });

  it('记下来的那个数（MADE_MEASURED）同构建出来量到的最大的一小块差在它的百分之一（276 字节）以内不说话，差出去了说一句（check:size 拿量到的数来问）；进仓库以前在外面量到的 27,298 已经差出去了', () => {
    expect(MADE_MEASURED_SLACK).toBe(276);
    expect(madeMeasuredProblem(MADE_MEASURED)).toBeUndefined();
    expect(madeMeasuredProblem(MADE_MEASURED + MADE_MEASURED_SLACK)).toBeUndefined();
    expect(madeMeasuredProblem(MADE_MEASURED - MADE_MEASURED_SLACK)).toBeUndefined();
    expect(madeMeasuredProblem(MADE_MEASURED + MADE_MEASURED_SLACK + 1)).toBe('时间轴用的那一份行迹里最大的一小块现在量到 27,881 字节，tests/content/budgetRules.ts 的 MADE_MEASURED 记的是 27,604（差了 277，许差 276）：把 MADE_MEASURED 改成现在量到的数，它上面的那一段话跟着改；上限不跟着动');
    expect(madeMeasuredProblem(MADE_MEASURED - MADE_MEASURED_SLACK - 1)).toContain('现在量到 27,327 字节');
    expect(madeMeasuredProblem(27_298)).toContain('差了 306');
    // 2026-12-01 记下的 27,588 同现在量到的差 16，在许差以内：只是不是量到的那个数了，所以改了
    expect(madeMeasuredProblem(27_604, 27_588)).toBeUndefined();
    // 记下的数换一个、许差的换一个，照交进来的算
    expect(madeMeasuredProblem(1_000, 1_010, 10)).toBeUndefined();
    expect(madeMeasuredProblem(1_000, 1_011, 10)).toContain('记的是 1,011（差了 11，许差 10）');
  });
});

// 2026-11-28 添的第三小块：定格图的沙盘从页面的程序里搬出来，成了自己的一块（上面那一组的名字照旧，说的还是原来的两块）
describe('自己有上限的第三小块：定格图的沙盘那一块', () => {
  it('上限是这两个数：6,000 字节（过了 5,500 提醒）——照页面的程序那一条的规矩，量到的 4,073 加 1,500、往上取到整五百', () => {
    expect([STILL_GZIP_MAX, STILL_GZIP_WARN]).toEqual([6_000, 5_500]);
    expect(Math.ceil((4_073 + 1_500) / 500) * 500).toBe(STILL_GZIP_MAX);
    expect(SMALL_CHUNKS.still).toEqual({ what: '定格图的沙盘那一块（压缩以后）', max: STILL_GZIP_MAX, warnAbove: STILL_GZIP_WARN });
    // 它在清单里叫这个名字（页面用动态 import 取的是这个文件夹）；另外两小块没有单独的上限，只有名字
    expect([STILL_ENTRY, DIVE_ENTRY, DEBUG_LINE_ENTRY]).toEqual(['src/stage/still/index.ts', 'src/ui/dive.ts', 'src/ui/debugLine.ts']);
  });

  it('定格图的沙盘那一块：定这个数的时候那么大（4,073 字节）合格、不提醒；过了 5,500 提醒；正好 6,000 合格，多一个字节不合格', () => {
    const now = smallChunkReport('still', 4_073, 'assets/still-x.js');
    expect(now).toEqual({ lines: ['定格图的沙盘那一块（压缩以后）：4,073 字节，上限 6,000（用了 68%）　assets/still-x.js'], fails: [], warns: [] });
    expect(smallChunkReport('still', 5_500, 'a.js').warns).toEqual([]);
    expect(smallChunkReport('still', 5_501, 'a.js')).toMatchObject({ fails: [], warns: ['定格图的沙盘那一块（压缩以后）有 5,501 字节，快到上限 6,000 了（过了 5,500 就提醒）'] });
    expect(smallChunkReport('still', 6_000, 'a.js').fails).toEqual([]);
    expect(smallChunkReport('still', 6_001, 'a.js')).toMatchObject({ fails: ['定格图的沙盘那一块（压缩以后）有 6,001 字节，超过了上限 6,000'], warns: [] });
  });
});

// 2026-12-01 添的第五小块：平着的纸条（另一种题签）的那一块原来只印多大，现在有自己的上限（上面几组的名字照旧）
describe('自己有上限的第五种小块：平着的纸条（另一种题签）的那一块', () => {
  it('上限是这两个数：6,500 字节（过了 6,000 提醒）——定这个数的时候量到 5,682；它在清单里叫 src/stage/overlay/slips.ts，不在哪一座沙盘要下载的程序的合计里', () => {
    expect([SLIPS_GZIP_MAX, SLIPS_GZIP_WARN]).toEqual([6_500, 6_000]);
    expect(SLIPS_MEASURED).toBe(5_682);
    expect(SLIPS_GZIP_WARN).toBe(SLIPS_GZIP_MAX - 500);
    expect(SLIPS_MEASURED).toBeLessThan(SLIPS_GZIP_WARN);
    expect(SMALL_CHUNKS.slips).toEqual({ what: '平着的纸条（另一种题签）的那一块（压缩以后）', max: SLIPS_GZIP_MAX, warnAbove: SLIPS_GZIP_WARN });
    expect(SLIPS_ENTRY).toBe('src/stage/overlay/slips.ts');
    // 自己有上限的小块现在是这五种
    expect(Object.keys(SMALL_CHUNKS)).toEqual(['lists', 'bar', 'made', 'still', 'slips']);
  });

  it('定这个数的时候那么大（5,682 字节）合格、不提醒；过了 6,000 提醒；正好 6,500 合格，多一个字节不合格', () => {
    expect(smallChunkReport('slips', 5_682, 'assets/slips-x.js')).toEqual({ lines: ['平着的纸条（另一种题签）的那一块（压缩以后）：5,682 字节，上限 6,500（用了 87%）　assets/slips-x.js'], fails: [], warns: [] });
    expect(smallChunkReport('slips', 6_000, 'a.js').warns).toEqual([]);
    expect(smallChunkReport('slips', 6_001, 'a.js')).toMatchObject({ fails: [], warns: ['平着的纸条（另一种题签）的那一块（压缩以后）有 6,001 字节，快到上限 6,500 了（过了 6,000 就提醒）'] });
    expect(smallChunkReport('slips', 6_500, 'a.js').fails).toEqual([]);
    expect(smallChunkReport('slips', 6_501, 'a.js')).toMatchObject({ fails: ['平着的纸条（另一种题签）的那一块（压缩以后）有 6,501 字节，超过了上限 6,500'], warns: [] });
  });
});

describe('字体文件对着上限查', () => {
  /**
   * 按范围分的文件，照工具排的先后：框架的黑体、宋体；一位人物的黑体、楷体、他的人物页的宋体（不用点开的、点开才要的）；他一站的宋体两个。
   * 三种页面：只有框架的字的，人物页，那一站。数不说就是下面这几个。
   */
  const sizes = (over: Partial<Record<'sans' | 'song' | 'own' | 'kai' | 'figure' | 'figureMore' | 'stop' | 'stopMore', number>> = {}) => {
    const bytes = { sans: 30_000, song: 116_000, own: 30_000, kai: 32_000, figure: 56_000, figureMore: 128_000, stop: 72_000, stopMore: 150_000, ...over };
    return {
      files: [
        { file: 'yanlu-sans.woff2', bytes: bytes.sans, frame: true },
        { file: 'yanlu-song.woff2', bytes: bytes.song, frame: true },
        { file: 'scopes/yanlu-sans-p.woff2', bytes: bytes.own, frame: false },
        { file: 'scopes/yanlu-kai-p.woff2', bytes: bytes.kai, frame: false },
        { file: 'scopes/yanlu-song-p.woff2', bytes: bytes.figure, frame: false },
        { file: 'scopes/yanlu-song-p-more.woff2', bytes: bytes.figureMore, frame: false },
        { file: 'scopes/yanlu-song-p-s.woff2', bytes: bytes.stop, frame: false },
        { file: 'scopes/yanlu-song-p-s-more.woff2', bytes: bytes.stopMore, frame: false },
      ],
      pages: [
        { name: '只有框架的字的页面', rest: ['yanlu-sans.woff2', 'yanlu-song.woff2'], pressed: [] },
        { name: '某人的人物页', rest: ['yanlu-sans.woff2', 'yanlu-song.woff2', 'scopes/yanlu-sans-p.woff2', 'scopes/yanlu-kai-p.woff2', 'scopes/yanlu-song-p.woff2'], pressed: ['scopes/yanlu-song-p-more.woff2'] },
        { name: '某人的甲站', rest: ['yanlu-sans.woff2', 'yanlu-song.woff2', 'scopes/yanlu-sans-p.woff2', 'scopes/yanlu-kai-p.woff2', 'scopes/yanlu-song-p-s.woff2'], pressed: ['scopes/yanlu-song-p-s-more.woff2'] },
      ],
      sheets: [],
    };
  };

  it('都在上限里：每个文件一行，框架的两个合计一行，每一种页面首次打开的合计一行，全部合计一行', () => {
    const report = fontScopeReport(sizes());
    expect(report.fails).toEqual([]);
    expect(report.warns).toEqual([]);
    expect(report.lines).toEqual([
      'yanlu-sans.woff2：30,000 字节，上限 307,200（用了 10%）',
      'yanlu-song.woff2：116,000 字节，上限 307,200（用了 38%）',
      'scopes/yanlu-sans-p.woff2：30,000 字节，上限 307,200（用了 10%）',
      'scopes/yanlu-kai-p.woff2：32,000 字节，上限 307,200（用了 10%）',
      'scopes/yanlu-song-p.woff2：56,000 字节，上限 307,200（用了 18%）',
      'scopes/yanlu-song-p-more.woff2：128,000 字节，上限 307,200（用了 42%）',
      'scopes/yanlu-song-p-s.woff2：72,000 字节，上限 307,200（用了 23%）',
      'scopes/yanlu-song-p-s-more.woff2：150,000 字节，上限 307,200（用了 49%）',
      '框架的字体（yanlu-sans.woff2、yanlu-song.woff2，哪一页都要下载）：146,000 字节，上限 174,080（用了 84%）',
      '只有框架的字的页面首次打开要下载的字体（2 个文件）：146,000 字节，上限 368,640（用了 40%）；每一折都点开一共 146,000 字节（没有上限）',
      '某人的人物页首次打开要下载的字体（5 个文件）：264,000 字节，上限 368,640（用了 72%）；每一折都点开一共 392,000 字节（没有上限）',
      '某人的甲站首次打开要下载的字体（5 个文件）：280,000 字节，上限 368,640（用了 76%）；每一折都点开一共 430,000 字节（没有上限）',
      '全部字体文件合计：614,000 字节（没有上限）',
    ]);
  });

  it('一个文件正好 300 KB 算合格（只是提醒），多一个字节就不合格；过了 280 KB 提醒', () => {
    expect(fontScopeReport(sizes({ stopMore: FONT_FILE_MAX_BYTES })).fails).toEqual([]);
    expect(fontScopeReport(sizes({ stopMore: FONT_FILE_MAX_BYTES })).warns).toHaveLength(1);
    expect(fontScopeReport(sizes({ stopMore: FONT_FILE_MAX_BYTES + 1 })).fails).toEqual(['字体文件 scopes/yanlu-song-p-s-more.woff2 有 307,201 字节，超过了上限 307,200']);
    expect(fontScopeReport(sizes({ figureMore: FONT_FILE_MAX_BYTES + 1 })).fails).toEqual(['字体文件 scopes/yanlu-song-p-more.woff2 有 307,201 字节，超过了上限 307,200']);
    expect(fontScopeReport(sizes({ stopMore: FONT_FILE_WARN_BYTES })).warns).toEqual([]);
    expect(fontScopeReport(sizes({ stopMore: FONT_FILE_WARN_BYTES + 1 })).warns).toEqual([
      '字体文件 scopes/yanlu-song-p-s-more.woff2 有 286,721 字节，快到上限 307,200 了（过了 286,720 就提醒）：点开才要的文件照折着的那几块再分开',
    ]);
    // “照折着的那几块再分开”只对点开才要的文件说：别的文件（框架的、人物的黑体、楷体、不用点开的宋体）大了，只提醒，不出这个主意。
    //（这样大的一个文件，用到它的页面首次打开的合计也过了线：那是另一句，下一项查）
    const fileWarns = (over: Parameters<typeof sizes>[0]): string[] => fontScopeReport(sizes(over)).warns.filter((line) => line.startsWith('字体文件 '));
    expect(fileWarns({ sans: FONT_FILE_WARN_BYTES + 1 })).toEqual(['字体文件 yanlu-sans.woff2 有 286,721 字节，快到上限 307,200 了（过了 286,720 就提醒）']);
    expect(fileWarns({ kai: FONT_FILE_WARN_BYTES + 1 })).toEqual(['字体文件 scopes/yanlu-kai-p.woff2 有 286,721 字节，快到上限 307,200 了（过了 286,720 就提醒）']);
    expect(fileWarns({ stop: FONT_FILE_WARN_BYTES + 1 })).toEqual(['字体文件 scopes/yanlu-song-p-s.woff2 有 286,721 字节，快到上限 307,200 了（过了 286,720 就提醒）']);
    expect(fileWarns({ figureMore: FONT_FILE_WARN_BYTES + 1 })[0]).toContain('scopes/yanlu-song-p-more.woff2');
    expect(fileWarns({ figureMore: FONT_FILE_WARN_BYTES + 1 })[0]).toContain('点开才要的文件照折着的那几块再分开');
  });

  it('一种页面首次打开要下载的合计正好 360 KB 算合格，多一个字节就不合格，说的是哪一页；过了 330 KB 提醒；点开才下载的不算在里面', () => {
    // 那一站：框架 146,000 + 人物的黑体 30,000 + 楷体 32,000 = 208,000；它自己的宋体 160,640 时正好 368,640
    expect(fontScopeReport(sizes({ stop: 160_640 })).fails).toEqual([]);
    expect(fontScopeReport(sizes({ stop: 160_641 })).fails).toEqual(['某人的甲站首次打开要下载的字体合计有 368,641 字节，超过了上限 368,640']);
    expect(fontScopeReport(sizes({ stop: 129_920 })).warns).toEqual([]);
    expect(fontScopeReport(sizes({ stop: 129_921 })).warns).toEqual(['某人的甲站首次打开要下载的字体合计有 337,921 字节，快到上限 368,640 了（过了 337,920 就提醒）：把这位人物的黑体和楷体也按站分开']);
    // 点开才下载的两个再大（各到一个文件的上限），哪一页的合计都不变
    expect(fontScopeReport(sizes({ figureMore: 300_000, stopMore: 300_000 })).fails).toEqual([]);
    // 框架的两个文件另有一条：合计正好 170 KB 算合格，多一个字节就不合格
    expect(fontScopeReport(sizes({ song: 144_080 })).fails).toEqual([]);
    expect(fontScopeReport(sizes({ song: 144_081 })).fails).toEqual(['框架的字体合计有 174,081 字节，超过了上限 174,080']);
  });

  it('按范围分以后：每一种页面首次打开的合计各算各的——框架的两个，加上这一页自己那个范围不用点开就要的；不是各站的都加起来，也不是只看最大的一页：哪一页超了说哪一页', () => {
    // 框架的两个 146 KB，人物的黑体 30 KB、楷体 32 KB，八站各有自己的宋体 35 到 42 KB：不用点开就要的都加起来早过了 360 KB，可是没有谁一次要下载八站的
    const stops = Array.from({ length: 8 }, (_, i) => ({ id: `s${i + 1}`, bytes: 35_000 + i * 1_000 }));
    const own = ['yanlu-sans.woff2', 'yanlu-song.woff2', 'scopes/yanlu-sans-p.woff2', 'scopes/yanlu-kai-p.woff2'];
    const split = (change: (id: string, bytes: number) => number = (_id, bytes) => bytes, more = 95_000) => ({
      files: [
        { file: 'yanlu-sans.woff2', bytes: 30_000, frame: true },
        { file: 'yanlu-song.woff2', bytes: 116_000, frame: true },
        { file: 'scopes/yanlu-sans-p.woff2', bytes: 30_000, frame: false },
        { file: 'scopes/yanlu-kai-p.woff2', bytes: 32_000, frame: false },
        ...stops.flatMap((stop) => [
          { file: `scopes/yanlu-song-p-${stop.id}.woff2`, bytes: change(stop.id, stop.bytes), frame: false },
          { file: `scopes/yanlu-song-p-${stop.id}-more.woff2`, bytes: more, frame: false },
        ]),
      ],
      pages: stops.map((stop) => ({ name: `某人的${stop.id}`, rest: [...own, `scopes/yanlu-song-p-${stop.id}.woff2`], pressed: [`scopes/yanlu-song-p-${stop.id}-more.woff2`] })),
      sheets: [],
    });
    const all = split();
    expect(all.files.filter((item) => !item.file.endsWith('-more.woff2')).reduce((sum, item) => sum + item.bytes, 0)).toBeGreaterThan(368_640);
    const report = fontScopeReport(all);
    expect(report.fails).toEqual([]);
    // 每个文件一行，框架一行，每一站一行，全部合计一行
    expect(report.lines).toHaveLength(all.files.length + 1 + stops.length + 1);
    expect(report.lines[all.files.length + stops.length]).toBe('某人的s8首次打开要下载的字体（5 个文件）：250,000 字节，上限 368,640（用了 68%）；每一折都点开一共 345,000 字节（没有上限）');
    // 一站自己的文件大到连同框架的、人物的过了上限：通不过，说的是那一站的合计，别的站不受连累；正好到上限算合格
    const withS3 = (bytes: number) => split((id, was) => (id === 's3' ? bytes : was));
    expect(fontScopeReport(withS3(160_641)).fails).toEqual(['某人的s3首次打开要下载的字体合计有 368,641 字节，超过了上限 368,640']);
    expect(fontScopeReport(withS3(160_640)).fails).toEqual([]);
    // 点开才下载的那些，哪一站的都不算在里面
    expect(fontScopeReport(split(undefined, 300_000)).fails).toEqual([]);
  });
});
