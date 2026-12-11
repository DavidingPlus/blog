import assert from "node:assert/strict";
import test from "node:test";
import { createDevArticleCache } from "../scripts/dev-article-cache.mjs";

test("concurrent article requests share one render and cached revisits do not rerender", async () => {
    const cache = createDevArticleCache();
    let renders = 0;
    let resolve;
    const ready = new Promise(done => { resolve = done; });
    const create = async () => { renders++; await ready; return { version: 1 }; };
    const first = cache.load("/posts/example/", create);
    const second = cache.load("/posts/example/", create);
    resolve();
    assert.equal(await first, await second);
    assert.equal(await cache.load("/posts/example/", create), await first);
    assert.equal(renders, 1);
});

test("edits invalidate an in-flight generation without replacing the newer article", async () => {
    const cache = createDevArticleCache();
    let resolve;
    const old = cache.load("/post/", () => new Promise(done => { resolve = done; }));
    await Promise.resolve();
    cache.clear();
    const current = await cache.load("/post/", () => ({ version: 2 }));
    resolve({ version: 1 });
    await old;
    assert.equal(cache.get("/post/"), current);
});

test("failed and non-article requests do not poison the cache", async () => {
    const cache = createDevArticleCache();
    await assert.rejects(cache.load("/post/", () => { throw new Error("render failed"); }));
    assert.equal(await cache.load("/post/", () => undefined), undefined);
    assert.equal(await cache.load("/post/", () => "recovered"), "recovered");
});
