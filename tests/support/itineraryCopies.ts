// 核对原话：公历的行迹里，每一个日子的原话（text）是不是一字不差地在它那一份存下来的抄本里，head 是不是原话前面最近的那一行日子
//（head 和原话之间还夹着一行日子的通不过：规则 22 把 head 里的日子当成定下来的，head 抄错了一条，只有这里查得出来）。
// 说明见 docs/data-spec.md“行迹·第二种纪日”的“核对原话的工具”。用它的是 tests/tools/itinerary-copies.test.ts（npm run itinerary:copies，
// 制作的人在自己的机器上跑，不在 npm run check 里）和它自己的测试（tests/content/itineraryGregorianTool.test.ts，对着编出来的几页抄本）。
// 全是纯函数：抄本是交进来的“文件名 → 文件里的字”，这里不读磁盘。存下来的抄本本身不进仓库。
//
// “一字不差”是这样比的：连着的空白（连换行）算一个空格，方括号里的页码（“[207]”）不算，别的一个字不让；
// 比以前先照 copyReads 把那一份认错的字换成印本的。一句话要两份拼起来才全的（copy 写了两个），前后两截各在一份里、在一个空格处接上也算找到。

import type { Itinerary, ItineraryAlso, ItineraryCopy, ItineraryMoment } from '../../src/domain/itinerary';

/** 存下来的抄本：相对那个文件夹的路径（用“/”分隔，如“first/tb-1801-05.txt”）→ 文件里的字。 */
export type SavedPages = Readonly<Record<string, string>>;

/** 连着的空白算一个空格，方括号里的页码不算。 */
export const plainText = (written: string): string => written.replace(/\[\d+\]/gu, '').replace(/\s+/gu, ' ').trim();

/** 一份抄本照行排好：每一行从第几个字起。 */
interface Doc {
  text: string;
  lines: { at: number; line: string }[];
}

function docOf(raw: string): Doc {
  const lines: Doc['lines'] = [];
  let text = '';
  for (const piece of raw.split(/\r?\n/u)) {
    const line = plainText(piece);
    if (line === '') continue;
    if (text !== '') text += ' ';
    lines.push({ at: text.length, line });
    text += line;
  }
  return { text, lines };
}

/** 照 copyReads 把那一份认错的字换成印本的；那一份里找不到的认错的写法另列出来（missing）。 */
function withReads(doc: Doc, reads: readonly { copy: string; print: string }[]): { doc: Doc; missing: string[] } {
  if (reads.length === 0) return { doc, missing: [] };
  const seen = reads.map(() => false);
  const lines: Doc['lines'] = [];
  let text = '';
  for (const item of doc.lines) {
    let line = item.line;
    reads.forEach((read, i) => {
      const wrong = plainText(read.copy);
      if (wrong !== '' && line.includes(wrong)) {
        seen[i] = true;
        line = line.split(wrong).join(plainText(read.print));
      }
    });
    if (text !== '') text += ' ';
    lines.push({ at: text.length, line });
    text += line;
  }
  let changed: Doc = { text, lines };
  const missing: string[] = [];
  // 认错的那几个字跨着行尾的：在整篇里换，后面各行的位置跟着挪
  reads.forEach((read, i) => {
    if (seen[i]) return;
    const [wrong, right] = [plainText(read.copy), plainText(read.print)];
    const from = wrong === '' ? -1 : changed.text.indexOf(wrong);
    if (from < 0) {
      missing.push(read.copy);
      return;
    }
    const shift = right.length - wrong.length;
    changed = { text: `${changed.text.slice(0, from)}${right}${changed.text.slice(from + wrong.length)}`, lines: changed.lines.map((item) => (item.at > from ? { at: Math.max(from, item.at + shift), line: item.line } : item)) };
  });
  return { doc: changed, missing };
}

const allIndexes = (hay: string, needle: string): number[] => {
  const out: number[] = [];
  for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + 1)) out.push(i);
  return out;
};
const lineAt = (doc: Doc, pos: number): number => {
  let [lo, hi] = [0, doc.lines.length - 1];
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (doc.lines[mid].at <= pos) lo = mid;
    else hi = mid - 1;
  }
  return lo;
};

const WEEKDAY = '(?:Sonntags?|Montags?|Dienstags?|Dienst\\.|Mittwochs?|Mittw\\.|Mitwochs|Donnerstags?|Donnerst\\.|Donst\\.|Freitags?|Freytags?|Freit:|Sonnabends?|Sonabend|Samstags?)';
const MONTH = '(?:Jan|Jän|Febr?|Mär|Mar|Merz|Apr|Mai|May|Jun|Jul|Aug|Sept?|Oct|Okt|Nov|De[cz]|Dcbr|Xbr|7br|8br|9br|Janvier|Février|Mars|Avril|Juin|Juillet|Août|Aoust|Aout|Septembre|Octobre|Novembre|Décembre)';
const ENTRY = /^(\d{1,2})\.(\)|\s|$)/u; // “4. Früh von Zistadt …”
const ENTRY_WORD = /^(?:d\.|den|Den|D\.|Am|am)\s*(\d{1,2})(?:ten|sten|te|\.)?(\s|$|\))/u; // “d. 13 nach Yindorf …”“Den 15ten September.”
const ENTRY_BARE = /^(\d{1,2})\s+[A-ZÄÖÜa-zäöü]/u; // “20 Zu Hause.”
const STARTS_WEEKDAY = new RegExp(`^${WEEKDAY}[ ,.]`, 'u');
const LETTER_NUMBER = /^\d{1,2}\/\d{1,5}[a-z]?\.$/u;
const DATE_LINE = new RegExp(`(\\d{1,2})\\s*(?:ten|sten|te)?\\.?\\s*${MONTH}|${MONTH}[a-zäé]*\\.?\\s*(\\d{1,2})\\b`, 'u');
/** 年谱这样的书里，一年一年的题头：head 单写着一个年份（“1802”）的，对的是原话前面最近的那一行以年份开头的字。 */
const YEAR_HEAD = /^(1[5-9]\d\d)\.?$/u;
const STARTS_YEAR = /^(1[5-9]\d\d)(?!\d)/u;

/** 日记里一条开头的日子是几日（“4.”“d. 13”“Den 15ten”“20 Zu Hause.”）；不是这样开头的给 null。 */
function entryDay(line: string): number | null {
  const found = ENTRY.exec(line) ?? ENTRY_WORD.exec(line) ?? ENTRY_BARE.exec(line);
  return found ? Number(found[1]) : null;
}

/**
 * 一行是不是“一行日子”：日记里是一条开头的日子（“4.”“d. 13”“Den 15ten September.”，或者一行以星期几开头），
 * 书信和别的书里是一封信的号码（“12/301.”）、一行短的带着日和月的字（信上的日期），或者一行短的以星期几开头的字。
 */
function headLike(line: string, diary: boolean): boolean {
  if (diary) {
    if (ENTRY.test(line) || ENTRY_WORD.test(line) || STARTS_WEEKDAY.test(line)) return true;
    const bare = ENTRY_BARE.exec(line);
    return bare !== null && Number(bare[1]) >= 1 && Number(bare[1]) <= 31;
  }
  return LETTER_NUMBER.test(line) || (line.length <= 90 && DATE_LINE.test(line)) || (line.length <= 60 && STARTS_WEEKDAY.test(line));
}

/** 各个文件是什么时候存下来的（路径 → 一个数，大的晚；工具交的是文件的修改时间）。同名的两份里用晚存的那一份。 */
export type SavedTimes = Readonly<Record<string, number>>;

/**
 * 一份抄本的 id 对着哪几个文件，照先用哪一个排：索引里写着的在最前；别的照文件名找，同名的几份里晚存下来的在前
 *（saved 里没有写时间的、时间一样的，路径排在后面的在前）。头一个是用的那一份；后面的只在头一个里找不到原话的时候才看，找到了要说出来。
 */
export function filesOf(id: string, pages: SavedPages, index: Readonly<Record<string, string>> = {}, saved: SavedTimes = {}): string[] {
  const named = Object.keys(pages)
    .filter((path) => path.replace(/^.*\//u, '').replace(/\.txt$/u, '') === id)
    .sort((a, b) => (saved[b] ?? 0) - (saved[a] ?? 0) || (a < b ? 1 : a > b ? -1 : 0));
  const first = index[id];
  return first !== undefined && Object.hasOwn(pages, first) ? [first, ...named.filter((path) => path !== first)] : named;
}

/** 一句原话在抄本里找得怎么样。 */
export interface PassageFinding {
  /** whole 整句在一份里；reads 照 copyReads 换过以后在一份里；pieces 前后两截各在两份里；missing 没有找到；no-file 没有这一份抄本的文件。 */
  found: 'whole' | 'reads' | 'pieces' | 'missing' | 'no-file';
  /** 在哪个文件里找到的（两截的是两个）。 */
  files: string[];
  /** 同名的几份里，原话不在晚存的那一份里、是在早先的一份里找到的：晚存的那一份是哪个文件（没有这回事的不写）。 */
  notInLater?: string;
  /** copyReads 里写的认错的写法，那一份里没有的。 */
  readsMissing: string[];
  /**
   * head：nearest 是原话前面最近的那一行日子；before 在原话前面，只是它和原话之间认不出别的一行日子，或者它比认得出的都近（要用眼睛看一眼）；
   * not-nearest 它和原话之间还有一行日子；not-found 原话前面没有它；none 没有写 head。
   */
  head: 'nearest' | 'before' | 'not-nearest' | 'not-found' | 'none';
  /** head 不是最近的时候，夹在中间的那一行。 */
  between?: string;
}

/** 一句原话（一个日子的 text，或者一条 also）在它的抄本里找得怎么样。diary 是这一份是不是一个月的日记（一行日子的认法不一样）。 */
export function findPassage(
  passage: { text: string; head?: string; copy?: ItineraryMoment['copy'] },
  reads: readonly { copy: string; print: string }[],
  pages: SavedPages,
  options: { index?: Readonly<Record<string, string>>; diary?: boolean; oneMonth?: boolean; saved?: SavedTimes } = {},
): PassageFinding {
  const how = { diary: options.diary ?? false, oneMonth: options.oneMonth ?? false };
  const ids = passage.copy === undefined ? [] : Array.isArray(passage.copy) ? [...passage.copy] : [passage.copy];
  const text = plainText(passage.text);
  const candidates = ids.map((id) => filesOf(id, pages, options.index, options.saved));
  const none: PassageFinding = { found: 'no-file', files: [], readsMissing: [], head: passage.head === undefined ? 'none' : 'not-found' };
  if (candidates.every((files) => files.length === 0)) return none;
  let readsMissing: string[] = [];
  for (const files of candidates) {
    for (const file of files) {
      const base = docOf(pages[file]);
      const { doc, missing } = withReads(base, reads);
      const hits = allIndexes(doc.text, text);
      if (text === '' || hits.length === 0) {
        if (file === files[0]) readsMissing = missing;
        continue;
      }
      const found = reads.length > 0 && allIndexes(base.text, text).length === 0 ? 'reads' : 'whole';
      return { found, files: [file], readsMissing: missing, ...(file === files[0] ? {} : { notInLater: files[0] }), ...headOf(passage.head, text, doc, hits, how) };
    }
  }
  if (candidates.length === 2) {
    for (const [first, second] of [candidates, [...candidates].reverse()]) {
      for (const a of first) {
        for (const b of second) {
          const [docA, docB] = [withReads(docOf(pages[a]), reads).doc, withReads(docOf(pages[b]), reads).doc];
          for (let i = text.length - 1; i > 0; i--) {
            if (text[i] !== ' ') continue;
            const [head, tail] = [text.slice(0, i), text.slice(i + 1)];
            if (!docA.text.includes(head) || !docB.text.includes(tail)) continue;
            // head 在哪一份里都行：先看前一截的那一份，那里没有再看后一截的那一份（两份各缺一角的时候，那一行日子也只在一份里是全的）
            const inFirst = headOf(passage.head, head, docA, allIndexes(docA.text, head), how);
            const where = inFirst.head !== 'not-found' ? inFirst : headOf(passage.head, tail, docB, allIndexes(docB.text, tail), how);
            return { found: 'pieces', files: [a, b], readsMissing: [], ...where };
          }
        }
      }
    }
  }
  return { ...none, found: 'missing', readsMissing };
}

/**
 * head 是不是原话前面最近的那一行日子（原话在这一份里出现几回的，取对得上的那一回）。
 * head 单写着一个年份的（年谱一年一年的题头）：原话前面最近的那一行以年份开头的字，要是这一年——题头下面带着月日的各条是同一年的别的条目，不算夹在中间。
 * 一个月的日记（oneMonth：抄本那一行写了 month）里，一条一条的日子是往后排的：夹在中间、日子比 head 还早的一行不是一条的开头，
 * 是那一条里回头说前几天的一句话（“Am 9. Abends als ich …”写在 11 日那一条里）。
 */
function headOf(head: string | undefined, text: string, doc: Doc, hits: number[], how: { diary: boolean; oneMonth: boolean }): Pick<PassageFinding, 'head' | 'between'> {
  if (head === undefined) return { head: 'none' };
  const wanted = plainText(head);
  const { diary } = how;
  let best: Pick<PassageFinding, 'head' | 'between'> = { head: 'not-found' };
  const year = YEAR_HEAD.exec(wanted)?.[1];
  if (year !== undefined) {
    for (const pos of hits) {
      if (doc.text.lastIndexOf(wanted, pos - 1) < 0) continue;
      const here = lineAt(doc, pos);
      for (let i = pos === doc.lines[here].at ? here - 1 : here; i >= 0; i--) {
        const starts = STARTS_YEAR.exec(doc.lines[i].line)?.[1];
        if (starts === undefined) continue;
        if (starts === year) return { head: 'nearest' };
        best = { head: 'not-nearest', between: doc.lines[i].line.slice(0, 60) };
        break;
      }
    }
    return best;
  }
  const wantedDay = how.oneMonth && diary ? entryDay(wanted) : null;
  for (const pos of hits) {
    const here = lineAt(doc, pos);
    // 原话那一行往前，最近的一行日子（原话就从一行的开头起的：那一行算它自己的那一行日子，只在 head 就是原话开头的时候）
    let near: number | null = null;
    for (let i = here; i >= 0 && i > here - 400; i--) {
      if (!headLike(doc.lines[i].line, diary)) continue;
      if (i === here && pos === doc.lines[i].at && !text.startsWith(wanted)) continue;
      const day = entryDay(doc.lines[i].line);
      if (wantedDay !== null && day !== null && day < wantedDay) continue;
      near = i;
      break;
    }
    const before = doc.text.lastIndexOf(wanted, pos - 1);
    if (before < 0) continue;
    const line = lineAt(doc, before);
    const result: Pick<PassageFinding, 'head' | 'between'> =
      near !== null && near === line ? { head: 'nearest' } : near === null || near < line ? { head: 'before' } : { head: 'not-nearest', between: doc.lines[near].line.slice(0, 60) };
    if (result.head === 'nearest') return result;
    if (best.head === 'not-found' || (best.head === 'not-nearest' && result.head === 'before')) best = result;
  }
  return best;
}

/** 一个日子（或者它的一条 also）核对出来的结果。 */
export interface CopyFinding {
  /** 哪一段的哪一个日子：“t031 end”“t031 wp:某地”，also 的后面加“ also 1”。头一段的 start 是“<头一段> start”。 */
  where: string;
  zh: string;
  /** 找到；照 copyReads 换过以后找到；分两截在两份里找到；没有找到；不引（notShown）；没有这一份抄本的文件。 */
  outcome: 'found' | 'found-after-copyReads' | 'found-in-two' | 'not-found' | 'not-shown' | 'no-file';
  files: string[];
  head: PassageFinding['head'];
  /** 要说的话（没有的是空的）：copyReads 里那一份没有的写法，head 和原话之间夹着的那一行。 */
  note: string;
}

const OUTCOME: Record<PassageFinding['found'], CopyFinding['outcome']> = { whole: 'found', reads: 'found-after-copyReads', pieces: 'found-in-two', missing: 'not-found', 'no-file': 'no-file' };

/**
 * 一份公历行迹的每一个日子（链上的日子只查一回：头一段的 start，各段的 end；路上各处的；每一条 also 另算一条）在抄本里核对出来的结果。
 * 头一段以后各段的 start 这里不读：它同上一段的 end 要一字不差，是规则 22 查的（npm run validate）——只在一段的 start 上改错了的原话，
 * 这个工具看不出来，验收看得出来；两样都跑过才算核对过。
 * index 是“抄本 id → 文件”的索引（可以不给）；saved 是各个文件什么时候存下来的（可以不给：同名的几份里用晚存的那一份）。
 */
export function checkCopies(itinerary: Pick<Itinerary, 'stretches' | 'copies'>, pages: SavedPages, index: Readonly<Record<string, string>> = {}, saved: SavedTimes = {}): CopyFinding[] {
  const rows = new Map<string, ItineraryCopy>((itinerary.copies ?? []).map((row) => [row.id, row]));
  const diaryOf = (copy: ItineraryMoment['copy']): boolean => {
    const id = Array.isArray(copy) ? copy[0] : copy;
    return id !== undefined && (rows.get(id)?.month !== undefined || id.startsWith('tb-'));
  };
  /** 这一份是不是一个月的日记（它那一行写了 month）：里面一条一条的日子往后排。 */
  const oneMonthOf = (copy: ItineraryMoment['copy']): boolean => {
    const id = Array.isArray(copy) ? copy[0] : copy;
    return id !== undefined && rows.get(id)?.month !== undefined;
  };
  const out: CopyFinding[] = [];
  const one = (where: string, zh: string, passage: ItineraryMoment | ItineraryAlso, reads: readonly { copy: string; print: string }[]): void => {
    const result = findPassage(passage, reads, pages, { index, diary: diaryOf(passage.copy), oneMonth: oneMonthOf(passage.copy), saved });
    const notes = [
      ...(result.readsMissing.length > 0 && result.found !== 'no-file' ? [`copyReads 里的“${result.readsMissing.join('”“')}”那一份里没有`] : []),
      ...(result.notInLater !== undefined ? [`同名的几份里，晚存的那一份（${result.notInLater}）里没有这句话，是在早先的一份里找到的`] : []),
      ...(result.head === 'not-nearest' ? [`head 和原话之间还有一行日子：${result.between ?? ''}`] : []),
      ...(result.head === 'not-found' && result.found !== 'missing' && result.found !== 'no-file' ? ['原话前面没有 head 写的那一行'] : []),
    ];
    out.push({ where, zh, outcome: OUTCOME[result.found], files: result.files, head: result.head, note: notes.join('；') });
  };
  const moment = (where: string, value: ItineraryMoment): void => {
    const zh = value.zh ?? '';
    if (value.notShown !== undefined) out.push({ where, zh, outcome: 'not-shown', files: [], head: 'none', note: value.notShown });
    else one(where, zh, value, value.copyReads ?? []);
    value.also?.forEach((also, k) => one(`${where} also ${k + 1}`, zh, also, []));
  };
  itinerary.stretches.forEach((stretch, i) => {
    if (i === 0) moment(`${stretch.id} start`, stretch.start);
    stretch.waypoints?.forEach((point) => point.date && moment(`${stretch.id} wp:${point.name}`, point.date));
    moment(`${stretch.id} end`, stretch.end);
  });
  return out;
}

/** 核对的结果写成几行字（工具印出来的）：先是各样各有几个，再把不是“找到”的、head 要看一眼的一条一条列出来。 */
export function copiesReport(findings: readonly CopyFinding[]): string[] {
  const moments = findings.filter((item) => !/ also \d+$/u.test(item.where));
  const also = findings.filter((item) => / also \d+$/u.test(item.where));
  const many = (list: readonly CopyFinding[], outcome: CopyFinding['outcome']): number => list.filter((item) => item.outcome === outcome).length;
  const heads = moments.filter((item) => item.head !== 'none');
  const lines = [
    `日子 ${moments.length} 个：找到 ${many(moments, 'found')}，照 copyReads 换过以后找到 ${many(moments, 'found-after-copyReads')}，分两截在两份里找到 ${many(moments, 'found-in-two')}，没有找到 ${many(moments, 'not-found')}，没有抄本的文件 ${many(moments, 'no-file')}，不引（notShown）${many(moments, 'not-shown')}`,
    `head 写了 ${heads.length} 个：是原话前面最近的一行日子 ${heads.filter((item) => item.head === 'nearest').length}，在原话前面、要用眼睛看一眼 ${heads.filter((item) => item.head === 'before').length}，不是最近的 ${heads.filter((item) => item.head === 'not-nearest').length}，原话前面没有 ${heads.filter((item) => item.head === 'not-found').length}`,
    `also ${also.length} 条：找到 ${many(also, 'found')}，没有找到 ${many(also, 'not-found')}，没有抄本的文件 ${many(also, 'no-file')}`,
  ];
  const name: Record<CopyFinding['outcome'], string> = { found: '找到', 'found-after-copyReads': '照 copyReads 换过以后找到', 'found-in-two': '分两截在两份里找到', 'not-found': '没有找到', 'not-shown': '不引', 'no-file': '没有抄本的文件' };
  for (const item of findings) {
    const headDoubt = item.head === 'before' ? 'head 在原话前面，认不出它是不是最近的一行日子' : '';
    if (item.outcome === 'found' && item.note === '' && headDoubt === '') continue;
    lines.push(`  ${item.where}（${item.zh}）：${name[item.outcome]}${item.files.length > 0 ? `，在 ${item.files.join(' + ')}` : ''}${[item.note, headDoubt].filter((note) => note !== '').map((note) => `；${note}`).join('')}`);
  }
  return lines;
}

/**
 * 算不算核对通过：每一句原话都找到了（notShown 的不算），copyReads 写的那一份里都有，每一个 head 都在它的原话前面，
 * 而且 head 和原话之间没有夹着另一行日子（夹着的：head 抄的是前面哪一条的，日子就跟着错了）。
 */
export function copiesFailed(findings: readonly CopyFinding[]): CopyFinding[] {
  return findings.filter((item) => item.outcome === 'not-found' || item.outcome === 'no-file' || item.head === 'not-found' || item.head === 'not-nearest' || item.note.startsWith('copyReads'));
}

/** 索引里写着、这个文件夹里却没有的文件（路径写错了，或者指到文件夹外面去了）：工具不用它们，要说出来。 */
export function indexNotUsed(index: Readonly<Record<string, string>>, pages: SavedPages): string[] {
  return Object.entries(index)
    .filter(([, path]) => typeof path !== 'string' || !Object.hasOwn(pages, path))
    .map(([id, path]) => `索引里“${id}”写的“${String(path)}”不是这个文件夹里的 .txt 文件，没有用它（照文件名找）`);
}
