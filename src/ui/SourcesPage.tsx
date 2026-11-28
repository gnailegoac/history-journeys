// “来源”页（#/sources）的架子：一栏字立在页面正中，没有沙盘栏；位置那一行、标题马上就有。
// 页面上的话和列出来的每一条在另一段程序里（SourcesBody.tsx，连同 sourcesText.ts），读者打开这一页才下载，
// 不随页面一打开就下载；还没到的时候标题下面是一句“加载中…”，没取到是另一句，请读者刷新网页（回首页再点进来也是再取一次；
// 网站发了新的一版以后旧的那一段程序不在了，只有刷新才取得到）。读屏软件会把换进去的这一句念出来（role="status"）。

import { homeHref } from '../app/router';
import { useLoaded } from '../app/useLoaded';
import { warmStill } from '../stage/engines';
import { PageTitle } from './PageTitle';
import { SITE_TITLE, SOURCES_LABEL, pageTitle } from './text';

export function SourcesPage() {
  const body = useLoaded('', () => import('./SourcesBody'));
  return (
    <main className="plain-page sources">
      <nav className="crumbs" aria-label="位置">
        <a href={homeHref}>{SITE_TITLE}</a>
      </nav>
      <PageTitle documentTitle={pageTitle(SOURCES_LABEL)}>{SOURCES_LABEL}</PageTitle>
      {body.state === 'ready' ? (
        // 放图片的程序（定格图的沙盘）是用到才取的一小块：别的页面一打开就去要，这一页没有沙盘栏，一打开不要。
        // 这一页自己的东西有了回话再要（onRead）：读者从这里到首页、人物页、一站的时候它已经在了——那几页的沙盘的数据这一页大半读过，
        // 到了那里才要它的话，头一张图片要多等它一个来回。没取到不要紧，沙盘栏一摆上还会再要。
        <body.value.SourcesBody onRead={warmStill} />
      ) : (
        <p className="quiet" role="status">
          {body.state === 'error' ? '这一页没能读出来。刷新一下网页再试。' : '加载中…'}
        </p>
      )}
    </main>
  );
}
