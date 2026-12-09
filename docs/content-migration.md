# 内容迁移记录

已完成旧博客的 38 篇文章，以及关于、友链、相册、QQ、微信、404 页和站点身份、侧栏及全局外观配置的迁移。旧仓库只读，未修改。用户已确认相册验证完成；各批验证结果及边界见对应章节。

## 转换规则

- 来源：`D:/Workspace/blog/source/_posts/`；目标：`src/content/posts/`，保留原目录结构。
- `title`、`updated` 保留，`date` 改为 `published`；沿用原 YAML 日期文本，未推定新时区。
- `abbrlink` 改为 Astro 的 `slug`，新地址为 `/posts/<abbrlink>/`。旧 `.html` 地址的部署重定向不在本阶段。
- 多级 `categories` 以 ` / ` 合并为 `category`，侧栏按层级折叠展示。旧站文章无标签，本站已移除标签功能。
- `lang: zh_CN` 标记文章语言，所有文章为正式文章。
- 保留《合迅科技 实习感悟》的 `top: 1`。首页列表先按置顶优先级，再按发布时间倒序。
- 保留 `<!-- more -->`，摘要提取支持旧分隔符；数学公式使用当前已有 KaTeX；Mermaid 按需加载并适配 Swup 页面切换。
- KaTeX 沿用旧站 `strict: false` 的设置；代码高亮保留原围栏标签，增加 `C++`、`assembly`、`dtd` 的别名，未内置语法的 `kconfig` 显示为纯文本。
- CDN 图片保持原地址及原始缩放样式，不批量下载。

## 旧站功能迁移（2026-12-09）

按旧 Hexo 的 `_config.yml`、Stun 主题配置和构建产物恢复以下功能。

1. 复用旧站 Live2D wanko 模型及支付宝、微信收款码。验证桌面和手机显示、二维码展开及 Swup 切换。
2. 恢复鼠标点击文字、Canvas Nest 连线、打字礼花和震动、标签页标题提示。验证事件在 Swup 往返后只执行一次，并检查系统减少动态效果时的表现。
3. 恢复文章阅读进度条、跳到底部按钮、文章结束标记、全站访客数及浏览量和文章阅读量。统计沿用旧站使用的 Vercount 服务，检查页面切换时的统计请求以及服务不可用时的表现。
4. 将《合迅科技 实习感悟》置顶并显示置顶标记。验证首页分页、归档、RSS 和相邻文章顺序。
5. 按原文件名再次查找三张缺失的透视投影图片，找到原件后补回并验证加载。

搜索面板沿用 Pagefind。

### 验证结果

- 1440px、390px 和 320px 的独立 Edge 预览均通过。桌面 Live2D 固定在左下角，窄屏随横幅滚动。两张原收款码均能展开和查看原图。点击、打字特效及标题提示在 Swup 切换后均正常。系统启用减少动态效果时关闭粒子、震动、连线动画及 Live2D。
- 阅读进度条只在文章页显示，滚动至文末后为 100%。跳到底部、文章结束标记及首页置顶均通过。38 篇文章在 5 页列表中各出现一次，RSS 按发布时间倒序。
- 全站访客数、浏览量和单篇阅读量通过本地预览验证，覆盖统计请求失败与 Swup 切换。Vercount 对回环地址的测试请求返回三个计数。正式域名上线后仍需核对历史数值。单篇计数使用迁移前 Hexo 最后使用的 `/posts/<abbrlink>.html`。
- 按原文件名复查本地工作区及旧博客、`study-notes`、`study-note-resources` 的 Git 历史，三张透视投影原图仍未找到。
- `pnpm check`、`pnpm build` 和 4 项现有 Node 测试均通过。

### Live2D 隔离与 CDN

- Live2D 的旧版脚本会通过 `document.head.innerHTML += …` 重建文档头。Swup 重跑脚本时，主页面样式会短暂失效，给归档时间轴、侧栏按钮和搜索框带来边框闪烁。Live2D 现在在 Swup 替换范围之外的沙盒 iframe 中运行。同一文档内切换页面时复用该 iframe。
- Live2D 脚本和模型使用 jsDelivr 的固定 npm 版本。横幅、背景、页脚、头像、收款码、社交二维码及 404 插图使用旧仓库固定提交下的 CDN 文件。旧站已引用的本地公开路径继续保留。

## 内部链接修正

旧仓库提交 `f5f31ce` 的重命名记录确认以下历史编号对应关系：

| 历史编号 | 当前编号 | 文章 |
|---|---|---|
| b9598422 | fe75e45c | 计算机网络 期末复习 |
| 9e44c3b9 | 6fbfe9af | UNIX 环境高级编程 |
| 2adb5565 | ff333d31 | 牛客 Linux |

正文内的旧文章链接已统一为新站内地址；课题研究的分类链接改为 `/archive/?category=实习 / 合迅科技 / 课题研究`（实际 URL 已编码）。

## 待补资源

《计算机高级图形学 期末复习》中以下 3 张透视投影图片在旧仓库、构建目录及 Git 历史中未找到，本地 `study-notes`、`study-note-resources` 也未找到同名文件。按文件日期推测的 CDN `/images/2025/11/22/` 路径经 HEAD 请求返回 404。

- `image-20251122164955611.png`
- `image-20251122165002544.png`
- `image-20251122165008461.png`

原始 `<img>` 引用保留在文章注释中，并显示待补说明，避免呈现损坏图片或伪造内容。需要原文件后才能恢复这 3 张图。

## 文章地址映射

| 原相对路径 | 新地址 |
|---|---|
| 一些技巧/tips.md | `/posts/642c4108/` |
| 一些技巧/使用 git.md | `/posts/13ca1b18/` |
| 一些技巧/搭建自己的 teamspeak 服务器.md | `/posts/eb8579d8/` |
| 一些技巧/搭建自己的博客.md | `/posts/8cbc2e0b/` |
| 一些技巧/编译缓存工具 CCache 介绍与基本使用.md | `/posts/2f8a8633/` |
| 为了工作/Cpp/C++ 20 高级编程.md | `/posts/dc6df7d2/` |
| 为了工作/Cpp/C++ Primer.md | `/posts/d23e5b67/` |
| 为了工作/Cpp/侯捷老师 C++ 课程.md | `/posts/2abc6e08/` |
| 为了工作/Linux/内核层/Block Device Drivers.md | `/posts/69869e7f/` |
| 为了工作/Linux/内核层/F2FS 文件系统.md | `/posts/257909f0/` |
| 为了工作/Linux/内核层/Linux 设备驱动开发详解.md | `/posts/484892ff/` |
| 为了工作/Linux/内核层/Rtems Source Code.md | `/posts/4936fe45/` |
| 为了工作/Linux/内核层/Virtual Filesystem.md | `/posts/68b0f3fd/` |
| 为了工作/Linux/用户层/TCP IP 网络编程.md | `/posts/c5690fb7/` |
| 为了工作/Linux/用户层/UNIX 环境高级编程.md | `/posts/6fbfe9af/` |
| 为了工作/Linux/用户层/牛客 Linux.md | `/posts/ff333d31/` |
| 实习/合迅科技/实习感悟/实习感悟.md | `/posts/3277d86d/` |
| 实习/合迅科技/工作日志/实习工作记录.md | `/posts/c14bed45/` |
| 实习/合迅科技/课题研究/LDir 和 LFileInfo 的语义和设计.md | `/posts/fceabd3a/` |
| 实习/合迅科技/课题研究/Qt Graphics View Framework 预研.md | `/posts/e2c22a62/` |
| 实习/合迅科技/课题研究/使用 Woboq CodeBrowser 搭建源代码网站.md | `/posts/a98e1d5b/` |
| 实习/合迅科技/课题研究/在 X11 下使用 cairo 引擎绘制图形.md | `/posts/70513923/` |
| 实习/合迅科技/课题研究/标准库 string 的 sso 优化对 LVector 插入影响的探究.md | `/posts/6cd9fef5/` |
| 实验室/本科/实验室工作记录.md | `/posts/a73bc3b6/` |
| 校内课程/操作系统/操作系统 PV 程序题.md | `/posts/cc15ddd9/` |
| 校内课程/操作系统/操作系统 期末复习.md | `/posts/4e49f4fa/` |
| 校内课程/操作系统/操作系统 简答题.md | `/posts/a53d022b/` |
| 校内课程/数据库/数据库 期末复习.md | `/posts/27483ebb/` |
| 校内课程/智能控制/智能控制 期末复习.md | `/posts/4966c01c/` |
| 校内课程/毛概/毛概 易混淆知识点和大题总结.md | `/posts/534a5aee/` |
| 校内课程/毛概/毛概 期末复习.md | `/posts/93794ec/` |
| 校内课程/计算机组成原理/计算机组成原理 期末复习.md | `/posts/46678564/` |
| 校内课程/计算机组成原理/计算机组成原理 汇编部分.md | `/posts/9ef2b034/` |
| 校内课程/计算机网络/计算机网络 期末复习.md | `/posts/fe75e45c/` |
| 校内课程/计算机高级图形学/计算机高级图形学 期末复习.md | `/posts/1b712153/` |
| 校内课程/马原/马原 易混淆知识点和大题总结.md | `/posts/4d3414b8/` |
| 校内课程/马原/马原 期末复习.md | `/posts/e27863b7/` |
| 论文阅读/TeRM：Extending RDMA-Attached Memory with SSD.md | `/posts/2d325f6a/` |

## 文章迁移验证结果

- 逐篇核对 38 篇文章的标题、发布时间、更新时间、短链接和分类；34 篇正文完全相同，其余 4 篇只修改站内链接或标注缺失图片。
- 2359 处 CDN 图片引用和 16 段 Mermaid 源码保持不变。
- `node --test scripts/markdown-compat.test.mjs`：3 项通过，覆盖摘要边界、首段回退及图表源码转义。
- `pnpm build`：通过，生成 38 个文章页面、共 45 个页面；Pagefind 索引 39 页（含关于页占位内容）。
- 检查最终生成的 38 个文章 HTML：站内路径、页内锚点及本地图片引用均有目标；16 个图表容器和 38 个数学公式元素已生成，无 KaTeX 解析错误。
- Edge 中抽查 Rtems 文章，确认正文、日期、分类、代码块和流程图正常显示。未逐图核对全部 16 张图的布局，也未完成 Swup 导航的浏览器回归。
- `pnpm check`：仍有 2 个类型错误和 1 个未使用变量提示。使用 `git archive HEAD` 提取迁移前源码，在相同依赖环境下检查，复现完全相同的结果：`Navbar.astro:54` 的 `client:only` 属性类型，以及 `archive.astro:12` 的分类可空类型。未扩大本阶段范围修改这两处。
- 构建保留 Mermaid 依赖的较大分块提示；图表库仅在页面包含图表时动态加载。未调整打包策略。

文章阶段验证边界：未逐一探测 CDN 和外部链接可用性，3 张缺失原图仍待补齐；站点身份、域名、独立页面、旧地址部署重定向及置顶功能当时留待后续阶段。

## 独立页面：关于、友链

### 迁移范围

| 页面 | 旧站来源 | 新站内容与地址 |
|---|---|---|
| 关于 | `source/about/index.md` | `src/content/spec/about.md`，`/about/` |
| 友链 | `source/friends/index.md`、`source/_data/friends.json` | `src/content/spec/friends.md`、`src/data/friends.json`，`/friends/` |
| 友链头像 | `source/images/friends/` 中被 JSON 引用的 11 个文件 | `public/images/friends/`，保留原文件名和路径 |

- 来源仓库为 `D:/Workspace/blog/`。关于页保留自我介绍、完整 Mermaid 技术栈源码和 CDN 配图地址及缩放样式；“大四”“保研”等信息原样保留，更新时再确认。
- 两页正文仅移除 Hexo frontmatter、把居中标题改为普通 Markdown 标题，将 `no-referrer` 元数据放入页面 head；友链模板标签替换为 Astro 卡片列表。
- 友链 JSON 原样复制，保留全部 11 条记录的顺序、名称、简介、网址及头像。卡片复用 Fuwari 布局、颜色变量和圆角，窄屏单列、宽屏双列，外链在新标签页打开。
- 顶部导航增加“友链”入口；两页设置中文页面语言。站点语言、身份、头像、全局外观、评论及部署设置留待后续。
- 关于页“社交链接已经放在左边”、友链页“在评论里展示”等原文保留；对应侧栏身份与评论功能尚未迁移。友链交换信息中的个人网址和头像地址也保留旧站原值。

### 本批验证结果

- 原文比对通过：关于页介绍、技术栈源码和配图，友链说明与交换信息均与旧站一致（上述框架适配除外）。
- 友链 JSON 与旧站一致；11 个头像在源文件、`public` 和构建输出之间逐字节一致。生成 HTML 包含全部 11 张卡片及对应名称、简介、网址和头像路径。
- 两个预览页面及 11 个头像均返回 HTTP 200，头像响应类型为图片；页面中文语言、referrer 策略及友链导航已生成。
- `pnpm check`：通过，56 个文件，0 错误、0 警告、0 提示；文章阶段记录的类型错误已由此前提交 `2b6502b` 修复。
- `pnpm build`：通过，生成 46 个页面；Pagefind 索引 40 页。保留已有 Mermaid 较大分块及 Browserslist 数据过期提示。
- Edge 中确认关于页自我介绍、技术栈图（含 LarkSDK 链接）、配图，以及全部 11 条友链和头像正常显示；点击导航可从关于页切换到友链页。

验证边界：未逐一打开外部友链，未完成手机视口和浅色主题的浏览器检查，也未完成返回关于页后的 Mermaid 重绘回归。

### 后续顺序

1. 相册页的 12 张图片已迁入，用户已确认验证完成。
2. QQ、微信页面的二维码和说明，以及 404 页的提示文案和插图在本批迁移，详情见后文。

站点身份、外观、评论和部署仍留到后续处理。

## 独立页面：相册

### 迁移范围

| 旧站来源 | 新站内容与地址 |
|---|---|
| `D:/Workspace/blog/source/gallery/index.md` 的 `photos` 列表 | `src/data/gallery.json`，共 12 个原始 CDN 地址 |
| Hexo 相册页面 | `src/pages/gallery.astro`，`/gallery/` |

- 12 张图片的地址和顺序与旧站一致，包括 `LBJ-09.jpg` 位于 `LBJ-07.jpg`、`LBJ-08.jpg` 之前的顺序。旧相册无单独标题或说明，未新增图片说明；替代文本使用“相册图片 1”等编号。
- 顶部导航增加“相册”入口。页面复用 Fuwari 布局与颜色，设置中文页面语言及 `no-referrer`；图片沿用 CDN 地址，未下载到本地。
- 网格按屏幕宽度使用一、二、三列；缩略图按 4:3 裁切，点击后使用完整原图比例。图片使用懒加载和异步解码。
- 复用 `Layout.astro` 的 PhotoSwipe：新增 `.gallery-photo` 入口，尺寸过滤器兼容原有图片元素及相册链接内的图片；相册入口可通过键盘聚焦、回车打开。

### 本批验证结果

- 本轮重新比对旧相册列表、JSON 和生成 HTML：12 个地址及顺序一致，HTML 包含 12 个图片入口，以及一、二、三列的响应式样式。
- 12 个 CDN 地址的 HEAD 请求均返回 HTTP 200，响应类型均为图片。
- 对 PhotoSwipe 尺寸过滤器执行断言：直接图片元素和链接内图片均返回原图地址及自然宽高；无图片时保留已有数据。
- `pnpm check`：通过，57 个文件，0 错误、0 警告、0 提示。
- `pnpm build`：本轮重新构建通过，共生成 47 个页面；Pagefind 索引 41 页。

验证边界：浏览器工具因无法确认当前浏览器 URL 是否允许访问而终止，本轮未完成手机视口、浅色主题、页面切换后相册预览与原有 Markdown 图片预览的浏览器回归。响应式类和尺寸过滤器的检查不能替代这些浏览器检查。

后续确认：用户已确认相册验证完成，继续下一批迁移；上述浏览器限制保留为该轮执行记录。

## 独立页面：QQ、微信、404

### 迁移范围

| 旧站来源 | 新站内容与地址 |
|---|---|
| `source/qq/index.md` | `src/content/spec/qq.md`、`src/pages/qq.astro`，`/qq/` |
| `source/wechat/index.md` | `src/content/spec/wechat.md`、`src/pages/wechat.astro`，`/wechat/` |
| `source/404/index.md` | `src/content/spec/404.md`、`src/pages/404.astro`，构建输出 `/404.html` |
| `source/images/social/qq.webp`、`wechat.webp` | `public/images/social/`，保留原始文件及路径 |
| `source/images/404/404.svg` | `public/images/404/404.svg`，保留原始文件及路径 |

- 来源仓库仍为 `D:/Workspace/blog/`，只读使用。保留原文、二维码和 404 插图；社交页面标题改为普通 Markdown 标题，“所有文章”链接适配为新站 `/archive/`。
- 两张二维码保留原图，显示宽度分别为原始宽度的 40%（376px、380px），窄屏最大宽度为容器宽度，补充替代文本与原始宽高。
- 三页复用已有 Markdown 渲染和 Fuwari 布局；404 页使用 Astro 标准错误页路由，添加 `noindex` 并排除其正文的 Pagefind 索引。
- 社交侧栏入口随站点身份配置后续处理，本批保留 `/qq/`、`/wechat/` 的直接访问地址。

### 本批验证结果

- 重新读取旧站三页原文，统一换行符后逐一比对：除移除 Hexo frontmatter、标题适配、归档链接更新及图片标签的尺寸与替代文本外，正文一致。
- 两张二维码及 404 插图在旧仓库、`public` 和构建输出之间逐字节一致；预览服务中的三张图片均返回 HTTP 200，响应类型为对应图片格式。
- `pnpm check`：通过，60 个文件，0 错误、0 警告、0 提示。
- `pnpm build`：通过，共生成 50 个页面；Pagefind 索引 44 页，保留已有 Mermaid 较大分块提示。
- 生成 HTML 包含正确标题、中文页面语言、图片地址及 `/archive/` 链接；404 页包含 `noindex`，且未进入 sitemap。
- Astro 预览中 `/qq/`、`/wechat/`、首页与归档页均返回 HTTP 200；直接访问 `/404.html` 返回 HTTP 200，访问不存在的 `/__migration_check_missing__/` 返回 HTTP 404 且包含迁入的错误页文案。

### 补充复核（2026-12-09）

- 再次运行 `pnpm check`：60 个文件，0 错误、0 警告、0 提示。
- 本轮首次运行 `pnpm build` 时，在 `src/styles/markdown.css:31` 出现 Tailwind 无法识别 `@apply link` 的编译错误；未修改代码重试后构建成功，仍生成 50 页、索引 44 页。该异常未稳定复现，原因尚未定位，不能据重试通过认定已修复。
- 通过 HTTP 获取三张图片，与旧仓库原文件、`public` 和构建输出逐字节比对一致；使用 Sharp 确认图片可解析。
- 重新核验 QQ、微信、404 页的中文语言、归档链接和样式表资源请求，均通过；首页和归档页返回 HTTP 200。
- 不存在的目录路径（含多级目录、带末尾斜杠）和 `.html` 路径均返回 HTTP 404 与迁入的自定义文案。无扩展名且不带末尾斜杠的路径返回 HTTP 404，但显示 Astro 的 `trailingSlash: always` 诊断页；这是本地预览行为，生产部署仍需单独验证。

验证边界：后续尝试通过已有 Edge 窗口进行浏览器验证时，工具因无法确认当前浏览器 URL 是否允许访问而终止，未能实际检查页面。桌面和手机外观、页面切换、图片放大及实际扫码仍未验证；未验证生产部署服务器的 404 路由。站点身份、全局外观、评论及部署继续留待后续。

## 站点身份与侧栏配置（2026-12-09）

### 迁移范围与来源

来源仓库仍为 `D:/Workspace/blog/`，只读使用。

| 旧站来源 | 新站配置或文件 |
|---|---|
| `_config.yml` 的 `title`、`author`、`language` | `src/config.ts`：标题 `DavidingPlus's Blog`，昵称 `DavidingPlus`，语言适配为 Fuwari 的 `zh_CN` |
| `themes/stun/_config.yml` 的 `header.banner.subtitle`、`author.motto` | 站点副标题 `🕊️ world peace`、侧栏简介 `Self-discipline is key in life.`；旧站根配置的副标题和描述为空，沿用主题中的现有文案 |
| 主题配置的 `social` | 按旧顺序迁移 GitHub、QQ、微信、邮箱：`https://github.com/DavidingPlus`、`/qq/`、`/wechat/`、`mailto:davidingplus@qq.com` |
| `source/assets/android-chrome-512x512.webp` | `public/assets/` 同名头像，保持原始路径及 512×512 尺寸 |
| `source/assets/favicon-16x16.webp`、`favicon-32x32.webp`、`apple-touch-icon.webp`，`source/favicon.ico` | 复制到 `public` 下对应路径；分别声明 16×16、32×32 图标、180×180 Apple Touch 图标及 ICO 图标 |

- 顶部导航的 GitHub 地址改为个人主页；侧栏 QQ、微信入口接入已迁入的页面，图标复用现有 Font Awesome 图标集。
- `Favicon` 配置增加可选的 `rel`，布局按该值输出 Apple Touch 图标；未设置时仍输出 `rel="icon"`。本批图标在浅色、深色模式下共用。
- 本批沿用现有组件和外观。域名仍为 `astro.config.mjs` 中的示例地址 `https://fuwari.vercel.app/`，随部署阶段处理；全局外观、评论及部署配置留待后续。

### 本批验证结果

- `pnpm check`：60 个文件，0 错误、0 警告、0 提示。
- `pnpm build`：首次构建通过，共生成 50 页；Pagefind 按 `zh-cn` 索引 44 页。保留已有 Mermaid 较大分块提示；Pagefind 提示不支持该语言的词干匹配，但搜索仍可用。
- 逐一检查全部 50 个 HTML：页面标题、作者、中文语言、中文导航、头像、简介、四个社交入口及图标、四条 favicon 声明均符合配置；顶部与侧栏 GitHub 地址均已替换，不再出现示例昵称和副标题。
- 首页、QQ、微信、归档和关于页在预览服务中均返回 HTTP 200；首页引用的 5 个样式表均返回 HTTP 200 和 CSS 内容。
- 头像及四个图标文件在旧仓库、`public`、`dist` 和 HTTP 响应之间逐字节一致，图片响应类型正确；Sharp 确认四张 WebP 的格式及尺寸与声明一致。
- 本次构建未复现此前的 Tailwind `@apply link` 错误，未据此认定异常已修复，部署前仍需定位。

验证边界：当前工具环境没有可用的网页浏览器（内置浏览器不可用，浏览器清单仅有无标签页的 MCP Apps），未完成桌面、手机、主题切换与点击入口的浏览器检查，也未实际扫码或调用邮箱客户端。域名、RSS/sitemap 的正式地址及生产部署仍待后续配置与验证。

## 全局外观（2026-12-09）

### 样式构建问题

- 单独使用 PostCSS、Tailwind 编译原来的 `src/styles/markdown.css`，稳定复现第 31 行 `The link class does not exist`；该文件还依赖 `main.css` 中的 `btn-regular-dark`。
- `ImageWrapper.astro` 原来的 `import.meta.glob("../../**")` 把 CSS 等非图片文件也纳入动态导入，构建会独立处理这些 CSS；原布局也没有显式导入全局样式，不能依赖图片导入间接带入样式。
- 图片 glob 现只匹配 Astro 支持的图片扩展名；布局显式导入 `global.css`、颜色变量和 Markdown 扩展样式。`global.css` 通过 `postcss-import` 合并依赖共享类的 CSS，再由 Astro 集成统一执行 nesting、Tailwind 和 Autoprefixer，移除重复插件配置。
- 新增 `scripts/styles.test.mjs`，在独立编译上下文中验证样式入口可完整编译、共享组件和 Markdown 规则已生成，且没有遗留 `@apply` 或 `@import` 指令。

### 外观来源与适配

来源仓库 `D:/Workspace/blog/` 仍只读，沿用 Fuwari 的导航、卡片、栅格、横幅高度、响应式布局与主题切换。

| 旧站来源 | 新站处理 |
|---|---|
| `themes/stun/_config.yml` 的 `header.bg_image`、`header.mask` | `source/images/home/top.webp` 原样复制至 `public/images/home/`，启用 Fuwari 横幅，居中裁切，保留 0.3 黑色遮罩 |
| `body.bg_image` | `background.webp` 原样复制，背景固定、居中、覆盖、不平铺；深色模式降低背景亮度，适配 Fuwari 深色卡片 |
| `footer.bg_image`、`footer.mask` | `bottom.webp` 原样复制，在 Fuwari 页脚区域显示，保留 0.3 黑色遮罩，使用白字及阴影 |
| 主题变量的蓝色系 `#49b1f5`，配置中的 `#54bcff` | Fuwari 默认 OKLCH 色相设为 240，保留访客调色功能；这是蓝色系适配，非逐个 RGB 色值复制 |
| `themes/stun/source/css/_variables/index.styl` 的字体定义 | 正文优先 `PingFang SC`、`Microsoft YaHei`；代码优先 `Source Code Pro`、Consolas、Menlo、Monaco、Courier New；沿用系统字体回退，不下载字体 |
| `footer.copyright.since`、`footer.beian.icp` | 版权起始年 2023、作者 DavidingPlus、备案文本 `蜀 ICP 备 2024088070 号`，备案链接指向工信部网站 |
| `themes/stun/layout/_partials/footer/footer.pug` 的运行起点 | 保留 `2023-09-18` 为“本站始于”日期；此次不迁移每 250ms 刷新的运行计时脚本 |
| 原页脚的框架署名 | 按实际技术栈显示 Astro / Fuwari，保留 RSS 和 Sitemap 入口 |

### 本批验证结果与边界

- `pnpm check`：60 个文件，0 错误、0 警告、0 提示。
- 连续两次独立进程执行 `pnpm build` 均通过，每次生成 50 页、Pagefind 索引 44 页；未再触发 `@apply link`。保留已有 Mermaid 大分块及 Pagefind 中文词干匹配提示。
- `node --test scripts/markdown-compat.test.mjs scripts/styles.test.mjs`：4 项通过。
- 全部 50 个生成 HTML 均包含横幅、背景、页脚图、2023–2026 版权与备案文本；引用的 4 份样式表均返回 HTTP 200，合并检查确认共享组件、Markdown、颜色变量和字体已进入页面样式。
- 三张图片在旧站原文件、`public`、`dist` 与 HTTP 响应之间 SHA-256 一致，响应均为 HTTP 200 和图片类型；首页、关于、相册与 Rtems 文章页面均返回 HTTP 200。
- 本轮内置浏览器返回 `Browser is not available: iab`；启动 Edge 后，Computer Use 因无法验证当前浏览器 URL 是否允许访问而停止。未绕过该限制，未完成桌面、手机或深浅色模式的视觉验收，也未验证页面切换后的外观。上述 HTML、CSS 与 HTTP 检查不能替代浏览器验收。

上述浏览器工具限制是首次尝试的执行记录；后续通过独立浏览器实例完成了下述补充验收。本地预览地址为 `http://127.0.0.1:4325/`；评论、正式域名及部署继续留到后续阶段。

### 浏览器补充验收（2026-12-09）

使用运行环境自带的 Playwright 启动独立 Microsoft Edge 无头实例，访问本地预览，实际渲染页面、点击控件并保存截图，不复用个人浏览器配置。

| 环境 | 视口 | 检查内容 |
|---|---|---|
| 桌面 | 1440×1000 | 首页、关于、相册、Rtems 文章与页脚，均检查浅色和深色 |
| 手机触屏模拟 | 390×844 | 同上，额外检查折叠菜单跳转与收起 |
| 补充宽度 | 320、768、1024，均高 844 | 浅色首页的横向溢出、导航与按钮边界 |

首次实际渲染发现并修复三处问题：

- 320px 下标题挤出导航按钮：标题容器允许收缩，窄屏省略显示，保留完整的可访问名称，操作按钮禁止收缩。
- 768px 下六个导航链接被挤成竖排：完整导航改为在 `xl` 及以上显示，其余宽度使用现有折叠菜单。
- 手机点击菜单链接后面板继续遮住页面：链接点击时关闭菜单，保留原有 Swup 导航。

修复后重新构建并完整复验：

- 22 个页面/视口场景、160 条布局与交互断言全部通过，保存 26 张页面与页脚截图；人工查看桌面和手机、深浅色首页、正文、关于、相册和页脚，以及 320px、768px 的导航显示。
- 所测宽度均无页面横向溢出，导航操作位于视口内；横幅成功解码，每页仅显示对应断点的一份页脚。
- 主题按钮切换、刷新后记忆、自动跟随系统深浅色均通过；键盘调整主题色后恢复默认色相 240 通过。
- 实际点击导航后，关于、相册和首页通过 Swup 切换；手机菜单在浅色、深色下的六次跳转均自动收起。
- 关于和 Rtems 文章的 Mermaid 图实际生成；相册保留 12 张图片，浅色、深色及桌面、手机下均可打开并关闭 PhotoSwipe。
- 未捕获到浏览器 JavaScript 异常，未出现站内 HTTP 4xx/5xx 响应。
- 最终 `pnpm check` 仍为 60 个文件、0 错误/警告/提示；4 项 Node 测试通过；`pnpm build` 生成 50 页，Pagefind 索引 44 页。

本批全局外观迁移和上述浏览器验收已完成。手机检查使用浏览器触屏模拟，未上真机；未对全部文章图片和外部链接逐一验收。
