import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

/**
 * buondua：自建 CMS（Bulma 风格）。列表 20 条/页，翻页是偏移参数 `/?start=N`
 * （N=0,20,40…，无 `/page/N`）；卡片 `.items-row[data-id]`，缩略图
 * `cdn.buondua.com` 1024×1535 直出。详情 `/{slug}-{id}?page=N` 内页分页
 * 20 张/页，原图 `i{N}.buondua.com` 直出，标题里带 `( Page N / M )` 总页数。
 */
export function isBuondua() {
  return location.hostname === 'buondua.com'
}

/**
 * 帖子是 `/{slug}-{数字id}`（无尾斜杠）；`/tag/xxx-123` 是双段路径不会命中，
 * `/hot`、`/collection` 不带数字尾也不会命中。
 */
const POST_PATH_RE = /^\/[a-z0-9-]+-\d{3,}\/?$/

export function isBuonduaPost() {
  return isBuondua() && POST_PATH_RE.test(location.pathname)
}

export function isBuonduaList() {
  return isBuondua() && !POST_PATH_RE.test(location.pathname)
}

/** 翻页参数 `start` 是 0 基偏移 */
function listUrl(page: number) {
  return `${location.origin}/?start=${(page - 1) * 20}`
}

function parseCards(doc: Document): Post[] {
  return [...doc.querySelectorAll<HTMLElement>('.items-row[data-id]')].flatMap(item => {
    const id = item.getAttribute('data-id') ?? ''
    const link = item.querySelector<HTMLAnchorElement>('a.item-link')
    const href = link?.getAttribute('href') ?? ''
    if (!id || !href) return []

    const img = item.querySelector<HTMLImageElement>('img')
    const previewUrl = img?.getAttribute('src') || img?.getAttribute('data-src') || ''
    if (!/^https?:\/\//.test(previewUrl)) return []

    // alt 里带张数声明（"Coser@xx: 秘书 (36 photos + 1 video)"）
    const title = (img?.getAttribute('alt') ?? '').replace(/\s*\((\d+)\s*photos[^)]*\)\s*$/, '').trim()

    return [{
      id,
      postView: href,
      previewUrl,
      // 原图地址只在详情页里（在 i{N}.buondua.com 上），列表阶段留空由 detail() 补齐
      fileUrl: '',
      tags: [],
      rating: 'e',
      mediaCount: Number(/(\d+)\s*photos/.exec(img?.getAttribute('alt') ?? '')?.[1] ?? 0),
      // Vue 2 不追踪观察后新增的属性，多图字段必须在列表阶段就存在
      images: [],
      width: Number(img?.getAttribute('width')) || 1024,
      height: Number(img?.getAttribute('height')) || 1535,
      aspectRatio: (Number(img?.getAttribute('width')) || 1024) / (Number(img?.getAttribute('height')) || 1535),
      createdAt: null,
      title,
      fileExt: 'jpg',
      // 末尾不能是 `.数字` 形式，否则 downloadFile 的 /\.\w+$/ 会误判为已有扩展名
      fileDownloadName: `buondua ${id} ${title}`.slice(0, 90),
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

/** 从一页详情 HTML 的 article-fulltext 容器里收原图（去 CDN 防盗查询串后去重） */
function parseDetailImages(doc: Document): PostImage[] {
  const entry = doc.querySelector('.article-fulltext')
  if (!entry) return []
  const seen = new Set<string>()
  const images: PostImage[] = []
  for (const img of [...entry.querySelectorAll<HTMLImageElement>('img')]) {
    const fileUrl = img.getAttribute('src') || img.getAttribute('data-src') || ''
    if (!/^https?:\/\/(cdn|i\d+)\.buondua\.com\//.test(fileUrl)) continue
    const key = fileUrl.split('?')[0]
    if (seen.has(key)) continue
    seen.add(key)
    images.push({ fileUrl: key, previewUrl: fileUrl, width: Number(img.getAttribute('width')) || 0, height: Number(img.getAttribute('height')) || 0 })
  }
  return images
}

/**
 * 一篇图集。`article-fulltext` 20 张/页，总页数写在标题 `( Page N / M )` 里；
 * 第 1 页不带 `?page=`，后续 `?page=N`。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const source = `${location.origin}/${id}`
  const resp = await fetch(source)
  if (!resp.ok) return {}
  const doc = new DOMParser().parseFromString(await resp.text(), 'text/html')
  const rawTitle = doc.querySelector('.article-header h1')?.textContent?.trim() ?? ''

  const images = parseDetailImages(doc)
  // "( Page 1 / 5 )" → 总页数；分页块缺失时按 1 页处理
  const totalPages = Number(/Page\s*\d+\s*\/\s*(\d+)/.exec(rawTitle)?.[1] ?? 1)

  for (let n = 2; n <= totalPages; n++) {
    const r = await fetch(`${source}?page=${n}`)
    if (!r.ok) break
    images.push(...parseDetailImages(new DOMParser().parseFromString(await r.text(), 'text/html')))
  }

  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        tags: [...doc.querySelectorAll('.article-tags a')].map(a => a.textContent?.trim() ?? '').filter(Boolean),
        source,
        images,
        title: rawTitle.replace(/\s*-\s*\(\s*Page\s*\d+\s*\/\s*\d+\s*\)\s*$/, ''),
      }
    : {}

  detailCache = { id, data }
  return data
}

/* --------------------------------- 适配器导出 -------------------------------- */

export const buondua: MultiImageAdapter = {
  is: isBuonduaList,
  posts: fetchPosts,
  detail: fetchDetail,
}
