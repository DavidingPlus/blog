import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { parse, serialize } from "parse5";

const PART_BYTES = 64 * 1024;
const PART_ELEMENTS = 1000;
const attr = (node, name) => node.attrs?.find(item => item.name === name)?.value;
const html = nodes => serialize({ nodeName: "#document-fragment", childNodes: nodes });

function find(node, predicate) {
    if (predicate(node)) return node;
    for (const child of node.childNodes || []) {
        const result = find(child, predicate);
        if (result) return result;
    }
}

function* blocks(nodes) {
    for (const node of nodes) {
        // remark-sectionize's anonymous wrappers can continue in another response.
        if (node.tagName === "section" && !node.attrs.length) yield* blocks(node.childNodes);
        else if (node.nodeName !== "#text" || node.value.trim()) yield node;
    }
}

export function prepareArticle(source) {
    const document = parse(source);
    const article = find(document, node => attr(node, "class")?.split(/\s+/).includes("markdown-content"));
    if (!article || attr(article, "data-article-fragments")) return null;
    const canonical = find(document, node => node.tagName === "link" && attr(node, "rel") === "canonical");
    if (!canonical) return null;
    const pageUrl = new URL(attr(canonical, "href"));
    // Expressive Code emits its shared CSS/module once, inside the first code block.
    // Keep those prerequisites on every independent page and outside the replaced container.
    const head = find(document, node => node.tagName === "head");
    const assets = [];
    find(article, node => {
        if ((node.tagName === "link" && attr(node, "rel") === "stylesheet") || (node.tagName === "script" && attr(node, "src"))) assets.push(node);
        return false;
    });
    for (const asset of assets) {
        asset.parentNode.childNodes.splice(asset.parentNode.childNodes.indexOf(asset), 1);
        asset.parentNode = head;
        head.childNodes.push(asset);
    }
    const toc = find(document, node => attr(node, "id") === "toc");
    const tocIds = new Set();
    if (toc) find(toc, node => {
        const href = node.tagName === "a" ? attr(node, "href") : undefined;
        if (href?.startsWith("#")) tocIds.add(decodeURIComponent(href.slice(1)));
        return false;
    });
    const chunks = [];
    const anchors = Object.create(null);
    let chunk = "";
    let bytes = 0;
    let elements = 0;
    let group = [];
    let heading = "";

    function flushGroup() {
        if (!group.length) return;
        const context = heading ? ` data-article-heading="${encodeURIComponent(heading)}"` : "";
        chunk += `<section${context}>${html(group)}</section>`;
        group = [];
    }
    function flushChunk() {
        flushGroup();
        if (chunk) chunks.push(chunk);
        chunk = "";
        bytes = 0;
        elements = 0;
    }

    for (const node of blocks(article.childNodes)) {
        const isHeading = /^h[1-6]$/.test(node.tagName || "");
        if (isHeading) {
            flushGroup();
            const id = attr(node, "id") || "";
            if (!tocIds.size || tocIds.has(id)) heading = id;
        }
        const size = Buffer.byteLength(html([node]));
        let count = 0;
        const ids = [];
        find(node, child => {
            if (child.tagName) count++;
            const id = attr(child, "id");
            if (id) ids.push(id);
            return false;
        });
        const orphanHeading = group.length === 1 && /^h[1-6]$/.test(group[0].tagName || "");
        // Keep semantic blocks (code, tables, lists, math) intact, even if one exceeds the budget.
        if (bytes && (bytes + size > PART_BYTES || elements + count > PART_ELEMENTS) && !orphanHeading) {
            flushChunk();
        }
        group.push(node);
        for (const id of ids) if (!Object.hasOwn(anchors, id)) anchors[id] = chunks.length;
        bytes += size;
        elements += count;
    }
    flushChunk();
    if (!chunks.length) chunks.push("");

    const version = createHash("sha256").update(JSON.stringify(chunks)).digest("hex").slice(0, 12);

    const totalBytes = chunks.reduce((total, chunk) => total + Buffer.byteLength(chunk), 0);
    const pages = chunks.map((_, index) => index ? new URL(`page/${index + 1}/`, pageUrl).pathname : pageUrl.pathname);
    const manifest = { base: pageUrl.pathname, version, pages, anchors };
    const manifestJson = JSON.stringify(manifest).replaceAll("<", "\\u003c");
    // Resolve original hash links before moving content to a deeper static route.
    function rewriteLinks(node, index) {
        find(node, child => {
            for (const item of child.attrs || []) {
                if (!["href", "src", "poster"].includes(item.name) || !item.value || item.value.startsWith("data:")) continue;
                const target = new URL(item.value, pageUrl);
                if (child.tagName === "a" && item.name === "href" && target.origin === pageUrl.origin && target.pathname === pageUrl.pathname && target.hash) {
                    let id;
                    try { id = decodeURIComponent(target.hash.slice(1)); } catch { continue; }
                    const owner = anchors[id];
                    if (owner !== undefined) item.value = (owner === index ? "" : pages[owner]) + target.hash;
                } else if (!/^(?:[a-z][a-z\d+.-]*:|\/|#)/i.test(item.value)) {
                    item.value = target.href;
                }
            }
            return false;
        });
    }
    const parent = article.parentNode;
    const articlePosition = parent.childNodes.indexOf(article);
    const startTag = html([{ ...article, childNodes: [] }]).slice(0, -`</${article.tagName}>`.length);
    const complete = find(document, node => attr(node, "data-article-complete") !== undefined);
    const completion = complete ? html([complete]) : "";
    if (complete) complete.parentNode.childNodes.splice(complete.parentNode.childNodes.indexOf(complete), 1);
    let consumed = 0;
    const ranges = chunks.map(chunk => {
        const start = consumed / (totalBytes || 1);
        consumed += Buffer.byteLength(chunk);
        return { start, end: consumed / (totalBytes || 1) };
    });
    // TOC links stay absolute while only the requested body is serialized in dev.
    if (toc) rewriteLinks(toc, -1);
    function renderPage(index) {
        if (!Number.isInteger(index) || index < 0 || index >= chunks.length) return;
        const chunk = chunks[index];
        const { start, end } = ranges[index];
        const link = (offset, label, rel) => pages[index + offset]
            ? `<a class="btn-card article-page-button" href="${pages[index + offset]}" rel="${rel}">${label}</a>`
            : `<span class="article-page-button" aria-disabled="true">${label}</span>`;
        const status = `第 ${index + 1} / ${chunks.length} 页`;
        const selector = chunks.length > 1
            ? `<button type="button" class="article-page-selector" aria-expanded="false" aria-controls="article-page-grid" aria-label="${status}，选择页码">${status}<span class="article-page-chevron" aria-hidden="true"></span></button>` +
              `<div id="article-page-grid" class="article-page-grid" aria-label="选择文章页码" inert>${pages.map((url, page) => `<a href="${url}" aria-label="第 ${page + 1} 页"${page === index ? ' aria-current="page"' : ""}>${page + 1}</a>`).join("")}</div>`
            : `<span class="article-page-status">${status}</span>`;
        const meter = (kind, label) => `<div class="reading-progress-row"><span>${label}</span><span data-progress-value="${kind}">0.0%</span><span class="reading-progress-track"><span data-progress-bar="${kind}"></span></span></div>`;
        const progress = `<button type="button" class="reading-progress-trigger" aria-label="阅读进度详情" aria-expanded="false" aria-controls="reading-progress-panel"><span class="reading-progress-track"><span data-progress-bar="total"></span></span><span data-progress-value="total">0.0%</span></button>` +
            `<div id="reading-progress-panel" class="reading-progress-panel" inert>${meter("total", "全文阅读进度")}${chunks.length > 1 ? meter("page", "当前页阅读进度") : ""}</div>`;
        const wrapper = `<div id="article-page" class="transition-swup-fade" data-article-base="${pageUrl.pathname}" data-article-index="${index}" data-article-start="${start}" data-article-end="${end}" tabindex="-1">` +
            startTag.slice(0, -1) + ` data-article-fragments="${chunks.length}"><div data-article-part="${index}">${chunk}</div></div>` +
            `<nav id="article-pagination" aria-label="文章阅读与分页" data-pagefind-ignore><div class="article-page-controls">${link(-1, "‹ 上一页", "prev")}${selector}${link(1, "下一页 ›", "next")}</div>${progress}</nav>` +
            (index === chunks.length - 1 ? completion : "") +
            `<script id="article-manifest" type="application/json" data-swup-ignore-script>${manifestJson}</script></div>`;
        const page = parse(wrapper).childNodes.find(node => node.tagName === "html").childNodes.find(node => node.tagName === "body").childNodes[0];
        page.parentNode = parent;
        parent.childNodes[articlePosition] = page;
        // The TOC is persistent during fragment visits, so its links always name their real page.
        rewriteLinks(page, index);
        canonical.attrs.find(item => item.name === "href").value = new URL(pages[index], pageUrl).href;
        find(document, node => {
            if (node.tagName === "meta" && attr(node, "property") === "og:url") node.attrs.find(item => item.name === "content").value = new URL(pages[index], pageUrl).href;
            return false;
        });
        return serialize(document);
    }
    return { version, manifest, renderPage };
}

export function splitArticle(source) {
    const plan = prepareArticle(source);
    if (!plan) return null;
    const fragments = new Map();
    for (let index = 1; index < plan.manifest.pages.length; index++) fragments.set(`page/${index + 1}/index.html`, plan.renderPage(index));
    return { version: plan.version, manifest: plan.manifest, html: plan.renderPage(0), fragments };
}

export async function splitArticles(directory = "dist") {
    const posts = path.resolve(directory, "posts");
    const files = await readdir(posts, { recursive: true });
    let articles = 0;
    let fragments = 0;
    const routes = [];
    for (const file of files.filter(file => path.basename(file) === "index.html" && !file.split(path.sep).includes("page"))) {
        const filename = path.join(posts, file);
        const source = await readFile(filename, "utf8");
        const result = splitArticle(source);
        if (!result) continue;
        const parent = path.dirname(filename);
        for (const [file, contents] of result.fragments) {
            await mkdir(path.dirname(path.join(parent, file)), { recursive: true });
            await writeFile(path.join(parent, file), contents);
        }
        await writeFile(filename, result.html);
        articles++;
        fragments += result.fragments.size;
        routes.push(...result.manifest.pages.slice(1));
    }
    console.log(`Article pagination: ${articles} articles, ${articles + fragments} independent pages.`);
    return routes;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    await splitArticles(process.argv[2]);
}
