import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

/**
 * ikanins：WP 5.5（gridzone 主题）。
 *
 * 站点 HTML 是空壳——首页/列表页/帖子页的正文都由主题 JS 从 REST 拉取渲染
 * （直连 HTML 里 0 张图），因此列表与详情都走 WP REST，模式同少女志。
 * 内容图在 `wp-content/uploads/`，部分带 `-940x1175` 尺寸档，去掉后缀即原图。
 */
const REST = () => `${location.origin}/wp-json/wp/v2/posts`

/** 帖子是 `/{slug}/`（`k2slt1` 这类短随机串）；`/meinv/`、`/week/` 是栏目页不算 */
const POST_PATH_RE = /^\/(?!meinv\/?$|week\/?$|page\/)[^/]+\/?$/

export function isIkanins() {
  return /(^|\.)ikanins\.com$/.test(location.hostname)
}

export function isIkaninsPost() {
  return isIkanins() && POST_PATH_RE.test(location.pathname)
}

export function isIkaninsList() {
  return isIkanins() && !POST_PATH_RE.test(location.pathname)
}

function listUrl(page: number, tags: string | null) {
  const params = new URLSearchParams({
    page: String(page),
    per_page: '20',
    _fields: 'id,link,title,content',
  })
  const word = (tags ?? '').trim()
  if (word) params.set('search', word)
  return `${REST()}?${params}`
}

/** WP REST 的 title 是 HTML 转义过的，按片段解析出纯文本 */
function decodeEntities(html: string) {
  return new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? ''
}

interface RestPost {
  id: number
  link: string
  title: { rendered: string }
  content: { rendered: string }
}

/** 从一篇 REST 正文里取全部上传图；`-WxH` 尺寸档还原成原图 */
function imagesFromContent(html: string): PostImage[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const seen = new Set<string>()
  const images: PostImage[] = []
  for (const img of [...doc.querySelectorAll<HTMLImageElement>('img')]) {
    const raw = img.getAttribute('data-src') || img.getAttribute('src') || ''
    if (!/\/wp-content\/uploads\//.test(raw)) continue
    const fileUrl = raw.replace(/-\d+x\d+(?=\.\w+$)/, '')
    if (seen.has(fileUrl)) continue
    seen.add(fileUrl)
    images.push({
      fileUrl,
      previewUrl: raw,
      width: Number(img.getAttribute('width')) || 0,
      height: Number(img.getAttribute('height')) || 0,
    })
  }
  return images
}

function parseCards(list: RestPost[]): Post[] {
  return list.flatMap(p => {
    // 预览取正文第一张上传图（这站没有 featured media）
    const images = imagesFromContent(p.content?.rendered ?? '')
    const cover = images[0]
    if (!cover) return []

    const title = decodeEntities(p.title?.rendered ?? '')
    return [{
      id: String(p.id),
      postView: p.link,
      previewUrl: cover.previewUrl,
      // 快速下载先用正文首图，详情打开后换全量
      fileUrl: cover.fileUrl,
      tags: [],
      rating: 'e',
      mediaCount: images.length,
      // Vue 2 不追踪观察后新增的属性，多图字段必须在列表阶段就存在
      images,
      width: cover.width || 940,
      height: cover.height || 1175,
      aspectRatio: (cover.width || 940) / (cover.height || 1175),
      createdAt: null,
      title,
      fileExt: 'jpg',
      // 末尾不能是 `.数字` 形式，否则 downloadFile 的 /\.\w+$/ 会误判为已有扩展名
      fileDownloadName: `ikanins ${p.id} ${title}`.slice(0, 90),
      fileDownloadText: '[jpg]',
    } as any]
  })
}

async function fetchPosts(page: number, tags: string | null): Promise<Post[]> {
  const resp = await fetch(listUrl(page, tags))
  if (!resp.ok) return []
  return parseCards(await resp.json())
}

/* ---------------------------------- 详情页 --------------------------------- */

let detailCache: { id: string; data: MultiImageDetail } | null = null

/**
 * 一篇图集。REST 正文一次给全（实测 42222 是 76 张）；列表页是空壳，
 * 帖子链接是 slug（`/k2slt1/`），从帖子页直开时按 slug 查 REST。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const url = /^\d+$/.test(id)
    ? `${REST()}/${id}?_fields=id,link,title,content`
    : `${REST()}?slug=${encodeURIComponent(id)}&_fields=id,link,title,content`
  const resp = await fetch(url)
  if (!resp.ok) return {}
  const post: RestPost | undefined = /^\d+$/.test(id) ? await resp.json() : (await resp.json())[0]
  if (!post?.content) return {}

  const images = imagesFromContent(post.content.rendered)
  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        source: post.link,
        images,
        title: decodeEntities(post.title?.rendered ?? ''),
      }
    : {}

  detailCache = { id, data }
  return data
}

/* --------------------------------- 适配器导出 -------------------------------- */

export const ikanins: MultiImageAdapter = {
  is: isIkaninsList,
  posts: fetchPosts,
  detail: fetchDetail,
}
