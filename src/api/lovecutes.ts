import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

/**
 * lovecutes：自建 CMS。列表 16 条/页（`/page/N/`，`/sort/new/page/N/` 也可），
 * 卡片 `article.excerpt` → `a[data-content-link]`（`/article/{id}/`），
 * 封面懒加载在 `data-original-src`。详情内页分页 `/article/{id}/page/N/`，
 * 每页约 10 张 `item-image__img`，图序按文件名字典序（1,10,100…），全量分摊在各页。
 */
export function isLovecutes() {
  return /(^|\.)lovecutes\.com$/.test(location.hostname)
}

/** 帖子是 `/article/{id}/`（含 `/page/N/` 内页）；语言前缀 `/en/`、`/ja/` 不接管 */
const POST_PATH_RE = /^\/article\/\d+\/(?:page\/\d+\/?)?$/

export function isLovecutesPost() {
  return isLovecutes() && POST_PATH_RE.test(location.pathname)
}

export function isLovecutesList() {
  return isLovecutes() && !POST_PATH_RE.test(location.pathname)
}

/**
 * WordPress 式路径翻页 `/page/N/`，沿用当前路径只替换页码段；
 * 首页是最新一屏没有分页，翻页基址落到 `/sort/new/`；搜索是 `/search?q=词`。
 */
function listUrl(page: number, tags: string | null) {
  const word = (tags ?? '').trim()
  if (word) return `${location.origin}/search?q=${encodeURIComponent(word)}`

  let path = location.pathname
  if (path === '/') path = '/sort/new/'
  path = path.replace(/\/page\/\d+\/?$/, '/')
  if (page > 1) {
    path = `${path.endsWith('/') ? path : `${path}/`}page/${page}/`
  }
  return `${location.origin}${path}`
}

function parseCards(doc: Document): Post[] {
  // 卡片锚点在首页是 `a[data-homepage-media]`、列表页是 `article.excerpt` 内的
  // `a.imgbox`，共同点是 `data-content-link` + `title` 属性，统一按锚点解析
  const seen = new Set<string>()
  const cards: Post[] = []
  for (const link of [...doc.querySelectorAll<HTMLAnchorElement>('a[data-content-link]')]) {
    const href = link.getAttribute('href') ?? ''
    const id = href.match(/\/article\/(\d+)\//)?.[1]
    if (!id || seen.has(id)) continue
    seen.add(id)

    const img = link.querySelector<HTMLImageElement>('img')
    const previewUrl = img?.getAttribute('data-original-src')
      || img?.getAttribute('data-src')
      || img?.getAttribute('src')
      || ''
    if (!/\/static\/images\//.test(previewUrl) || /timg\.gif/.test(previewUrl)) continue

    // 锚点上的 title 属性就是完整标题（含 N=P 张数）
    const title = link.getAttribute('title')?.trim() || link.textContent?.trim() || ''
    if (!title) continue
    const width = Number(img?.getAttribute('width')) || 300
    const height = Number(img?.getAttribute('height')) || 200

    cards.push({
      id,
      postView: href,
      previewUrl: new URL(previewUrl, location.origin).href.split('?')[0],
      // 原图地址只在详情页里，列表阶段留空由 detail() 补齐
      fileUrl: '',
      tags: [],
      rating: 'e',
      mediaCount: Number(/(\d+)\s*P\b/.exec(title)?.[1] ?? 0),
      // Vue 2 不追踪观察后新增的属性，多图字段必须在列表阶段就存在
      images: [],
      width,
      height,
      aspectRatio: width / height,
      createdAt: null,
      title,
      fileExt: 'jpg',
      // 末尾不能是 `.数字` 形式，否则 downloadFile 的 /\.\w+$/ 会误判为已有扩展名
      fileDownloadName: `lovecutes ${id} ${title}`.slice(0, 90),
      fileDownloadText: '[jpg]',
    } as any)
  }
  return cards
}

async function fetchPosts(page: number, tags: string | null): Promise<Post[]> {
  const resp = await fetch(listUrl(page, tags))
  if (!resp.ok) return []
  return parseCards(new DOMParser().parseFromString(await resp.text(), 'text/html'))
}

/* ---------------------------------- 详情页 --------------------------------- */

let detailCache: { id: string; data: MultiImageDetail } | null = null

/** 收一页正文图；懒加载在 `data-original-src`，占位符 `timg.gif` 要挡掉 */
function parseDetailImages(doc: Document): PostImage[] {
  const seen = new Set<string>()
  const images: PostImage[] = []
  for (const img of [...doc.querySelectorAll<HTMLImageElement>('img.item-image__img')]) {
    const raw = img.getAttribute('data-original-src')
      || img.getAttribute('data-src')
      || img.getAttribute('src')
      || ''
    if (!/\/static\/images\//.test(raw) || /timg\.gif/.test(raw)) continue
    const fileUrl = new URL(raw, location.origin).href.split('?')[0]
    if (seen.has(fileUrl)) continue
    seen.add(fileUrl)
    const width = Number(img.getAttribute('width')) || 0
    const height = Number(img.getAttribute('height')) || 0
    images.push({ fileUrl, previewUrl: fileUrl, width, height })
  }
  return images
}

/**
 * 一篇图集。内页 `/page/N/` 每页约 10 张；分页块逐页给出链接，
 * 从第 2 页起顺序抓，直到某页没有新图（超过总页数时站点回 200 但内容重复）。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const source = `${location.origin}/article/${id}/`
  const resp = await fetch(source)
  if (!resp.ok) return {}
  const doc = new DOMParser().parseFromString(await resp.text(), 'text/html')
  const images = parseDetailImages(doc)

  for (let n = 2; n <= 60; n++) {
    const r = await fetch(`${location.origin}/article/${id}/page/${n}/`)
    if (!r.ok) break
    const pageImages = parseDetailImages(new DOMParser().parseFromString(await r.text(), 'text/html'))
    // 无新图即翻完（站点对越界页返回第 1 页内容）
    if (!pageImages.length) break
    const before = images.length
    const seen = new Set(images.map(i => i.fileUrl))
    images.push(...pageImages.filter(i => !seen.has(i.fileUrl)))
    if (images.length === before) break
  }

  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        tags: [...doc.querySelectorAll('.article-tags a, a[href^="/type/"]')]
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

export const lovecutes: MultiImageAdapter = {
  is: isLovecutesList,
  posts: fetchPosts,
  detail: fetchDetail,
}
