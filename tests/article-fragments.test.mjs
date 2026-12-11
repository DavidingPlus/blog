import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = (await readFile(new URL("../src/utils/article-fragments.ts", import.meta.url), "utf8"))
    .replace('import("@github/include-fragment-element")', "Promise.resolve()");
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
function fixture() {
    const loader = new EventTarget();
    loader.classList = new Set();
    loader.classList.contains = loader.classList.has.bind(loader.classList);
    loader.getBoundingClientRect = () => ({ top: 5000 });
    let requests = 0;
    Object.defineProperty(loader, "loading", { set() { requests++; } });
    const article = { isConnected: true, querySelector: () => loader, getBoundingClientRect: () => ({ bottom: 5000 }) };
    let targetTop = 2000;
    const heading = { isConnected: true, closest: () => article, getBoundingClientRect: () => ({ top: targetTop - context.scrollY }) };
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
    return { ...context.exports, article, loader, document, window, observers, scrolls,
        get requests() { return requests; },
        moveHeading(delta) { targetTop += delta; },
        flush() { const pending = [...frames.values()]; frames.clear(); pending.forEach(callback => callback()); },
    };
}

test("previously failed fragments return instead of waiting for an event that will never recur", async () => {
    const f = fixture();
    f.loader.classList.add("is-error");
    assert.equal(await f.revealArticleTarget("#missing"), false);
    assert.equal(f.requests, 0);
});

test("cancelled fragment navigation resolves while the network is still pending", async () => {
    const f = fixture();
    const controller = new AbortController();
    const pending = f.revealArticleTarget("#missing", undefined, controller.signal);
    await Promise.resolve();
    controller.abort();
    assert.equal(await pending, false);
});

test("a new Swup visit releases pending restoration work on the old article", async () => {
    const f = fixture();
    const pending = f.revealArticleTarget("#missing");
    await Promise.resolve();
    f.document.dispatchEvent(new Event("swup:visit:start"));
    assert.equal(await pending, false);
});

test("manual input releases a prefix load before Swup can start a queued visit", async () => {
    const f = fixture();
    const pending = f.revealArticleTarget("#missing");
    await Promise.resolve();
    f.window.dispatchEvent(new Event("pointerdown"));
    assert.equal(await pending, false);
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
