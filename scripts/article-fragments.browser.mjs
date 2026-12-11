import assert from "node:assert/strict";
import { createReadStream } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { parseFragment } from "parse5";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = path.resolve(process.env.BENCH_DIST || "dist");
const label = process.argv[2] || "anchor-review";
const articlePath = "/posts/ff333d31/";
const initial = await readFile(path.join(root, articlePath, "index.html"), "utf8");
const fragmentMatch = initial.match(/<include-fragment[^>]+src=(?:"([^"]+)"|([^\s>]+))/);
const fragmentPath = fragmentMatch[1] || fragmentMatch[2];
const fragmentHtml = await readFile(path.join(root, fragmentPath), "utf8");
function* walk(node) { yield node; for (const child of node.childNodes || []) yield* walk(child); }
const headings = [...walk(parseFragment(fragmentHtml))].filter(node => /^h[1-6]$/.test(node.tagName || ""));
const targetId = headings.at(-1).attrs.find(attr => attr.name === "id").value;
const hash = `#${encodeURIComponent(targetId)}`;
const server = createServer(async (request, response) => {
    try {
        let filename = path.resolve(root, `.${decodeURIComponent(new URL(request.url, "http://localhost").pathname)}`);
        assert.ok(filename === root || filename.startsWith(root + path.sep));
        if ((await stat(filename)).isDirectory()) filename = path.join(filename, "index.html");
        const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
        response.setHeader("Content-Type", types[path.extname(filename)] || "application/octet-stream");
        createReadStream(filename).pipe(response);
    } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ channel: "msedge", headless: true });
const results = [];
const checks = [];
try {
    for (const mode of ["toc", "cross-page", "direct"]) {
        const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
        await context.route("**/*", route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
        let releaseImage;
        const imageReady = new Promise(resolve => { releaseImage = resolve; });
        await context.route("**/__late-anchor.svg", async route => {
            await imageReady;
            await route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1400"><rect width="800" height="1400" fill="#82b4db"/></svg>' });
        });
        await context.route(`**${fragmentPath}`, route => route.fulfill({ contentType: "text/html", body: '<div><img id="late-anchor-image" src="/__late-anchor.svg" alt="Delayed image"></div>' + fragmentHtml }));
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", error => errors.push(error.message));
        await page.goto(origin + (mode === "cross-page" ? "/about/" : articlePath + (mode === "direct" ? hash : "")), { waitUntil: "domcontentloaded" });
        await page.waitForFunction(() => window.swup);
        if (mode === "toc") await page.locator("#toc a").evaluateAll((links, id) => links.find(link => decodeURIComponent(link.hash.slice(1)) === id).click(), targetId);
        if (mode === "cross-page") await page.evaluate(url => window.swup.navigate(url), articlePath + hash);
        await page.waitForFunction(id => document.getElementById(id), targetId);
        await page.waitForFunction(id => Math.abs(document.getElementById(id).getBoundingClientRect().top - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)) < 8, targetId, { timeout: 5000 }).catch(error => { if (!process.env.BENCH_ALLOW_FAILURE) throw error; });
        const before = await page.evaluate(id => document.getElementById(id).getBoundingClientRect().top, targetId);
        releaseImage();
        await page.waitForFunction(() => document.getElementById("late-anchor-image").naturalWidth > 0);
        await page.waitForTimeout(400);
        const after = await page.evaluate(id => ({ top: document.getElementById(id).getBoundingClientRect().top, padding: parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) }), targetId);
        await page.mouse.move(1050, 600);
        await page.mouse.wheel(0, 600);
        await page.waitForTimeout(250);
        await page.evaluate(id => {
            const spacer = document.createElement("div");
            spacer.style.height = "300px";
            document.getElementById(id).before(spacer);
        }, targetId);
        await page.waitForTimeout(250);
        const afterManualScroll = await page.evaluate(id => document.getElementById(id).getBoundingClientRect().top, targetId);
        results.push({ mode, before, after, afterManualScroll, errors });
        console.log(JSON.stringify(results.at(-1)));
        await context.close();
    }
    if (!process.env.BENCH_ALLOW_FAILURE) for (const result of results) {
        assert.ok(Math.abs(result.after.top - result.after.padding) < 8, JSON.stringify(result));
        assert.deepEqual(result.errors, []);
        assert.ok(Math.abs(result.afterManualScroll - result.after.padding) > 100, JSON.stringify(result));
    }
    if (!process.env.BENCH_ALLOW_FAILURE) {
        const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
        await context.route("**/*", route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
        let releaseFragment;
        let requested;
        const held = new Promise(resolve => { releaseFragment = resolve; });
        const started = new Promise(resolve => { requested = resolve; });
        await context.route(`**${fragmentPath}`, async route => { requested(); await held; await route.fulfill({ contentType: "text/html", body: fragmentHtml }); });
        const page = await context.newPage();
        await page.goto(origin + "/about/", { waitUntil: "domcontentloaded" });
        await page.waitForFunction(() => window.swup);
        const timeOrigin = await page.evaluate(() => performance.timeOrigin);
        await page.evaluate(url => window.swup.navigate(url), articlePath + hash);
        await started;
        await page.locator("#site-title-link").click();
        await page.waitForFunction(() => location.pathname === "/" && !window.swup.navigating, null, { timeout: 5000 });
        assert.equal(await page.evaluate(() => performance.timeOrigin), timeOrigin);
        releaseFragment();
        await page.waitForTimeout(250);
        assert.equal(await page.locator(".markdown-content[data-article-fragments]").count(), 0);
        checks.push("Leaving a pending cross-page anchor does not wait for the held fragment or reload the document");
        await context.close();

        const failureContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
        await failureContext.route("**/*", route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
        let failedRequests = 0;
        await failureContext.route(`**${fragmentPath}`, route => { failedRequests++; return route.fulfill({ status: 503, contentType: "text/html", body: "Unavailable" }); });
        const failurePage = await failureContext.newPage();
        await failurePage.goto(origin + articlePath, { waitUntil: "domcontentloaded" });
        await failurePage.waitForFunction(() => window.swup);
        for (let click = 0; click < 2; click++) {
            await failurePage.locator("#toc a").evaluateAll((links, id) => links.find(link => decodeURIComponent(link.hash.slice(1)) === id).click(), targetId);
            await failurePage.waitForSelector("include-fragment.is-error");
        }
        await failurePage.locator("#scroll-to-bottom").click();
        await failurePage.waitForTimeout(250);
        assert.equal(failedRequests, 1);
        await failurePage.locator("#site-title-link").click();
        await failurePage.waitForFunction(() => location.pathname === "/" && !window.swup.navigating);
        checks.push("Repeated directory and bottom clicks after a 503 preserve the fallback and allow navigation away");
        await failureContext.close();
    }
} finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
    await mkdir("docs/performance/fragments", { recursive: true });
    await writeFile(`docs/performance/fragments/${label}.json`, JSON.stringify({ targetId, results, checks }, null, 2));
}
