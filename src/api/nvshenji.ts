import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

/**
 * nvshenji：PbootCMS 静态站。列表是分类页 `/cos/`、`/tiefen/`…（20 条/页），
 * 翻页是路径后缀 `/cos_2/`（不是 WP 的 /page/N/）；详情 `/3138.html`。
 * 卡片图懒加载在 `data-src`，尾部带字面量模板 `?t={pboot:time}`，要剥掉。
 */
export function isNvshenji() {
  return location.hostname === 'nvshenji.xyz'
}

/** 帖子是 `/数字.html`；分类页 `/cos/`、搜索页 `/search/` 都不是 */
const POST_PATH_RE = /^\/\d+\.html$/

export function isNvshenjiPost() {
  return isNvshenji() && POST_PATH_RE.test(location.pathname)
}

export function isNvshenjiList() {
  return isNvshenji() && !POST_PATH_RE.test(location.pathname)
}

/**
 * 分类翻页是 `/cos/` → `/cos_2/`；首页 `/` 没有分页（只有最新一屏），
 * 第 2 页起返回空终止滚动。搜索词放 `/search/?keyword=`，自带 `/search_2/` 式翻页。
 */
function listUrl(page: number, tags: string | null) {
  const word = (tags ?? '').trim()
  if (word) {
    const base = `/search/?keyword=${encodeURIComponent(word)}`
    return page > 1 ? `${location.origin}/search_${page}/?keyword=${encodeURIComponent(word)}` : `${location.origin}${base}`
  }
  const path = location.pathname === '/' ? '' : location.pathname.replace(/_\d+\/?$/, '/')
  // 首页第一页就是 `/`（此前无论第几页都返回 404 地址，导致首页 0 张卡）；
  // 首页无分页，page>1 给一个必 404 的地址让滚动自然终止
  if (!path) return page <= 1 ? `${location.origin}/` : `${location.origin}/__page_${page}`
  if (page <= 1) return `${location.origin}/${path}`
  return `${location.origin}${path.replace(/\/$/, '')}_${page}/`
}

function parseCards(doc: Document): Post[] {
  return [...doc.querySelectorAll<HTMLElement>('li.lpost')].flatMap(card => {
    const link = card.querySelector<HTMLAnchorElement>('a[href$=".html"]')
    const href = link?.getAttribute('href') ?? ''
    const id = href.match(/\/(\d+)\.html/)?.[1]
    if (!id) return []

    const img = card.querySelector<HTMLImageElement>('img[data-src], img[src]')
    const previewUrl = (img?.getAttribute('data-src') || img?.getAttribute('src') || '')
      .replace(/\?t=\{pboot:time\}.*$/, '')
    if (!/\/static\/upload\//.test(previewUrl)) return []

    const title = card.querySelector('h2 a')?.textContent?.trim() ?? ''
    const mediaCount = Number(/(\d+)\s*P/.exec(card.querySelector('.album-photos')?.textContent ?? '')?.[1] ?? 0)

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
      width: 500,
      height: 750,
      aspectRatio: 500 / 750,
      createdAt: null,
      title,
      fileExt: 'jpg',
      // 末尾不能是 `.数字` 形式，否则 downloadFile 的 /\.\w+$/ 会误判为已有扩展名
      fileDownloadName: `nvshenji ${id} ${title}`.slice(0, 90),
      fileDownloadText: '[jpg]',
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
 * 一篇图集。正文图带 `alt="{标题} 第N张图片"`（侧栏/相关位的上传图没有这个 alt），
 * 按它过滤——实测 3138 全页 46 张 upload 图，正文案定 23 张。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const source = `${location.origin}/${id}.html`
  const resp = await fetch(source)
  if (!resp.ok) return {}
  const doc = new DOMParser().parseFromString(await resp.text(), 'text/html')

  const seen = new Set<string>()
  const images: PostImage[] = []
  for (const img of [...doc.querySelectorAll<HTMLImageElement>('img')]) {
    const alt = img.getAttribute('alt') ?? ''
    if (!/第\d+张图片/.test(alt)) continue
    const fileUrl = img.getAttribute('src') || img.getAttribute('data-src') || ''
    if (!fileUrl || seen.has(fileUrl)) continue
    seen.add(fileUrl)
    const width = Number(img.getAttribute('width')) || 0
    const height = Number(img.getAttribute('height')) || 0
    images.push({ fileUrl: new URL(fileUrl, location.origin).href, previewUrl: fileUrl, width, height })
  }

  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        tags: [...doc.querySelectorAll('.list-meta a, .article-tags a, a[href^="/tag/"]')]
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

export const nvshenji: MultiImageAdapter = {
  is: isNvshenjiList,
  posts: fetchPosts,
  detail: fetchDetail,
}
