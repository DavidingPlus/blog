# 文章独立分页

原来的构建过程先生成全文供 Pagefind 建索引，再把长文章改成 `include-fragment` 链。目录跳转通过 `revealArticleTarget` 顺序补齐前缀；阅读进度、到底按钮和 Swup 滚动恢复也依赖这个前缀。新方案保留 Markdown、文章主路由、构建后分块以及标题所属章节标记，删除顺序加载和追加 DOM 的逻辑。

## Swup 选型

调研依据是当前锁文件及已安装插件的 README 和源码：`@swup/astro` 1.7.0、Swup 4.8.2、`@swup/fragment-plugin` 1.1.2、`@swup/preload-plugin` 3.2.11。Astro 集成已直接提供 `fragments` 配置并启用 Preload，不需要新增依赖。

- [Fragment Plugin](https://github.com/swup/fragment-plugin)：按 `from`、`to` 和 `if` 规则更换指定容器，保留其余内容；原生处理页面缓存、滚动和历史导航。规则限定为同一文章，仅替换 `#article-page`，完整目录及文章外壳保留。
- [Preload Plugin](https://github.com/swup/preload-plugin)：`swup.preload(urls)` 把 HTML 响应放入 Swup 缓存，不挂载正文。当前页完成页面生命周期后，延迟两个动画帧及 150ms 请求前后相邻页；新导航取消尚未启动的任务。
- `@github/include-fragment-element` 的顺序链已被替代，移除直接依赖。继续维护它及独立分页两套机制没有必要。

## 静态输出与导航

每篇文章均经过同一个分片函数，短文也输出一个带页码的页面。第一页仍为 `/posts/slug/`，其余页为 `/posts/slug/page/2/` 等实际存在的静态 HTML 文件，因此独立页无需 JavaScript 即可访问、刷新和分页。

单页目标预算为 64KiB 正文 HTML 或 1000 个元素，以先达到者为准。沿用原有语义块边界，保留标题及首段、代码块、表格、列表和公式，不拆坏高亮或数学结构。单个不可分语义块可能超过预算。完整 TOC 和锚点索引仍随章节数量增长；限制的是每次正文挂载规模，并非保证整篇文章的全部元数据大小为常量。

构建时给所有正文 ID 建立所属页索引，包括未出现在目录中的标题、脚注和代码块 ID。目录链接直接指向实际页面及锚点；正文内的跨页锚点也同步改写。通过旧主路由进入深层锚点时，在 Swup 的 `page:load` 阶段解析索引并直接取目标页，先前分片不会挂载；首次完整页面访问使用替换历史记录的跳转。浏览器前进、后退和滚动恢复继续由 Swup 处理。

预加载与普通点击共享 Swup 缓存，最多保留最近使用的三份文章响应；页面渲染后优先刷新当前及相邻页，归档页的主动悬停预取也能被点击复用。预加载失败不影响当前页，正式导航仍由 Swup 正常请求。

## 原功能

Pagefind 仍在分页前索引全文，搜索结果的旧主路由锚点由同一索引解析。每页具有自己的 canonical 和 Open Graph URL，分页链接可被抓取，生成的页面加入 sitemap。Markdown、高亮、KaTeX 的构建结果直接复用；Mermaid、图片灯箱、代码复制沿用原有生命周期或事件代理。TOC 观察当前页的章节及续接章节，保留全部目录项；阅读进度按该页正文占全文的字节区间映射。

## 验证入口

```powershell
pnpm test
pnpm check
pnpm build
node scripts/verify-article-fragments.mjs
$env:PLAYWRIGHT_MODULE = 'file:///absolute/path/to/playwright/index.mjs'
node scripts/article-fragments.browser.mjs
node scripts/article-pagination.benchmark.mjs after
```

浏览器测试工具不加入站点依赖。基准通过 `BENCH_DIST`、`BENCH_ROUTES`、`BENCH_RUNS`、`BENCH_CPU` 和 `BENCH_DELAY` 控制构建目录、文章、次数、CPU 降速及分页响应延迟。测量结果写入 `docs/performance/pagination/`；该目录按 `docs/.gitignore` 作为本地测试产物忽略，不纳入版本控制。


## 开发模式修复

开发模式共用构建的单页渲染函数，仅按需生成被请求的页面，缓存文章解析结果和最近三个响应。并发首次请求合并；源码变动和 Astro 生成的内容数据更新会使缓存失效，防止编辑后返回旧分页。目录及分页链接只接受相邻页预取，不因悬停或聚焦提前请求远端页面。


归档和首页的悬停预取保留到实际点击；预取键统一为本地路径和查询参数，使快速点击可以复用尚未完成的请求。开发模式关闭 Astro 工具条的同步检查，减少其在 Swup 更新时的主线程开销。

连续访问与冷热缓存数据应分别记录 HTTP 等待、正文替换、完整切换和主线程长任务。服务已启动后的缓存命中时间不能代表进程冷启动或首次 Markdown/高亮编译时间；保留完整目录和语义块也意味着首次排版仍有成本。
