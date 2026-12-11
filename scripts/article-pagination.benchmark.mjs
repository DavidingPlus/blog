import assert from "node:assert/strict";
import { createReadStream } from "node:fs";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { parse } from "parse5";

// Browser tooling stays outside the site's dependency tree.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = path.resolve(process.env.BENCH_DIST || "dist");
const label = process.argv[2] || "pagination";
const output = path.resolve("docs/performance/pagination");
const runs = Number(process.env.BENCH_RUNS || 3);
const cpu = Number(process.env.BENCH_CPU || 4);
const delay = Number(process.env.BENCH_DELAY || 40);
const attr = (node, name) => node.attrs?.find(item => item.name === name)?.value;
function* walk(node) { yield node; for (const child of node.childNodes || []) yield* walk(child); }
const files = await readdir(path.join(root, "posts"), { recursive: true });
const articles = [];
for (const file of files.filter(file => file.endsWith("index.html") && !file.includes(`${path.sep}page${path.sep}`))) {
    const filename = path.join(root, "posts", file);
    const full = filename.replace(/index.html$/, "_full.html");
    const bytes = await stat(full).then(s => s.size, () => stat(filename).then(s => s.size));
    articles.push({ route: `/posts/${file.replaceAll("\\", "/").replace(/index.html$/, "")}`, bytes });
}
articles.sort((a, b) => b.bytes - a.bytes);
const routes = process.env.BENCH_ROUTES?.split(",") || articles.slice(0, 2).map(article => article.route);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = createServer(async (request, response) => {
    try {
        const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
        let filename = path.resolve(root, `.${pathname}`);
        assert.ok(filename.startsWith(root + path.sep));
        if ((await stat(filename)).isDirectory()) filename = path.join(filename, "index.html");
        if (/\/(?:_fragments|page)\//.test(pathname)) await new Promise(resolve => setTimeout(resolve, delay));
        response.setHeader("Content-Type", types[path.extname(filename)] || "application/octet-stream");
        createReadStream(filename).pipe(response);
    } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ channel: process.env.BENCH_CHANNEL || "msedge", headless: true, args: ["--blink-settings=imagesEnabled=false"] });
const results = [];
await mkdir(output, { recursive: true });
try {
    for (const route of routes) {
        const source = await readFile(path.join(root, route, "index.html"), "utf8");
        const nodes = [...walk(parse(source))];
        const toc = nodes.find(node => attr(node, "id") === "toc");
        const links = [...walk(toc)].filter(node => node.tagName === "a" && attr(node, "href")?.includes("#"));
        const target = links[Math.floor(links.length * 0.85)];
        const targetId = decodeURIComponent(new URL(attr(target, "href"), origin + route).hash.slice(1));
        for (let run = 0; run < runs; run++) {
            const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
            await context.route("**/*", route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
            const page = await context.newPage();
            const errors = [];
            const requests = [];
            page.on("pageerror", error => errors.push(error.message));
            page.on("request", request => { if (/\/(?:_fragments|page)\//.test(request.url())) requests.push(new URL(request.url()).pathname); });
            const cdp = await context.newCDPSession(page);
            await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
            async function snapshot() {
                await cdp.send("HeapProfiler.collectGarbage");
                const heap = await cdp.send("Runtime.getHeapUsage");
                const dom = await cdp.send("Memory.getDOMCounters");
                return { ...await page.evaluate(() => ({
                    nodes: document.querySelectorAll(".markdown-content *").length,
                    totalNodes: document.querySelectorAll("*").length,
                    mountedParts: document.querySelectorAll(".markdown-content [data-article-part]").length,
                })), heapMB: heap.usedSize / 1048576, embedderHeapMB: heap.embedderHeapUsedSize / 1048576, domCounters: dom };
            }
            await page.goto(origin + route, { waitUntil: "domcontentloaded", timeout: 120000 });
            await page.waitForFunction(() => window.swup);
            await page.waitForTimeout(1200);
            const cold = { ...await snapshot(), ...await page.evaluate(() => ({
                fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime,
                dcl: performance.getEntriesByType("navigation")[0].domContentLoadedEventEnd,
                htmlBytes: performance.getEntriesByType("navigation")[0].encodedBodySize,
                title: document.querySelector("[data-pagefind-meta='title']")?.textContent.trim(),
            })) };
            const requestStart = requests.length;
            console.log(JSON.stringify({ stage: "cold", route, run, ...cold }));
            const start = Date.now();
            await page.locator("#toc a").evaluateAll((links, id) => links.find(link => decodeURIComponent(link.hash.slice(1)) === id).click(), targetId);
            await page.waitForFunction(id => {
                const target = document.getElementById(id);
                return target && !window.swup.navigating;
            }, targetId, { timeout: Number(process.env.BENCH_TIMEOUT || 180000) }).catch(async error => {
                console.log(JSON.stringify(await page.evaluate(id => ({ id, url: location.href, present: !!document.getElementById(id), loaders: [...document.querySelectorAll('include-fragment')].map(el => ({ src: el.src, error: el.className })), navigating: window.swup.navigating }), targetId)));
                throw error;
            });
            const jump = { ms: Date.now() - start, requests: requests.slice(requestStart), ...await snapshot() };
            let pagination;
            if (await page.locator("#article-pagination a[rel=prev]").count()) {
                await page.waitForTimeout(1200);
                const previous = await page.locator("#article-pagination a[rel=prev]").getAttribute("href");
                const start = Date.now();
                await page.locator("#article-pagination a[rel=prev]").evaluate(link => link.click());
                await page.waitForFunction(url => location.pathname === url && !window.swup.navigating, previous);
                pagination = { ms: Date.now() - start, ...await snapshot() };
            }
            const result = { route, run, targetId, cold, jump, pagination, errors };
            results.push(result);
            console.log(JSON.stringify(result));
            if (run === 0) {
                await page.screenshot({ path: path.join(output, `${label}-${route.split("/")[2]}.png`) });
            }
            assert.deepEqual(errors, []);
            await context.close();
        }
    }
} finally {
    await browser.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await writeFile(path.join(output, `${label}.json`), JSON.stringify({ cpu, runs, delay, images: false, externalNetwork: false, results }, null, 2));
}
