import * as api from '@/api'

/**
 * 站点行为注册表 —— 列表与详情共用的唯一登记处。
 *
 * 顺序即分发优先级：`is()` 自上而下第一个命中且具备对应能力的生效，
 * 末尾是兜底空实现。专用适配器必须排在 `booruAction`（包站通用实现）之前。
 * 同一 host 的子适配器（gelbooru/gelbooru.fav、rule34.fav/rule34.firefox、
 * sankaku 三变体、moebooru 各页）靠 URL/路径互斥，相对顺序不可调换。
 */
export const siteActions: api.SiteAdapter[] = [
  api.moebooru.popular,
  api.moebooru.pool,
  api.moebooru.yanderehtml,
  api.gelbooru,
  api.gelbooru.fav,
  api.rule34.fav,
  api.rule34.firefox,
  api.r34paheal,
  api.booruAction,
  api.eshuushuu,
  api.zerochan,
  api.animepictures,
  api.allgirl,
  api.hentaibooru,
  api.kusowanka,
  api.anihonetwallpaper,
  api.nozomila,
  api.sankaku.idol,
  api.sankaku,
  api.sankaku.complex,
  api.szurubooru,
  api.mikubooru,
  api.realbooru,
  api.rule34hentai,
  api.uhdpaper,
  api.sixteenKNote,
  api.sixteenKClub,
  // 同一 host 的两个视图靠路径互斥：列表页抓站点列表，文章页把整篇图当成瀑布流条目
  api.everia.list,
  api.everia.post,
  // hentai-cosplay-xxx：列表页弹层看整组图（images 回填到缩略条），详情页直开时喂瀑布流
  api.hentaiCosplay,
  api.hentaiclub.list,
  api.hentaiclub.post,
  // huamao：合集是另一套多图详情，列表页弹层 + /mix/{id} 直开两种入口
  api.huamao.list,
  api.huamao.mix,
  // wallhaven：只接管列表型页面（/latest /hot /toplist /random /search），
  // 单图页与用户页交给站点自己
  api.wallhaven,
  // cin.wtf：列表 25 条/页，详情弹窗吃 `/v/{id}` 的 SSR 页数组
  api.cin,
  // nanairo.co：写真集列表 24 条/页（`?text=` 站内搜索），详情弹窗吃 `/ja/photos/{id}` 的图集
  api.nanairo,
  // galleryepic：cosplay 列表路径分页 25 条/页（无站内搜索），详情弹窗吃 flight 里的全量图集
  api.galleryepic,
  // 少女志：列表走 WP REST（主题自身的分页只有第一页），详情弹窗吃正文里公开的图集
  api.shaonvzhi,
  // dimtown：列表与详情都走站内 JSON 接口（图集不在 HTML 里），30 条/页
  api.dimtown,
  // misskon：WP 站，列表 20 条/页，详情吃 REST 正文里的整篇图集
  api.misskon,
  // wnacg：只做列表（原图一页一张且带当天签名，批量抓不划算），卡片进站点自己的阅读器
  api.wnacg,
  // hentaigamecg：静态 Hugo 相册站。同一 host 两个视图靠路径互斥 ——
  // 总列表 `/`、`/page/N/` 出 24 个相册卡片；相册页 `/{slug}/` 铺成瀑布流（一张图一条）
  api.hentaigamecg.list,
  api.hentaigamecg.album,
  // gsbooru：单图 booru，列表 20 条/页，详情页的 JSON-LD 一次给全原图/宽高/标签
  api.gsbooru,
  // 4kup：WP 图集站，列表 18 条/页（blogger 图床），详情吃 `.entry-content` 全量图并升 s0 原档
  api.fourKup,
  // jrants：WP 图集站（REST 关闭，走 HTML），列表 30 条/页，详情 `.entry-content` 全量图
  api.jrants,
  // xxiav：WP 图集站，列表 40 条/页（timthumb 缩略），详情 `article .single-content` 全量图
  api.xxiav,
  // ikanins：WP 空壳站（正文全靠 JS 渲染），列表与详情都走 REST
  api.ikanins,
  // nvshenji：PbootCMS，分类 `_N` 后缀翻页，详情按 alt="…第N张图片" 过滤正文
  api.nvshenji,
  // hotgirl：WP PsyPlay，列表 48 条/页，详情 `?num=N` 内页翻页取全 blogger 代理原图
  api.hotgirl,
  // aagfans：Flatsome + Photon，列表固定 /gallery-m/，详情 HTML 图换 ?ssl=1 全尺寸
  api.aagfans,
  // buondua：偏移翻页 /?start=N，详情 ( Page N / M ) 内页分页取全
  api.buondua,
  // lovecutes：列表 16 条/页，详情 /article/{id}/page/N/ 分页摊开全图集
  api.lovecutes,
  // taotu：静态生成站，首页=最新页、页码递减；列表 42 条/页，详情 data-fancybox 全图
  api.taotu,
  // photos18：自建 CMS，列表 100 条/页，详情 img.photos18.com avif 原图一次给全
  api.photos18,
  // emonl：WP begin 主题（REST 关闭），列表 20 条/页，详情 .entry-content cdn 直出
  api.emonl,
  // gravureprincess：Blogger 站，列表/详情/标签搜索全走 feed JSON，原图图床 s0 档
  api.gravureprincess,
  // foamgirl：WP CX-UDY 主题（预览站），列表 20 条/页，详情 _N.html 内页分页收预览图
  api.foamgirl,
  // cydmyz：WP 资源站（预览站），列表 /page/N（无尾斜杠），详情 post-content 内联图直出
  api.cydmyz,
  // hotgirlchina：WP 博客（预览站），列表白名单接管，详情 photo-gallery 一次给全
  api.hotgirlchina,
  // 8se：xchina 套图聚合站，列表 /photos/N.html，详情内页分页 + 图床 {N}.jpg 原图
  api.eightSe,
  // nlegs：ASP.NET 站，缩略与原图全部 base64 内嵌（原图每张一页 HTML）
  api.nlegs,
  // cosblay：WP GeneratePress 写真站，列表 32 篇/页，详情 c1 域原图，搜索走 REST
  api.cosblay,
  { is: () => true, posts: async () => [] },
]

if (import.meta.env.DEV) {
  // 自检：既没有 posts 也没有 detail 的死条目
  siteActions.forEach((adapter, index) => {
    if (!adapter.posts && !adapter.detail) {
      console.warn(`[siteActions] 第 ${index} 项既无 posts 也无 detail，永远不会被分发到`)
    }
  })
  // 自检：detail 适配器按设计 host 互斥，同页命中多个说明判定写重了
  // （posts 不做此检查：booruAction 与专用适配器同页命中属于有意的优先级设计）
  const detailHits = siteActions
    .map((adapter, index) => ({ adapter, index }))
    .filter(({ adapter }) => adapter.detail && adapter.is())
  if (detailHits.length > 1) {
    console.warn(`[siteActions] ${location.host} 上多个 detail 适配器同时命中:`, detailHits.map(e => e.index))
  }
}
