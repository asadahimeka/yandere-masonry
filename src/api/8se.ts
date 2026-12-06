import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

/**
 * 8se.me（含 tw.8se.me 变体）：xchina 套图聚合站。只接管列表
 * `/photos/{N}.html`（站点首页是导航页，留给站点自己）。
 *
 * 卡片 `a[href=/photo/id-{hex}.html]` 带标题，背景图是 xchina 图床
 * `img.xchina.io/photos/{hex}/{NNN}_600x0.webp`。详情 `/photo/id-{hex}.html`
 * 每页 18 张预览，内页 `/photo/id-{hex}/{P}.html`（页号可从翻页导航取最大值）；
 * 原图是同目录 `{NNN}.jpg`（实测 1800×2696，页面内 <img> 可加载）。
 *
 * 注意 CF：无头浏览器直连会卡「请稍候」，有头/真实浏览器自动通过。
 * img.xchina.io 拒绝非浏览器指纹请求（curl/Request 403），页面内 <img> 正常。
 */
export function is8se() {
  return /(^|\.)8se\.me$/.test(location.hostname)
}

/** 只接管 `/photos/{N}.html`；`/`（导航）、`/photos/series-*.html`（分类页）、详情页留给站点 */
const LIST_PATH_RE = /^\/photos\/\d+\.html$/

export function is8seList() {
  return is8se() && LIST_PATH_RE.test(location.pathname)
}

export function is8sePost() {
  return is8se() && !LIST_PATH_RE.test(location.pathname)
}

/** 从卡片/正文的 style 背景里剥出图床 URL（源码里 URL 可能带单引号或双引号，必须剥掉） */
function bgOf(el: Element): string {
  const style = el.getAttribute('style') || ''
  const raw = (style.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/) || [])[1] ?? ''
  return raw.replace(/["']/g, '').trim()
}

function parseCards(doc: Document): Post[] {
  return [...doc.querySelectorAll<HTMLAnchorElement>('a[href*="/photo/id-"]')].flatMap(a => {
    const href = a.getAttribute('href') ?? ''
    const hex = /\/photo\/id-([0-9a-f]+)\.html/.exec(href)?.[1] ?? ''
    if (!hex) return []
    const bgEl = a.querySelector('[style*="background-image"]') ?? a
    const previewUrl = bgOf(bgEl)
    if (!/^https?:\/\/img\.xchina\.io\/photos\/[0-9a-f]+\/\d+_\d+x\d+\.webp/.test(previewUrl)) return []

    const title = a.getAttribute('title')?.trim() || a.textContent?.trim() || ''

    return [{
      id: hex,
      postView: `${location.origin}/photo/id-${hex}.html`,
      previewUrl,
      // 原图地址只在详情页里，列表阶段留空由 detail() 补齐
      fileUrl: '',
      tags: [],
      rating: 'e',
      mediaCount: 0,
      // Vue 2 不追踪观察后新增的属性，多图字段必须在列表阶段就存在
      images: [],
      width: 600,
      height: 899,
      aspectRatio: 600 / 899,
      createdAt: null,
      title,
      fileExt: 'webp',
      // 末尾不能是 `.数字` 形式，否则 downloadFile 的 /\.\w+$/ 会误判为已有扩展名
      fileDownloadName: `8se ${hex} ${title}`.slice(0, 90),
      fileDownloadText: '[webp]',
    } as any]
  })
}

async function fetchPosts(page: number, _tags: string | null): Promise<Post[]> {
  // 站内无搜索（?s= 是站群外部搜索），tagSearch 关闭
  const resp = await fetch(`${location.origin}/photos/${page}.html`)
  if (!resp.ok) return []
  return parseCards(new DOMParser().parseFromString(await resp.text(), 'text/html'))
}

/* ---------------------------------- 详情页 --------------------------------- */

let detailCache: { id: string; data: MultiImageDetail } | null = null

/** 提取一页详情 HTML 里的预览序号（`{NNN}_600x0.webp`） */
function collectIndexes(html: string, hex: string): string[] {
  return [...new Set([...html.matchAll(new RegExp(`img\\.xchina\\.io/photos/${hex}/(\\d+)_\\d+x\\d+\\.webp`, 'g'))].map(m => m[1]))]
}

/**
 * 一篇套图。预览每页 18 张、内页 `/photo/id-{hex}/{P}.html`，按翻页导航里的
 * 最大页号依次抓全；原图是同目录 `{NNN}.jpg`（600 宽 webp 只当预览）。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const origin = location.origin
  const base = `${origin}/photo/id-${id}.html`
  const first = await fetch(base)
  if (!first.ok) return {}
  const firstHtml = await first.text()
  const doc = new DOMParser().parseFromString(firstHtml, 'text/html')

  // 内页分页：翻页导航里的最大页号
  const pages = [...new Set([...firstHtml.matchAll(new RegExp(`/photo/id-${id}/(\\d+)\\.html`, 'g'))].map(m => Number(m[1])))]
    .filter(n => n > 1)
  const maxPage = pages.length ? Math.max(...pages) : 1

  const indexes = collectIndexes(firstHtml, id)
  for (let p = 2; p <= maxPage; p++) {
    const r = await fetch(`${origin}/photo/id-${id}/${p}.html`)
    if (!r.ok) break
    indexes.push(...collectIndexes(await r.text(), id))
  }

  const seen = new Set<string>()
  const images: PostImage[] = []
  for (const n of indexes) {
    const fileUrl = `https://img.xchina.io/photos/${id}/${n}.jpg`
    if (seen.has(fileUrl)) continue
    seen.add(fileUrl)
    images.push({
      fileUrl,
      previewUrl: `https://img.xchina.io/photos/${id}/${n}_600x0.webp`,
      width: 0,
      height: 0,
    })
  }

  const rawTitle = (doc.querySelector('title')?.textContent?.trim() ?? '').replace(/\s*-\s*8色人体摄影$/, '')

  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        tags: [...doc.querySelectorAll('.breadcrumb a, [class*="breadcrumb"] a')]
          .map(a => a.textContent?.trim() ?? '')
          .filter(t => t && t !== '首页'),
        source: base,
        images,
        title: rawTitle,
      }
    : {}

  detailCache = { id, data }
  return data
}

/* --------------------------------- 适配器导出 -------------------------------- */

export const eightSe: MultiImageAdapter = {
  is: is8seList,
  posts: fetchPosts,
  detail: fetchDetail,
}
