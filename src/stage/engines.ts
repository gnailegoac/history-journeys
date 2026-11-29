// 沙盘适配层里页面用的那一半：取沙盘程序、取定格图的沙盘的几处。页面只从这里、types.ts 和 overlay 取东西
//（./index.ts 把这里的都转出去，另带着定格图的沙盘本身：那是给拍照的那一页和测试用的，页面的文件不引它）。
// 这个文件要保持很小：沙盘程序（three.js 和造沙盘的代码）用动态 import 加载，没有沙盘的页面不会下载它。
// “这个浏览器能不能画立体的沙盘”（probeWebgl）是直接带上的：它很小，不碰 three，而且正是在沙盘程序下载之前要用。
// 定格图的沙盘（src/stage/still）是单独的一小块：有沙盘栏的页面一打开就去要（warmStill，src/main.tsx 叫），沙盘栏一摆上再叫一遍
//（src/ui/StagePane.tsx），“来源”页等自己的东西读到了也叫一遍（src/ui/SourcesBody.tsx：那一页一打开不要它，读者从那里到别的页面时它要已经在了）；
// 到了以后记在这里，取它的那一处（loadStillEngine）从此不用等。
// 它的样式表由这里引：留在页面一打开就读的那一份里。

import { FAMILIES } from './families';
import { labelsIn } from './overlay/strips';
import type { LabelKitMaker } from './overlay/types';
import { chooseScale } from './scale';
import '../styles/still.css';
import { STYLES, labelKind } from './styles';
import type { StyleRow } from './styles';
import type { StageEngine } from './types';

export { probeWebgl } from './support';

/** 定格图的沙盘：那一小块到了以后记在这里。 */
let still: StageEngine | undefined;
/** 正在路上的那一趟（头一回没取到的话，连同它自己再取的那一回）；两回都没取到就忘掉，下一回再取。 */
let stillOnTheWay: Promise<StageEngine> | undefined;
/**
 * 那一小块头一回没取到，隔这么久（毫秒）自己再取一回：和一张图片取不到的时候隔的一样长（./still/engine.ts 的 RETRY_AFTER_MS——
 * 那个数在那一小块里面，这里引不得，另写一遍；tests/unit/still-chunk.test.ts 守着两个数一样）。
 */
export const STILL_AGAIN_MS = 400;
const askStill = () => import('./still');
const fetchStill = (): Promise<StageEngine> =>
  (stillOnTheWay ??= askStill()
    // 网断了一下的时候，等着它的那一栏不用为它先说“没有图片”：歇一下再取一回，还取不到才算没取到
    .catch(() => new Promise((go) => setTimeout(go, STILL_AGAIN_MS)).then(askStill))
    .then(
      // 比例尺取多长（./scale.ts）从这里交进去：页面的程序里有一处用着它，它那个文件才留在页面的程序里，
      // 不然它被那一小块和沙盘程序共用，打包的工具会把它另拆成一个文件（沙盘程序就成了两个文件；tests/build/dist-size.test.ts 守着）。
      (got) => (got.provideScale(chooseScale), (still = got.stillEngine)),
      (reason) => {
        stillOnTheWay = undefined;
        throw reason;
      },
    ));

/** 先把定格图的沙盘那一小块要来：到了、正在路上的时候什么也不做；没取到（两回都没取到）不要紧（不说什么），用到它的时候、下一回叫这里的时候再取。 */
export const warmStill = (): void => void fetchStill().catch(() => {});

/** 另一种题签（平着的纸条）的那一小块程序交出来的东西：给一层题签造一份。 */
type Slips = LabelKitMaker;

/**
 * 写着 style 这种样式的沙盘，题签要是另一种（样式的登记表那一行写了 labels: 'slip'），取它的那一小块程序；是竖着的纸条就什么也不取（undefined）。
 * 那一小块只引页面的程序里本来就有的东西，什么时候去要都行。头一回没取到，自己马上再取一次（网断了一下的时候，读者不用为它按“再试一次”）；
 * 两回都没取到才拒绝：页面照“沙盘没能摆出来”办，读者点“再试一次”的时候重新取（又是最多两回）。
 * rows、load 不写就是登记表和真的那一块（测试交编出来的表和假的取法）。
 */
export function labelsFor(style: string | undefined, rows: readonly StyleRow[] = STYLES, load: () => Promise<{ slipKit: Slips }> = () => import('./overlay/slips')): Promise<Slips> | undefined {
  return labelKind(style, rows) === 'slip'
    ? load()
        .catch(() => load())
        .then((got) => got.slipKit)
    : undefined;
}

/**
 * 给一个沙盘程序套上“题签是哪一种”：它每摆一座沙盘，先把那一小块程序记在容器上，题签层挂上去的时候照它造、照它摆（./overlay/strips.ts 的 labelsIn）。
 * 竖着的纸条（slips 是 undefined）原样交回，什么也不套。
 */
function labelled(engine: StageEngine, slips: Slips | undefined): StageEngine {
  return slips ? { ...engine, create: (container, table, options) => (labelsIn(container, slips), engine.create(container, table, options)) } : engine;
}

/**
 * 取得沙盘程序。第一次调用时才下载它的代码。style 是要摆的那座沙盘的样式（场景文件里写的）：它的题签是另一种的话，那一小块程序和沙盘程序一起取。
 * 全程沙盘另有一小块程序，摆全程沙盘时才下载：怎么取在这里交给沙盘程序（这一句动态 import 要是写在沙盘程序里面，
 * 打包的工具会把页面的程序拆成两个文件；tests/build/dist-size.test.ts 守着）。
 * 按家分块的零件也是这样交进去的：登记表在 ./families.ts。时代样式也是：登记表在 ./styles.ts。
 * 样式那一小块不在这里先要：它引着沙盘程序，赶在沙盘程序前头去要它的话，沙盘程序没取到的那一回会被它再要一遍
 * （tests/e2e/pane-stills.spec.ts 里“沙盘程序头一次没取到”那一条守着：没取到的那一回只要过一次）。
 * 沙盘一摆就自己照登记表去取（src/stage/three/view.ts 的 build）：那时沙盘程序刚到，样式和地形文件一起在路上，不多等一个来回。
 */
export async function loadStageEngine(style?: string, rows?: readonly StyleRow[], load?: () => Promise<{ slipKit: Slips }>): Promise<StageEngine> {
  const [{ engine, provideFamilies, provideRouteLevel, provideStyles }, slips] = await Promise.all([import('./three/engine'), labelsFor(style, rows, load)]);
  provideRouteLevel(() => import('./three/routeLevel'));
  provideFamilies(FAMILIES);
  provideStyles(STYLES);
  return labelled(engine, slips);
}

/**
 * 定格图的沙盘。它那一小块到了以后（平常页面一打开就要来了），哪一种题签都不等：交回的是一个已经兑现的 Promise；
 * 还没到，等它到；没取到（头一回没取到的，隔 STILL_AGAIN_MS 自己再取过一回了），拒绝（页面照“这一次不放图片”办，读到另一小节、网又通了再叫一次这里，重新取）。
 * 竖着的纸条的沙盘：里面就是定格图的沙盘本身（和没有另一种题签的时候一样快）。
 * style 的意思同上，题签是另一种的：那一小块程序这时去取，不等它——交出去的沙盘每摆一座，把“那一小块到了、记在这个容器上了”交给那一座（StageOptions.labels）：
 * 图片马上摆，题签到了再摆上去；没取到，那一座的 named 拒绝，页面说“沙盘没能摆出来”、给“再试一次”，点了再叫一次这里，重新取。
 * rows、load 同 labelsFor（测试交编出来的表和假的取法）；上面那一个也一样。
 */
export function loadStillEngine(style?: string, rows?: readonly StyleRow[], load?: () => Promise<{ slipKit: Slips }>): Promise<StageEngine> {
  const slips = labelsFor(style, rows, load);
  // 一座也没有摆、它就没取到的那一回：不让浏览器报“未处理的错误”
  slips?.catch(() => {});
  const wrap = (own: StageEngine): StageEngine => (slips ? { ...own, create: (container, table, options) => own.create(container, table, { ...options, labels: slips.then((kit) => labelsIn(container, kit)) }) } : own);
  return still ? Promise.resolve(wrap(still)) : fetchStill().then(wrap);
}
