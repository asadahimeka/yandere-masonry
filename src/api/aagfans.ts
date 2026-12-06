import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

/**
 * aagfans：WP Flatsome 主题 + Jetpack（Photon）图床。
 *
 * 首页是横幅落地页，真正的列表在 `/gallery-m/`（含 `/page/N/`，`?s=` 搜索可用）；
 * 卡片 `.post-item` 的 `img.wp-post-image` 自带宽高（`fit=3024%2C2016`）。
 * 详情正文图是 `i0.wp.com/...?resize=1020x…` 缩略档，把参数换成 `?ssl=1`
 * 即全尺寸原图（实测 200）。
 */
export function isAagfans() {
  return location.hostname === 'aagfans.net'
}

/**
 * 帖子是 `/{slug}/`；排除已知栏目页（gallery-m、leaks、video 系、页面页等）。
 */
const POST_PATH_RE = /^\/(?!gallery-m\/?$|gallery\/|video\/|leaks\/?$|adults-only-18\/?$|studio-lists\/?$|pay-per-post\/?$|secret-photosets\/?$|korean-model-lists\/?$|profile-m\/?$|login\/?$|logout-m\/?$|vote\/?$|contact\/?$|register\/?$|page\/|tag\/|category\/|author\/|wp-json|wp-admin|cart|my-account|checkout|\?)[^/?]+\/?$/

export function isAagfansPost() {
  return isAagfans() && POST_PATH_RE.test(location.pathname)
}

export function isAagfansList() {
  return isAagfans() && !POST_PATH_RE.test(location.pathname)
}

/**
 * 列表固定走 `/gallery-m/`（首页是落地页没有卡片），翻页 `/page/N/`；
 * 搜索词放 `?s=`，可叠加（`/gallery-m/page/2/?s=x` 未实测，但 WP 原生支持）。
 */
function listUrl(page: number, tags: string | null) {
  const url = new URL('https://aagfans.net/gallery-m/')
  const word = (tags ?? '').trim()
  if (word) url.searchParams.set('s', word)
  if (page > 1) url.pathname += `page/${page}/`
  return url.href
}

function parseCards(doc: Document): Post[] {
  return [...doc.querySelectorAll<HTMLElement>('.post-item')].flatMap(item => {
    const link = item.querySelector<HTMLAnchorElement>('a[href]')
    const href = link?.getAttribute('href') ?? ''
    const id = href.replace(/^https?:\/\/[^/]+/, '').replace(/^\/|\/$/g, '')
    if (!id) return []

    const img = item.querySelector<HTMLImageElement>('img.wp-post-image')
    const previewUrl = img?.getAttribute('src') || img?.getAttribute('data-src') || ''
    if (!/^https?:\/\//.test(previewUrl)) return []

    const title = item.querySelector('h5.post-title a')?.textContent?.trim()
      || img?.getAttribute('alt') || ''
    // 缩略图自带真实宽高（fit=WxH），比例按它声明
    const width = Number(img?.getAttribute('width')) || 1020
    const height = Number(img?.getAttribute('height')) || 765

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
      fileDownloadName: `aagfans ${id} ${title}`.slice(0, 90),
      fileDownloadText: '[webp]',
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

/** Photon 缩略参数（`?resize=WxH&ssl=1`）换 `?ssl=1` 即全尺寸原图 */
function toPhotonOriginal(url: string) {
  if (!/i\d\.wp\.com\//.test(url)) return url
  return `${url.split('?')[0]}?ssl=1`
}

/**
 * 一篇图集。REST 的 content 只有前几张（Jetpack 截断），HTML 正文才有全量图
 * （实测 19 张 vs REST 5 张）；只收 uploads 域的正文图，挡掉 logo/banner。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const source = `${location.origin}/${id}/`
  const resp = await fetch(source)
  if (!resp.ok) return {}
  const doc = new DOMParser().parseFromString(await resp.text(), 'text/html')
  const entry = doc.querySelector('.entry-content, .post-content, article')
  if (!entry) return {}

  const seen = new Set<string>()
  const images: PostImage[] = []
  for (const img of [...entry.querySelectorAll<HTMLImageElement>('img')]) {
    const raw = img.getAttribute('src') || img.getAttribute('data-src') || ''
    if (!/i\d\.wp\.com\/aagfans\.net\/wp-content\/uploads\//.test(raw)) continue
    const fileUrl = toPhotonOriginal(raw)
    if (seen.has(fileUrl)) continue
    seen.add(fileUrl)
    images.push({ fileUrl, previewUrl: raw, width: 0, height: 0 })
  }

  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        tags: [...doc.querySelectorAll('a[rel="tag"], .blog-categories a')]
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

export const aagfans: MultiImageAdapter = {
  is: isAagfansList,
  posts: fetchPosts,
  detail: fetchDetail,
}
