// 每一种整套的时代样式的沙盘上摆得了哪几种摆件：样式给它写了题签抬多高的那几种。
// 一种摆件的抬高只从一处来：按种类写死的数（StageStyle.stripLift），或者照那一样东西自己算的（StageStyle.kinds）。
// 哪一处都没有写的种类，题签没有地方落（抬高是 0，压在模型里面），造它的程序也多半不是给这种样式的：校验（规则 13）不让它摆上这种样式的沙盘。
// 这里一开头就照登记表（src/stage/styles.ts）把整套的样式都取来——同 tests/stage/support/styles.ts 一样的取法，取的是页面上沙盘拿到的那一份。

import { STYLES } from '../../src/stage/styles';
import type { StageStyle } from '../../src/stage/three/internal';

/** 这种样式的沙盘上摆得了的摆件：stripLift 里写了数的，和 kinds 里写了的，照写的先后。 */
export function liftableKinds(style: Pick<StageStyle, 'stripLift' | 'kinds'>): string[] {
  return [...Object.keys(style.stripLift), ...Object.keys(style.kinds ?? {})];
}

const rows = await Promise.all(STYLES.flatMap((row) => (row.load ? [row.load().then(({ style }): [string, readonly string[]] => [row.id, liftableKinds(style)])] : [])));

/** 样式的名字 → 它的沙盘上摆得了的摆件。只有整套的样式（站点沙盘能写的）。 */
export const STYLE_LIFTS: Readonly<Record<string, readonly string[]>> = Object.fromEntries(rows);
