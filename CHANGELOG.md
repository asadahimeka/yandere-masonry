## v0.39.2

- feat: 新增 4kup.net、jrants.com、xxiav.com、ikanins.com、nvshenji.xyz、hotgirl.asia、aagfans.net、buondua.com、lovecutes.com、taotu.org、photos18.com、emonl.com、gravureprincess.date、foamgirl.net、cydmyz.com、hotgirlchina.com、8se.me、nlegs.com、cosblay.com 共 19 个站点适配（列表与详情）

## v0.39.1

- feat: 新增 wallhaven.cc、cin.wtf、nanairo.co、galleryepic.com、shaonvzhi.top、dimtown.com、misskon.com、wnacg.com、hentaigamecg、gsbooru 站点适配
- feat: 列表内直接播放视频与动图，支持点击角标固定播放、悬停播放（默认关闭），离屏/打开详情/刷新列表时自动停止

## v0.39.0

- feat: 新增 16knote.com / 16k.club、everia、mikubooru 站点适配，以及 hentai-cosplay-xxx、hentaiclub、huamaobizhi 适配器
- feat: 多图帖支持（缩略图条、i/N 计数、Fancybox 画廊查看、列表卡片媒体数量角标）
- feat: 顶栏改为毛玻璃样式，滚动时自动收起、停止滚动后恢复
- feat: 标签 chip 点击可在所有支持站点打开标签搜索
- fix: 修复详情页主图按列表缩略图比例计算导致竖图被压扁，缩略图条支持滚轮/拖拽/箭头滚动
- fix: 修复 chan.sankakucomplex.com 瀑布流空白
- fix: szurubooru 帖子详情页不再自动挂载瀑布流
- fix: 修复顶栏自动隐藏闪烁并恢复背景显示
- chore: 站点适配器合并为单一注册表，站点列表改为构建期读取 sites.json
- chore: 统一标签译文口径，修正机翻条目、残留日文假名与同义 key 译法

## v0.38.0

- feat: 支持自建 szurubooru 站点（API 列表、Token 鉴权、多站点配置、导航抽屉显示已配置域名）
- feat: 新增 uhdpaper.com 适配器（光标分页、列表/详情标签解析、点击标签站内搜索、详情页点击下载按钮下载原图）
- feat: hentaibooru 等站详情弹窗点击标签可直接打开标签搜索
- fix: 详情请求失败时保留已加载的标签
- chore: 更新中文标签翻译

## v0.37.7

- fix: 修正标签翻译，统一作品名与角色名的官方译名
- fix: 修复 danbooru 在 Firefox 下因伪装 UA 导致的 403
- fix: 修复 rule34.paheal.net 因缺少文件扩展名导致无法加载
- fix: 修复 Zerochan 因接口异常与弹窗挑战导致无法加载
- chore: 合并标签数据源为单一 tags_cn.csv，并重写标签数据构建脚本

## v0.37.6

- fix: 修复 danbooru 无法加载

## v0.37.5

- fix: 修复 gelbooru 无法下载图片到子目录

## v0.37.4

- fix: 修复 e-shuushuu.net 无法加载

## v0.37.3

- fix: 修复 gelbooru 无法下载原图

## v0.37.2

- feat: 新增通过 FileSystemAccess API 下载图片的设置
- fix: 修复 Safari 浏览下无法加载

## v0.37.1

- fix: 修复深色模式设置失效


## v0.37.0

- feat: Justified 布局缩略图宽度调整设置
- feat: 图片详情弹窗操作按钮栏与标签栏位置互换设置
- feat: 点击详情图片是否关闭弹窗的设置
- fix: 修复 Zerochan API 挑战
- fix: 尝试修复批量选择后导出的下载TXT文件异常

## v0.36.10

- fix: 修复 rule34.xxx 视频无法加载

## v0.36.9

- fix: 修复 danbooru 添加收藏时的错误提示

## v0.36.8

- fix: 修复 rule34.xxx 无法加载

## v0.36.4

- fix: https://idol.sankakucomplex.com 切换为 https://www.idolcomplex.com

## v0.36.3

- fix: 更新标签翻译

## v0.36.2

- feat: 支持 rule34hentai.net

## v0.36.1

- fix: 标签导出功能支持全站点

## v0.36.0

- feat: danbooru 添加标签导出功能

## v0.35.9

- fix: 修复 Firefox rule34.xxx 无法添加收藏
- feat: 添加一种瀑布流布局，使用 CSS Grid 实现

## v0.35.8

- feat: yande.re/konachan/danbooru 支持在详情弹窗左上角显示 Artist/Character/Copyright 标签

## v0.35.7

- fix: 修复 gelbooru 无法加载

## v0.35.6

- fix: 修复因标签黑名单导致的无法继续加载问题
- fix: 样式修改

## v0.35.5

- fix: 尝试修复 rule34.xxx 评分阈值与 AI 开关不生效的问题

## v0.35.4

- fix: 修复 Firefox 下 rule34.xxx 无法加载

## v0.35.3

- fix: virtual 布局可选择列数
- fix: 替换 nozomi 链接

## v0.35.2

- fix: 修复 sankaku 无法加载

## v0.35.1

- fix: 修复 realbooru.com 详情 GIF 无法加载

## v0.35.0

- feat: 新增 danbooru/gelbooru/rule34.xxx 的搜索标签自动补全

## v0.34.1

- fix: 修复 realbooru.com 无法加载

## v0.34.0

- feat: 显示列表图片的分辨率
- fix: 优化瀑布流虚拟列表组件
- fix: 修复 xbooru 图片链接

## v0.33.6

- fix: 修复 rule34.xxx 图片链接

## v0.33.5

- fix: 修复 rule34.paheals 下载链接

## v0.33.4

- fix: yandere 瀑布流模式下与主页图片顺序一致
- fix: 修复 anime-pictures 大图无法加载
- fix: 修复 rule34.paheals 图片无法下载

## v0.33.3

- fix: rule34.paheal 通过解析 HTML 获取数据

## v0.33.2

- fix: 修复 sankaku idol 翻页问题

## v0.33.1

- fix: 修复 fancybox 无法使用

## v0.33.0

- feat: 支持 e-shuushuu.net
- feat: 支持 zerochan.net
- feat: 支持 sankaku.app(chan.sankakucomplex.com)
- feat: 支持 idol.sankakucomplex.com
- feat: 支持 anime-pictures.net
- feat: 支持 allgirl.booru.org
- feat: 支持 booru.eu
- feat: 支持 kusowanka.com
- feat: 支持 anihonetwallpaper.com
- feat: 支持 nozomi.la
- feat: 新增使用 fancybox 查看大图的设置
- fix: 修复 rule34.paheal 无法加载的问题

## v0.32.3

- feat: 添加 Danbooru/Gelbooru/Rule34 收藏按钮
- feat: 添加显示列表图片卡片左上角复选框的设置，勾选复选框可加入下载列表

## v0.32.2

- fix: 优化 a11y，便于使用 Vimium 插件浏览
- fix: 修复 Justified 布局下没有缩略图大图开关
- fix: 样式修改

## v0.32.1

- fix: 修复 Firefox 下 Gelbooru 无法查看大图的问题

## v0.32.0

- feat: 新增图片铺满屏幕设置
- feat: 新增本地标签黑名单导入导出功能
- feat: 新增自动进入瀑布流模式设置
- fix: 样式修改

## v0.31.0

- feat: 添加虚拟瀑布流布局（实验性）
- feat: 添加父投稿与子项提示（Y 站和 K 站）

## v0.30.0

- feat: 添加 danbooru 标签翻译, 数据来自 [danbooru-diffusion-prompt-builder](https://github.com/wfjsw/danbooru-diffusion-prompt-builder)
- feat: 简单适配从 rule34.xxx 收藏夹界面进入瀑布流模式
- fix: danbooru.donmai.us 使用 720x720 缩略图

## v0.29.1

- feat: 支持保存图片到子文件夹，需要将 Tampermonkey 的“下载模式”修改为“浏览器 API”。
- fix: 图片列表添加快捷操作按钮，鼠标上浮时显示

## v0.29.0

- feat: 国际化支持

## v0.28.1

- fix: yande.re 站点下载文件时使用原文件名

## v0.28.0

- feat: 修改设置界面样式

## v0.27.4

- fix: 修改 Flexbin 布局为适高不等宽

## v0.27.0

- feat: 支持设置图片信息流布局
  - Masonry (等宽不等高)
  - Grid (等宽等高)
  - Flexbin (等高不等宽)
- fix: 下载列表可选择图片清晰度
- fix: 详情弹窗修改为整屏弹出
- fix: 图片详情样品图可使用右键复制
- fix: 视频详情加载上/下一个按钮，样式修改

## v0.26.0

- feat: 支持 atfbooru 与 aibooru
- feat: 支持设置站点 API Key 查询字符串
- feat: 添加 moebooru 语言选择
- revert: 回滚弹窗遮罩样式

## v0.25.2

- feat:  详情弹窗支持使用 A/D/←/→ 加载上一张/下一张图片
- feat: 列表右键菜单添加下载原图选项
- fix: 详情查看大图默认修改为原始大小
- fix: 修改弹窗遮罩样式

## v0.25.1

- feat: 简单支持详情图片旋转操作

## v0.25.0

- chore: 升级 vue 版本到 2.7
- fix: 修复依赖 CDN 加载顺序

## v0.24.8

- feat: 添加缩略图列表布局设置，默认为瀑布流布局，可切换为等高网格布局

## v0.24.7

- fix: 修复因 Gelbooru CSP 导致的 DPlayer 加载失败

## v0.24.6

- fix: 修改所有 CDN 为 UNPKG

## v0.24.5

- feat: 图片预加载数量配置
- fix: 图片详情翻到最后一张时加载下一页

## v0.24.0

- feat: 添加 NSFW 开关，默认打开
- feat: 添加鼠标滚轮事件开关，默认打开
- feat: 添加详情图片预加载开关，默认关闭

## v0.23.0

- feat: 瀑布流模式添加全屏按钮
- feat: 图片详情查看大图添加调整原图适应页面的按钮

## v0.22.4

- feat: 详情弹窗查看原图时可以进入全屏查看
- fix: 详情弹窗鼠标滚轮事件判断

## v0.22.3

- feat: 详情弹窗可以用鼠标滚轮加载上一张/下一张图片
- fix: 详情弹窗稍微扩大

## v0.22.0

- feat: 瀑布流点击详情查看原图时可拖动图片
- fix: 显示侧栏滚动条

## v0.21.0

- feat: ✨添加 Web 预览版本链接
- feat: 添加 Pixiv Ranking 与 Pixiv Viewer 链接
- fix: 瀑布流初始化时只加载两页，避免某些情况下无限加载

## v0.20.4

- fix: 瀑布流模式详情记住标签显示隐藏状态

## v0.20.2

- fix: 修改 macy 响应列数

## v0.20.1

- feat: 添加反馈链接

## v0.20.0

- feat: ✨ moebooru 支持在图集列表与详情页面进入瀑布流模式
- feat: moebooru 添加返回首页按钮
- feat: 瀑布流列表标注视频与 GIF 格式的作品
- fix: 进入瀑布流按钮样式更改
- fix: 修改 a.thumb 样式
- docs: 更新翻译文件

## v0.19.1

- fix: 修复 dplayer 初始化错误

## v0.19.0

- feat: 使用 dplayer 替代原生播放器
- feat: 添加标签显示隐藏按钮
- feat: 支持 lolibooru
- feat: 支持 sakugabooru
- feat: 支持 3dbooru
- fix: 修复某些站点图片加载错误
- chore: 更新依赖

## v0.18.0

- feat: 本地标签黑名单
- feat: 作品详情弹窗加载上一个或下一个作品
- feat: 顶栏页码输入框可使用方向键跳页

## v0.17.3

- feat: moebooru 可以直接加载上一个或者下一个周期的人气作品

## v0.17.2

- fix: moebooru /tag 页面的标签添加翻译
- fix: 侧栏添加更新日志链接
- fix: 替换 `GM_notification` 为 `snackbar`

## v0.17.1

- fix: 修复搜索标签触发行为
- docs：完善更新日志
- docs: 更新 Readme

## v0.2.40

- feat: 瀑布流模式顶栏添加加载收藏夹 (moebooru 站点)、人气作品、随机作品按钮

## v0.2.39

- feat: 瀑布流模式支持标签搜索

## v0.2.38

- feat: 瀑布流模式侧栏添加人气与随机作品列表页面链接
- docs: 更新 Readme

## v0.2.37

- fix: 进入瀑布流模式时尝试移除 moebooru 站点一些监听事件

## v0.2.34

- fix: 移除 mdi CSS CDN 链接

## v0.2.33

- perf: 放弃 CSS Iconfont，使用 `@mdi/js` 加载 svg 图标
- chore: 更新依赖 & 添加依赖 `@antfu/eslint-config-vue`
- chore: eslint 基本配置修改为 `@antfu/vue`

## v0.2.31

- fix: 跳页输入框样式修改
- fix: 只在 moebooru 站点获取用户名
- refactor: 修改文件结构

## v0.2.30

- fix: 修改依赖库 CDN

## v0.2.29

- fix: 瀑布流模式详情只在 moebooru 站点查询作品信息

## v0.2.28

- feat: 瀑布流模式支持在 appbar 跳转页数
- docs: 更新 Readme

## v0.2.27

- fix: moebooru 瀑布流模式详情标签默认颜色

## v0.2.26

- feat: moebooru 支持在人气页面进入瀑布流模式
- feat: moebooru 瀑布流模式详情支持彩色标签

## v0.2.25

- fix: 通过 GitHub Raw 加载翻译文件
- fix: 替换 eleme CDN 为 jsDelivr
- docs: 更新翻译文件

## v0.2.24

- docs: 更新翻译文件

## v0.2.23

- chore: 修改翻译文件位置

## v0.2.22

- feat: 添加 moebooru 标签中文翻译
- fix: 使用 `GM_info` 获取脚本版本

## v0.2.21

- fix: 防止 Konachan Access Denied 时无限跳转

## v0.2.19

- fix: moebooru 站点使用 url 参数设置语言

## v0.2.18

- feat: 访问 moebooru 站点时默认设置语言为中文

## v0.2.17

- feat: 加载下一页时自动修改地址
- feat: 瀑布流模式列数选择小于 6 时列表会加载大图
- feat: 添加退出瀑布流模式按钮
- fix: 样式修改
- fix: 修改 Macy 默认列数为 5
- fix: 修复 safebooru 添加瀑布流模式按钮两次
- fix: 设置各站点 page limit
- chore: 更新依赖 `@himeka/booru`
- chore: 修改 eslint 规则

## v0.2.16

- fix: 样式修改

## v0.2.15

- fix: moebooru 修改获取用户名的方式

## v0.2.14

- fix: 修改脚本版本展示位置

## v0.2.13

- feat: 添加脚本版本展示

## v0.2.12

- feat: 瀑布流模式支持输出下载地址

## v0.2.10

- feat: 瀑布流模式图片详情支持查询收藏状态
- feat: 瀑布流模式侧栏添加个人页面、收藏夹链接
- fix:  静态页不运行脚本（"jpg", "jpeg", "png", "gif", "mp4", "webm", "json", "xml"）
- docs: 更新 Readme

## v0.2.9

- fix:  修改 @exclude

## v0.2.8

- feat: 瀑布流模式图片详情支持查看原图

## v0.2.7

- feat: 支持瀑布流模式图片显示列数调整
- fix: 样式调整
- chore: 添加 postbuild 与 release 脚本

## v0.2.5

- chore: 更新 `@himeka/booru` 依赖

## v0.2.4

- fix: 样式修改

## v0.2.3

- fix: 收藏失败时提示错误

## v0.2.2

- fix: 修改瀑布流按钮插入时机

## v0.2.1

- feat: moebooru 添加收藏功能
- feat: 右键缩略图时弹出菜单，可以收藏、新标签页打开、加入下载列表
- fix: 下载功能使用 `GM_download`

## v0.2.0

- feat: 添加下载、下载列表

## v0.1.5

- feat: 详情支持视频展示
- docs：修改 Readme

## v0.1.4

- fix: 修改瀑布流按钮插入时机

## v0.1.3

- chore: 添加推送脚本

## v0.1.1

- fix: 修改 run-at 为 document-end

## v0.1.0

- feat: Yande.re 缩略图列表页面使用 Macy 库
- fix: 样式修改

## v0.0.1

- init: 初版提交，Forked 自 yande-re-chinese-patch
