// 核对原话的工具：npm run itinerary:copies。
// 公历的行迹（itinerary.json 里写了 dating: "gregorian" 的）里，每一个日子的原话是照一份存下来的抄本抄的。这个工具对着那些抄本查：
// 原话（先照 copyReads 把那一份认错的字换成印本的）是不是一字不差地在它的抄本里——整句在一份里，或者前后两截各在两份里；
// head 是不是原话前面最近的那一行日子。然后一条一条印出来：找到、照 copyReads 换过以后找到、没有找到、不引（notShown）。
// 怎么比，见 tests/support/itineraryCopies.ts；说明见 docs/data-spec.md“行迹·第二种纪日”。
//
// **它是制作的人在自己的机器上跑的：不在 npm run check 里，发布的流程也不跑**——存下来的抄本不进仓库，别的机器上没有它们。
// 它是一个测试文件，因为这个项目是靠 vitest 在 Node 里跑 TypeScript 的。只有 npm run itinerary:copies（vitest --mode copies）才做；
// 要是哪一版的 vitest 不把 --mode 交到 import.meta.env.MODE 里，设环境变量 COPIES=1 也算。
//
// 环境变量：
//   ITINERARY_COPIES        存着抄本的文件夹（绝对路径，或者相对项目的根目录）。里面各层文件夹里的 .txt 文件都算：一份抄本照它的文件名找
//                           （“tb-1801-05”就是哪一层里的 tb-1801-05.txt），同名的几份里用晚存下来的那一份（照文件的修改时间）；
//                           原话不在那一份里、在早先的一份里的，照样算找到，单子里另说一句。没有给的时候，工具说一句、什么也不做。
//   ITINERARY_COPIES_INDEX  可以不给。一份索引（JSON：{ "抄本 id": "相对那个文件夹的路径" }，或者 { "copies": { … } }）：写着的照它取。
//
// 有一句原话没有找到（或者没有它的抄本的文件、copyReads 写的那一份里没有、head 不在原话前面、head 和原话之间还夹着一行日子）的时候
// 这一项通不过，印出来的单子里说是哪几条；“head 在原话前面，认不出是不是最近的一行日子”的、原话不在晚存的那一份里的，只列出来，
// 要用眼睛看一眼。索引里写着、文件夹里却没有的文件也说出来（不用它，照文件名找）。

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Itinerary } from '../../src/domain/itinerary';
import { ITINERARY_FILE } from '../content/itineraryRules';
import { checkCopies, copiesFailed, copiesReport, indexNotUsed } from '../support/itineraryCopies';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const CHECKING = import.meta.env.MODE === 'copies' || env.COPIES === '1';

/** 项目的根目录：这个文件在 tests/tools/ 里，往上两层。 */
const ROOT = new URL('../../', import.meta.url);
const at = (path: string): URL => new URL(path, ROOT);
const utf8 = new TextDecoder();
const readText = (url: URL): string => utf8.decode(readFileSync(url)).replace(/^﻿/u, '');
/** 环境变量里的一个路径：绝对的照它，别的相对项目的根目录。 */
const given = (path: string): URL => (/^([a-zA-Z]:[\\/]|\/)/u.test(path) ? new URL(`file:///${path.replace(/\\/gu, '/').replace(/^\/+/u, '')}`) : at(path.replace(/\\/gu, '/')));

/** 文件夹里各层的 .txt 文件：相对这个文件夹的路径 → 文件里的字；另记下每个文件是什么时候存下来的（修改时间）。 */
function readPages(folder: URL): { pages: Record<string, string>; saved: Record<string, number> } {
  const pages: Record<string, string> = {};
  const saved: Record<string, number> = {};
  const names = readdirSync(folder, { recursive: true })
    .map((name) => name.replace(/\\/gu, '/'))
    .filter((name) => name.endsWith('.txt'))
    .sort();
  for (const name of names) {
    const url = new URL(name.split('/').map(encodeURIComponent).join('/'), folder);
    pages[name] = readText(url);
    saved[name] = statSync(url).mtimeMs;
  }
  return { pages, saved };
}

describe.skipIf(!CHECKING)('核对原话（npm run itinerary:copies）', () => {
  it('每一份公历行迹的每一个日子：原话在它的抄本里，head 是原话前面最近的一行日子', { timeout: 120_000 }, () => {
    const say = (line: string): void => console.log(line);
    const where = env.ITINERARY_COPIES;
    if (where === undefined || where === '') {
      say('[核对原话] 没有给存着抄本的文件夹（环境变量 ITINERARY_COPIES）：什么也没有做。');
      return;
    }
    const folder = given(where.endsWith('/') || where.endsWith('\\') ? where : `${where}/`);
    if (!existsSync(folder)) throw new Error(`[核对原话] ITINERARY_COPIES 写的文件夹找不到：${where}`);
    const { pages, saved } = readPages(folder);
    const indexFile = env.ITINERARY_COPIES_INDEX;
    const read = indexFile === undefined || indexFile === '' ? {} : (JSON.parse(readText(given(indexFile))) as Record<string, unknown>);
    const index = (typeof read.copies === 'object' && read.copies !== null ? read.copies : read) as Record<string, string>;
    say(`[核对原话] 抄本的文件夹里有 ${Object.keys(pages).length} 个 .txt 文件${indexFile ? `；索引里有 ${Object.keys(index).length} 份` : ''}。`);
    for (const line of indexNotUsed(index, pages)) say(`[核对原话] ${line}`);

    const folders = readdirSync(at('content/figures/'), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    let checked = 0;
    const failed: string[] = [];
    for (const name of folders) {
      const file = `content/figures/${name}/${ITINERARY_FILE}`;
      if (!existsSync(at(file))) continue;
      const itinerary = JSON.parse(readText(at(file))) as Itinerary;
      if (itinerary.dating !== 'gregorian') continue;
      checked += 1;
      const findings = checkCopies(itinerary, pages, index, saved);
      say(`[核对原话] ${file}：`);
      for (const line of copiesReport(findings)) say(`  ${line}`);
      failed.push(...copiesFailed(findings).map((item) => `${file} ${item.where}`));
    }
    if (checked === 0) say('[核对原话] 没有哪位人物的行迹是公历纪日的：没有要核对的。');
    expect(failed, '有原话没有在它的抄本里找到，或者 head 不是原话前面最近的那一行日子（单子见上面印出来的）').toEqual([]);
  });
});
