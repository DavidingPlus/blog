import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { parse } from "parse5";
import { prepareArticle, splitArticle, splitArticles } from "../scripts/split-articles.mjs";

function* walk(node) {
    yield node;
    for (const child of node.childNodes || []) yield* walk(child);
}
const attr = (node, name) => node.attrs?.find(attr => attr.name === name)?.value;
const text = node => node.nodeName === "#text" ? node.value : (node.childNodes || []).map(text).join("");
const page = body => `<!doctype html><html><head><title>Article</title><link rel="canonical" href="https://example.test/blog/posts/test/"></head><body><main><div class="markdown-content">${body}</div></main></body></html>`;
const content = `<section><h1 id="root">Root</h1>${Array.from({ length: 12 }, (_, index) => `<section><h2 id="part-${index}">Part ${index}</h2><p>${`段落 ${index} &amp; text `.repeat(2500)}</p><div class="expressive-code"><pre><code>  line ${index}\n\t&lt;tag&gt; &amp; value\n</code><button class="copy-btn">Copy</button></pre></div><table><tbody><tr><td>Cell ${index}</td></tr></tbody></table></section>`).join("")}</section>`;

test("every post uses the same page format, including short and empty posts", () => {
    for (const body of ["<section><h1>Short</h1><p>Text</p></section>", ""]) {
        const result = splitArticle(page(body));
        assert.equal(result.manifest.pages.length, 1);
        assert.equal(result.fragments.size, 0);
        assert.match(result.html, /全文阅读进度/);
        assert.match(result.html, /第 1 \/ 1 页/);
        assert.equal((result.html.match(/aria-disabled="true"/g) || []).length, 2);
        assert.doesNotMatch(result.html, /当前页阅读进度|article-page-grid/);
        assert.equal(splitArticle(result.html), null);
    }
});

test("dev can render just one page and revisit it in any order using the build renderer", () => {
    const source = page(content);
    const plan = prepareArticle(source);
    const built = splitArticle(source);
    const pages = [built.html, ...built.fragments.values()];
    for (const index of [pages.length - 1, 0, 1, pages.length - 1, 0]) assert.equal(plan.renderPage(index), pages[index]);
    for (const index of [-1, pages.length, 0.5, NaN]) assert.equal(plan.renderPage(index), undefined);
});

test("independent pages preserve ordered headings, code, tables, scripts and all IDs", () => {
    const source = page(content + '<div id="fn-1"><script>window.cardReady = true</script></div>');
    const result = splitArticle(source);
    assert.ok(result.fragments.size > 2);
    const parts = [result.html, ...result.fragments.values()];
    const joined = parts.flatMap(part => {
        const nodes = [...walk(parse(part))];
        assert.equal(nodes.filter(node => attr(node, "data-article-part") !== undefined).length, 1);
        assert.equal(nodes.filter(node => node.tagName === "include-fragment").length, 0);
        const article = nodes.find(node => attr(node, "class") === "markdown-content");
        return [...walk(article)];
    });
    const original = [...walk(parse(source))];
    const headings = nodes => nodes.filter(node => /^h[1-6]$/.test(node.tagName || "")).map(node => attr(node, "id"));
    assert.deepEqual(headings(joined), headings(original));
    assert.deepEqual(joined.filter(node => node.tagName === "code").map(text), original.filter(node => node.tagName === "code").map(text));
    assert.equal(joined.filter(node => node.tagName === "table").length, 12);
    assert.equal(joined.filter(node => node.tagName === "script").length, 1);
    for (const id of [...headings(original), "fn-1"]) {
        const index = result.manifest.anchors[id];
        assert.ok(Number.isInteger(index));
        assert.ok([...walk(parse(parts[index]))].some(node => attr(node, "id") === id));
    }
});

test("TOC links, body links, footnotes, canonical URLs and pager point directly to their pages", () => {
    const result = splitArticle(page(content + '<p><a href="#part-0">Back</a><a href="#fn-1">Note</a><span id="fn-1">Note</span></p>')
        .replace("<main>", '<nav id="toc"><a href="#part-0">First</a><a href="#part-11">Last</a></nav><main>'));
    for (const [index, source] of [result.html, ...result.fragments.values()].entries()) {
        const nodes = [...walk(parse(source))];
        assert.equal(attr(nodes.find(node => attr(node, "rel") === "canonical"), "href"), "https://example.test" + result.manifest.pages[index]);
        const toc = nodes.find(node => attr(node, "id") === "toc");
        assert.deepEqual([...walk(toc)].filter(node => node.tagName === "a").map(node => attr(node, "href")), [
            result.manifest.pages[result.manifest.anchors["part-0"]] + "#part-0",
            result.manifest.pages[result.manifest.anchors["part-11"]] + "#part-11",
        ]);
        const pager = nodes.find(node => attr(node, "id") === "article-pagination");
        const links = [...walk(pager)].filter(node => node.tagName === "a" && ["prev", "next"].includes(attr(node, "rel")));
        assert.deepEqual(links.map(node => attr(node, "href")), [result.manifest.pages[index - 1], result.manifest.pages[index + 1]].filter(Boolean));
        const grid = nodes.find(node => attr(node, "id") === "article-page-grid");
        const pageLinks = [...walk(grid)].filter(node => node.tagName === "a");
        assert.deepEqual(pageLinks.map(node => attr(node, "href")), result.manifest.pages);
        assert.equal(pageLinks.filter(node => attr(node, "aria-current") === "page").length, 1);
        assert.equal(attr(pageLinks[index], "aria-current"), "page");
    }
});

test("the build emits real static pages for long posts and the same wrapper for short posts", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "article-pagination-test-"));
    try {
        await mkdir(path.join(directory, "posts", "long"), { recursive: true });
        await mkdir(path.join(directory, "posts", "short"), { recursive: true });
        await writeFile(path.join(directory, "posts/long/index.html"), page(content));
        await writeFile(path.join(directory, "posts/short/index.html"), page("<p>Short</p>"));
        await splitArticles(directory);
        assert.match(await readFile(path.join(directory, "posts/short/index.html"), "utf8"), /data-article-fragments="1"/);
        assert.match(await readFile(path.join(directory, "posts/long/page/2/index.html"), "utf8"), /data-article-index="1"/);
        const initial = await readFile(path.join(directory, "posts/long/index.html"), "utf8");
        await splitArticles(directory);
        assert.equal(await readFile(path.join(directory, "posts/long/index.html"), "utf8"), initial);
    } finally { await rm(directory, { recursive: true, force: true }); }
});

test("a section continued on another page retains its visible TOC owner", () => {
    const result = splitArticle(page(content).replace("<main>", '<nav id="toc"><a href="#root">Root</a></nav><main>'));
    const nodes = [result.html, ...result.fragments.values()].flatMap(part => [...walk(parse(part))]);
    assert.ok(nodes.filter(node => attr(node, "data-article-heading")).every(node => attr(node, "data-article-heading") === "root"));
});

test("the manifest is safe inside a script and only contains own anchor IDs", () => {
    const result = splitArticle(page('<h2 id="&lt;/script&gt;">X</h2><p id="__proto__">Y</p>'));
    assert.match(result.html, /\\u003c\/script>/);
    assert.equal(result.manifest.anchors["__proto__"], 0);
});

test("shared code styles and modules survive page replacement and direct page visits", () => {
    const result = splitArticle(page('<link rel="stylesheet" href="/_astro/code.css"><script type="module" src="/_astro/code.js"></script>' + content));
    for (const source of [result.html, ...result.fragments.values()]) {
        const doc = parse(source);
        const head = [...walk(doc)].find(node => node.tagName === "head");
        assert.ok([...walk(head)].some(node => attr(node, "href") === "/_astro/code.css"));
        assert.ok([...walk(head)].some(node => attr(node, "src") === "/_astro/code.js"));
    }
});
