import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

/**
 * hotgirlchina.com：WP 博客（预览站）。列表白名单接管：`/`、`/page/{N}/`、
 * `/category/{slug}/`、`/tag/{slug}/`（均含翻页），卡片是 `.featured-image` 里
 * 相邻的 `img.card-thumbnail`（alt 即标题）+ `a.post-thumbnail-link`。
 * 搜索 `?s=` 可用；tag 搜索映射到 `/tag/{词}/`。
 * 详情 `.entry-content .photo-gallery a.gallery-link` href 即全尺寸图，无内页
 * 分页一次给全（标题 photos 数是网盘包主体，页面给几张算几张）。
 */
export function isHotgirlchina() {
  return location.hostname === 'hotgirlchina.com'
}

/**
 * 列表路径白名单（帖子是任意 slug 根路径，黑名单列不全，反过来列白名单）：
 * `/`、`/page/{N}/`、`/category/{slug}/(page/{N}/)`、`/tag/{slug}/(page/{N}/)`。
 */
const LIST_PATH_RE = /^\/(?:|page\/\d+\/?|(?:category|tag)\/[^/]+(?:\/page\/\d+\/?)?)\/?$/

export function isHotgirlchinaList() {
  return isHotgirlchina() && LIST_PATH_RE.test(location.pathname)
}

export function isHotgirlchinaPost() {
  return isHotgirlchina() && !LIST_PATH_RE.test(location.pathname)
}

/** 列表基址：当前路径去掉翻页段 */
function listBase() {
  return location.pathname.replace(/\/page\/\d+\/?$/, '/')
}

function listUrl(page: number, tags: string | null) {
  const url = new URL(location.href)
  url.searchParams.delete('page')
  url.searchParams.delete('paged')

  let pathname = listBase()
  const word = (tags ?? '').trim()
  if (word) {
    pathname = `/tag/${encodeURIComponent(word)}/`
    url.search = ''
  }

  if (page > 1) pathname = `${pathname.replace(/\/$/, '')}/page/${page}/`

  url.pathname = pathname
  return url.href
}

function parseCards(doc: Document): Post[] {
  return [...doc.querySelectorAll<HTMLElement>('.featured-image')].flatMap(box => {
    const link = box.querySelector<HTMLAnchorElement>('a.post-thumbnail-link[href]')
    const img = box.querySelector<HTMLImageElement>('img.card-thumbnail')
    const href = link?.getAttribute('href') ?? ''
    const previewUrl = img?.getAttribute('src') ?? ''
    if (!href || !/\/wp-content\/uploads\/galleries\/.+\.(?:jpe?g|webp|png)$/i.test(previewUrl)) return []

    const title = img?.getAttribute('alt')?.trim() || link.getAttribute('aria-label')?.trim() || ''
    // id 用 slug 路径（详情抓取靠它拼地址）
    const id = href.replace(/^\/|\/$/g, '')

    return [{
      id,
      postView: `${location.origin}/${id}/`,
      previewUrl: new URL(previewUrl, location.origin).href,
      // 原图地址只在详情页里，列表阶段留空由 detail() 补齐
      fileUrl: '',
      tags: [],
      rating: 'e',
      mediaCount: Number(/\((\d+)\s*photos?\)/i.exec(title)?.[1] ?? 0),
      // Vue 2 不追踪观察后新增的属性，多图字段必须在列表阶段就存在
      images: [],
      width: 1024,
      height: 1536,
      aspectRatio: 1024 / 1536,
      createdAt: null,
      title,
      fileExt: previewUrl.split('.').pop() ?? 'jpg',
      // 末尾不能是 `.数字` 形式，否则 downloadFile 的 /\.\w+$/ 会误判为已有扩展名
      fileDownloadName: `hgc ${title}`.slice(0, 90),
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
 * 一篇图集的预览全图。`.photo-gallery a.gallery-link` 的 href 即全尺寸
 * （无内页分页，一次给全；无 photo-gallery 的帖子视为无预览）。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const source = `${location.origin}/${id}/`
  const resp = await fetch(source)
  if (!resp.ok) return {}
  const doc = new DOMParser().parseFromString(await resp.text(), 'text/html')

  const seen = new Set<string>()
  const images: PostImage[] = []
  for (const a of [...doc.querySelectorAll<HTMLAnchorElement>('.photo-gallery a.gallery-link[href]')]) {
    const fileUrl = new URL(a.getAttribute('href')!, location.origin).href
    if (!/\.(?:jpe?g|png|webp)$/i.test(fileUrl) || seen.has(fileUrl)) continue
    seen.add(fileUrl)
    images.push({ fileUrl, previewUrl: fileUrl, width: 0, height: 0 })
  }

  const rawTitle = doc.querySelector('h1.entry-title')?.textContent?.trim() ?? ''

  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        tags: [...doc.querySelectorAll('a[rel="tag"]')]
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

export const hotgirlchina: MultiImageAdapter = {
  is: isHotgirlchinaList,
  posts: fetchPosts,
  detail: fetchDetail,
}
