// 沙盘适配层的入口，给拍照的那一页（./dev/harness.ts）和测试用：页面用的几处（./engines.ts）都从这里转出去，另带着定格图的沙盘本身。
// 页面的文件不引这个文件，引 ./engines.ts：这里静态引着定格图的沙盘，页面引了它，那一小块就回到页面一打开就下载的程序里
//（tests/build/dist-size.test.ts 守着：定格图的沙盘是单独的一块）。
// 取沙盘程序、取题签那一小块、取定格图的沙盘的几处（loadStageEngine、labelsFor、loadStillEngine）原来就写在这个文件里，2026-11-28 搬到了 ./engines.ts。
// 别处的注释说“src/stage/index.ts 的 loadStageEngine”“那一句动态 import 在 src/stage/index.ts”的，说的就是那边的那几处：从这里引照样引得到。

export * from './engines';
/** 定格图的沙盘本身（拍照的那一页、测试直接用它）。 */
export { stillEngine } from './still';
