import assert from "node:assert/strict";
import { createReadStream } from "node:fs";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { parseFragment } from "parse5";

// Run against a fresh production build; Playwright is a developer tool, not a site dependency.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const label = process.argv[2] || "current";
const runs = Number(process.env.BENCH_RUNS || 3);
const cpu = Number(process.env.BENCH_CPU || 4);
const output = process.env.BENCH_OUTPUT || "docs/performance";
const root = path.resolve(process.env.BENCH_DIST || "dist");
const files = await readdir(path.join(root, "posts"), { recursive: true });
const articles = await Promise.all(files.filter(f => f.endsWith("index.html")).map(async f => ({
    route: `/posts/${f.replaceAll("\\", "/").replace(/index.html$/, "")}`,
    bytes: (await stat(path.join(root, "posts", files.includes(f.replace(/index.html$/, "_full.html")) ? f.replace(/index.html$/, "_full.html") : f))).size,
})));
articles.sort((a, b) => b.bytes - a.bytes);
const routes = process.env.BENCH_ROUTES?.split(",") || articles.slice(0, 2).map(a => a.route);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json", ".wasm": "application/wasm" };
let fragmentDelay = 0;
const server = createServer(async (request, response) => {
    try {
        let file = path.resolve(root, `.${decodeURIComponent(new URL(request.url, "http://localhost").pathname)}`);
        if (!file.startsWith(root + path.sep) && file !== root) throw new Error("Invalid path");
        if ((await stat(file)).isDirectory()) file = path.join(file, "index.html");
        if (fragmentDelay && file.includes(`${path.sep}_fragments${path.sep}`)) await new Promise(resolve => setTimeout(resolve, fragmentDelay));
        response.setHeader("Content-Type", types[path.extname(file)] || "application/octet-stream");
        response.setHeader("Content-Length", (await stat(file)).size);
        createReadStream(file).pipe(response);
    } catch {
        response.writeHead(404).end();
    }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ channel: process.env.BENCH_CHANNEL || "msedge", headless: true, args: process.env.BENCH_IMAGES ? [] : ["--blink-settings=imagesEnabled=false"] });
const results = [];
const checks = [];
try {
    for (const route of routes) {
        for (let run = 0; run < runs; run++) {
            const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
            // Isolate local rendering from third-party network availability, identically in both builds.
            await context.route("**/*", request => request.request().url().startsWith(origin) ? request.continue() : request.abort());
            const page = await context.newPage();
            const errors = [];
            const fragmentRequests = [];
            page.on("request", request => {
                if (request.url().includes("/_fragments/")) fragmentRequests.push(request.url());
            });
            page.on("pageerror", error => errors.push(error.message));
            const cdp = await context.newCDPSession(page);
            await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
            await page.addInitScript(() => {
                window.bench = { tasks: [], frames: [], phase: "load", last: 0 };
                new PerformanceObserver(list => {
                    for (const task of list.getEntries()) window.bench.tasks.push({ start: task.startTime, duration: task.duration, phase: window.bench.phase });
                }).observe({ type: "longtask", buffered: true });
                const frame = now => {
                    if (window.bench.phase === "scroll" && window.bench.last) window.bench.frames.push(now - window.bench.last);
                    window.bench.last = now;
                    requestAnimationFrame(frame);
                };
                requestAnimationFrame(frame);
            });
            await page.goto(origin + route, { waitUntil: "domcontentloaded", timeout: 120000 });
            await page.waitForFunction(() => window.swup && document.querySelector(".markdown-content"), null, { timeout: 120000 });
            await page.waitForTimeout(1500);
            const cold = await page.evaluate(() => ({
                dcl: performance.getEntriesByType("navigation")[0].domContentLoadedEventEnd,
                fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime,
                nodes: document.querySelectorAll(".markdown-content *").length,
                initialHtmlBytes: performance.getEntriesByType("navigation")[0].encodedBodySize,
                loadedParts: document.querySelectorAll(".markdown-content [data-article-part]").length,
                title: document.querySelector("#post-container [data-pagefind-meta='title']")?.textContent.trim(),
                tasks: window.bench.tasks.slice(),
            }));
            console.log(JSON.stringify({ stage: "cold", route, run, dcl: cold.dcl, nodes: cold.nodes }));
            await page.goto(origin + "/archive/", { waitUntil: "domcontentloaded" });
            await page.waitForFunction(() => window.swup);
            await page.waitForTimeout(1000);
            await page.evaluate(route => {
                window.bench.phase = "navigate";
                window.bench.tasks = [];
                window.bench.visit = {};
                window.swup.hooks.on("visit:start", () => { window.bench.visit.start = performance.now(); });
                window.swup.hooks.before("content:replace", () => { window.bench.visit.replaceStart = performance.now(); });
                window.swup.hooks.on("content:replace", () => { window.bench.visit.replaceEnd = performance.now(); });
                window.swup.hooks.on("visit:end", () => { window.bench.visit.end = performance.now(); });
                const link = document.createElement("a");
                link.href = route;
                link.textContent = "Open benchmark article";
                link.id = "benchmark-link";
                document.body.append(link);
            }, route);
            await page.locator("#benchmark-link").click();
            await page.waitForFunction(() => window.bench.visit?.end, null, { timeout: 120000 }).catch(async error => {
                console.log(await page.evaluate(() => ({ url: location.href, visit: window.bench.visit, swup: !!window.swup, errors: document.body.textContent.slice(-100) })));
                throw error;
            });
            await page.waitForTimeout(1000);
            const navigation = await page.evaluate(() => ({ ...window.bench.visit, tasks: window.bench.tasks.slice() }));
            await page.evaluate(() => { window.bench.phase = "scroll"; window.bench.frames = []; window.bench.tasks = []; window.bench.last = 0; });
            await page.mouse.move(1100, 650);
            for (let step = 0; step < 60; step++) {
                await page.mouse.wheel(0, 450);
                await page.waitForTimeout(40);
            }
            await page.waitForTimeout(250);
            const scrolling = await page.evaluate(() => ({ frames: window.bench.frames, tasks: window.bench.tasks, scrollY }));
            const entry = { route, run, cold, navigation, scrolling, fragmentRequests, errors };
            results.push(entry);
            console.log(JSON.stringify({ route, run, dcl: cold.dcl, visit: navigation.end - navigation.start, replace: navigation.replaceEnd - navigation.replaceStart, scrollLongTasks: scrolling.tasks.length, errors }));
            if (run === 0) {
                await page.locator("#benchmark-link").evaluate(link => link.remove());
                await page.evaluate(() => scrollTo(0, 0));
                await page.waitForTimeout(500);
                await mkdir(output, { recursive: true });
                await page.screenshot({ path: path.join(output, `${label}-${route.split("/")[2]}.png`) });
            }
            assert.equal(errors.length, 0, errors.join("\n"));
            await context.close();
        }
    }
    if (process.env.BENCH_REGRESSION) {
        const regression = [];
        for (const viewport of process.env.BENCH_EXIT_TOP ? [{ width: 1366, height: 768 }] : [{ width: 1366, height: 768 }, { width: 1920, height: 1080 }, { width: 390, height: 844 }]) {
            const context = await browser.newContext({ viewport });
            await context.route("**/*", route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
            const page = await context.newPage();
            const errors = [];
            page.on("pageerror", error => errors.push(error.message));
            await page.addInitScript(() => {
                window.regressionTasks = [];
                new PerformanceObserver(list => window.regressionTasks.push(...list.getEntries().map(entry => ({ start: entry.startTime, duration: entry.duration })))).observe({ type: "longtask", buffered: true });
                window.observedFragments = [];
                const NativeObserver = window.IntersectionObserver;
                window.IntersectionObserver = class extends NativeObserver {
                    constructor(callback, options) {
                        super((entries, observer) => {
                            entries.forEach(entry => {
                                if (entry.target.matches("include-fragment[data-article-next]")) window.observedFragments.push({ top: entry.boundingClientRect.top, height: entry.boundingClientRect.height, ratio: entry.intersectionRatio, intersecting: entry.isIntersecting, root: entry.rootBounds?.toJSON() });
                            });
                            callback(entries, observer);
                        }, options);
                    }
                };
            });
            for (const navigation of process.env.BENCH_EXIT_TOP ? ["direct"] : ["direct", "swup"]) {
                await page.goto(origin + (navigation === "direct" ? routes[0] : "/archive/"), { waitUntil: "domcontentloaded" });
                await page.waitForFunction(() => window.swup);
                if (navigation === "swup") await page.evaluate(route => new Promise(resolve => {
                    const finish = () => { window.swup.hooks.off("visit:end", finish); resolve(); };
                    window.swup.hooks.on("visit:end", finish);
                    window.swup.navigate(route);
                }), routes[0]);
                await page.waitForFunction(() => customElements.get("include-fragment"));
                await page.waitForTimeout(500);
                await page.mouse.move(Math.min(950, viewport.width / 2), viewport.height / 2);
                for (let step = 0; step < 180 && await page.locator("[data-article-part]").count() < 3; step++) {
                    await page.mouse.wheel(0, 600);
                    await page.waitForTimeout(50);
                }
                const reading = await page.evaluate(() => {
                    const loader = document.querySelector("include-fragment[data-article-next]");
                    return { parts: document.querySelectorAll("[data-article-part]").length, scrollY, maxScroll: document.documentElement.scrollHeight - innerHeight, loader: loader && { top: loader.getBoundingClientRect().top, height: loader.getBoundingClientRect().height, src: loader.getAttribute("src") }, intersections: window.observedFragments };
                });
                console.log(JSON.stringify({ viewport, navigation, reading }));
                assert.ok(reading.parts >= 3, JSON.stringify({ viewport, navigation, reading }));
                assert.ok(reading.loader.height > 0);
                await page.locator("#scroll-to-bottom").click();
                await page.waitForFunction(() => !document.querySelector("include-fragment[data-article-next]"), null, { timeout: 120000 });
                await page.waitForTimeout(1000);
                const expanded = await page.evaluate(() => ({ parts: document.querySelectorAll("[data-article-part]").length, expected: Number(document.querySelector(".markdown-content").dataset.articleFragments), nodes: document.querySelectorAll(".markdown-content *").length, timeOrigin: performance.timeOrigin }));
                assert.equal(expanded.parts, expanded.expected);
                if (process.env.BENCH_EXIT_TOP) {
                    await page.locator("#scroll-to-top").click();
                    await page.waitForFunction(() => scrollY === 0);
                }
                await page.evaluate(() => {
                    window.exitHooks = [];
                    for (const hook of ["visit:start", "animation:out:start", "animation:out:end", "content:replace", "page:view", "visit:end"]) {
                        window.swup.hooks.before(hook, () => window.exitHooks.push({ hook, when: "before", at: performance.now() }), { priority: -1000 });
                        window.swup.hooks.on(hook, () => window.exitHooks.push({ hook, when: "after", at: performance.now() }), { priority: 1000 });
                    }
                    window.regressionTasks = [];
                });
                await page.locator("#site-title-link").click();
                await page.waitForFunction(() => location.pathname === "/" && window.exitHooks.some(entry => entry.hook === "visit:end" && entry.when === "after"), null, { timeout: 120000 });
                const exit = await page.evaluate(() => ({ hooks: window.exitHooks, tasks: window.regressionTasks, timeOrigin: performance.timeOrigin, changing: document.documentElement.classList.contains("is-changing"), busy: document.documentElement.hasAttribute("aria-busy") }));
                assert.equal(exit.timeOrigin, expanded.timeOrigin);
                assert.equal(exit.changing, false);
                assert.equal(exit.busy, false);
                assert.deepEqual(errors, []);
                regression.push({ viewport, navigation, reading, expanded, exit, errors });
                console.log(JSON.stringify({ viewport, navigation, exit, errors }));
            }
            await context.close();
        }
        await mkdir(output, { recursive: true });
        await writeFile(path.join(output, `${label}-regression.json`), JSON.stringify(regression, null, 2));
    }
    if (process.env.BENCH_VERIFY) {
        const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, reducedMotion: "reduce" });
        await context.route("**/*", route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
        await context.grantPermissions(["clipboard-read", "clipboard-write"]);
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", error => errors.push(error.message));
        const navigate = destination => page.evaluate(destination => new Promise(resolve => {
            const onEnd = () => {
                window.swup.hooks.off("visit:end", onEnd);
                resolve();
            };
            window.swup.hooks.on("visit:end", onEnd);
            window.swup.navigate(destination);
        }), destination).then(() => page.evaluate(async () => {
            await new Promise(requestAnimationFrame);
            await Promise.all(document.getAnimations()
                .filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity)
                .map(animation => animation.finished.catch(() => {})));
        }));
        await page.goto(origin + routes[0], { waitUntil: "domcontentloaded" });
        await page.waitForFunction(() => window.swup && document.querySelector("table-of-contents")?.headings.length > 0);
        await page.evaluate(() => document.fonts.ready);
        const prefixLayout = await page.evaluate(() => [...document.querySelectorAll(".markdown-content h1, .markdown-content h2, .markdown-content h3")].slice(0, 6).map(heading => {
            const box = heading.getBoundingClientRect();
            return { id: heading.id, top: box.top + scrollY, left: box.left, width: box.width, height: box.height };
        }));
        checks.push("TOC initializes with reduced motion");
        if (await page.locator(".markdown-content[data-article-fragments]").count()) {
            assert.equal(await page.locator(".markdown-content [data-article-part]").count(), 1);
            checks.push("Initial document renders only the first article part");
            fragmentDelay = 150;
            await page.evaluate(() => {
                window.fragmentStarts = [];
                window.fragmentShifts = [];
                window.recordFragmentFlow = true;
                document.addEventListener("loadstart", event => {
                    if (event.target instanceof HTMLElement && event.target.matches("include-fragment[data-article-next]")) window.fragmentStarts.push({ top: event.target.getBoundingClientRect().top, viewport: innerHeight });
                }, true);
                document.addEventListener("include-fragment-replace", () => {
                    if (!window.recordFragmentFlow) return;
                    const y = scrollY;
                    requestAnimationFrame(() => { if (window.recordFragmentFlow) window.fragmentShifts.push(scrollY - y); });
                }, true);
            });
            await page.mouse.move(1100, 600);
            for (let boundary = 0; boundary < 2; boundary++) {
                await page.locator("include-fragment[data-article-next]").evaluate(element => scrollTo(0, element.getBoundingClientRect().top + scrollY - innerHeight - 400));
                await page.waitForTimeout(200);
                const loaded = await page.locator("[data-article-part]").count();
                await page.mouse.wheel(0, 200);
                await page.waitForFunction(count => document.querySelectorAll("[data-article-part]").length > count, loaded);
                await page.waitForTimeout(50);
            }
            fragmentDelay = 0;
            const flow = await page.evaluate(() => { window.recordFragmentFlow = false; return { starts: window.fragmentStarts, shifts: window.fragmentShifts }; });
            assert.ok(await page.locator("[data-article-part]").count() >= 3);
            assert.ok(flow.starts.some(start => start.top > start.viewport && start.top <= start.viewport + 256));
            assert.ok(flow.shifts.every(shift => Math.abs(shift) < 2), JSON.stringify(flow));
            checks.push("Library preloads below viewport and appends continuously with 150ms fragment latency");
        }
        const hash = await page.locator("#toc a").last().getAttribute("href");
        await page.evaluate(() => {
            window.anchorFinished = false;
            window.swup.hooks.on("scroll:anchor", () => { window.anchorFinished = true; });
        });
        await page.locator("#toc a").last().click();
        await page.waitForFunction(() => window.anchorFinished, null, { timeout: 120000 });
        await page.waitForTimeout(300);
        const anchorPosition = () => page.evaluate(hash => {
            const top = document.getElementById(decodeURIComponent(hash.slice(1))).getBoundingClientRect().top;
            const target = document.getElementById(decodeURIComponent(hash.slice(1)));
            const parents = [];
            for (let el = target; el; el = el.parentElement) {
                const css = getComputedStyle(el);
                if (css.transform !== "none" || el.scrollTop) parents.push({ id: el.id, class: el.className, transform: css.transform, scrollTop: el.scrollTop, overflow: css.overflow });
            }
            return { top, padding: parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop), y: scrollY, height: document.documentElement.scrollHeight, fonts: document.fonts.status, parents };
        }, hash);
        let anchor = await anchorPosition();
        assert.ok(Math.abs(anchor.top - anchor.padding) < 8, JSON.stringify(anchor));
        checks.push("Distant TOC anchor clears navbar");
        const savedY = await page.evaluate(() => scrollY);
        await navigate("/about/");
        await page.evaluate(() => {
            window.historyRestored = false;
            window.swup.hooks.on("visit:end", () => { window.historyRestored = true; });
        });
        await page.goBack();
        await page.waitForFunction(() => window.historyRestored, null, { timeout: 120000 });
        await page.waitForTimeout(300);
        const restoredY = await page.evaluate(() => scrollY);
        assert.ok(Math.abs(restoredY - savedY) < 8, JSON.stringify({ savedY, restoredY }));
        checks.push("History restores scroll position");
        await navigate("/about/");
        await navigate(routes[0] + hash);
        await page.evaluate(() => document.fonts.ready);
        anchor = await anchorPosition();
        assert.ok(Math.abs(anchor.top - anchor.padding) < 8, JSON.stringify(anchor));
        checks.push("Cross-page hash clears navbar");
        await page.locator(".copy-btn").last().click();
        assert.match(await page.locator(".copy-btn").last().getAttribute("class"), /success/);
        assert.ok((await page.evaluate(() => navigator.clipboard.readText())).length > 0);
        checks.push("Code copy works after navigation");
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(100);
        assert.ok(await page.locator("#reading-progress").evaluate(el => el.value > 0.98));
        checks.push("Reading progress reaches end");
        await navigate("/posts/4936fe45/");
        await page.locator("#scroll-to-bottom").click();
        await page.waitForFunction(() => !document.querySelector("include-fragment[data-article-next]"), null, { timeout: 120000 });
        await page.waitForFunction(() => document.querySelectorAll(".mermaid svg").length === 16, null, { timeout: 60000 });
        checks.push("All 16 Mermaid diagrams render after navigation");
        await navigate("/posts/1b712153/");
        await page.locator("#scroll-to-bottom").click();
        await page.waitForFunction(() => !document.querySelector("include-fragment[data-article-next]"), null, { timeout: 120000 });
        assert.equal(await page.locator(".katex-display").count(), 37);
        assert.equal(await page.locator(".katex-display").first().evaluate(el => getComputedStyle(el).overflowX), "auto");
        checks.push("All 37 display formulas retain native horizontal scrolling");
        await page.setViewportSize({ width: 390, height: 844 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        await page.screenshot({ path: path.join(output, "mobile.png") });
        await page.evaluate(() => document.documentElement.classList.add("dark"));
        await page.screenshot({ path: path.join(output, "mobile-dark.png") });
        checks.push("Mobile formulas do not overflow the page; light and dark screenshots saved");
        assert.deepEqual(errors, []);
        await context.close();

        const shortContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
        await shortContext.route("**/*", route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
        const shortPage = await shortContext.newPage();
        await shortPage.goto(origin + "/about/", { waitUntil: "domcontentloaded" });
        assert.equal(await shortPage.locator("include-fragment").count(), 0);
        assert.equal(await shortPage.evaluate(() => !!customElements.get("include-fragment")), false);
        checks.push("Short pages keep their original loading path and do not load the fragment library");
        const articleDirectory = path.join(root, routes[0].slice(1));
        const initialHtml = await readFile(path.join(articleDirectory, "index.html"), "utf8");
        const fragmentMatch = initialHtml.match(/<include-fragment[^>]*src=(?:"([^"]+)"|([^\s>]+))/);
        const firstFragmentUrl = fragmentMatch[1] || fragmentMatch[2];
        const fragmentDirectory = path.dirname(path.join(root, firstFragmentUrl.slice(1)));
        const fragmentFiles = (await readdir(fragmentDirectory)).filter(file => file.endsWith(".html")).sort((a, b) => parseInt(a) - parseInt(b));
        const lastFragment = await readFile(path.join(fragmentDirectory, fragmentFiles.at(-1)), "utf8");
        const visibleText = node => ["script", "style", "include-fragment", "noscript"].includes(node.tagName) ? "" : node.nodeName === "#text" ? node.value : (node.childNodes || []).map(visibleText).join(" ");
        const initialText = visibleText(parseFragment(initialHtml)).toLowerCase();
        const candidates = [...new Set(visibleText(parseFragment(lastFragment)).match(/[A-Za-z][A-Za-z0-9_]{5,}/g) || [])].filter(term => !initialText.includes(term.toLowerCase()));
        let indexedTerm;
        for (const term of candidates.slice(0, 12)) {
            const urls = await shortPage.evaluate(async term => {
                const pagefind = await import("/pagefind/pagefind.js");
                const result = await pagefind.search(term);
                return Promise.all(result.results.map(async row => (await row.data()).url));
            }, term);
            assert.ok(urls.every(url => !url.includes("_fragments/") && !url.includes("_full.html")));
            if (urls.some(url => new URL(url, origin).pathname === routes[0])) { indexedTerm = term; break; }
        }
        assert.ok(indexedTerm, JSON.stringify(candidates));
        checks.push(`Pagefind finds late-fragment text (${indexedTerm}) at the original article URL`);
        await shortContext.close();

        const failureContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
        await failureContext.route("**/*", route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
        await failureContext.route("**/_fragments/**", route => route.fulfill({ status: 503, contentType: "text/html", body: "Unavailable" }));
        const failurePage = await failureContext.newPage();
        await failurePage.goto(origin + routes[0], { waitUntil: "domcontentloaded" });
        await failurePage.waitForFunction(() => customElements.get("include-fragment"));
        await failurePage.locator("include-fragment[data-article-next]").evaluate(element => { element.loading = "eager"; });
        const fallback = failurePage.locator("include-fragment.is-error .article-fragment-error");
        await fallback.waitFor({ state: "visible" });
        await fallback.click();
        await failurePage.waitForURL("**/_full.html");
        assert.equal(await failurePage.locator(".markdown-content[data-article-fragments]").count(), 0);
        assert.equal(new URL(await failurePage.locator('link[rel="canonical"]').getAttribute("href")).pathname, routes[0]);
        checks.push("Failed fragments expose a working full static article fallback");
        await failurePage.evaluate(() => document.fonts.ready);
        const fullLayout = await failurePage.evaluate(ids => ids.map(id => {
            const heading = document.getElementById(id);
            const box = heading.getBoundingClientRect();
            return { id, top: box.top + scrollY, left: box.left, width: box.width, height: box.height };
        }), prefixLayout.map(heading => heading.id));
        prefixLayout.forEach((heading, index) => {
            for (const key of ["top", "left", "width", "height"]) assert.ok(Math.abs(heading[key] - fullLayout[index][key]) < 1, JSON.stringify({ heading, full: fullLayout[index] }));
        });
        checks.push("Initial heading geometry matches the original full article within 1px");
        await failureContext.unroute("**/_fragments/**");
        await failurePage.goto(origin + routes[0] + hash, { waitUntil: "domcontentloaded" });
        await failurePage.waitForFunction(hash => {
            const heading = document.getElementById(decodeURIComponent(hash.slice(1)));
            return heading && Math.abs(heading.getBoundingClientRect().top - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)) < 8;
        }, hash, { timeout: 120000 });
        checks.push("Direct links to unloaded headings reveal and position the target");
        await failureContext.close();

        const noJsContext = await browser.newContext({ javaScriptEnabled: false });
        await noJsContext.route("**/*", route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
        const noJsPage = await noJsContext.newPage();
        await noJsPage.goto(origin + routes[0], { waitUntil: "domcontentloaded" });
        await noJsPage.locator(".markdown-content noscript a").click();
        await noJsPage.waitForURL("**/_full.html");
        assert.equal(await noJsPage.locator("include-fragment").count(), 0);
        checks.push("JavaScript-disabled readers can open the complete static article");
        await noJsContext.close();

        const mediaBrowser = await chromium.launch({ channel: process.env.BENCH_CHANNEL || "msedge", headless: true });
        try {
            const mediaContext = await mediaBrowser.newContext();
            await mediaContext.route("**/*", route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
            await mediaContext.route("**/__fragment-fixture.html", route => route.fulfill({ contentType: "text/html", body: '<p><img id="fragment-preview-fixture" src="/__fragment-fixture.svg" alt="Fragment preview"></p><script>window.fragmentScriptRuns=(window.fragmentScriptRuns||0)+1</script>' }));
            await mediaContext.route("**/__fragment-fixture.svg", route => route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="#82b4db"/></svg>' }));
            const mediaPage = await mediaContext.newPage();
            await mediaPage.goto(origin + routes[0], { waitUntil: "domcontentloaded" });
            await mediaPage.waitForFunction(() => window.swup && customElements.get("include-fragment"));
            await mediaPage.evaluate(() => {
                const article = document.querySelector(".markdown-content");
                const fragment = document.createElement("include-fragment");
                fragment.setAttribute("data-article-next", "");
                fragment.src = "/__fragment-fixture.html";
                article.insertBefore(fragment, article.querySelector("include-fragment"));
            });
            await mediaPage.waitForFunction(() => document.getElementById("fragment-preview-fixture")?.naturalWidth > 0);
            assert.equal(await mediaPage.evaluate(() => window.fragmentScriptRuns), 1);
            await mediaPage.locator("#fragment-preview-fixture").click();
            await mediaPage.waitForSelector(".pswp--open");
            assert.equal(await mediaPage.locator(".pswp--open").count(), 1);
            await mediaPage.waitForTimeout(400);
            await mediaPage.locator(".pswp__button--close").click();
            await mediaPage.waitForSelector(".pswp--open", { state: "detached" });
            checks.push("Late fragment scripts run once and newly inserted images open PhotoSwipe");
            await mediaContext.close();
        } finally { await mediaBrowser.close(); }
        console.log(JSON.stringify({ checks }));
    }
} finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
    await mkdir(output, { recursive: true });
    await writeFile(path.join(output, `${label}.json`), JSON.stringify({ label, cpu, runs, browser: browser.version(), thirdPartyRequests: "blocked", images: process.env.BENCH_IMAGES ? "enabled; third-party requests blocked" : "disabled to isolate DOM rendering from unknown external image dimensions", viewport: "1920x1080", results, checks }, null, 2));
}
