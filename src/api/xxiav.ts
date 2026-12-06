import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

const getOrigin = () => location.origin

/**
 * 列表缩略图是主题的 timthumb 280×210 横裁（`timthumb.php?src=…&w=280&h=210&zc=1`），
 * 卡片按这个比例摆，与站点自己的版式一致。
 */
const THUMB_WIDTH = 280
const THUMB_HEIGHT = 210

export function isXxiav() {
  return location.hostname === 'www.xxiav.com'
}

/**
 * 帖子是 `/html/{年}/{月}/{id}.html`，其余（首页、`/page/N`、分类、`?s=`）都是列表。
 */
const POST_PATH_RE = /^\/html\/\d{4}\/[^/]+\/\d+\.html(?:\/\d+)?\/?$/

export function isXxiavPost() {
  return isXxiav() && POST_PATH_RE.test(location.pathname)
}

export function isXxiavList() {
  return isXxiav() && !POST_PATH_RE.test(location.pathname)
}

/**
 * 帖子的唯一标识取 `html/` 后的完整路径（`2026/11/4420489`）——
 * 年月目录不在数字 id 里，只留数字无法还原详情地址。
 */
function idFromHref(href: string) {
  return href.replace(/^https?:\/\/[^/]+/, '').replace(/^\/html\//, '').replace(/\.html.*$/, '')
}

/**
 * WordPress 翻页是路径 `/page/N/`；搜索词放 `?s=`，两者可叠加
 * （`/page/2/?s=xiuren` 实测 40 条）。分类与 tag 页沿用当前路径，只替换页码段。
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
    const link = article.querySelector<HTMLAnchorElement>('a[href*=".html"]')
    const href = link?.getAttribute('href') ?? ''
    const id = idFromHref(href)
    if (!/\//.test(id)) return []

    const img = article.querySelector<HTMLImageElement>('img')
    const previewUrl = img?.getAttribute('src') || img?.getAttribute('data-src') || ''
    if (!/^https?:/.test(previewUrl)) return []

    const title = article.querySelector('h1 a, h2 a, .entry-title a')?.textContent?.trim() ?? ''

    return [{
      id,
      postView: href,
      previewUrl,
      // 列表阶段先用 timthumb 参数里的原图地址占位（快速下载可用），详情会换成页面里的全量图
      fileUrl: decodeURIComponent(/(?:\?|&)src=([^&]+)/.exec(previewUrl)?.[1] ?? ''),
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
      fileExt: 'jpg',
      // 末尾不能是 `.数字` 形式，否则 downloadFile 的 /\.\w+$/ 会误判为已有扩展名
      fileDownloadName: `xxiav ${id.split('/').pop()} ${title}`.slice(0, 90),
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
 * 一篇图集。
 *
 * 站内分页是 `.html/2/`…`.html/10/`、每页只给 6 张，而 WP REST 的
 * `content.rendered` 一次返回全部（实测 4420489 是 60 张，站点页面上分 10 页展示）。
 * 图集在 `article .single-content` 容器里（页面上另有同名 `.entry-content` 容器，
 * 直接选会选错），无懒加载，`img` 的 `width/height` 属性就是真实尺寸（实测 1000×667）。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const numericId = id.split('/').pop() ?? id
  const resp = await fetch(`${getOrigin()}/wp-json/wp/v2/posts/${numericId}?_fields=id,title,content,link`)
  if (!resp.ok) return {}
  const post = await resp.json()
  if (!post?.content) return {}

  const html: string = post.content.rendered ?? ''
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const entry = doc.querySelector('article .single-content') || doc.body

  const seen = new Set<string>()
  const images: PostImage[] = []
  for (const img of [...entry.querySelectorAll<HTMLImageElement>('img')]) {
    const fileUrl = img.getAttribute('src') || img.getAttribute('data-src') || ''
    // 只收图床原图，挡掉头像、图标与 timthumb 缩略
    if (!/^https?:\/\/[^/]*xxiav\.com\//i.test(fileUrl) || /timthumb|logo|avatar/i.test(fileUrl)) continue
    if (seen.has(fileUrl)) continue
    seen.add(fileUrl)
    const width = Number(img.getAttribute('width')) || 0
    const height = Number(img.getAttribute('height')) || 0
    images.push({ fileUrl, previewUrl: fileUrl, width, height })
  }

  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        tags: [...entry.querySelectorAll<HTMLAnchorElement>('a[rel="tag"]')]
          .map(a => a.textContent?.trim() ?? '')
          .filter(Boolean),
        source: post.link || `${getOrigin()}/html/${id}.html`,
        images,
        title: new DOMParser().parseFromString(post.title?.rendered ?? '', 'text/html').body.textContent?.trim() ?? '',
      }
    : {}

  detailCache = { id, data }
  return data
}

/* --------------------------------- 适配器导出 -------------------------------- */

export const xxiav: MultiImageAdapter = {
  is: isXxiavList,
  posts: fetchPosts,
  detail: fetchDetail,
}
