import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = (await readFile(new URL("../src/utils/article-fragments.ts", import.meta.url), "utf8"));
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
function fixture() {
    const article = { isConnected: true };
    let targetTop = 2000;
    const heading = { isConnected: true, closest: selector => selector === "#article-page" ? null : article, getBoundingClientRect: () => ({ top: targetTop - context.scrollY }) };
    const document = new EventTarget();
    document.documentElement = {};
    document.fonts = { ready: Promise.resolve() };
    document.querySelector = selector => selector === '.markdown-content[data-article-fragments]' ? article : null;
    document.getElementById = id => id === "heading" ? heading : null;
    const window = new EventTarget();
    const observers = [];
    const frames = new Map();
    const scrolls = [];
    let frameId = 0;
    window.scrollTo = options => { scrolls.push(options.top); context.scrollY = options.top; };
    const context = vm.createContext({ exports: {}, document, window, location: { hash: "" }, scrollY: 0, innerHeight: 1080,
        AbortController, Event, HTMLElement: class {}, Element: class {},
        getComputedStyle: () => ({ scrollPaddingTop: "88px" }),
        ResizeObserver: class { constructor(callback) { this.callback = callback; observers.push(this); } observe() {} disconnect() { this.stopped = true; } },
        requestAnimationFrame: callback => { frames.set(++frameId, callback); return frameId; },
        cancelAnimationFrame: id => frames.delete(id),
    });
    vm.runInContext(compiled, context);
    return { ...context.exports, article, document, window, observers, scrolls,
        moveHeading(delta) { targetTop += delta; },
        flush() { const pending = [...frames.values()]; frames.clear(); pending.forEach(callback => callback()); },
    };
}

test("legacy anchors resolve directly to their owner, including encoded and non-TOC IDs", () => {
    const { resolveArticleHash } = fixture();
    const manifest = { pages: ["/posts/a/", "/posts/a/page/2/"], anchors: { "章节": 1, "fn-1": 0 } };
    assert.equal(resolveArticleHash(manifest, "#%E7%AB%A0%E8%8A%82"), manifest.pages[1]);
    assert.equal(resolveArticleHash(manifest, "#fn-1"), manifest.pages[0]);
    for (const hash of ["#unknown", "#%zz", "#__proto__", "#"]) assert.equal(resolveArticleHash(manifest, hash), undefined);
    assert.equal(resolveArticleHash(undefined, "#heading"), undefined);
});

test("anchor positioning follows late layout changes and stops when the reader scrolls", () => {
    const f = fixture();
    f.followArticleAnchor("#heading");
    f.flush();
    assert.equal(f.scrolls.at(-1), 1912);
    f.moveHeading(1400);
    f.observers[0].callback(); f.flush();
    assert.equal(f.scrolls.at(-1), 3312);
    f.window.dispatchEvent(new Event("wheel"));
    f.moveHeading(500);
    f.observers[0].callback(); f.flush();
    assert.equal(f.scrolls.length, 2);
    assert.equal(f.observers[0].stopped, true);
});

test("animated anchors wait for Swup's scroll to end before correcting geometry", () => {
    const f = fixture();
    f.followArticleAnchor("#heading", true); f.flush();
    assert.equal(f.scrolls.length, 0);
    f.document.dispatchEvent(new Event("swup:scroll:end")); f.flush();
    assert.equal(f.scrolls.at(-1), 1912);
    f.document.dispatchEvent(new Event("swup:visit:start"));
    f.moveHeading(200); f.observers[0].callback(); f.flush();
    assert.equal(f.scrolls.length, 1);
});

test("an already aligned animated anchor still tracks later changes without a scroll-end event", () => {
    const f = fixture();
    f.followArticleAnchor("#heading"); f.flush();
    f.followArticleAnchor("#heading", true); f.flush();
    f.moveHeading(300);
    f.observers.at(-1).callback(); f.flush();
    assert.equal(f.scrolls.at(-1), 2212);
});
