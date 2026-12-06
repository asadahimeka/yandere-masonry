import type { Post } from '@himeka/booru'
import type { MultiImageAdapter, MultiImageDetail, PostImage } from './multi-image'

/**
 * www.nlegs.com：ASP.NET 写真站，图片全部以 base64 data URI 内嵌。
 *
 * 列表三个入口（30 套/页）：卡片 `a[href=/girl/{id}.html]`，缩略是
 * `div.img-div` 的 background-image base64 webp（2:3），卡片无标题文本。
 *   - `/`：首页第 1 页，翻页接 `/model/{N}.html`
 *   - `/model/{N}.html`：首页翻页续接
 *   - `/photo/{N}.html`：另一路列表，保持从 N 开始
 *
 * 详情 `/girl/{id}.html`：标题（含 [23P]）在 `<title>`；每张缩略外面套着
 * `a.thumbnail[href=/image.aspx?url={token}]`。**原图藏在每个 token 一整页
 * HTML 里**（页面内 1 张全尺寸 base64 webp，约 88KB/张）——抓一张图要拉一整页，
 * 流量重 3~4 倍，但完全可行。站点无搜索（tagSearch 关闭）。
 */
export function isNlegs() {
  return /(^|\.)nlegs\.com$/.test(location.hostname)
}

/** 接管 `/`、`/model/{N}.html`（首页翻页）、`/photo/{N}.html`；girl 详情、image.aspx 等留给站点 */
const LIST_PATH_RE = /^\/(?:|(?:model|photo)\/\d+\.html)$/

export function isNlegsList() {
  return isNlegs() && LIST_PATH_RE.test(location.pathname)
}

export function isNlegsPost() {
  return isNlegs() && !LIST_PATH_RE.test(location.pathname)
}

function parseCards(doc: Document): Post[] {
  return [...doc.querySelectorAll<HTMLAnchorElement>('a[href^="/girl/"]')].flatMap(a => {
    const href = a.getAttribute('href') ?? ''
    const id = /\/girl\/(\d+)\.html/.exec(href)?.[1] ?? ''
    if (!id) return []
    const bgEl = a.querySelector('.img-div[style*="background-image"]') ?? a
    const style = bgEl.getAttribute('style') || ''
    const previewUrl = ((style.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/) || [])[1] ?? '').replace(/["']/g, '').trim()
    if (!/^data:image\/webp;base64,/.test(previewUrl)) return []

    return [{
      id,
      postView: `${location.origin}/girl/${id}.html`,
      previewUrl,
      // 原图地址只在详情页里，列表阶段留空由 detail() 补齐
      fileUrl: '',
      tags: [],
      rating: 'e',
      mediaCount: 0,
      // Vue 2 不追踪观察后新增的属性，多图字段必须在列表阶段就存在
      images: [],
      // 列表缩略统一 2:3（aspect-ratio: 2/3）
      width: 400,
      height: 600,
      aspectRatio: 400 / 600,
      createdAt: null,
      title: '',
      fileExt: 'webp',
      // 末尾不能是 `.数字` 形式，否则 downloadFile 的 /\.\w+$/ 会误判为已有扩展名
      fileDownloadName: `nlegs ${id}`,
      fileDownloadText: '[webp]',
    } as any]
  })
}

/** 从 `/photo/N.html` 进入时保持从 N 开始；首页 `/` 第 1 页是 `/`，第 2 页起接 `/model/N.html` */
function listUrl(page: number) {
  const m = /^\/(model|photo)\/(\d+)\.html$/.exec(location.pathname)
  if (m) {
    // 从具体列表页进入：首页翻页（model）续 model，photo 列表续 photo
    return `${location.origin}/${m[1]}/${page}.html`
  }
  return page <= 1 ? `${location.origin}/` : `${location.origin}/model/${page}.html`
}

async function fetchPosts(page: number, _tags: string | null): Promise<Post[]> {
  const resp = await fetch(listUrl(page))
  if (!resp.ok) return []
  return parseCards(new DOMParser().parseFromString(await resp.text(), 'text/html'))
}

/* ---------------------------------- 详情页 --------------------------------- */

let detailCache: { id: string; data: MultiImageDetail } | null = null

/** 从 image.aspx 页面里剥出唯一那张全尺寸 base64 webp */
function extractFullImage(html: string): string {
  const m = /data:image\/webp;base64,([A-Za-z0-9+/=]{500,})/.exec(html)
  return m ? `data:image/webp;base64,${m[1]}` : ''
}

/** 并发小批量抓取，别把 ASP.NET 站点打疼了；连续失败过多就止损 */
async function fetchTokensFull(tokens: string[]): Promise<(string | null)[]> {
  const results: (string | null)[] = new Array(tokens.length).fill(null)
  let consecutiveMiss = 0
  const CHUNK = 4
  for (let i = 0; i < tokens.length; i += CHUNK) {
    // 连续 6 张失败视为站点了限制，止损（已拿到的照常返回）
    if (consecutiveMiss >= 6) break
    const batch = tokens.slice(i, i + CHUNK)
    const part = await Promise.all(batch.map(async token => {
      try {
        const r = await fetch(`${location.origin}/image.aspx?url=${token}`)
        if (!r.ok) return null
        return extractFullImage(await r.text())
      } catch {
        return null
      }
    }))
    part.forEach((v, j) => {
      results[i + j] = v
      consecutiveMiss = v ? 0 : consecutiveMiss + 1
    })
  }
  return results
}

/**
 * 一本写真。girl 页给标题（`<title>` 含 `[23P]`）、每张缩略的 base64 与对应
 * token；原图按 token 逐页抓（每页 1 张全尺寸 base64 webp）。
 */
async function fetchDetail(id: string): Promise<MultiImageDetail> {
  if (detailCache?.id === id) return detailCache.data

  const source = `${location.origin}/girl/${id}.html`
  const resp = await fetch(source)
  if (!resp.ok) return {}
  const html = await resp.text()
  const doc = new DOMParser().parseFromString(html, 'text/html')

  const thumbs = [...doc.querySelectorAll<HTMLAnchorElement>('a.thumbnail[href*="/image.aspx?url="]')]
    .map(a => {
      const token = (/url=([A-Za-z0-9_-]+)/.exec(a.getAttribute('href') ?? '') || [])[1] ?? ''
      const style = (a.querySelector('.img-div') ?? a).getAttribute('style') || ''
      const previewUrl = ((style.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/) || [])[1] ?? '').replace(/["']/g, '').trim()
      return { token, previewUrl }
    })
    .filter(t => t.token && /^data:image\//.test(t.previewUrl))

  if (!thumbs.length) return {}

  // 中途失败过多时 fetchTokensFull 会自行止损
  const fulls = await fetchTokensFull(thumbs.map(t => t.token))

  const images: PostImage[] = []
  fulls.forEach((full, i) => {
    if (!full) return
    images.push({ fileUrl: full, previewUrl: thumbs[i].previewUrl, width: 0, height: 0 })
  })

  const rawTitle = (/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '').replace(/\s*\|\s*www\.nlegs\.com\s*$/, '').trim()
  const mediaCount = Number(/\[(\d+)P\]/.exec(rawTitle)?.[1] ?? 0)

  const data: MultiImageDetail = images.length
    ? {
        fileUrl: images[0].fileUrl,
        tags: [],
        source,
        images,
        title: rawTitle,
      }
    : {}
  // mediaCount 挂在标题语义上，detail 不覆盖列表值（列表阶段为 0，弹窗用 images.length）
  detailCache = { id, data }
  return data
}

/* --------------------------------- 适配器导出 -------------------------------- */

export const nlegs: MultiImageAdapter = {
  is: isNlegsList,
  posts: fetchPosts,
  detail: fetchDetail,
}
