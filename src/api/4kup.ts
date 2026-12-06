import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

const getOrigin = () => location.origin

/**
 * 列表缩略图是 blogger 图床的 `w605-h462-c-rw-e30` 横裁（约 4:3），
 * 站点卡片即按此摆版。
 */
const THUMB_WIDTH = 605
const THUMB_HEIGHT = 462

export function is4kup() {
  return location.hostname === '4kup.net'
}

/**
 * 帖子是 `/{slug}/`（单段路径），列表是 `/`、`/page/N/`、`?s=`。
 */
const POST_PATH_RE = /^\/(?!page(?:\/\d+)?\/?$)[^/]+\/?$/

export function is4kupPost() {
  return is4kup() && POST_PATH_RE.test(location.pathname)
}

export function is4kupList() {
  return is4kup() && !POST_PATH_RE.test(location.pathname)
}

/**
 * WordPress 翻页是路径 `/page/N/`；搜索词放 `?s=`，两者可叠加
 * （`/page/2/?s=xiuren` 实测可用）。分类与 tag 页沿用当前路径，只替换页码段。
 */
function listUrl(page: number, tags: string | null) {
  const url = new URL(location.href)
  url.searchParams.delete('page')
  url.searchParams.delete('tags')

  let pathname = url.pathname.replace(/\/page\/\d+\/?$/, '/')
  const word = (tags ?? '').trim()
  if (word) {
    url.searchParams.set('s', word)
    pathname = '/'
  }

  if (page > 1) {
    pathname = `${pathname.endsWith('/') ? pathname : `${pathname}/`}page/${page}/`
  }

  url.pathname = pathname
  return url.href
}

function parseCards(doc: Document): Post[] {
  return [...doc.querySelectorAll<HTMLElement>('article')].flatMap(article => {
    const link = article.querySelector<HTMLAnchorElement>('a[href]')
    const href = link?.getAttribute('href') ?? ''
    // id 用 slug（详情抓取靠它拼地址）
    const slug = href.replace(/^https?:\/\/[^/]+/, '').replace(/^\/|\/$/g, '')
    if (!slug || /^page(\/\d+)?$/.test(slug)) return []

    const img = article.querySelector<HTMLImageElement>('img')
    const previewUrl = img?.getAttribute('src') || img?.getAttribute('data-src') || ''
    if (!/^https?:/.test(previewUrl)) return []

    const title = article.querySelector('h1 a, h2 a, .entry-title a')?.textContent?.trim() ?? ''

    return [{
      id: slug,
      postView: href,
      previewUrl,
      // 原图地址只在详情页里，列表阶段留空由 detail() 补齐
      fileUrl: '',
      tags: [],
      rating: 'e',
      mediaCount: 0,
      // Vue 2 不追踪观察后新增的属性，多图字段必须在列表阶段就存在
      images: [],
      width: THUMB_WIDTH,
      height: THUMB_HEIGHT,
      aspectRatio: THUMB_WIDTH / THUMB_HEIGHT,
      createdAt: null,
      title,
      fileExt: 'webp',
      // 末尾不能是 `.数字` 形式，否则 downloadFile 的 /\.\w+$/ 会误判为已有扩展名
      fileDownloadName: `4kup ${slug} ${title}`.slice(0, 90),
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

/**
 * blogger 图床把尺寸档写在文件名前的一段里（`h600-e30`、`w605-h462-c-rw-e30`），
 * 换成 `s0` 就是原图（实测 206 Range 响应，160KB+）。`s0`/`s1600` 等老式档位不动。
 */
function toBloggerOriginal(url: string) {
  return url.replace(/\/(?:[hw]\d+[^/]*|s\d+[^/]*)\//, match =>
    /^\/s\d+/.test(match) ? match : '/s0/')
}

let detailCache: { id: string; data: MultiImageDetail } | null = null

/**
 * 一篇图集。详情是 WP 静态 HTML，`.entry-content` 里全部 `img` 一次给全
 * （实测 19/19 张唯一，懒加载属性是 `data-src`）。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const source = `${getOrigin()}/${id}/`
  const resp = await fetch(source)
  if (!resp.ok) return {}
  const doc = new DOMParser().parseFromString(await resp.text(), 'text/html')
  const entry = doc.querySelector('.entry-content')
  if (!entry) return {}

  const seen = new Set<string>()
  const images: PostImage[] = []
  for (const img of [...entry.querySelectorAll<HTMLImageElement>('img')]) {
    const raw = img.getAttribute('data-src') || img.getAttribute('src') || ''
    const fileUrl = toBloggerOriginal(raw)
    // 挡掉 gravatar、站点图标之类
    if (!/^https?:\/\//.test(fileUrl) || seen.has(fileUrl)) continue
    seen.add(fileUrl)
    images.push({ fileUrl, previewUrl: raw, width: 0, height: 0 })
  }

  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        tags: [...entry.querySelectorAll<HTMLAnchorElement>('a[rel="tag"]')]
          .map(a => a.textContent?.trim() ?? '')
          .filter(Boolean),
        source,
        images,
        title: doc.querySelector('.entry-title')?.textContent?.trim()
          || (doc.querySelector('title')?.textContent?.trim() ?? ''),
      }
    : {}

  detailCache = { id, data }
  return data
}

/* --------------------------------- 适配器导出 -------------------------------- */

export const fourKup: MultiImageAdapter = {
  is: is4kupList,
  posts: fetchPosts,
  detail: fetchDetail,
}
