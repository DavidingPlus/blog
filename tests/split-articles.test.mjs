import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { parse, parseFragment } from "parse5";
import { splitArticle, splitArticles } from "../scripts/split-articles.mjs";

function* walk(node) {
    yield node;
    for (const child of node.childNodes || []) yield* walk(child);
}
const attr = (node, name) => node.attrs?.find(attr => attr.name === name)?.value;
const text = node => node.nodeName === "#text" ? node.value : (node.childNodes || []).map(text).join("");
const page = body => `<!doctype html><html><head><title>Article</title><link rel="canonical" href="https://example.test/blog/posts/test/"></head><body><main><div class="markdown-content">${body}</div></main></body></html>`;
const content = `<section><h1 id="root">Root</h1>${Array.from({ length: 12 }, (_, index) => `<section><h2 id="part-${index}">Part ${index}</h2><p>${`段落 ${index} &amp; text `.repeat(2500)}</p><div class="expressive-code"><pre><code>  line ${index}\n\t&lt;tag&gt; &amp; value\n</code><button class="copy-btn">Copy</button></pre></div><table><tbody><tr><td>Cell ${index}</td></tr></tbody></table></section>`).join("")}</section>`;

test("short posts are unchanged and splitting is idempotent", () => {
    assert.equal(splitArticle(page("<section><h1>Short</h1><p>Text</p></section>")), null);
    const result = splitArticle(page(content));
    assert.ok(result);
    assert.equal(splitArticle(result.html), null);
});

test("fragments preserve ordered headings, code whitespace, tables, scripts and finite next links", () => {
    const source = page(content + '<div><script>window.cardReady = true</script></div>');
    const result = splitArticle(source);
    assert.ok(result.fragments.size > 2);
    const initial = [...walk(parse(result.html))];
    assert.equal(initial.filter(node => node.tagName === "include-fragment").length, 1);
    assert.ok(!initial.some(node => attr(node, "id") === "part-11"));
    assert.ok(result.html.includes('https://example.test/blog/posts/test/'));
    assert.ok(result.html.includes('/blog/posts/test/_full.html'));

    const parts = [result.html, ...result.fragments.values()];
    const joined = parts.flatMap(part => [...walk(parseFragment(part))]);
    const original = [...walk(parse(source))];
    const headings = nodes => nodes.filter(node => /^h[1-6]$/.test(node.tagName || "")).map(node => attr(node, "id"));
    assert.deepEqual(headings(joined), headings(original));
    assert.deepEqual(joined.filter(node => node.tagName === "code").map(text), original.filter(node => node.tagName === "code").map(text));
    assert.equal(joined.filter(node => node.tagName === "table").length, 12);
    assert.equal(joined.filter(node => node.tagName === "script").length, 1);
    for (let index = 0; index < parts.length; index++) {
        const nodes = [...walk(parseFragment(parts[index]))];
        const loader = nodes.find(node => node.tagName === "include-fragment");
        if (index === parts.length - 1) assert.equal(loader, undefined);
        else {
            assert.equal(attr(loader, "loading"), "lazy");
            assert.equal(attr(loader, "src"), `/blog/posts/test/_fragments/${result.version}/${index + 1}.html`);
        }
    }
});

test("build output retains the full static fallback and does not rewrite short posts", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "article-fragment-test-"));
    try {
        await mkdir(path.join(directory, "posts", "long"), { recursive: true });
        await mkdir(path.join(directory, "posts", "short"), { recursive: true });
        const long = page(content);
        const short = page("<p>Short</p>");
        await writeFile(path.join(directory, "posts/long/index.html"), long);
        await writeFile(path.join(directory, "posts/short/index.html"), short);
        await splitArticles(directory);
        assert.equal(await readFile(path.join(directory, "posts/long/_full.html"), "utf8"), long);
        assert.equal(await readFile(path.join(directory, "posts/short/index.html"), "utf8"), short);
        const initial = await readFile(path.join(directory, "posts/long/index.html"), "utf8");
        await splitArticles(directory);
        assert.equal(await readFile(path.join(directory, "posts/long/index.html"), "utf8"), initial);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

test("sections deeper than the configured TOC retain their visible parent heading", () => {
    const source = page(content).replace("<main>", '<nav id="toc"><a href="#root">Root</a></nav><main>');
    const result = splitArticle(source);
    const nodes = [result.html, ...result.fragments.values()].flatMap(part => [...walk(parseFragment(part))]);
    const owners = nodes.filter(node => attr(node, "data-article-heading"));
    assert.ok(owners.length > 10);
    assert.ok(owners.every(node => attr(node, "data-article-heading") === "root"));
});

test("fragment URLs change when their content changes", () => {
    const original = splitArticle(page(content));
    const changed = splitArticle(page(content.replace("段落 0", "更新的段落 0")));
    assert.notEqual(original.version, changed.version);
    assert.equal(original.version, splitArticle(page(content)).version);
});

test("Swup's DOMParser cannot turn the noscript fallback into a hiding stylesheet", () => {
    const result = splitArticle(page(content));
    const incoming = [...walk(parse(result.html, { scriptingEnabled: false }))];
    const fallback = incoming.find(node => node.tagName === "noscript");
    assert.ok(fallback);
    assert.equal([...walk(fallback)].filter(node => node.tagName === "style").length, 0);
    assert.ok([...walk(fallback)].some(node => node.tagName === "a" && attr(node, "href").endsWith("/_full.html")));
});
