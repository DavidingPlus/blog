import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = (await readFile(new URL("../src/components/widget/TOC.astro", import.meta.url), "utf8")).match(/<script>([\s\S]*?)<\/script>/)[1];
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
function fixture() {
    const frames = new Map();
    let nextFrame = 0;
    const media = { matches: true, addEventListener() {}, removeEventListener() {} };
    const TableOfContents = vm.runInNewContext(`${compiled}; TableOfContents`, {
        HTMLElement: class {},
        IntersectionObserver: class { disconnect() {} },
        ResizeObserver: class { disconnect() {} },
        matchMedia: () => media,
        customElements: { get: () => true },
        document: { addEventListener() {}, removeEventListener() {} },
        requestAnimationFrame: callback => { frames.set(++nextFrame, callback); return nextFrame; },
        cancelAnimationFrame: id => frames.delete(id),
    });
    return { toc: new TableOfContents(), media, frames, flush() {
        const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(callback => callback());
    } };
}

test("TOC coalesces observer callbacks and skips unchanged active ranges", () => {
    const f = fixture();
    let updates = 0;
    f.toc.toggleActiveHeading = () => updates++;
    f.toc.scrollToActiveHeading = () => {};
    f.toc.active = [true, false];
    f.toc.update(); f.toc.update(); f.toc.update();
    assert.equal(f.frames.size, 1);
    f.flush(); assert.equal(updates, 1);
    f.toc.update(); f.flush(); assert.equal(updates, 1);
    f.toc.active = [false, true];
    f.toc.update(); f.flush(); assert.equal(updates, 2);
    f.toc.active = [true, false, true];
    f.toc.update(); f.flush(); assert.equal(updates, 3);
    f.toc.active = [true, true, true];
    f.toc.update(); f.flush(); assert.equal(updates, 4);
});

test("TOC initializes without animationend, pauses when hidden and cancels on disconnect", () => {
    const f = fixture();
    let initialized = 0;
    f.toc.init = () => initialized++;
    f.toc.connectedCallback(); f.flush(); assert.equal(initialized, 1);
    f.media.matches = false;
    f.toc.setupLayout(); f.flush(); assert.equal(initialized, 1);
    f.media.matches = true;
    f.toc.setupLayout();
    f.toc.disconnectedCallback(); f.flush(); assert.equal(initialized, 1);
    f.toc.connectedCallback(); f.flush(); assert.equal(initialized, 2);
});

test("TOC removes its capturing click listener during cleanup", () => {
    const { toc } = fixture();
    let args;
    toc.tocEl = { removeEventListener: (...values) => { args = values; } };
    toc.cleanup();
    assert.equal(args[0], "click");
    assert.equal(args[1], toc.handleAnchorClick);
    assert.equal(args[2], true);
});

test("TOC hides the active indicator when there are no headings", () => {
    const { toc } = fixture();
    let style;
    toc.activeIndicator = { setAttribute: (_name, value) => { style = value; } };
    toc.toggleActiveHeading();
    assert.equal(style, "opacity: 0");
});

test("a heading remains active while any of its continuation sections is visible", () => {
    const { toc } = fixture();
    const first = {};
    const continuation = {};
    toc.active = [false];
    toc.sectionIdxMap.set(first, 0);
    toc.sectionIdxMap.set(continuation, 0);
    toc.update = () => {};
    toc.markVisibleSection([{ target: first, isIntersecting: true }]);
    assert.equal(toc.active[0], true);
    toc.markVisibleSection([{ target: first, isIntersecting: false }, { target: continuation, isIntersecting: true }]);
    assert.equal(toc.active[0], true);
    toc.markVisibleSection([{ target: continuation, isIntersecting: false }]);
    assert.equal(toc.active[0], false);
});
