import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

/**
 * emonl.com：WP（知更鸟 begin 主题，REST 关闭）。列表 WP 标准翻页 `/page/N/`，
 * 卡片 `article.post-item-list`（`a.sc` + 500×750 缩略）服务端直出。
 * 详情 `.entry-content` 一次给全 `cdn2.emonl.com` 原图；`?s=` 搜索 500，tagSearch 关闭。
 */
export function isEmonl() {
  return /(^|\.)emonl\.com$/.test(location.hostname)
}

/** 帖子是 `/{id}.html` */
const POST_PATH_RE = /^\/\d+\.html\/?$/

export function isEmonlPost() {
  return isEmonl() && POST_PATH_RE.test(location.pathname)
}

export function isEmonlList() {
  return isEmonl() && !POST_PATH_RE.test(location.pathname)
}

/** WordPress 路径翻页 `/page/N/`，沿用当前路径只替换页码段 */
function listUrl(page: number) {
  const url = new URL(location.href)
  url.searchParams.delete('tags')
  let pathname = url.pathname.replace(/\/page\/\d+\/?$/, '/')
  if (page > 1) {
    pathname = `${pathname.endsWith('/') ? pathname : `${pathname}/`}page/${page}/`
  }
  url.pathname = pathname
  return url.href
}

function parseCards(doc: Document): Post[] {
  return [...doc.querySelectorAll<HTMLElement>('article.post-item-list')].flatMap(article => {
    const link = article.querySelector<HTMLAnchorElement>('a[href*=".html"][rel="bookmark"]')
    const href = link?.getAttribute('href') ?? ''
    const id = href.match(/\/(\d+)\.html/)?.[1]
    if (!id) return []

    // 卡片有两种形态：figure 里带 <img>，或 a.thumbs-back 用 background-image
    // （注意 url("…") 捕获结果可能带引号，先剥掉）
    const img = article.querySelector<HTMLImageElement>('img')
    const previewUrl = img?.getAttribute('src') || img?.getAttribute('data-original')
      || /url\(([^)]+)\)/.exec(article.querySelector<HTMLElement>('a.thumbs-back')?.style.backgroundImage ?? '')?.[1]?.trim().replace(/^['"]|['"]$/g, '')
      || ''
    if (!/^https?:\/\/.+\/thumbnail\//.test(previewUrl)) return []

    const title = article.querySelector('h2.grid-title a')?.textContent?.trim()
      || img?.getAttribute('alt') || ''

    return [{
      id,
      postView: href,
      previewUrl,
      // 原图地址只在详情页里（cdn2.emonl.com），列表阶段留空由 detail() 补齐
      fileUrl: '',
      tags: [],
      rating: 'e',
      mediaCount: 0,
      // Vue 2 不追踪观察后新增的属性，多图字段必须在列表阶段就存在
      images: [],
      width: 500,
      height: 750,
      aspectRatio: 500 / 750,
      createdAt: null,
      title,
      fileExt: 'jpg',
      // 末尾不能是 `.数字` 形式，否则 downloadFile 的 /\.\w+$/ 会误判为已有扩展名
      fileDownloadName: `emonl ${id} ${title}`.slice(0, 90),
      fileDownloadText: '[jpg]',
    } as any]
  })
}

async function fetchPosts(page: number, _tags: string | null): Promise<Post[]> {
  const resp = await fetch(listUrl(page))
  if (!resp.ok) return []
  return parseCards(new DOMParser().parseFromString(await resp.text(), 'text/html'))
}

/* ---------------------------------- 详情页 --------------------------------- */

let detailCache: { id: string; data: MultiImageDetail } | null = null

/**
 * 一篇图集。`.entry-content` 的 `img[src]` 一次给全 `cdn2.emonl.com` 原图
 * （实测 40 张，jpg/webp 混合）；正文外的推荐位与 `thli.lmgmi.com` 站标已按容器排除。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const source = `${location.origin}/${id}.html`
  const resp = await fetch(source)
  if (!resp.ok) return {}
  const doc = new DOMParser().parseFromString(await resp.text(), 'text/html')
  const entry = doc.querySelector('.entry-content')
  if (!entry) return {}

  const seen = new Set<string>()
  const images: PostImage[] = []
  for (const img of [...entry.querySelectorAll<HTMLImageElement>('img')]) {
    const fileUrl = img.getAttribute('src') || img.getAttribute('data-original') || ''
    // 只收图床原图，挡掉站标与外站图
    if (!/^https?:\/\/cdn\d*\.emonl\.com\/.+\.(?:jpg|png|webp)$/i.test(fileUrl)) continue
    if (seen.has(fileUrl)) continue
    seen.add(fileUrl)
    images.push({ fileUrl, previewUrl: fileUrl, width: 0, height: 0 })
  }

  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        tags: [...entry.querySelectorAll<HTMLAnchorElement>('a[href*="/tag/"]')]
          .map(a => a.textContent?.trim() ?? '')
          .filter(Boolean),
        source,
        images,
        title: doc.querySelector('h1')?.textContent?.trim()
          || (doc.querySelector('title')?.textContent?.trim() ?? ''),
      }
    : {}

  detailCache = { id, data }
  return data
}

/* --------------------------------- 适配器导出 -------------------------------- */

export const emonl: MultiImageAdapter = {
  is: isEmonlList,
  posts: fetchPosts,
  detail: fetchDetail,
}
