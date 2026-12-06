import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

/**
 * hotgirl.asia：WP PsyPlay 主题。列表 48 条/页（卡片 251×376 竖版），
 * 翻页 `/page/N/`；`?s=` 搜索返回 500，站点搜索实际不可用。
 * 详情图集是 blogger 图床的站内代理 `cdn.hotgirl.asia/img/b/{base64id}/s0/{file}`，
 * URL 里已带 `s0`（即原图档），无需改写；大图集按 `?num=N` 内页分页，20 张/页。
 */
export function isHotgirl() {
  return location.hostname === 'hotgirl.asia'
}

/**
 * 帖子是 `/{slug}/`（单段路径）；排除栏目（`/genre/`）、标签、WP 系统路径。
 */
const POST_PATH_RE = /^\/(?!page\/|genre\/|tag\/|category\/|author\/|wp-json|wp-admin|20\d\d\/)[^/?]+\/?$/

export function isHotgirlPost() {
  return isHotgirl() && POST_PATH_RE.test(location.pathname)
}

export function isHotgirlList() {
  return isHotgirl() && !POST_PATH_RE.test(location.pathname)
}

/**
 * WordPress 路径翻页 `/page/N/`，沿用当前路径只替换页码段。
 */
function listUrl(page: number) {
  const url = new URL(location.href)
  url.searchParams.delete('page')
  url.searchParams.delete('tags')
  let pathname = url.pathname.replace(/\/page\/\d+\/?$/, '/')
  if (page > 1) {
    pathname = `${pathname.endsWith('/') ? pathname : `${pathname}/`}page/${page}/`
  }
  url.pathname = pathname
  return url.href
}

function parseCards(doc: Document): Post[] {
  return [...doc.querySelectorAll<HTMLAnchorElement>('a.ml-mask')].flatMap(link => {
    const href = link.getAttribute('href') ?? ''
    if (!/^https?:\/\/hotgirl\.asia\/[^/]+/.test(href)) return []
    const img = link.querySelector<HTMLImageElement>('img.mli-thumb')
    const previewUrl = img?.getAttribute('src') || img?.getAttribute('data-src') || ''
    if (!/^https?:/.test(previewUrl)) return []

    const id = href.replace(/^https?:\/\/[^/]+\//, '').replace(/\/$/, '')
    const title = link.querySelector('h2')?.textContent?.trim() || link.getAttribute('oldtitle') || ''
    const mediaCount = Number(link.querySelector('.mli-eps i')?.textContent ?? 0)

    return [{
      id,
      postView: href,
      previewUrl,
      // 原图地址只在详情页里，列表阶段留空由 detail() 补齐
      fileUrl: '',
      tags: [],
      rating: 'e',
      mediaCount,
      // Vue 2 不追踪观察后新增的属性，多图字段必须在列表阶段就存在
      images: [],
      width: 251,
      height: 376,
      aspectRatio: 251 / 376,
      createdAt: null,
      title,
      fileExt: 'jpg',
      // 末尾不能是 `.数字` 形式，否则 downloadFile 的 /\.\w+$/ 会误判为已有扩展名
      fileDownloadName: `hotgirl ${id} ${title}`.slice(0, 90),
      fileDownloadText: '[jpg]',
    } as any]
  })
}

/**
 * 站点偶发掐断请求，失败后小睡重试一次。
 */
async function getHtml(url: string): Promise<Document | null> {
  for (let i = 0; i < 2; i++) {
    const resp = await fetch(url)
    if (resp.ok) return new DOMParser().parseFromString(await resp.text(), 'text/html')
    if (i === 0) await new Promise(resolve => setTimeout(resolve, 1500))
  }
  return null
}

async function fetchPosts(page: number, _tags: string | null): Promise<Post[]> {
  const doc = await getHtml(listUrl(page))
  return doc ? parseCards(doc) : []
}

/* ---------------------------------- 详情页 --------------------------------- */

let detailCache: { id: string; data: MultiImageDetail } | null = null

/** 详情图集的内页分页是 `?num=N`，首页面（不带参数）算第 1 页 */
const IMG_RE = /cdn\.hotgirl\.asia\/img\/b\//

/** 从一页详情 HTML 里收全部图集原图 */
function parseDetailImages(doc: Document): PostImage[] {
  const seen = new Set<string>()
  const images: PostImage[] = []
  for (const img of [...doc.querySelectorAll<HTMLImageElement>('img')]) {
    const fileUrl = img.getAttribute('src') || img.getAttribute('data-src') || ''
    if (!IMG_RE.test(fileUrl) || seen.has(fileUrl)) continue
    seen.add(fileUrl)
    images.push({ fileUrl, previewUrl: fileUrl, width: 0, height: 0 })
  }
  return images
}

/**
 * 一篇图集。图集在正文 `mvi-images` 容器；20 张/页，`?num=N` 翻内页
 * （实测 2187P 的帖有 110 页），按分页块给出的最大页码依次抓全。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const source = `${location.origin}/${id}/`
  const doc = await getHtml(source)
  if (!doc) return {}
  const images = parseDetailImages(doc)

  // 分页块里最大的 ?num=N 就是总页数
  const maxNum = Math.max(1, ...[...doc.querySelectorAll('a[href*="?num="]')]
    .map(a => Number(/num=(\d+)/.exec(a.getAttribute('href') ?? '')?.[1] ?? 0)))

  for (let n = 2; n <= maxNum; n++) {
    const r = await getHtml(`${source}?num=${n}`)
    if (!r) break
    images.push(...parseDetailImages(r))
  }

  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        tags: [...doc.querySelectorAll('a[rel="tag"]')]
          .map(a => a.textContent?.trim() ?? '')
          .filter(Boolean),
        source,
        images,
        // 页面没有 h1，标题取 og:title 并截掉站点名后缀
        title: (doc.querySelector('meta[property="og:title"]')?.getAttribute('content') ?? '')
          .replace(/\s*-\s*Share\s*erotic.*$/i, '')
          .trim()
          || (doc.querySelector('title')?.textContent?.trim() ?? ''),
      }
    : {}

  detailCache = { id, data }
  return data
}

/* --------------------------------- 适配器导出 -------------------------------- */

export const hotgirl: MultiImageAdapter = {
  is: isHotgirlList,
  posts: fetchPosts,
  detail: fetchDetail,
}
