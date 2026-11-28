// 读者是不是刚从全程沙盘潜到这一座沙盘。这两样留在页面的程序里（沙盘栏一摆就问）；潜的规矩和先后在 ./dive.ts，是用到时才下载的一小块。

/** 最近一次潜完换过去的是哪一座沙盘、什么时候：那一站的头一张图片据此淡着出来。 */
export const arrival = { key: '', at: 0 };

/** 读者是不是刚从全程沙盘潜到这一座沙盘（三秒以内）。 */
export function cameByDive(key: string): boolean {
  return arrival.key === key && Date.now() - arrival.at < 3000;
}
