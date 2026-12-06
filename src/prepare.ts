import prepareStyle from '@/styles/prepare.css?inline'
import ydStyle from '@/styles/yandere.css?inline'
import knStyle from '@/styles/konachan.css?inline'
import customStyle from '@/styles/custom.css?inline'
import { initialSettings } from '@/store/settings'

console.log('initialSettings: ', initialSettings)

function doNotRun() {
  const mimeTypes = ['jpg', 'jpeg', 'png', 'gif', 'mp4', 'webm', 'json', 'xml']
  return mimeTypes.some(e => location.pathname.endsWith(`.${e}`))
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function isMoebooru() {
  return ['yande.re', 'konachan', 'lolibooru', 'sakugabooru'].some(e => location.host.includes(e))
}

export async function prepareApp(callback?: () => void) {
  if (doNotRun()) return
  // 必须早于 store 读取 `?tags=`：站内搜索链接要在这里翻成我们的形态
  normalizeCinSearchUrl()
  addSiteStyle()
  if (isMoebooru()) {
    bindDblclick()
    setMoebooruLocale()
    translateTags()
    addMoeLocaleSelect()
    addWfTypeSelect()
    initLayout()
  } else {
    translateDanbooruTags()
  }
  await sleep(1000)
  setMasonryMode(async () => {
    removeOldListeners()
    await initMasonry()
    callback?.()
  })
}

const wfTypeActions: Record<string, Function> = {
  masonry: (list: HTMLElement) => {
    list.classList.add('mm-masonry')
    for (const item of list.children) {
      const img = item.querySelector('img')
      const w = Number(img?.getAttribute('width'))
      let h = Number(img?.getAttribute('height'))
      h += w * 0.17
      item.setAttribute('style', `width:auto;margin:0 0 12px 0;vertical-align:top;--w:${w};--h:${h}`)
      item.classList.add('mm-masonry__item')
      img?.classList.add('mm-masonry__img')
    }
  },
  grid: (list: HTMLElement) => {
    list.classList.add('mm-masonry')
    for (const item of list.children) {
      const img = item.querySelector('img')
      item.setAttribute('style', 'width:auto;margin:0 0 12px 0;vertical-align:top;--img-proportional-height:263;')
      item.classList.add('mm-masonry__item')
      img?.classList.add('mm-masonry__img')
    }
  },
  justified: (list: HTMLElement) => {
    list.classList.add('justified-container')
    for (const item of list.children) {
      const img = item.querySelector('img')
      const w = Number(img?.getAttribute('width'))
      const h = Number(img?.getAttribute('height'))
      const width = w * 300 / h
      item.setAttribute('style', `width:${width}px;flex-grow:${width};margin:0 10px 10px 0;vertical-align:top;`)
      item.querySelector('.thumb')?.setAttribute('style', `padding-bottom:${h / w * 101}%`)
      item.classList.add('justified-item')
    }
  },
}

async function initLayout() {
  if (!location.href.includes('yande.re/post')) return
  const listEl = document.querySelector('#post-list-posts')
  if (!listEl) return
  const wfType = initialSettings.masonryLayout || 'masonry'
  wfTypeActions[wfType]?.(listEl)
}

/**
 * 单帖详情页（`/post/123`、`/posts/123`）。
 *
 * 自动挂载会把整个页面替换成全站瀑布流，于是列表里的「打开原帖」进入详情页后
 * 又被拉回第 1 页列表，且无法回退。这里按路径形态判断，不区分站点：
 * 列表页是 `/posts`、`/post?tags=`、`/posts/query=xxx`，都不会命中。
 */
const isPostDetailPath = /^\/posts?\/\d+\/?$/.test(location.pathname)

/**
 * 站点自己的「非列表页」同样不能接管。
 *
 * wallhaven 只有 `/latest /hot /toplist /random /search` 这几个路径带缩略图网格，
 * 单图页 `/w/{id}`、`/user/*`、`/settings`、`/collections` 都必须原样留给站点，
 * 否则整页会被替换成空瀑布流。形态与 `src/api/wallhaven.ts` 的 `LIST_PATH_RE` 保持一致。
 */
const WALLHAVEN_LIST_PATH = /^\/(?:|latest|hot|toplist|random|search)\/?$/
const isSiteNonListPath = /^(?:www\.)?wallhaven\.cc$/.test(location.hostname)
  && !WALLHAVEN_LIST_PATH.test(location.pathname)

/**
 * cin.wtf 的列表页是首页 `/` 和站内搜索页 `/search`（后者会被 `normalizeCinSearchUrl`
 * 改写成 `/?tags=`），`/v/{id}`（单帖）、`/chat`、`/dump` 等必须原样留给站点，
 * 否则单帖页会被换成一个空瀑布流。
 * 形态与 `src/api/cin.ts` 的 `isCinList` 保持一致。
 */
const CIN_LIST_PATH = /^\/(?:search\/?)?$/
const isCinNonListPath = /(^|\.)cin\.wtf$/.test(location.hostname)
  && !CIN_LIST_PATH.test(location.pathname)

/**
 * nanairo.co 只接管写真集列表 `/ja/photos`，单册 `/ja/photos/{id}` 与视频站本体
 * （`/ja`、`/ja/videos`、`/ja/casts/*`）必须原样留给站点 —— 否则首页会被换成
 * 一个空瀑布流，而这站的主体恰恰是视频。形态与 `src/api/nanairo.ts` 的 `LIST_PATH` 一致。
 */
const NANAIRO_LIST_PATH = /^\/ja\/photos\/?$/
const isNanairoNonListPath = /(^|\.)nanairo\.co$/.test(location.hostname)
  && !NANAIRO_LIST_PATH.test(location.pathname)

/**
 * galleryepic 只接管中文列表 `/zh`、`/zh/cosplays/{page}`，其余（`/zh/cosplay/{id}`
 * 详情、`/zh/coser/*`、`/zh/albums/*`、其他语言版本）必须原样留给站点。
 * 形态与 `src/api/galleryepic.ts` 的 `LIST_PATH_RE` 一致。
 */
const GALLERYEPIC_LIST_PATH = /^\/zh(?:\/cosplays\/\d+)?\/?$/
const isGalleryEpicNonListPath = /(^|\.)galleryepic\.com$/.test(location.hostname)
  && !GALLERYEPIC_LIST_PATH.test(location.pathname)

/**
 * 少女志只接管列表型路径（首页、分类页及其 `/page/N`），帖子 `/17656`、
 * `/users/*`、`/gold` 等必须原样留给站点。形态与 `src/api/shaonvzhi.ts` 的 `LIST_PATH_RE` 一致。
 */
const SHAONVZHI_LIST_PATH = /^\/(?:|page\/\d+|(?:cosplay|free_cosplay|shaonvxiezhen|shaonvheji|all_photo)(?:\/page\/\d+)?)\/?$/
const isShaonvzhiNonListPath = /(^|\.)shaonvzhi\.top$/.test(location.hostname)
  && !SHAONVZHI_LIST_PATH.test(location.pathname)

/**
 * 次元小镇的列表是首页、分类 slug 页及其 `/page/N`；帖子 `/{id}.html`、
 * `/user.html`、`/search` 等留给站点。形态与 `src/api/dimtown.ts` 的 `LIST_PATH_RE` 一致。
 */
const DIMTOWN_LIST_PATH = /^\/(?:|page\/\d+|(?:pixiv-illustration|pixiv-painter|acg-wallpaper|pc-wallpaper|illustration|role-illustration|vip-illustration|cosplay|lolita|jk|hanfu|vipcos|comictx|lolitx|mantx|loverstx|shouban)(?:\/page\/\d+)?)\/?$/
const isDimtownNonListPath = /^dimtown\.com$/.test(location.hostname)
  && !DIMTOWN_LIST_PATH.test(location.pathname)

/**
 * misskon 的帖子是 `/121778-slug/`（站内分页再加 `/2/`），其余都是列表；
 * 形态与 `src/api/misskon.ts` 的 `POST_PATH_RE` 一致。
 */
const MISSKON_POST_PATH = /^\/\d+-[^/]+(?:\/\d+)?\/?$/
const isMisskonNonListPath = /^misskon\.com$/.test(location.hostname)
  && MISSKON_POST_PATH.test(location.pathname)

/**
 * wnacg 只接管列表（`/albums*.html`、`/search`），图集页 `/photos-index-aid-N.html`
 * 与看图页 `/photos-view-id-N.html` 必须原样留给站点 —— 一页一张原图，接管了反而没法读。
 * 形态与 `src/api/wnacg.ts` 的 `isWnacgList` 一致。
 */
function isWnacgNonListPath() {
  if (!/(^|\.)wnacg\.com$/.test(location.hostname)) return false
  const { pathname } = location
  if (pathname === '/' || pathname === '/albums.html') return false
  if (/^\/albums-index-(?:page-\d+|cate-\d+(?:-page-\d+)?)\.html$/.test(pathname)) return false
  if (pathname.startsWith('/search')) return false
  return true
}

/**
 * hentaigamecg 接管总列表 `/`、`/page/N/` 与相册 `/{slug}/`、`/{slug}/page/N/`；
 * 单图页 `/{slug}/{name}/` 必须原样留给站点 —— 站点自己的看图器带上一张/下一张。
 * 形态与 `src/api/hentaigamecg.ts` 的 `LIST_PATH_RE` / `ALBUM_PATH_RE` 一致。
 */
const HENTAIGAMECG_LIST_PATH = /^\/(?:page\/\d+\/?)?$/
const HENTAIGAMECG_ALBUM_PATH = /^\/[^/.]+\/(?:page\/\d+\/?)?$/
const isHentaiGameCgNonListPath = /^hentaigamecg\.com$/.test(location.hostname)
  && !HENTAIGAMECG_LIST_PATH.test(location.pathname)
  && !HENTAIGAMECG_ALBUM_PATH.test(location.pathname)

/**
 * gsbooru 只接管 `/posts` 列表；单帖 `/posts/view/{id}`、`/tags`、`/wiki`、`/forums`
 * 与落地页 `/` 都留给站点。形态与 `src/api/gsbooru.ts` 的 `LIST_PATH_RE` 一致。
 */
const isGsbooruNonListPath = /^gsbooru\.org$/.test(location.hostname)
  && !/^\/posts\/?$/.test(location.pathname)

/**
 * 4kup 的帖子是 `/{slug}/`（单段路径，排除 `page`），列表是 `/`、`/page/N/`、`?s=`；
 * 形态与 `src/api/4kup.ts` 的 `POST_PATH_RE` 一致。
 */
const is4kupNonListPath = /^4kup\.net$/.test(location.hostname)
  && /^\/(?!page(?:\/\d+)?\/?$)[^/]+\/?$/.test(location.pathname)

/**
 * jrants 的帖子是 `/{14 位数字}.html`，其余都是列表；
 * 形态与 `src/api/jrants.ts` 的 `POST_PATH_RE` 一致。
 */
const isJrantsNonListPath = /(^|\.)jrants\.com$/.test(location.hostname)
  && /^\/\d+\.html(?:\/\d+)?\/?$/.test(location.pathname)

/**
 * xxiav 的帖子是 `/html/{年}/{月}/{id}.html`，其余都是列表；
 * 形态与 `src/api/xxiav.ts` 的 `POST_PATH_RE` 一致。
 */
const isXxiavNonListPath = /^www\.xxiav\.com$/.test(location.hostname)
  && /^\/html\/\d{4}\/[^/]+\/\d+\.html(?:\/\d+)?\/?$/.test(location.pathname)

/**
 * ikanins 的帖子是 `/{slug}/`（排除栏目 `/meinv/`、`/week/`）；站点 HTML 是空壳，
 * 帖子页同样原样留给站点自己的 JS 渲染。
 * 形态与 `src/api/ikanins.ts` 的 `POST_PATH_RE` 一致。
 */
const isIkaninsNonListPath = /(^|\.)ikanins\.com$/.test(location.hostname)
  && /^\/(?!meinv\/?$|week\/?$|page\/)[^/]+\/?$/.test(location.pathname)

/**
 * nvshenji 的帖子是 `/数字.html`；分类 `/cos/` 与搜索页 `/search/` 都是列表。
 * 形态与 `src/api/nvshenji.ts` 的 `POST_PATH_RE` 一致。
 */
const isNvshenjiNonListPath = /^nvshenji\.xyz$/.test(location.hostname)
  && /^\/\d+\.html$/.test(location.pathname)

/**
 * hotgirl.asia 的帖子是 `/{slug}/`；栏目 `/genre/`、标签、WP 系统路径都是列表。
 * 形态与 `src/api/hotgirl.ts` 的 `POST_PATH_RE` 一致。
 */
const isHotgirlNonListPath = /^hotgirl\.asia$/.test(location.hostname)
  && /^\/(?!page\/|genre\/|tag\/|category\/|author\/|wp-json|wp-admin|20\d\d\/)[^/?]+\/?$/.test(location.pathname)

/**
 * aagfans 的帖子是 `/{slug}/`；首页是落地页（同列表接管，但内容按 /gallery-m/ 处理），
 * 其余已知栏目路径是列表。
 * 形态与 `src/api/aagfans.ts` 的 `POST_PATH_RE` 一致。
 */
const isAagfansNonListPath = /^aagfans\.net$/.test(location.hostname)
  && /^\/(?!gallery-m\/?$|gallery\/|video\/|leaks\/?$|adults-only-18\/?$|studio-lists\/?$|pay-per-post\/?$|secret-photosets\/?$|korean-model-lists\/?$|profile-m\/?$|login\/?$|logout-m\/?$|vote\/?$|contact\/?$|register\/?$|page\/|tag\/|category\/|author\/|wp-json|wp-admin|cart|my-account|checkout|\?)[^/?]+\/?$/.test(location.pathname)

/**
 * buondua 的帖子是 `/{slug}-{数字id}`；`/tag/`、`/hot`、`/collection` 都是列表。
 * 形态与 `src/api/buondua.ts` 的 `POST_PATH_RE` 一致。
 */
const isBuonduaNonListPath = /^buondua\.com$/.test(location.hostname)
  && /^\/[a-z0-9-]+-\d{3,}\/?$/.test(location.pathname)

/**
 * lovecutes 的帖子是 `/article/{id}/`（含 /page/N/ 内页）；语言前缀 `/en/` 等留给站点。
 * 形态与 `src/api/lovecutes.ts` 的 `POST_PATH_RE` 一致。
 */
const isLovecutesNonListPath = /(^|\.)lovecutes\.com$/.test(location.hostname)
  && /^\/article\/\d+\/(?:page\/\d+\/?)?$/.test(location.pathname)

/**
 * taotu 的帖子是 `/{栏目}/{系列}/{NNNNN-slug}/`（≥2 段路径）；
 * 列表 `/`、`/popular/`、`/page-N.html` 都是 ≤1 段。
 * 形态与 `src/api/taotu.ts` 的 `POST_PATH_RE` 一致。
 */
const isTaotuNonListPath = /^taotu\.org$/.test(location.hostname)
  && /^\/[^/]+\/[^/]+\/(?:[^/]+\/)?$/.test(location.pathname)

/**
 * photos18 的帖子是 `/v/{id}`（id 大小写混合）；根路径与 `/sort/…` 都是列表。
 * 形态与 `src/api/photos18.ts` 的 `POST_PATH_RE` 一致。
 */
const isPhotos18NonListPath = /(^|\.)photos18\.com$/.test(location.hostname)
  && /^\/v\/[a-z0-9]+\/?$/i.test(location.pathname)

/**
 * emonl 的帖子是 `/{id}.html`；WP 翻页 `/page/N/` 与语言前缀 `/zh/`、`/en/` 都是列表。
 * 形态与 `src/api/emonl.ts` 的 `POST_PATH_RE` 一致。
 */
const isEmonlNonListPath = /(^|\.)emonl\.com$/.test(location.hostname)
  && /^\/\d+\.html\/?$/.test(location.pathname)

/**
 * idol.gravureprincess 的帖子是 `/{年}/{月}/{slug}.html`；Blogger feed 与静态页
 * 留给站点自己，其余（首页、label 搜索、归档）都是列表。
 * 形态与 `src/api/gravureprincess.ts` 的 `POST_PATH_RE` 一致。
 */
const isGravureprincessNonListPath = /^idol\.gravureprincess\.date$/.test(location.hostname)
  && (/^\/20\d\d\/\d{2}\/[^/]+\.html$/.test(location.pathname) || /^\/(?:feeds|p)\//.test(location.pathname))

/**
 * foamgirl 的帖子是 `/{id}.html`（内页 `/{id}_N.html`）；栏目页与 `/page/N/` 都是列表。
 * 形态与 `src/api/foamgirl.ts` 的 `POST_PATH_RE` 一致。
 */
const isFoamgirlNonListPath = /(^|\.)foamgirl\.net$/.test(location.hostname)
  && /^\/\d+(?:_\d+)?\.html\/?$/.test(location.pathname)

/**
 * cydmyz 的帖子是 `/{id}.html`；栏目页与 `/page/N`（无尾斜杠）都是列表。
 * 形态与 `src/api/cydmyz.ts` 的 `POST_PATH_RE` 一致。
 */
const isCydmyzNonListPath = /^cydmyz\.com$/.test(location.hostname)
  && /^\/\d+\.html\/?$/.test(location.pathname)

/**
 * hotgirlchina 只接管列表白名单（`/`、`/page/N/`、`/category|tag/…`）；
 * 帖子是任意 slug 根路径，黑名单列不全，反过来列白名单。
 * 形态与 `src/api/hotgirlchina.ts` 的 `LIST_PATH_RE` 一致。
 */
const isHotgirlchinaNonListPath = /^hotgirlchina\.com$/.test(location.hostname)
  && !/^\/(?:|page\/\d+\/?|(?:category|tag)\/[^/]+(?:\/page\/\d+\/?)?)\/?$/.test(location.pathname)

/**
 * 8se 只接管 `/photos/N.html` 列表；首页（站群导航）、分类页与详情页留给站点。
 * 形态与 `src/api/8se.ts` 的 `LIST_PATH_RE` 一致。
 */
const is8seNonListPath = /(^|\.)8se\.me$/.test(location.hostname)
  && !/^\/photos\/\d+\.html$/.test(location.pathname)

/**
 * nlegs 接管 `/`、`/model/N.html`（首页翻页）与 `/photo/N.html`；girl 详情、image.aspx 等留给站点。
 * 形态与 `src/api/nlegs.ts` 的 `LIST_PATH_RE` 一致。
 */
const isNlegsNonListPath = /(^|\.)nlegs\.com$/.test(location.hostname)
  && !/^\/(?:|(?:model|photo)\/\d+\.html)$/.test(location.pathname)

/**
 * cosblay 的帖子是 `/{id}.html`；首页、栏目、`/page/N`、搜索页都是列表。
 * 形态与 `src/api/cosblay.ts` 的 `POST_PATH_RE` 一致。
 */
const isCosblayNonListPath = /(^|\.)cosblay\.com$/.test(location.hostname)
  && /^\/\d+\.html\/?$/.test(location.pathname)

/**
 * 把 cin.wtf 自己的搜索链接翻成我们的形态。
 *
 * 站点链接长这样：`/search?query=imouto&tags=tags%3Asister&popular=popular-weekly&page=1`，
 * 参数名与直觉相反：`query` 是自由词，`tags` 是 `type:name` 的标签筛选，
 * `popular` 才是排序，`page` 是页码。
 *
 * 这页站点自己也能用，但要等 6~12 秒才发请求（Next 懒水合，前十几秒只渲染出导航和
 * 四个空 tab），所以这里直接翻成 `/?tags=tags:"sister" imouto sort:popular-weekly`，
 * 交给瀑布流立刻出图。
 *
 * 路径换成 `/` 有两个作用：只翻译一次（再进站不会二次翻译），以及接管判定与普通首页一致。
 * `page` 丢弃 —— 列表一律从第 1 页开始。
 */
function normalizeCinSearchUrl() {
  if (!/(^|\.)cin\.wtf$/.test(location.hostname) || !/^\/search\/?$/.test(location.pathname)) return

  const params = new URLSearchParams(location.search)
  const rawTag = (params.get('tags') ?? '').trim()
  const freeWord = (params.get('query') ?? '').trim()
  const sort = (params.get('popular') ?? '').trim()

  const parts: string[] = []
  // `tags:sister` → `tags:"sister"`：接口只认带引号的形式。名字里的空格站点写成 `+`，
  // URLSearchParams 解码后已经是空格，这里只需补引号。
  const tag = rawTag.match(/^([-+]?)([a-z-]+):(.*)$/i)
  if (tag) parts.push(`${tag[1]}${tag[2]}:"${tag[3].replace(/"/g, '')}"`)
  else if (rawTag) parts.push(rawTag)
  if (freeWord) parts.push(freeWord)
  // 排序值在这里不校验，交给 `src/api/cin.ts` 的 `parseTags` 统一裁决
  // （未知值回落成默认的 `date`），免得两处白名单各说各话。
  if (sort) parts.push(`sort:${sort}`)

  const url = new URL(location.href)
  url.pathname = '/'
  url.search = ''
  if (parts.length) url.searchParams.set('tags', parts.join(' '))
  history.replaceState(history.state, '', url)
}

const isDetailPath = isPostDetailPath
  || isSiteNonListPath
  || isCinNonListPath
  || isNanairoNonListPath
  || isGalleryEpicNonListPath
  || isShaonvzhiNonListPath
  || isDimtownNonListPath
  || isMisskonNonListPath
  || isWnacgNonListPath()
  || isHentaiGameCgNonListPath
  || isGsbooruNonListPath
  || is4kupNonListPath
  || isJrantsNonListPath
  || isXxiavNonListPath
  || isIkaninsNonListPath
  || isNvshenjiNonListPath
  || isHotgirlNonListPath
  || isAagfansNonListPath
  || isBuonduaNonListPath
  || isLovecutesNonListPath
  || isTaotuNonListPath
  || isPhotos18NonListPath
  || isEmonlNonListPath
  || isGravureprincessNonListPath
  || isFoamgirlNonListPath
  || isCydmyzNonListPath
  || isHotgirlchinaNonListPath
  || is8seNonListPath
  || isNlegsNonListPath
  || isCosblayNonListPath

const isAutoWf = (() => {
  const params = new URLSearchParams(location.search)
  // `_wf=1` 视为用户显式要求，跳过详情页守卫
  if (params.get('_wf')) return true
  return initialSettings.autoWaterfall && !isDetailPath
})()

function addWfTypeSelect() {
  if (!location.href.includes('yande.re/post')) return
  if (isAutoWf) return
  const type = initialSettings.masonryLayout || 'masonry'
  document.body.insertAdjacentHTML('beforeend', `<select id="wf-type-select">${Object.keys(wfTypeActions).map(e => `<option ${type == e ? 'selected' : ''} value="${e}">${e}</option>`).join('')}</select>`)
  const sel = document.querySelector('#wf-type-select') as HTMLSelectElement
  sel?.addEventListener('change', function () {
    const { value } = this
    if (!value) return
    initialSettings.masonryLayout = value as any
    localStorage.setItem('YM_APP_SETTINGS', JSON.stringify(initialSettings))
    setTimeout(() => {
      location.reload()
    }, 200)
  })
}

async function initMasonry() {
  replaceDocument()
  if (import.meta.env.PROD) await loadDeps()
}

function addSiteStyle() {
  GM_addStyle(prepareStyle)
  if (location.host.includes('yande.re')) {
    GM_addStyle(ydStyle)
  }
  if (location.host.includes('konachan')) {
    GM_addStyle(ydStyle + knStyle)
  }
}

const locales = ['de', 'en', 'es', 'ja', 'ru', 'zh_CN', 'zh_TW']

function setMoebooruLocale() {
  if (document.title === 'Access denied') return
  if (document.cookie.includes('locale=')) return
  if (isAutoWf) return
  const url = new URL(location.href)
  if (url.searchParams.get('locale')) return
  const browserLang = navigator.language
  const locale = locales.find(e => e == browserLang.replace('-', '_') || e == browserLang.split('-')[0])
  if (!locale) return
  url.searchParams.set('locale', locale)
  location.assign(url)
}

function addMoeLocaleSelect() {
  if (isAutoWf) return
  document.body.insertAdjacentHTML('beforeend', `<select id="locale-select"><option value="">- lang -</option>${locales.map(e => `<option value="${e}">${e}</option>`).join('')}</select>`)
  const sel = document.querySelector('#locale-select') as HTMLSelectElement
  sel?.addEventListener('change', function () {
    const { value } = this
    if (!value) return
    const url = new URL(location.href)
    url.searchParams.set('locale', value)
    location.assign(url)
  })
}

function bindDblclick() {
  document.addEventListener('dblclick', e => {
    const prev = document.querySelector('a.previous_page') as HTMLAnchorElement
    const next = document.querySelector('a.next_page') as HTMLAnchorElement
    const w = document.documentElement.offsetWidth || document.body.offsetWidth
    const clickX = e.clientX
    clickX > w / 2 ? next?.click() : prev?.click()
  })
}

function setTagText(seletcor: string, textEn?: (el: HTMLElement) => string, display?: (en: string, cn: string) => string) {
  const elements = document.querySelectorAll<HTMLElement>(seletcor)
  for (const item of elements) {
    const en = textEn?.(item) || item.innerHTML
    const cn = window.__tagsCN?.[en]
    if (cn) item.innerHTML = display?.(en, cn) || `${en} [${cn}]`
  }
}

function translateTags() {
  const locale = document.cookie.match(/locale=(\w+)/)?.[1]
  if (locale && locale !== 'zh_CN') return
  const text = getResourceText('tagscn')
  if (!text) return
  try {
    window.__tagsCN = JSON.parse(text)
  } catch (error) {
    console.warn('[YM] failed to parse tag translation:', error)
    window.__tagsCN = {}
  }
  const url = new URL(location.href)
  if (url.pathname == '/tag') return setTagText('td[class^=tag-type] a:last-child')
  if (!url.pathname.includes('/post')) return
  const textEn = (el: HTMLElement) => el.innerHTML.replace(/\s+/g, '_')
  setTagText('#site-title a[href^="/post?tags="]', textEn)
  setTagText('#tag-sidebar a[href^="/post?tags="]:not(.no-browser-link)', textEn, (en, cn) => `[${cn}] ${en}`)
}

function translateDanbooruTags() {
  if (!navigator.language.includes('zh')) return
  const text = getResourceText('tagscnspace')
  if (!text) return
  try {
    window.__tagsCN = JSON.parse(text)
  } catch (error) {
    console.warn('[YM] failed to parse danbooru tag translation:', error)
    window.__tagsCN = {}
  }
  const textEn = (el: HTMLElement) => el.innerText.trim()
  const textCn = (en: string, cn: string) => `[${cn}] ${en}`
  setTagText('.tag-list li a[href*="post"]:not([onclick])', textEn, textCn)
  setTagText('#tag-sidebar li a[href*="post"]:not([onclick])', textEn, textCn)
  setTagText('#tags-table td.name-column a[href*="post"]', (el: HTMLElement) => el.innerText.trim().replace(/_/g, ' '), textCn)
}

function removeOldListeners() {
  try {
    document.documentElement.replaceWith(document.documentElement.cloneNode(true))
    document.body.replaceWith(document.body.cloneNode(true))
    unsafeWindow.onerror = null
    if (isMoebooru()) {
      const d = document as any
      const w = unsafeWindow as any
      d.stopObserving()
      w.$('login-popup-username').stopObserving()
      w.User = {
        form_username_focus: () => {},
        form_username_changed: () => {},
        form_username_blur: () => {},
      }
      w.ReportError = null
    }
  } catch (error) {
    console.log('error: ', error)
  }
}

function setMasonryMode(fn: () => void) {
  if (isAutoWf) return fn()
  if (location.href.includes('safebooru')) {
    const oldBtn = document.querySelector('#enter-masonry') as HTMLButtonElement
    oldBtn?.remove()
  }
  const btnText = navigator.language.includes('zh') ? '瀑布流模式' : 'Browsing'
  document.body.insertAdjacentHTML('beforeend', `<button id="enter-masonry" class="${initialSettings.detailButtonsBottom ? 'enter-button-bottom' : ''}">${btnText}</button>`)
  const btn = document.querySelector('#enter-masonry') as HTMLButtonElement
  btn?.addEventListener('click', () => { fn() })
}

const scriptLoadTimeout = 15000

function loadScriptByElement(src: string) {
  console.log('loadScriptByElement: ', src)
  return new Promise<void>((resolve, reject) => {
    const script = GM_addElement('script', { src })
    const timer = setTimeout(() => reject(new Error(`script load timeout: ${src}`)), scriptLoadTimeout)
    script.addEventListener('load', () => { clearTimeout(timer); resolve() }, false)
    script.addEventListener('error', () => { clearTimeout(timer); reject(new Error(`script load failed: ${src}`)) }, false)
  })
}

function loadScriptByEval(src: string) {
  console.log('loadScriptByEval: ', src)
  return new Promise<void>((resolve, reject) => {
    GM_xmlhttpRequest({
      method: 'GET',
      url: src,
      timeout: scriptLoadTimeout,
      onload(res) {
        if (res.status !== 200) { reject(new Error(`HTTP ${res.status}: ${src}`)); return }
        try {
          // indirect eval so top-level var declarations become real globals
          // eslint-disable-next-line no-eval
          (0, eval)(res.responseText)
          resolve()
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)))
        }
      },
      onerror() { reject(new Error(`script fetch failed: ${src}`)) },
      ontimeout() { reject(new Error(`script fetch timeout: ${src}`)) },
    })
  })
}

export async function loadScript(src: string) {
  try {
    await loadScriptByElement(src)
  } catch (error) {
    console.warn('[YM] script element load failed, falling back to eval:', src, error)
    await loadScriptByEval(src)
  }
}

const deps: { name: string; globalName: string; url: string }[] = [
  { name: 'vuejs', globalName: 'Vue', url: 'https://cdnjs.cloudflare.com/ajax/libs/vue/2.7.16/vue.min.js' },
  { name: 'vuetifyjs', globalName: 'Vuetify', url: 'https://cdnjs.cloudflare.com/ajax/libs/vuetify/2.7.2/vuetify.min.js' },
  { name: 'vuei18njs', globalName: 'VueI18n', url: 'https://cdnjs.cloudflare.com/ajax/libs/vue-i18n/8.28.2/vue-i18n.min.js' },
  { name: 'fxparserjs', globalName: 'XMLParser', url: 'https://cdnjs.cloudflare.com/ajax/libs/fast-xml-parser/4.4.0/fxparser.min.js' },
]

function loadScriptFromResource(source: string) {
  // inline scripts run synchronously when inserted, so the 'load' event can fire
  // before we could attach a listener; resolve right away and let the caller
  // check whether the library actually exposed its global
  GM_addElement('script', { textContent: source })
}

function pageGlobal(name: string) {
  const w = (typeof unsafeWindow !== 'undefined' ? unsafeWindow : window) as any
  return w?.[name]
}

async function waitForGlobal(name: string) {
  for (let i = 0; i < 20; i++) {
    if (typeof pageGlobal(name) !== 'undefined') return true
    await new Promise(resolve => setTimeout(resolve, 25))
  }
  return typeof pageGlobal(name) !== 'undefined'
}

async function loadDep(dep: { name: string; globalName: string; url: string }) {
  let source = ''
  try {
    source = GM_getResourceText(dep.name) || ''
  } catch (error) {
    console.warn('[YM] failed to read resource:', dep.name, error)
  }
  if (source) {
    try {
      loadScriptFromResource(source)
      if (await waitForGlobal(dep.globalName)) return
      console.warn('[YM] resource script did not expose global, falling back to CDN:', dep.globalName)
    } catch (error) {
      console.warn('[YM] resource script failed, falling back to CDN:', dep.name, error)
    }
  }
  await loadScript(dep.url)
}

async function loadDeps() {
  try {
    for (const dep of deps) {
      await loadDep(dep)
    }
  } catch (error) {
    console.error('[YM] failed to load dependencies:', error)
    const loadingText = document.querySelector('#loading p')
    if (loadingText) loadingText.textContent = 'Dependencies failed to load / 依赖加载失败'
    throw error
  }
}

function addResourceStyle(name: string) {
  try {
    const css = GM_getResourceText(name)
    if (css) GM_addStyle(css)
  } catch (error) {
    console.warn('[YM] failed to apply resource style:', name, error)
  }
}

function getResourceText(name: string) {
  try {
    return GM_getResourceText(name) || ''
  } catch (error) {
    console.warn('[YM] failed to read resource:', name, error)
    return ''
  }
}

function replaceDocument() {
  const el = document.querySelector('[name="csrf-token"]')
  const token = el?.getAttribute('content')
  token && sessionStorage.setItem('csrf-token', token)
  document.head.innerHTML = /* html */`
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, minimal-ui">
    <title>${location.host.toUpperCase()} Masonry</title>
  `.trim()
  addResourceStyle('normalizecss')
  addResourceStyle('vuetifycss')
  GM_addStyle(customStyle)
  document.body.innerHTML = /* html */`
    <div id="app">
      <div id="loading">
        <div id="loading-center">
          <div id="loading-center-absolute">
            <div class="loading-object" id="loading-object_one"></div>
            <div class="loading-object" id="loading-object_two"></div>
            <div class="loading-object" id="loading-object_three"></div>
            <p>&nbsp;読み込み中</p>
          </div>
        </div>
      </div>
    </div>
  `.trim()
}

/*! prepare end */
