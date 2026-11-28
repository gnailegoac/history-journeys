// 地址栏里 # 后面的那一截怎么读成“哪一页”。单放一个文件，不引 react：用到时才下载的小块（src/ui/dive.ts）也要读地址，
// 它要是引 ./router.ts（那里有 react 的钩子），打包的工具会把 React 的核心从页面的程序里单拆成一个文件。

export type Route =
  | { page: 'home' }
  | { page: 'sources' }
  | { page: 'figure'; figureId: string }
  | { page: 'stop'; figureId: string; stopId: string };

export function parseHash(hash: string): Route {
  const parts = hash
    .replace(/^#/, '')
    .split('/')
    .filter((part) => part !== '')
    .map(safeDecode);
  if (parts.length === 0) return { page: 'home' };
  if (parts.length === 1) return parts[0] === 'sources' ? { page: 'sources' } : { page: 'figure', figureId: parts[0] };
  return { page: 'stop', figureId: parts[0], stopId: parts[1] };
}

function safeDecode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}
