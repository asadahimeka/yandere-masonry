import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

/**
 * idol.gravureprincess.date：Blogger 站。
 *
 * 列表不吃 HTML，直接走 Blogger feed JSON（`/feeds/posts/default?alt=json`）——
 * content 完整（一次给全图），还带标题/发布时间/标签；翻页用 `start-index` 偏移，
 * 标签搜索用 `category=` 参数。预览图把图床尺寸段换成 `/s400/`，原图 `/s0/`。
 * detail 优先复用列表阶段从 feed 里解析出的全图（内存缓存），缓存未命中
 * （用户从帖子页直接进应用）才回源解析帖子 HTML 的 `.separator img`。
 */
export function isGravureprincess() {
  return location.hostname === 'idol.gravureprincess.date'
}

/**
 * 帖子是 `/{年}/{月}/{slug}.html`；Blogger feed（`/feeds/…`）与静态页（`/p/…`）
 * 留给站点自己，其余路径（首页、`/search/label/…`、年份归档）都按列表接管。
 */
const POST_PATH_RE = /^\/20\d\d\/\d{2}\/[^/]+\.html$/

export function isGravureprincessPost() {
  return isGravureprincess()
    && (POST_PATH_RE.test(location.pathname) || /^\/(?:feeds|p)\//.test(location.pathname))
}

export function isGravureprincessList() {
  return isGravureprincess() && !isGravureprincessPost()
}

/** 每页条数（Blogger feed 单次上限 150，30 条 JSON 约 350KB，翻页响应快） */
const PAGE_SIZE = 30

/** blogger 图床的尺寸段（`s1600`、`w400-h533-p-k-no-nu`、`s72-c`…）换成目标档位 */
function bloggerVariant(url: string, seg: string) {
  return url.replace(/\/(?:[hw]\d+[^/]*|s\d+[^/]*)\//, `${seg}/`)
}

interface BloggerEntry {
  title?: { $t?: string }
  published?: { $t?: string }
  content?: { $t?: string }
  category?: { term?: string }[]
  link?: { rel?: string; href?: string }[]
}

/** 从 feed content 的 HTML 里提取正文图（googleusercontent 直链） */
function parseContentImages(content: string): string[] {
  return [...content.matchAll(/src=['"]([^'"]+)['"]/g)]
    .map(m => m[1])
    .filter(url => /^https?:\/\/blogger\.googleusercontent\.com\//.test(url)
      && !url.includes('sorry-image-not-available'))
}

/** 列表阶段顺手攒下的详情数据（feed 一次请求就能同时喂列表与弹窗） */
const feedDetailCache = new Map<string, { images: PostImage[]; tags: string[]; title: string }>()

function rememberDetail(id: string, data: { images: PostImage[]; tags: string[]; title: string }) {
  // 控制缓存体量：只留最近 200 篇的图链（深翻几百页的场景很少见）
  if (feedDetailCache.size >= 200) {
    const oldest = feedDetailCache.keys().next().value
    if (oldest !== undefined) feedDetailCache.delete(oldest)
  }
  feedDetailCache.set(id, data)
}

function parseEntry(entry: BloggerEntry): Post | null {
  // feed 里的 alternate 链接是 http:，统一翻成 https（Blogger 实际只有 https）
  const alt = entry.link?.find(l => l.rel === 'alternate')?.href.replace(/^http:\/\//, 'https://') ?? ''
  if (!alt) return null
  const path = new URL(alt).pathname.replace(/^\//, '')
  if (!path) return null

  const title = entry.title?.$t?.trim() ?? ''
  const rawImages = parseContentImages(entry.content?.$t ?? '')
  if (!rawImages.length) return null

  const images: PostImage[] = rawImages.map(fileUrl => ({
    fileUrl: bloggerVariant(fileUrl, '/s0'),
    previewUrl: bloggerVariant(fileUrl, '/s400'),
    width: 0,
    height: 0,
  }))

  rememberDetail(path, {
    images,
    tags: (entry.category ?? []).map(c => c.term ?? '').filter(Boolean),
    title,
  })

  const first = images[0]
  const ext = /\.(jpe?g|png|webp|gif)$/i.exec(first.fileUrl)?.[1]?.toLowerCase() ?? 'jpg'

  return {
    id: path,
    postView: alt,
    previewUrl: bloggerVariant(first.fileUrl, '/s400'),
    // 原图全在 images 里（feed content 完整），主图给第一张
    fileUrl: first.fileUrl,
    tags: (entry.category ?? []).map(c => c.term ?? '').filter(Boolean),
    rating: 'e',
    mediaCount: images.length,
    // Vue 2 不追踪观察后新增的属性，多图字段必须在列表阶段就存在
    images,
    // 杂志扫描基本都是竖版 2:3，真实比例打开弹窗后由原图回填
    width: 320,
    height: 480,
    aspectRatio: 320 / 480,
    createdAt: entry.published?.$t ?? null,
    title,
    fileExt: ext === 'jpeg' ? 'jpg' : ext,
    // 末尾不能是 `.数字` 形式，否则 downloadFile 的 /\.\w+$/ 会误判为已有扩展名
    fileDownloadName: `gp ${path.replace(/\.html$/, '')} ${title}`.slice(0, 90),
    fileDownloadText: `[${ext === 'jpeg' ? 'jpg' : ext}]`,
  } as any
}

async function fetchPosts(page: number, tags: string | null): Promise<Post[]> {
  const url = new URL(`${location.origin}/feeds/posts/default`)
  url.searchParams.set('alt', 'json')
  url.searchParams.set('max-results', String(PAGE_SIZE))
  url.searchParams.set('start-index', String((page - 1) * PAGE_SIZE + 1))
  const word = (tags ?? '').trim()
  // Blogger feed 的标签筛选是精确匹配（与站内 /search/label/… 一致）
  if (word) url.searchParams.set('category', word)

  const resp = await fetch(url.href)
  if (!resp.ok) return []
  const data = await resp.json()
  const entries: BloggerEntry[] = data?.feed?.entry ?? []
  return entries.map(parseEntry).filter((p): p is Post => p !== null)
}

/* ---------------------------------- 详情页 --------------------------------- */

let detailCache: { id: string; data: MultiImageDetail } | null = null

/**
 * 一篇图集。列表阶段已把 feed content 解析成全图缓存，这里直接命中；
 * 缓存未命中（帖子页直接进应用）回源抓 HTML：`.separator img` 即正文全图。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const cached = feedDetailCache.get(id)
  if (cached) {
    const data: MultiImageDetail = {
      fileUrl: cached.images[0]?.fileUrl,
      tags: cached.tags,
      source: `${location.origin}/${id}`,
      images: cached.images,
      title: cached.title,
    }
    detailCache = { id, data }
    return data
  }

  const source = `${location.origin}/${id}`
  const resp = await fetch(source)
  if (!resp.ok) return {}
  const doc = new DOMParser().parseFromString(await resp.text(), 'text/html')

  const seen = new Set<string>()
  const images: PostImage[] = []
  for (const img of [...doc.querySelectorAll<HTMLImageElement>('.separator img')]) {
    const raw = img.getAttribute('src') || ''
    // 只收正文图（googleusercontent，挡掉占位图与挂件小图）
    if (!/^https?:\/\/blogger\.googleusercontent\.com\//.test(raw) || seen.has(raw)) continue
    seen.add(raw)
    const fileUrl = bloggerVariant(raw, '/s0')
    images.push({ fileUrl, previewUrl: bloggerVariant(raw, '/s400'), width: 0, height: 0 })
  }

  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        tags: [...doc.querySelectorAll('a[rel="tag"]')].map(a => a.textContent?.trim() ?? '').filter(Boolean),
        source,
        images,
        title: doc.querySelector('.post-title, h1')?.textContent?.trim()
          || (doc.querySelector('title')?.textContent?.trim() ?? ''),
      }
    : {}

  detailCache = { id, data }
  return data
}

/* --------------------------------- 适配器导出 -------------------------------- */

export const gravureprincess: MultiImageAdapter = {
  is: isGravureprincessList,
  posts: fetchPosts,
  detail: fetchDetail,
}
