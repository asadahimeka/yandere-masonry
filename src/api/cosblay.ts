import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

/**
 * cosblay.com：WP GeneratePress 写真站（裸域与 www 同站）。
 * 列表 32 篇/页，`article[id^=post-] .post-image a img`（cosblay.com 域缩略），
 * 标题 `.entry-title`；翻页 `/page/{N}`。
 * 搜索 `?s=` 返回 404，改走 REST `/wp-json/wp/v2/posts?search={词}&_embed=1`
 * （内嵌 featuredmedia 给缩略）。
 * 详情 `/{id}.html`，`.entry-content` 里 c1.cosblay.com 原图一次给全（实测 20 张）；
 * 正文末尾的 wp-show-posts 推荐图在 cosblay.com 主域 + `-NNNxNNN` 后缀，按域名过滤。
 */
export function isCosblay() {
  return /(^|\.)cosblay\.com$/.test(location.hostname)
}

/** 帖子是 `/{id}.html`；首页、栏目、`/page/N`、搜索页都是列表。 */
const POST_PATH_RE = /^\/\d+\.html\/?$/

export function isCosblayPost() {
  return isCosblay() && POST_PATH_RE.test(location.pathname)
}

export function isCosblayList() {
  return isCosblay() && !POST_PATH_RE.test(location.pathname)
}

/** 列表基址：当前路径去掉翻页段 */
function listBase() {
  return location.pathname.replace(/\/page\/?\d*\/?$/, '/')
}

function listUrl(page: number) {
  if (page <= 1) return `${location.origin}${listBase()}`
  return `${location.origin}${listBase().replace(/\/$/, '')}/page/${page}/`
}

function parseCards(doc: Document): Post[] {
  return [...doc.querySelectorAll<HTMLElement>('article[id^="post-"]')].flatMap(article => {
    const link = article.querySelector<HTMLAnchorElement>('.post-image a[href]')
    const href = link?.getAttribute('href') ?? ''
    const img = link?.querySelector<HTMLImageElement>('img')
    const previewUrl = img?.getAttribute('src') ?? ''
    if (!href || !/^https?:\/\/.+\.(?:jpe?g|png|webp)$/i.test(previewUrl)) return []

    const id = /\/(\d+)\.html/.exec(href)?.[1] ?? ''
    if (!id) return []
    const title = article.querySelector('.entry-title')?.textContent?.trim() ?? ''
    const width = Number(img.getAttribute('width')) || 1024
    const height = Number(img.getAttribute('height')) || 1536

    return [{
      id,
      postView: href,
      previewUrl,
      // 原图地址只在详情页里，列表阶段留空由 detail() 补齐
      fileUrl: '',
      tags: [],
      rating: 'e',
      mediaCount: 0,
      // Vue 2 不追踪观察后新增的属性，多图字段必须在列表阶段就存在
      images: [],
      width,
      height,
      aspectRatio: width / height,
      createdAt: null,
      title,
      fileExt: 'webp',
      // 末尾不能是 `.数字` 形式，否则 downloadFile 的 /\.\w+$/ 会误判为已有扩展名
      fileDownloadName: `cosblay ${id} ${title}`.slice(0, 90),
      fileDownloadText: '[webp]',
    } as any]
  })
}

/* ------------------------------ REST 搜索结果 ------------------------------ */

interface RestPost {
  id: number
  link: string
  title?: { rendered?: string }
  date?: string
  _embedded?: { 'wp:featuredmedia'?: Array<{ source_url?: string; media_details?: { sizes?: Record<string, { source_url?: string }> } }> }
}

function decodeHtml(s: string): string {
  return new DOMParser().parseFromString(s, 'text/html').documentElement.textContent ?? ''
}

function parseRestPosts(items: RestPost[]): Post[] {
  return items.flatMap(item => {
    const id = String(item.id)
    const href = item.link || `${location.origin}/${id}.html`
    const media = item._embedded?.['wp:featuredmedia']?.[0]
    const sizes = media?.media_details?.sizes
    const previewUrl = sizes?.medium_large?.source_url || sizes?.large?.source_url || sizes?.medium?.source_url || media?.source_url || ''
    if (!/^https?:\/\/.+\.(?:jpe?g|png|webp)$/i.test(previewUrl)) return []
    const title = decodeHtml(item.title?.rendered ?? '')
    const createdAt = item.date ? new Date(item.date).getTime() : null

    return [{
      id,
      postView: href,
      previewUrl,
      fileUrl: '',
      tags: [],
      rating: 'e',
      mediaCount: 0,
      images: [],
      width: 1024,
      height: 1536,
      aspectRatio: 1024 / 1536,
      createdAt,
      title,
      fileExt: 'webp',
      fileDownloadName: `cosblay ${id} ${title}`.slice(0, 90),
      fileDownloadText: '[webp]',
    } as any]
  })
}

async function fetchPosts(page: number, tags: string | null): Promise<Post[]> {
  const word = (tags ?? '').trim()
  if (word) {
    // ?s= 返回 404，走 REST 搜索；REST 分页 page 参数同样可用
    const url = `${location.origin}/wp-json/wp/v2/posts?search=${encodeURIComponent(word)}&_embed=1&per_page=32&page=${page}`
    const resp = await fetch(url)
    if (!resp.ok) return []
    return parseRestPosts(await resp.json())
  }
  const resp = await fetch(listUrl(page))
  if (!resp.ok) return []
  return parseCards(new DOMParser().parseFromString(await resp.text(), 'text/html'))
}

/* ---------------------------------- 详情页 --------------------------------- */

let detailCache: { id: string; data: MultiImageDetail } | null = null

/**
 * 一篇图集。正文 `.entry-content` 里 `c1.cosblay.com` 的图即全尺寸原图；
 * 末尾 wp-show-posts 推荐图在 cosblay.com 主域，按域名区分过滤。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const source = `${location.origin}/${id}.html`
  const resp = await fetch(source)
  if (!resp.ok) return {}
  const doc = new DOMParser().parseFromString(await resp.text(), 'text/html')
  const content = doc.querySelector('.entry-content')
  if (!content) return {}

  const seen = new Set<string>()
  const images: PostImage[] = []
  for (const img of [...content.querySelectorAll<HTMLImageElement>('img')]) {
    const fileUrl = img.getAttribute('src') || ''
    // 只要 c1.cosblay.com 原图；主域的 -NNNxNNN 推荐图跳过
    if (!/^https?:\/\/c\d+\.cosblay\.com\/.+\.(?:jpe?g|png|webp)$/i.test(fileUrl) || seen.has(fileUrl)) continue
    seen.add(fileUrl)
    images.push({ fileUrl, previewUrl: fileUrl, width: 0, height: 0 })
  }

  const rawTitle = decodeHtml(doc.querySelector('h1')?.textContent?.trim()
    || doc.querySelector('title')?.textContent?.trim() || '')

  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        tags: [...doc.querySelectorAll('a[href*="/tag/"]')]
          .map(a => a.textContent?.trim() ?? '')
          .filter(Boolean),
        source,
        images,
        title: rawTitle,
      }
    : {}

  detailCache = { id, data }
  return data
}

/* --------------------------------- 适配器导出 -------------------------------- */

export const cosblay: MultiImageAdapter = {
  is: isCosblayList,
  posts: fetchPosts,
  detail: fetchDetail,
}
