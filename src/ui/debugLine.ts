// 地址里带 ?debug=1 时沙盘栏里印的那一行读数怎么写。单放一个文件：只有带着 ?debug=1 打开的页面才取它（src/ui/StagePane.tsx），
// 平常的读者不下载这几句。

import type { StageReadout } from '../stage/types';

/**
 * 地址里带 ?debug=1 时沙盘栏里印的一行读数（平板上没有开发者工具，靠它看画质和快慢），如
 * “画质：完整；像素比 2；试画 23 毫秒；移动时每帧 17 毫秒；摆好用了 3.1 秒”。
 * perf 是沙盘程序给的读数（沙盘的替身不给，那就只印最后一段）；readySeconds 是从开始摆到摆好用了几秒。
 */
export function stageDebugLine(perf: StageReadout['perf'], readySeconds: number | null): string {
  const parts: string[] = [];
  if (perf) {
    parts.push(`画质：${perf.tier === 'full' ? '完整' : '减配'}`);
    parts.push(`像素比 ${perf.pixelRatio}`);
    parts.push(perf.trialMs === null ? '还没试画' : `试画 ${Math.round(perf.trialMs)} 毫秒`);
    parts.push(perf.glideMs === null ? '镜头还没移动过' : `移动时每帧 ${Math.round(perf.glideMs)} 毫秒`);
  }
  if (readySeconds !== null) parts.push(`摆好用了 ${readySeconds.toFixed(1)} 秒`);
  return parts.join('；');
}
