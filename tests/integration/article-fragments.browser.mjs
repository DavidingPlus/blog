import assert from "node:assert/strict";
import { createReadStream } from "node:fs";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { parse } from "parse5";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = path.resolve(process.env.BENCH_DIST || "dist");
const base = "/posts/ff333d31/";
function* walk(node) { yield node; for (const child of node.childNodes || []) yield* walk(child); }
const attr = (node, name) => node.attrs?.find(item => item.name === name)?.value;
const nodes = [...walk(parse(await readFile(path.join(root, base, "index.html"), "utf8")))];
const manifest = JSON.parse(nodes.find(node => attr(node, "id") === "article-manifest").childNodes[0].value);
const toc = nodes.find(node => attr(node, "id") === "toc");
const links = [...walk(toc)].filter(node => node.tagName === "a" && attr(node, "href")?.includes("#"));
const targetId = decodeURIComponent(new URL(attr(links[Math.floor(links.length * 0.85)], "href"), "https://example.test").hash.slice(1));
const index = manifest.anchors[targetId];
const target = manifest.pages[index];
const hash = `#${encodeURIComponent(targetId)}`;
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json", ".wasm": "application/wasm" };
const server = createServer(async (request, response) => {
    try {
        let file = path.resolve(root, `.${decodeURIComponent(new URL(request.url, "http://localhost").pathname)}`);
        assert.ok(file.startsWith(root + path.sep));
        if ((await stat(file)).isDirectory()) file = path.join(file, "index.html");
        response.setHeader("Content-Type", types[path.extname(file)] || "application/octet-stream");
        createReadStream(file).pipe(response);
    } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = process.env.BROWSER_ORIGIN || `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ channel: "msedge", headless: true });
const checks = [], errors = [];
await mkdir("docs/performance/pagination", { recursive: true });
async function context(options = {}) {
    const ctx = await browser.newContext(options);
    await ctx.route("**/*", route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
    ctx.on("page", page => page.on("pageerror", error => errors.push(error.message)));
    return ctx;
}
async function ready(page, pathname) {
    await page.waitForFunction(pathname => window.swup && !window.swup.navigating && location.pathname === pathname, pathname);
    assert.equal(await page.locator(".markdown-content [data-article-part]").count(), 1);
}
try {
    const archiveContext = await context({ viewport: { width: 1920, height: 1080 } });
    const archive = await archiveContext.newPage();
    await archive.goto(origin + "/archive/", { waitUntil: "domcontentloaded" });
    await archive.waitForFunction(() => window.swup && !window.swup.navigating);
    let articleRequests = 0;
    archive.on("request", request => { if (request.url() === origin + base) articleRequests++; });
    const articleLink = archive.locator(`a[href="${base}"]`).first();
    await articleLink.hover();
    await archive.waitForFunction(url => window.swup.cache.has(url), base);
    await archive.waitForTimeout(400);
    assert.ok(await archive.evaluate(url => window.swup.cache.has(url), base), "Archive hover prefetch must survive cache pruning");
    assert.equal(articleRequests, 1);
    await articleLink.click();
    await ready(archive, base);
    assert.equal(articleRequests, 1, "Clicking a preloaded article must reuse its response");
    checks.push("Archive hover prefetch remains cached and the actual click makes no duplicate request");
    await archive.evaluate(() => window.swup.navigate("/archive/"));
    await archive.waitForFunction(() => location.pathname === "/archive/" && !window.swup.navigating);
    await archive.evaluate(() => window.swup.cache.clear());
    articleRequests = 0;
    let releaseHover, hoverStarted;
    const heldHover = new Promise(resolve => { releaseHover = resolve; });
    const hoverRequested = new Promise(resolve => { hoverStarted = resolve; });
    await archiveContext.route(origin + base, async route => { hoverStarted(); await heldHover; await route.continue().catch(() => {}); });
    await archive.locator(`a[href="${base}"]`).first().hover();
    await hoverRequested;
    await archive.locator(`a[href="${base}"]`).first().click();
    await archive.waitForTimeout(100);
    assert.equal(articleRequests, 1, "An in-flight hover and a quick click must share one request");
    releaseHover();
    await ready(archive, base);
    assert.equal(articleRequests, 1);
    checks.push("Quick click reuses an in-flight hover request while its response is delayed");
    await archiveContext.close();
    for (const viewport of [{ width: 1920, height: 1080 }, { width: 390, height: 844 }]) {
        const ctx = await context({ viewport });
        const page = await ctx.newPage();
        await page.goto(origin + base, { waitUntil: "domcontentloaded" });
        await ready(page, base);
        await page.waitForFunction(next => window.swup.cache.has(next), manifest.pages[1]);
        assert.equal(await page.locator('[data-article-part="1"]').count(), 0);
        await page.evaluate(() => { window.originalToc = document.getElementById("toc"); window.originalPost = document.getElementById("post-container"); });
        const requests = [];
        page.on("request", request => { if (request.url().includes("/page/")) requests.push(new URL(request.url()).pathname); });
        const targetLink = page.locator("#toc a").nth(Math.floor(links.length * 0.85));
        if (viewport.width > 1840) {
            await targetLink.hover();
            await page.waitForTimeout(150);
            assert.ok(!requests.includes(target), "Hovering a distant TOC entry must not fetch it");
            await targetLink.click();
        } else {
            await page.evaluate(url => window.swup.navigate(url), target + hash);
        }
        await ready(page, target);
        await page.waitForFunction(id => document.getElementById(id), targetId);
        assert.equal(await page.locator("#toc a").count(), links.length);
        assert.ok(await page.evaluate(() => window.originalToc === document.getElementById("toc") && window.originalPost === document.getElementById("post-container")));
        assert.ok(requests.every(url => manifest.pages.slice(index - 1, index + 2).includes(url)), requests.join(","));
        await page.waitForTimeout(600);
        const position = await page.evaluate(id => ({ top: document.getElementById(id).getBoundingClientRect().top, padding: parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) }), targetId);
        assert.ok(Math.abs(position.top - position.padding) < 10, JSON.stringify(position));
        if (viewport.width > 1840) await page.waitForFunction(id => [...document.querySelectorAll("#toc a.visible")].some(link => decodeURIComponent(link.hash.slice(1)) === id), targetId);
        await page.goBack(); await ready(page, base);
        await page.goForward(); await ready(page, target);
        const previous = manifest.pages[index - 1];
        await page.locator("#article-pagination a[rel=prev]").click();
        await ready(page, previous);
        await page.waitForFunction(() => Math.abs(document.querySelector('.markdown-content[data-article-fragments]').getBoundingClientRect().bottom - innerHeight + 40) < 10);
        const beforeCommentResize = await page.evaluate(() => document.querySelector('.markdown-content[data-article-fragments]').getBoundingClientRect().bottom);
        await page.evaluate(() => { const comments = document.getElementById('comments'); if (comments) comments.style.height = '1200px'; });
        await page.waitForTimeout(200);
        assert.ok(Math.abs(await page.evaluate(() => document.querySelector('.markdown-content[data-article-fragments]').getBoundingClientRect().bottom) - beforeCommentResize) < 10, 'Late comment sizing must not move the body end');
        await page.locator("#article-pagination a[rel=next]").click();
        await ready(page, target);
        await page.waitForFunction(() => window.scrollY === 0);
        await page.locator("#article-pagination a[rel=prev]").click();
        await ready(page, previous);
        await page.reload({ waitUntil: "domcontentloaded" }); await ready(page, previous);
        for (let step = 0; step < 10; step++) {
            const url = step % 2 === 0 ? target : previous;
            await page.evaluate(url => window.swup.navigate(url, { animate: false }), url);
            await ready(page, url);
        }
        await page.waitForTimeout(700);
        assert.ok(await page.evaluate(() => [...window.swup.cache.all.values()].filter(page => page.html.includes("article-manifest")).length <= 3));
        checks.push(`${viewport.width}px: adjacent prefetch without mount, ${viewport.width > 1840 ? "physical TOC click and hover" : "deep-link navigation"}, one fragment, pager, refresh, history, bounded cache after 10 switches`);
        await page.screenshot({ path: `docs/performance/pagination/layout-${viewport.width}.png` });
        const line = page.locator(".expressive-code .ec-line").first();
        if (await line.count()) assert.equal(await line.evaluate(node => getComputedStyle(node).display), "grid");
        await page.locator("#article-pagination").scrollIntoViewIfNeeded();
        await page.screenshot({ path: `docs/performance/pagination/pager-${viewport.width}.png` });
        if (viewport.width > 1840) {
            // Include the short page whose final heading previously stopped 84px too low.
            for (const entry of [133, 0, 1, 2, links.length - 1, 133, Math.floor(links.length * 0.85)]) {
                const link = page.locator("#toc a").nth(entry);
                const destination = await link.getAttribute("href");
                const id = decodeURIComponent(new URL(destination, origin).hash.slice(1));
                await link.click();
                await ready(page, new URL(destination, origin).pathname);
                await page.waitForFunction(id => Math.abs(document.getElementById(id).getBoundingClientRect().top - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)) < 3, id);
            }
            await page.goBack();
            await ready(page, manifest.pages[manifest.anchors[decodeURIComponent(new URL(await page.url()).hash.slice(1))]]);
            const heading = await page.evaluate(() => document.getElementById(decodeURIComponent(location.hash.slice(1)))?.getBoundingClientRect().top);
            assert.ok(heading !== undefined && heading >= 0 && heading < viewport.height);
            checks.push("Physical TOC clicks across multiple pages, same-page headings, page-end anchors and hash history");
            const keyboardLink = page.locator("#toc a").nth(2);
            await keyboardLink.focus();
            await keyboardLink.press("Enter");
            await ready(page, base);
            await page.waitForFunction(() => Math.abs(document.getElementById("gcc").getBoundingClientRect().top - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)) < 3);

            let release, started;
            const held = new Promise(resolve => { release = resolve; });
            const requested = new Promise(resolve => { started = resolve; });
            await page.evaluate(() => window.swup.cache.clear());
            await ctx.route(origin + target, async route => { started(); await held; await route.continue().catch(() => {}); });
            await page.locator("#toc a").nth(Math.floor(links.length * 0.85)).click();
            await requested;
            assert.ok(await page.locator("#toc").isVisible());
            assert.ok(await page.locator("#toc-wrapper").evaluate(node => !node.classList.contains("toc-not-ready")));
            await page.locator("#toc a").nth(links.length - 1).click();
            const last = new URL(links.at(-1).attrs.find(item => item.name === "href").value, origin);
            await ready(page, last.pathname);
            release();
            await ctx.unroute(origin + target);
            checks.push("Keyboard TOC navigation and changing target during a held fragment request");
        }
        await ctx.close();
    }
    for (const mode of ["direct-page", "legacy-direct", "legacy-swup"]) {
        const ctx = await context({ viewport: { width: 1920, height: 1080 } });
        const page = await ctx.newPage();
        await page.goto(origin + (mode === "legacy-swup" ? "/about/" : mode === "direct-page" ? target + hash : base + hash), { waitUntil: "domcontentloaded" });
        if (mode === "legacy-swup") {
            await page.waitForFunction(() => window.swup);
            await page.evaluate(url => window.swup.navigate(url), base + hash);
        }
        await ready(page, target);
        assert.equal(await page.locator(`[data-article-part="${index}"]`).count(), 1);
        assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://blog.davidingplus.cn" + target);
        await page.reload({ waitUntil: "domcontentloaded" }); await ready(page, target);
        checks.push(`${mode}: shareable URL, original hash and refresh`);
        await ctx.close();
    }
    const nojs = await context({ javaScriptEnabled: false });
    const native = await nojs.newPage();
    await native.goto(origin + target, { waitUntil: "domcontentloaded" });
    assert.equal(await native.locator(`[data-article-part="${index}"]`).count(), 1);
    await native.locator("#article-pagination a[rel=prev]").click();
    assert.equal(new URL(native.url()).pathname, manifest.pages[index - 1]);
    await nojs.close(); checks.push("JavaScript disabled: direct page and native pager navigation");
    if (!process.env.BROWSER_ORIGIN) {
    const featurePages = {};
    for (const file of await readdir(path.join(root, "posts"), { recursive: true })) {
        if (!file.endsWith("index.html")) continue;
        const html = await readFile(path.join(root, "posts", file), "utf8");
        if (!featurePages.math && /class=["']?katex["' >]/.test(html)) featurePages.math = "/posts/" + file.replaceAll("\\", "/").replace(/index.html$/, "");
        if (!featurePages.mermaid && /class=["']?mermaid["' >]/.test(html)) featurePages.mermaid = "/posts/" + file.replaceAll("\\", "/").replace(/index.html$/, "");
        if (featurePages.math && featurePages.mermaid) break;
    }
    const features = await context();
    const feature = await features.newPage();
    assert.ok(featurePages.math && featurePages.mermaid, "Expected real math and diagram articles");
    await feature.goto(origin + featurePages.math, { waitUntil: "domcontentloaded" });
    await feature.waitForSelector(".katex");
    assert.equal(await feature.locator(".katex-error").count(), 0);
    await feature.goto(origin + featurePages.mermaid, { waitUntil: "domcontentloaded" });
    await feature.waitForSelector(".mermaid svg");
    await feature.goto(origin + base, { waitUntil: "domcontentloaded" });
    await feature.waitForFunction(() => window.pagefind?.search);
    const search = await feature.evaluate(async () => {
        const result = await window.pagefind.search("allocator");
        return Promise.all(result.results.map(item => item.data()).map(async item => (await item).url));
    });
    assert.ok(search.some(url => url.includes("/posts/2abc6e08/")));
    checks.push("Real KaTeX, Mermaid rendering, and Pagefind search of later article content");
    await features.close();
    }
    const ctx = await context();
    const page = await ctx.newPage();
    await page.goto(origin + "/about/", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.swup);
    let release, started;
    const held = new Promise(resolve => { release = resolve; });
    const requested = new Promise(resolve => { started = resolve; });
    await ctx.route(origin + target, async route => { started(); await held; await route.continue().catch(() => {}); });
    await page.evaluate(url => window.swup.navigate(url), base + hash);
    await requested;
    await page.evaluate(() => window.swup.navigate("/friends/"));
    await page.waitForFunction(() => location.pathname === "/friends/" && !window.swup.navigating);
    release(); await page.waitForTimeout(500);
    assert.equal(await page.locator("#article-page").count(), 0);
    checks.push("A pending legacy anchor does not block leaving the article");
    await ctx.close();
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ checks, errors }, null, 2));
} finally {
    await browser.close(); server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await writeFile(`docs/performance/pagination/${process.env.BROWSER_ORIGIN ? "dev-" : ""}browser-checks.json`, JSON.stringify({ checks, errors }, null, 2));
}
