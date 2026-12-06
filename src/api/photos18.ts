import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

/**
 * photos18.com：自建 CMS。列表在根路径 `/`（`?page=N&per-page=100`，100 张/页），
 * 卡片 `#videos .card`，缩略 `/images/node/…avif`，真实比例写在卡片的
 * `padding-top: X%` 行内样式里。搜索是 `?search=词`。
 * 详情 `/v/{id}` 一次给全原图 `img.photos18.com/images/image/…avif`。
 */
export function isPhotos18() {
  return /(^|\.)photos18\.com$/.test(location.hostname)
}

/** 帖子是 `/v/{id}`（id 大小写混合） */
const POST_PATH_RE = /^\/v\/[a-z0-9]+\/?$/i

export function isPhotos18Post() {
  return isPhotos18() && POST_PATH_RE.test(location.pathname)
}

export function isPhotos18List() {
  return isPhotos18() && !POST_PATH_RE.test(location.pathname)
}

/**
 * 翻页参数 `?page=N`；搜索词放 `?search=`（沿用根路径）。
 */
function listUrl(page: number, tags: string | null) {
  const url = new URL(location.href)
  url.searchParams.delete('tags')
  const word = (tags ?? '').trim()
  if (word) {
    url.searchParams.set('search', word)
    url.searchParams.delete('page')
  } else {
    if (page > 1) url.searchParams.set('page', String(page))
    else url.searchParams.delete('page')
  }
  return url.href
}

function parseCards(doc: Document): Post[] {
  return [...doc.querySelectorAll<HTMLElement>('#videos .card')].flatMap(card => {
    const link = card.querySelector<HTMLAnchorElement>('a.visited[href]')
    const href = link?.getAttribute('href') ?? ''
    const id = href.match(/^\/v\/([a-z0-9]+)/i)?.[1]
    if (!id) return []

    const img = card.querySelector<HTMLImageElement>('img')
    const rawPreview = img?.getAttribute('src') || img?.getAttribute('data-src') || ''
    if (!/\/images\/node\//.test(rawPreview)) return []

    // 卡片容器 `padding-top: X%` 就是真实高宽比
    const pct = Number(card.querySelector<HTMLElement>('div[style*="padding-top"]')?.style.paddingTop.replace('%', '')) || 150
    const width = 600
    const height = Math.round(width * pct / 100)

    const title = card.querySelector('.card-body a')?.textContent?.trim() ?? ''

    return [{
      id,
      postView: href,
      previewUrl: new URL(rawPreview, location.origin).href,
      // 原图地址只在详情页里（img.photos18.com），列表阶段留空由 detail() 补齐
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
      fileExt: 'avif',
      // 末尾不能是 `.数字` 形式，否则 downloadFile 的 /\.\w+$/ 会误判为已有扩展名
      fileDownloadName: `photos18 ${id} ${title}`.slice(0, 90),
      fileDownloadText: '[avif]',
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
 * 一篇图集。详情一次给全 `img.photos18.com/images/image/…avif?N` 原图
 * （实测 138 张），尾查询串去重后剥掉；`/images/node/` 是相关推荐缩略，排除。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const source = `${location.origin}/v/${id}`
  const resp = await fetch(source)
  if (!resp.ok) return {}
  const doc = new DOMParser().parseFromString(await resp.text(), 'text/html')

  const seen = new Set<string>()
  const images: PostImage[] = []
  for (const img of [...doc.querySelectorAll<HTMLImageElement>('img')]) {
    const raw = img.getAttribute('data-src') || img.getAttribute('src') || ''
    // 只收图床原图；/images/node/ 是站内相关推荐缩略
    if (!/^https?:\/\/img\.photos18\.com\/images\/image\//.test(raw)) continue
    const fileUrl = raw.split('?')[0]
    if (seen.has(fileUrl)) continue
    seen.add(fileUrl)
    images.push({ fileUrl, previewUrl: fileUrl, width: 0, height: 0 })
  }

  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        tags: [...doc.querySelectorAll('label.badge')]
          .map(el => el.textContent?.trim() ?? '')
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

export const photos18: MultiImageAdapter = {
  is: isPhotos18List,
  posts: fetchPosts,
  detail: fetchDetail,
}
