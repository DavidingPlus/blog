# DavidingPlus's Blog

这是 [DavidingPlus 的个人博客](https://blog.davidingplus.cn/)源码，基于 [Fuwari](https://github.com/saicaca/fuwari) 改造，使用 Astro 构建。项目包含博客内容及针对本站的主题、页面和构建配置。

## 功能

- 响应式布局、明暗模式、主题配色和页面过渡。
- 文章归档、分类、目录、阅读进度，以及基于 Pagefind 的全文搜索。
- Markdown 扩展：代码高亮、数学公式、Mermaid 图表、提示块和 GitHub 仓库卡片。
- 长文章按页面拆分，支持目录和正文锚点跳转；搜索仍索引完整文章。
- 友链、相册、关于页面、RSS 和 sitemap，以及基于 utterances 的文章评论。

## 本地开发

项目使用 pnpm，`package.json` 指定的版本为 9.14.4；GitHub Actions 使用 Node.js 22。

```bash
pnpm install
pnpm dev
```

启动后访问终端输出的地址，默认为 `http://localhost:4321/`。开发环境中的搜索使用示例结果；要体验实际搜索，请先构建再预览：

```bash
pnpm build
pnpm preview
```

| 命令 | 用途 |
| --- | --- |
| `pnpm dev` | 启动本地开发服务器 |
| `pnpm build` | 构建站点至 `dist/`，生成搜索索引并处理文章分页和输出压缩 |
| `pnpm preview` | 预览构建结果 |
| `pnpm check` | 运行 Astro 检查 |
| `pnpm test` | 运行项目测试 |
| `pnpm new-post <文件名>` | 创建文章 |

## 写作与配置

文章位于 `src/content/posts/`，支持按目录组织。创建文章时，文件名参数会用于标题并生成 CRC-32 十六进制 `slug`；文章链接依赖该值，发布后应保持不变。

```bash
pnpm new-post "文章标题"
```

生成的文章包含 `title`、`slug`、`published`、`updated`、`category`、`draft` 和 `lang` 等 frontmatter。文章字段定义见 [`src/content/config.ts`](src/content/config.ts)，长文章分页机制见 [`docs/article-pagination.md`](docs/article-pagination.md)。

主要配置和内容入口：

- [`src/config.ts`](src/config.ts)：站点信息、导航、个人资料、主题、页脚和文章许可展示。
- [`astro.config.mjs`](astro.config.mjs)：站点地址、基础路径、Markdown 插件和构建集成；部署到其他地址时需按实际情况调整。
- [`src/data/`](src/data/)：友链和相册数据；[`src/content/spec/`](src/content/spec/)：关于等独立页面内容。
- [`public/`](public/)：站点图片等静态资源。

评论仓库和文章标题映射目前针对本站配置，分别见 [`src/utils/comments.ts`](src/utils/comments.ts) 和 [`src/components/misc/Comments.astro`](src/components/misc/Comments.astro)。复用本项目时需根据自己的 utterances 仓库和评论迁移需求调整。

## 部署

运行 `pnpm build` 后可将 `dist/` 部署到静态托管服务。仓库的 [GitHub Actions 工作流](.github/workflows/build.yml)会检查、构建并上传产物；指定条件下还会部署到 `gh-pages-deprecated` 分支，该步骤需要配置 `PERSONAL_ACCESS_TOKEN`。

## 致谢与许可

感谢 [saicaca/Fuwari](https://github.com/saicaca/fuwari) 提供原主题，原项目说明保留在 [`FUWARI.md`](FUWARI.md)。项目代码遵循 [MIT License](LICENSE)；文章页面展示的内容许可配置见 [`src/config.ts`](src/config.ts)。

## TODO LIST

1. Linux 下 gcc 对 map 和 unordered_map 底层的红黑树和哈希表的实现部分细节的总结。

2. gitalk 和 utterances 的博客评论系统的使用和对比的文章。

3. 博客图床的对比以及 Cloudflare R2 对象存储的使用步骤的文章。

4. 解决 LarkSDK 依赖 Conan 包下载慢的问题的文章，详见 DavidingPlus/larksdk-dep-cairo#1。

5. Linux 编译内核，同时解决根文件系统 / 和 /boot 分区空间不足的问题。其中根文件系统 / 手动扩充，/boot 分区专门新开一个虚拟硬盘建立分区存储。后续安装新内核后如何删除老内核以及如何修改 bios 通过新硬盘启动 grub 引导菜单。这部分的内容总结成一篇文章。

6. 搭建 Frp + STcp + Windows 远程桌面连接的流程的文章，参考 https://www.cnblogs.com/drcode/p/18455476/panel-frps-reverse-proxy-https 和 https://www.bilibili.com/video/BV1hZtme2Esu/。

7. 使用 1Panel 自动续签 Https 证书的文章，参考 https://hin.cool/posts/sslfor1panel.html。

