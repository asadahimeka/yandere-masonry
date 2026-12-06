import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

/**
 * taotu.org：静态生成站（首页=最新页）。列表翻页是递减编号 `./page-N.html`
 * （首页「页次 Y/Y」里 Y 是当前页=总页数，`page-1.html` 是最老一页），
 * 因此应用第 P 页对应站点页码 `Y + 1 - P`。卡片在 `#MainContent_piclist`，
 * 缩略 320×480 直出。详情 `#MainContent_piclist` 的 `a[data-fancybox]`
 * href 即原图（`0001onfqud.jpg` 这类带随机串的全图）。
 */
export function isTaotu() {
  return location.hostname === 'taotu.org'
}

/**
 * 帖子是 `/{栏目}/{系列}/{NNNNN-slug}/`（≥2 段路径）；列表是 `/`、`/popular/`、
 * `/m/`、`/page-N.html`（全部 ≤1 段）。
 */
const POST_PATH_RE = /^\/[^/]+\/[^/]+\/(?:[^/]+\/)?$/

export function isTaotuPost() {
  return isTaotu() && POST_PATH_RE.test(location.pathname)
}

export function isTaotuList() {
  return isTaotu() && !POST_PATH_RE.test(location.pathname)
}

/** 列表基址：当前路径去掉页码段 */
function listBase() {
  return location.pathname.replace(/\/page-\d+\.html$/, '/')
}

/** 站点总页数（从首页「页次 Y/Y」解析），模块内缓存 */
let totalPages = 0

function parseCards(doc: Document): Post[] {
  const piclist = doc.querySelector('#MainContent_piclist')
  if (!piclist) return []
  return [...piclist.children].flatMap(item => {
    const link = item.querySelector<HTMLAnchorElement>('a[href]')
    const href = link?.getAttribute('href') ?? ''
    const img = item.querySelector<HTMLImageElement>('img')
    const previewUrl = img?.getAttribute('src') || ''
    if (!href || !/^https?:\/\/res\.taotu\.org\/.*\/thumbnail\//.test(previewUrl)) return []

    const title = item.querySelector('h2')?.textContent?.trim() || img?.getAttribute('alt') || ''
    // id 用完整路径（详情抓取靠它拼地址）
    const id = href.replace(/^https?:\/\/[^/]+/, '').replace(/^\/|\/$/g, '')

    return [{
      id,
      postView: href,
      previewUrl,
      // 原图地址只在详情页里，列表阶段留空由 detail() 补齐
      fileUrl: '',
      tags: [],
      rating: 'e',
      mediaCount: Number(/(\d+)\s*P\b/i.exec(title)?.[1] ?? 0),
      // Vue 2 不追踪观察后新增的属性，多图字段必须在列表阶段就存在
      images: [],
      width: 320,
      height: 480,
      aspectRatio: 320 / 480,
      createdAt: null,
      title,
      fileExt: 'jpg',
      // 末尾不能是 `.数字` 形式，否则 downloadFile 的 /\.\w+$/ 会误判为已有扩展名
      fileDownloadName: `taotu ${title}`.slice(0, 90),
      fileDownloadText: '[jpg]',
    } as any]
  })
}

/**
 * 应用第 P 页 → 站点页码 `Y + 1 - P`（首页=Y 最新，page-1.html 最老）。
 * 首次翻页前先取一次首页把 Y 缓存下来。
 */
async function fetchPosts(page: number, _tags: string | null): Promise<Post[]> {
  const base = listBase()
  if (page <= 1) {
    const resp = await fetch(`${location.origin}${base}`)
    if (!resp.ok) return []
    const doc = new DOMParser().parseFromString(await resp.text(), 'text/html')
    totalPages = Number(/页次\s*(\d+)\s*\/\s*(\d+)/.exec(doc.body?.textContent ?? '')?.[2] ?? 0)
    return parseCards(doc)
  }

  // 总页数未知（用户直接深翻）时先补一次首页
  if (!totalPages) await fetchPosts(1, null)

  const sitePage = totalPages + 1 - page
  // 越过最老一页（page-1.html）即无更多内容
  if (sitePage < 1) return []
  const resp = await fetch(`${location.origin}${base}page-${sitePage}.html`)
  if (!resp.ok) return []
  return parseCards(new DOMParser().parseFromString(await resp.text(), 'text/html'))
}

/* ---------------------------------- 详情页 --------------------------------- */

let detailCache: { id: string; data: MultiImageDetail } | null = null

/**
 * 一篇图集。`#MainContent_piclist` 里 `a[data-fancybox]` 的 href 是全图
 * （缩略 320×480 在内部 img 上），一次给全，无懒加载。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const source = `${location.origin}/${id}/`
  const resp = await fetch(source)
  if (!resp.ok) return {}
  const doc = new DOMParser().parseFromString(await resp.text(), 'text/html')
  const piclist = doc.querySelector('#MainContent_piclist')
  if (!piclist) return {}

  const seen = new Set<string>()
  const images: PostImage[] = []
  for (const a of [...piclist.querySelectorAll<HTMLAnchorElement>('a[data-fancybox]')]) {
    const fileUrl = a.getAttribute('href') ?? ''
    // 只收全图（缩略图路径带 /thumbnail/，原图同目录无该段）
    if (!/^https?:\/\/res\.taotu\.org\/.+\.(?:jpg|png|webp)$/i.test(fileUrl) || /\/thumbnail\//.test(fileUrl)) continue
    if (seen.has(fileUrl)) continue
    seen.add(fileUrl)
    const thumb = a.querySelector('img')?.getAttribute('src') ?? fileUrl
    images.push({ fileUrl, previewUrl: thumb, width: 0, height: 0 })
  }

  const rawTitle = doc.querySelector('h1')?.textContent?.trim() ?? ''

  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        tags: [],
        source,
        images,
        title: rawTitle || (doc.querySelector('title')?.textContent?.trim() ?? ''),
      }
    : {}

  detailCache = { id, data }
  return data
}

/* --------------------------------- 适配器导出 -------------------------------- */

export const taotu: MultiImageAdapter = {
  is: isTaotuList,
  posts: fetchPosts,
  detail: fetchDetail,
}
