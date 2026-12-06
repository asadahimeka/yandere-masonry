import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

/**
 * foamgirl.net：WP CX-UDY 主题（无 www 变体）。列表卡片 `li.i_list` 带
 * `formatimage` 类（Download/视频帖类名不同，天然被过滤掉），缩略 `…!320x440`
 * 由 `data-original` 提供，`postlist-imagenum` 里是图集张数。
 *
 * 详情是**预览站**：普通帖正文 `a.imageclick-imgbox` 给全尺寸图，但内页分页
 * `/{id}_{N}.html`（第 1 页 8 张、其余每页 15 张）；标题里的 photos 数远大于
 * 预览数（主体在网盘包里）。Download 分类帖正文一张图都没有，detail 返回空。
 */
export function isFoamgirl() {
  return location.hostname === 'foamgirl.net'
}

/**
 * 帖子是 `/{id}.html`，内页是 `/{id}_{N}.html`；`/chinese`、`/korea` 等栏目页
 * 与 `/page/N/` 都是列表。
 */
const POST_PATH_RE = /^\/\d+(?:_\d+)?\.html\/?$/

export function isFoamgirlPost() {
  return isFoamgirl() && POST_PATH_RE.test(location.pathname)
}

export function isFoamgirlList() {
  return isFoamgirl() && !POST_PATH_RE.test(location.pathname)
}

/** 列表基址：当前路径去掉 WP 翻页段 */
function listBase() {
  return location.pathname.replace(/\/page\/\d+\/?$/, '/')
}

/**
 * WP 翻页 `/page/N/`；搜索词放 `?s=`（站点装了 fulltext-search 插件，实测可用）。
 */
function listUrl(page: number, tags: string | null) {
  const url = new URL(location.href)
  url.searchParams.delete('page')
  url.searchParams.delete('paged')

  let pathname = listBase()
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
  return [...doc.querySelectorAll<HTMLElement>('li.i_list')].flatMap(li => {
    // Download 分类帖（`cxudy-list-format`）与视频帖正文无预览图，跳过
    if (!/\bformatimage\b/.test(li.className)) return []

    const link = li.querySelector<HTMLAnchorElement>('a.thumb-srcbox[href]')
    const href = link?.getAttribute('href') ?? ''
    const img = li.querySelector<HTMLImageElement>('img.waitpic')
    const previewUrl = img?.getAttribute('data-original') || ''
    if (!/^https?:\/\/cdn\.foamgirl\.net\/.+!\d+x\d+$/.test(previewUrl)) return []

    const id = href.replace(/^https?:\/\/[^/]+/, '').replace(/^\/|\.html$/g, '')
    if (!/^\d+$/.test(id)) return []

    const title = li.querySelector('a.meta-title')?.textContent?.trim()
      || img?.getAttribute('alt')?.trim() || ''
    const mediaCount = Number(li.querySelector('.postlist-imagenum span')?.textContent?.trim() ?? 0)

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
      width: 320,
      height: 440,
      aspectRatio: 320 / 440,
      createdAt: null,
      title,
      fileExt: previewUrl.split('.').pop()?.replace(/!.*/, '') ?? 'jpg',
      // 末尾不能是 `.数字` 形式，否则 downloadFile 的 /\.\w+$/ 会误判为已有扩展名
      fileDownloadName: `foamgirl ${id} ${title}`.slice(0, 90),
      fileDownloadText: '[preview]',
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
 * 一篇图集的预览全图。正文 `#image_div a.imageclick-imgbox` 的 href 即全尺寸
 * 图；内页 `/{id}_{N}.html` 按导航里的最大页号依次抓全。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const origin = location.origin
  const source = `${origin}/${id}.html`
  const collect = (doc: Document) => [...doc.querySelectorAll<HTMLAnchorElement>('a.imageclick-imgbox')]
    .map(a => a.getAttribute('href') ?? '')
    .filter(url => /^https?:\/\/cdn\.foamgirl\.net\//.test(url))

  const resp = await fetch(source)
  if (!resp.ok) return {}
  const html = await resp.text()
  const doc = new DOMParser().parseFromString(html, 'text/html')

  // 内页分页：从翻页导航里取最大页号（`/{id}_{N}.html`）
  const pageLinks = [...new Set([...html.matchAll(new RegExp(`${id}_(\\d+)\\.html`, 'g'))]
    .map(m => Number(m[1])))].filter(n => n > 1)
  const maxPage = pageLinks.length ? Math.max(...pageLinks) : 1

  const urls = collect(doc)
  // 逐页抓内页（每页 15 张，普通帖 3~10 页）
  for (let n = 2; n <= maxPage; n++) {
    const r = await fetch(`${origin}/${id}_${n}.html`)
    if (!r.ok) break
    urls.push(...collect(new DOMParser().parseFromString(await r.text(), 'text/html')))
  }

  const seen = new Set<string>()
  const images: PostImage[] = []
  for (const fileUrl of urls) {
    if (seen.has(fileUrl)) continue
    seen.add(fileUrl)
    images.push({ fileUrl, previewUrl: fileUrl, width: 0, height: 0 })
  }

  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        tags: [...doc.querySelectorAll('.single-tags a')]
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

export const foamgirl: MultiImageAdapter = {
  is: isFoamgirlList,
  posts: fetchPosts,
  detail: fetchDetail,
}
