import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

/**
 * cydmyz.com：WP 资源站（ACG 写真/图包）。列表 `/page/{N}`（**无尾斜杠**，20 卡），
 * 卡片 `article.post-item` 的 `a.media-img`（title + `data-bg` 3:2 缩略）。
 * 搜索 `/search/{词}`（翻页无效，只吃第一页）。详情 `article.post-content`
 * 内联图片直出（chenfengcdn.com），有几张算几张——主体是网盘包，故标 partialSupport。
 */
export function isCydmyz() {
  return location.hostname === 'cydmyz.com'
}

/** 帖子是 `/{id}.html`；栏目页与 `/page/N` 都是列表。 */
const POST_PATH_RE = /^\/\d+\.html\/?$/

export function isCydmyzPost() {
  return isCydmyz() && POST_PATH_RE.test(location.pathname)
}

export function isCydmyzList() {
  return isCydmyz() && !POST_PATH_RE.test(location.pathname)
}

/** 列表基址：当前路径去掉翻页段 */
function listBase() {
  return location.pathname.replace(/\/page\/\d+$/, '/')
}

function listUrl(page: number, tags: string | null) {
  const word = (tags ?? '').trim()
  // 搜索页翻页无效（page2 与 page1 同内容），只走第一页
  if (word) return `${location.origin}/search/${encodeURIComponent(word)}`
  if (page <= 1) return `${location.origin}${listBase()}`
  return `${location.origin}${listBase()}page/${page}`
}

function parseCards(doc: Document): Post[] {
  return [...doc.querySelectorAll<HTMLElement>('article.post-item')].flatMap(article => {
    const link = article.querySelector<HTMLAnchorElement>('a.media-img[href]')
    const href = link?.getAttribute('href') ?? ''
    const previewUrl = link?.getAttribute('data-bg') ?? ''
    if (!href || !/^https?:\/\//.test(previewUrl)) return []

    const title = link.getAttribute('title')?.trim() || ''
    const id = href.replace(/^https?:\/\/[^/]+/, '').replace(/^\/|\.html$/g, '')
    if (!/^\d+$/.test(id)) return []

    return [{
      id,
      postView: href,
      previewUrl,
      // 原图地址只在详情页里，列表阶段留空由 detail() 补齐
      fileUrl: '',
      tags: [],
      rating: 'e',
      mediaCount: Number(/\[(\d+)P/.exec(title)?.[1] ?? 0),
      // Vue 2 不追踪观察后新增的属性，多图字段必须在列表阶段就存在
      images: [],
      width: 600,
      height: 400,
      aspectRatio: 600 / 400,
      createdAt: null,
      title,
      fileExt: 'webp',
      // 末尾不能是 `.数字` 形式，否则 downloadFile 的 /\.\w+$/ 会误判为已有扩展名
      fileDownloadName: `cydmyz ${id} ${title}`.slice(0, 90),
      fileDownloadText: '[preview]',
    } as any]
  })
}

async function fetchPosts(page: number, tags: string | null): Promise<Post[]> {
  const resp = await fetch(listUrl(page, tags))
  if (!resp.ok) return []
  return parseCards(new DOMParser().parseFromString(await resp.text(), 'text/html'))
}

/* ---------------------------------- 详情页 --------------------------------- */

let detailCache: { id: string; data: MultiImageDetail } | null = null

/**
 * 一篇帖子的预览图。`article.post-content` 里的 img 即全尺寸直出
 * （预览站语义：标题里 [36P/236MB] 是网盘包主体，页面给几张算几张）。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const source = `${location.origin}/${id}.html`
  const resp = await fetch(source)
  if (!resp.ok) return {}
  const doc = new DOMParser().parseFromString(await resp.text(), 'text/html')
  const content = doc.querySelector('article.post-content')
  if (!content) return {}

  const seen = new Set<string>()
  const images: PostImage[] = []
  for (const img of [...content.querySelectorAll<HTMLImageElement>('img')]) {
    const fileUrl = img.getAttribute('src') || ''
    if (!/^https?:\/\/.+\.(?:jpe?g|png|webp)$/i.test(fileUrl) || seen.has(fileUrl)) continue
    seen.add(fileUrl)
    images.push({ fileUrl, previewUrl: fileUrl, width: 0, height: 0 })
  }

  const rawTitle = doc.querySelector('h1')?.textContent?.trim() ?? ''

  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        tags: [...doc.querySelectorAll('a[href*="/tag/"]')]
          .map(a => a.textContent?.trim() ?? '')
          .filter(Boolean),
        source,
        images,
        title: rawTitle || (doc.querySelector('title')?.textContent?.trim() ?? ''),
      }
    : {}

  detailCache = { id, data }
  return data
}

/* --------------------------------- 适配器导出 -------------------------------- */

export const cydmyz: MultiImageAdapter = {
  is: isCydmyzList,
  posts: fetchPosts,
  detail: fetchDetail,
}
