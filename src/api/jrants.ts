import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

const getOrigin = () => location.origin

export function isJrants() {
  return /(^|\.)jrants\.com$/.test(location.hostname)
}

/**
 * 帖子是 `/{14 位数字}.html`，其余（首页、`/page/N`、分类、`?s=`）都是列表。
 * 注意 WP REST 是关闭的（`/wp-json/wp/v2/posts/{id}` 404），只能解析 HTML。
 */
const POST_PATH_RE = /^\/\d+\.html(?:\/\d+)?\/?$/

export function isJrantsPost() {
  return isJrants() && POST_PATH_RE.test(location.pathname)
}

export function isJrantsList() {
  return isJrants() && !POST_PATH_RE.test(location.pathname)
}

/** 标题里的 `(19P)` 就是站点声明的张数 */
function countFromTitle(title: string) {
  return Number(/\((\d+)\s*P\)/i.exec(title)?.[1] ?? 0)
}

/**
 * WordPress 翻页是路径 `/page/N`；搜索词放 `?s=`，两者可叠加
 * （`/page/2/?s=xiuren` 实测 30 条）。分类与 tag 页沿用当前路径，只替换页码段。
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
    pathname = `${pathname.endsWith('/') ? pathname : `${pathname}/`}page/${page}`
  }

  url.pathname = pathname
  return url.href
}

function parseCards(doc: Document): Post[] {
  return [...doc.querySelectorAll<HTMLElement>('article')].flatMap(article => {
    const link = article.querySelector<HTMLAnchorElement>('a[href*=".html"]')
    const href = link?.getAttribute('href') ?? ''
    const id = href.match(/\/(\d+)\.html/)?.[1]
    if (!id) return []

    const img = article.querySelector<HTMLImageElement>('img')
    const previewUrl = img?.getAttribute('src') || img?.getAttribute('data-src') || ''
    if (!/^https?:/.test(previewUrl)) return []

    // 列表缩略图自带真实宽高（`width="1200" height="1800"`），比例按它声明
    const width = Number(img?.getAttribute('width')) || 1200
    const height = Number(img?.getAttribute('height')) || 1800

    const title = article.querySelector('h1 a, h2 a, .entry-title a')?.textContent?.trim() ?? ''
    const tags = [...article.querySelectorAll('.cat-links a, .entry-meta a[rel]')]
      .map(tag => tag.textContent?.trim() ?? '')
      .filter(Boolean)

    return [{
      id,
      postView: href,
      previewUrl,
      // 原图地址只在详情页里（且在 m2.jrants.com 图床上），列表阶段留空由 detail() 补齐
      fileUrl: '',
      tags,
      rating: 'e',
      mediaCount: countFromTitle(title),
      // Vue 2 不追踪观察后新增的属性，多图字段必须在列表阶段就存在
      images: [],
      width,
      height,
      aspectRatio: width / height,
      createdAt: null,
      title,
      fileExt: 'jpg',
      // 末尾不能是 `.数字` 形式，否则 downloadFile 的 /\.\w+$/ 会误判为已有扩展名
      fileDownloadName: `jrants ${id} ${title.replace(/\s*\(\d+\s*P\)\s*$/i, '')}`.slice(0, 90),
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
 * 一篇图集。详情是 WP 静态 HTML，`.entry-content` 里 20 张全量（懒加载 `data-src`），
 * 原图在 `m{N}.jrants.com` 图床上；`.entry-content` 之外的侧栏/推荐位必须排除。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const source = `${getOrigin()}/${id}.html`
  const resp = await fetch(source)
  if (!resp.ok) return {}
  const doc = new DOMParser().parseFromString(await resp.text(), 'text/html')
  const entry = doc.querySelector('.entry-content')
  if (!entry) return {}

  const seen = new Set<string>()
  const images: PostImage[] = []
  for (const img of [...entry.querySelectorAll<HTMLImageElement>('img')]) {
    const fileUrl = img.getAttribute('data-src') || img.getAttribute('src') || ''
    // 只收本站上传的图，挡掉外链与站点图标
    if (!/^https?:\/\/[^/]*jrants\.com\//i.test(fileUrl) || seen.has(fileUrl)) continue
    seen.add(fileUrl)
    images.push({ fileUrl, previewUrl: fileUrl, width: 0, height: 0 })
  }

  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        // 标签已在列表阶段拿到，这里不覆盖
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

export const jrants: MultiImageAdapter = {
  is: isJrantsList,
  posts: fetchPosts,
  detail: fetchDetail,
}
