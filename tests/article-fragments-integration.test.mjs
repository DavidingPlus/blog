import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { EventEmitter } from "node:events";
import { articleFragments } from "../scripts/article-fragments-integration.mjs";
import { devArticleCache } from "../scripts/dev-article-cache.mjs";

test("dev invalidates after Astro's content store update as well as the original source event", async () => {
    let config;
    articleFragments().hooks["astro:config:setup"]({ command: "dev", addMiddleware() { }, updateConfig(value) { config = value; } });
    const watcher = new EventEmitter();
    const httpServer = new EventEmitter();
    config.vite.plugins[0].configureServer({ watcher, httpServer });
    const cache = devArticleCache();
    await cache.load("/cache-hook/", () => "old");
    watcher.emit("all", "change", "/site/.astro/data-store.json");
    assert.equal(cache.get("/cache-hook/"), undefined);
    await cache.load("/cache-hook/", () => "new");
    watcher.emit("all", "change", "/site/public/image.png");
    assert.equal(cache.get("/cache-hook/"), "new");
    httpServer.emit("close");
    assert.equal(watcher.listenerCount("all"), 0);
});

test("build indexes the complete article before splitting it", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "article-integration-"));
    try {
        const post = path.join(directory, "posts", "example");
        await mkdir(post, { recursive: true });
        const body = Array.from({ length: 6 }, (_, i) => `<p>${`section${i} `.repeat(6000)}</p>`).join("");
        const source = `<html lang="en"><head><link rel="canonical" href="https://example.test/posts/example/"></head><body><main class="markdown-content" data-pagefind-body>${body}<p>uniquefinalindexword</p></main></body></html>`;
        await writeFile(path.join(post, "index.html"), source);

        const sitemapPages = [];
        const integration = articleFragments(sitemapPages);
        integration.hooks["astro:config:done"]({ config: { site: "https://example.test" } });
        await integration.hooks["astro:build:done"]({ dir: pathToFileURL(`${directory}${path.sep}`) });
        assert.ok(sitemapPages.includes("https://example.test/posts/example/page/2/"));

        const initial = await readFile(path.join(post, "index.html"), "utf8");
        assert.match(initial, /data-article-fragments=/);
        assert.doesNotMatch(initial, /uniquefinalindexword/);
        const fragmentsDir = path.join(directory, "pagefind", "fragment");
        const files = await readdir(fragmentsDir);
        const indexed = await Promise.all(files.map(async file => gunzipSync(await readFile(path.join(fragmentsDir, file))).toString()));
        assert.ok(indexed.some(text => text.includes("uniquefinalindexword")));
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});
