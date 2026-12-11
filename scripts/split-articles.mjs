import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { parse, serialize } from "parse5";

const MIN_ARTICLE_BYTES = 192 * 1024;
const PART_BYTES = 64 * 1024;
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

export function splitArticle(source) {
    const document = parse(source, { sourceCodeLocationInfo: true });
    const article = find(document, node => attr(node, "class")?.split(/\s+/).includes("markdown-content"));
    if (!article || attr(article, "data-article-fragments")) return null;
    const location = article.sourceCodeLocation;
    if (!location?.startTag || !location.endTag) return null;
    const original = source.slice(location.startTag.endOffset, location.endTag.startOffset);
    if (Buffer.byteLength(original) < MIN_ARTICLE_BYTES) return null;

    const canonical = find(document, node => node.tagName === "link" && attr(node, "rel") === "canonical");
    const pageUrl = new URL(attr(canonical, "href"));
    const fullUrl = new URL("_full.html", pageUrl).pathname;
    const toc = find(document, node => attr(node, "id") === "toc");
    const tocIds = new Set();
    if (toc) find(toc, node => {
        const href = node.tagName === "a" ? attr(node, "href") : undefined;
        if (href?.startsWith("#")) tocIds.add(decodeURIComponent(href.slice(1)));
        return false;
    });
    const chunks = [];
    let chunk = "";
    let bytes = 0;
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
    }

    for (const node of blocks(article.childNodes)) {
        const isHeading = /^h[1-6]$/.test(node.tagName || "");
        if (isHeading) {
            flushGroup();
            const id = attr(node, "id") || "";
            if (!tocIds.size || tocIds.has(id)) heading = id;
        }
        const size = Buffer.byteLength(html([node]));
        const orphanHeading = group.length === 1 && /^h[1-6]$/.test(group[0].tagName || "");
        if (bytes && bytes + size > PART_BYTES && !orphanHeading) {
            flushChunk();
        }
        group.push(node);
        bytes += size;
    }
    flushChunk();
    if (chunks.length < 2) return null;

    const version = createHash("sha256").update(JSON.stringify(chunks)).digest("hex").slice(0, 12);

    const totalBytes = chunks.reduce((total, chunk) => total + Buffer.byteLength(chunk), 0);
    let consumed = 0;
    const fragments = new Map();
    const parts = chunks.map((chunk, index) => {
        const start = consumed / totalBytes;
        consumed += Buffer.byteLength(chunk);
        const end = consumed / totalBytes;
        const marker = `<div class="article-part-marker" data-article-part="${index}" data-article-start="${start}" data-article-end="${end}" aria-hidden="true"></div>`;
        const next = index + 1 < chunks.length
            ? `<include-fragment class="article-fragment" data-article-next src="${new URL(`_fragments/${version}/${index + 1}.html`, pageUrl).pathname}" loading="lazy"><span class="article-fragment-loading" role="status">正在加载后续内容…</span><a class="article-fragment-error no-styling" href="${fullUrl}" data-no-swup>加载失败，查看完整文章</a></include-fragment>`
            : "";
        return marker + chunk + next;
    });
    for (let index = 1; index < parts.length; index++) fragments.set(`_fragments/${version}/${index}.html`, parts[index]);
    // DOMParser parses noscript children as live nodes during Swup navigation.
    const fallback = `<noscript><p><a href="${fullUrl}" data-no-swup>查看完整文章</a></p></noscript>`;
    return {
        version,
        html: source.slice(0, location.startTag.endOffset - 1) + ` data-article-fragments="${parts.length}">` + parts[0] + fallback + source.slice(location.endTag.startOffset),
        fragments,
    };
}

export async function splitArticles(directory = "dist") {
    const posts = path.resolve(directory, "posts");
    const files = await readdir(posts, { recursive: true });
    let articles = 0;
    let fragments = 0;
    for (const file of files.filter(file => path.basename(file) === "index.html")) {
        const filename = path.join(posts, file);
        const source = await readFile(filename, "utf8");
        const result = splitArticle(source);
        if (!result) continue;
        const parent = path.dirname(filename);
        await mkdir(path.join(parent, "_fragments", result.version), { recursive: true });
        await writeFile(path.join(parent, "_full.html"), source);
        for (const [file, contents] of result.fragments) await writeFile(path.join(parent, file), contents);
        await writeFile(filename, result.html);
        articles++;
        fragments += result.fragments.size;
    }
    console.log(`Article fragments: ${articles} long articles, ${fragments} deferred HTML files.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    await splitArticles(process.argv[2]);
}
