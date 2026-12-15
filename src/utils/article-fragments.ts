interface ArticleManifest {
    base: string;
    pages: string[];
    anchors: Record<string, number>;
}
type ArticleVisit = {
    done: boolean;
    to: { url: string; hash?: string };
};
type LoadArgs = { options: RequestInit };
type PageResponse = { url: string; html: string };

let anchorController: AbortController | undefined;
let paddedArticle: HTMLElement | undefined;
let originalPadding = "";
function resetAnchorSpace() {
    if (paddedArticle) paddedArticle.style.paddingBottom = originalPadding;
    paddedArticle = undefined;
}
function anchorId(hash: string) {
    try { return decodeURIComponent(hash.slice(1)); } catch { return undefined; }
}
function stopAnchorNavigation() { anchorController?.abort(); }

export function getScrollOffset() {
    return parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
}

function currentManifest(): ArticleManifest | undefined {
    const text = document.getElementById("article-manifest")?.textContent;
    return text ? JSON.parse(text) : undefined;
}

export function resolveArticleHash(manifest: ArticleManifest | undefined, hash: string) {
    const id = anchorId(hash);
    if (!manifest || !id || !Object.hasOwn(manifest.anchors, id)) return;
    return manifest.pages[manifest.anchors[id]];
}

// Keep the heading aligned while late images, fonts and diagrams change the prefix geometry.
export function followArticleAnchor(hash: string, animated = false) {
	const id = anchorId(hash);
	const target = id ? document.getElementById(id) : null;
	const article = target?.closest(".markdown-content[data-article-fragments]");
	if (!target || !article) return;
	stopAnchorNavigation();
    resetAnchorSpace();
	const controller = new AbortController();
	anchorController = controller;
	let frame = 0;
	const align = () => {
		frame = 0;
		if (!target.isConnected) {
			controller.abort();
			return;
		}
		const delta = target.getBoundingClientRect().top - getScrollOffset();
        const page = target.closest<HTMLElement>("#article-page");
        const missing = scrollY + delta - (document.documentElement.scrollHeight - innerHeight);
        if (page && missing > 1) {
            if (paddedArticle !== page) {
                paddedArticle = page;
                originalPadding = page.style.paddingBottom;
            }
            // A heading near a short page's end needs scroll space to clear the navbar.
            const padding = parseFloat(getComputedStyle(page).paddingBottom) || 0;
            page.style.paddingBottom = `${Math.min(innerHeight, padding + missing)}px`;
        }
		if (Math.abs(delta) > 1)
			window.scrollTo({ top: scrollY + delta, behavior: "instant" });
	};
	const schedule = () => {
		if (!controller.signal.aborted && !frame)
			frame = requestAnimationFrame(align);
	};
	const observer = new ResizeObserver(schedule);
	const start = () => {
		observer.observe(article);
        const page = target.closest("#article-page");
        if (page) observer.observe(page);
		observer.observe(document.documentElement);
		schedule();
		void document.fonts.ready.then(schedule);
	};
	controller.signal.addEventListener(
		"abort",
		() => {
			observer.disconnect();
			cancelAnimationFrame(frame);
		},
		{ once: true },
	);
	window.addEventListener("resize", schedule, { signal: controller.signal });
	for (const event of ["animationend", "transitionend"]) {
		document.addEventListener(
			event,
			(event) => {
				if (event.target instanceof Element && event.target.contains(target))
					schedule();
			},
			{ capture: true, signal: controller.signal },
		);
	}
	if (animated && Math.abs(target.getBoundingClientRect().top - getScrollOffset()) > 1)
		document.addEventListener("swup:scroll:end", start, {
			once: true,
			signal: controller.signal,
		});
	else start();
}

// Keep the end of the body visible as images or the comment frame finish loading.
function followArticleEnd() {
    const article = document.querySelector<HTMLElement>(".markdown-content[data-article-fragments]");
    if (!article) return;
    stopAnchorNavigation();
    resetAnchorSpace();
    const controller = new AbortController();
    anchorController = controller;
    let frame = 0;
    const align = () => {
        frame = 0;
        if (!article.isConnected) { controller.abort(); return; }
        const top = scrollY + article.getBoundingClientRect().bottom - innerHeight + 40;
        window.scrollTo({ top: Math.max(0, top), behavior: "instant" });
    };
    const schedule = () => {
        if (!controller.signal.aborted && !frame) frame = requestAnimationFrame(align);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(article);
    observer.observe(document.documentElement);
    controller.signal.addEventListener("abort", () => {
        observer.disconnect();
        cancelAnimationFrame(frame);
    }, { once: true });
    window.addEventListener("resize", schedule, { signal: controller.signal });
    void document.fonts.ready.then(schedule);
    schedule();
}


for (const event of ["wheel", "touchmove", "pointerdown"]) {
    window.addEventListener(event, stopAnchorNavigation, { passive: true });
}
window.addEventListener("keydown", event => {
    if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " ", "Tab", "Escape", "Enter"].includes(event.key)) stopAnchorNavigation();
});
document.addEventListener("swup:visit:start", () => {
    stopAnchorNavigation();
    resetAnchorSpace();
});

// Legacy same-page links must reach Swup with the real page URL before its synchronous anchor hook.
document.addEventListener("click", event => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLAnchorElement>("a[href]");
    const manifest = currentManifest();
    if (!link || !manifest || link.origin !== location.origin || link.pathname !== manifest.base || link.closest("[data-no-swup]") || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
    const target = resolveArticleHash(manifest, link.hash);
    if (target && target !== link.pathname) link.href = target + link.search + link.hash;
}, true);

function setupPageSelector() {
    type Popup = "selector" | "progress";
    let timer = 0;
    let suppressHover = false;
    const nav = () => document.querySelector<HTMLElement>("#article-pagination");
    const trigger = (kind: Popup) => kind === "selector" ? ".article-page-selector" : ".reading-progress-trigger";
    const content = (kind: Popup) => kind === "selector" ? ".article-page-grid" : ".reading-progress-panel";
    const active = (element: HTMLElement): Popup | undefined => element.hasAttribute("data-selector-open") ? "selector" : element.hasAttribute("data-progress-open") ? "progress" : undefined;
    const close = () => {
        window.clearTimeout(timer);
        const element = nav();
        if (!element) return;
        for (const kind of ["selector", "progress"] as const) {
            element.removeAttribute(`data-${kind}-open`);
            element.querySelector(trigger(kind))?.setAttribute("aria-expanded", "false");
            element.querySelector(content(kind))?.setAttribute("inert", "");
        }
    };
    const position = (element: HTMLElement) => {
        const bounds = element.getBoundingClientRect();
        const below = Math.max(0, innerHeight - bounds.bottom - 8);
        const above = Math.max(0, bounds.top - 8);
        const upward = below < 120 && above > below;
        element.toggleAttribute("data-selector-up", upward);
        element.style.setProperty("--selector-height", `${Math.min(280, upward ? above : below)}px`);
    };
    const open = (kind: Popup) => {
        const element = nav();
        const popup = element?.querySelector<HTMLElement>(content(kind));
        if (!element || !popup) return;
        close();
        position(element);
        element.setAttribute(`data-${kind}-open`, "");
        element.querySelector(trigger(kind))?.setAttribute("aria-expanded", "true");
        popup.removeAttribute("inert");
        const current = popup.querySelector<HTMLElement>('[aria-current="page"]');
        if (current) {
            const offset = current.getBoundingClientRect().top - popup.getBoundingClientRect().top + popup.scrollTop;
            popup.scrollTop = offset - (popup.clientHeight - current.offsetHeight) / 2;
        }
    };
    document.addEventListener("pointerover", event => {
        if (event.pointerType !== "mouse") return;
        const element = nav();
        const target = event.target as Element;
        if (!element?.contains(target)) return;
        const kind = (["selector", "progress"] as const).find(item => target.closest(trigger(item)));
        if (!kind || target.closest(trigger(kind))?.contains(event.relatedTarget as Node | null)) return;
        window.clearTimeout(timer);
        if (!suppressHover && active(element) !== kind) timer = window.setTimeout(() => open(kind), 120);
    });
    document.addEventListener("pointerout", event => {
        if (event.pointerType !== "mouse") return;
        const element = nav();
        if (!element?.contains(event.target as Node)) return;
        const target = event.target as Element;
        const related = event.relatedTarget as Element | null;
        const kind = (["selector", "progress"] as const).find(item => target.closest(trigger(item)));
        if (kind && !related?.closest(`${trigger(kind)}, ${content(kind)}`)) window.clearTimeout(timer);
        if (!element.contains(related) && !element.querySelector(":focus-visible")) timer = window.setTimeout(close, 180);
    });
    document.addEventListener("pointermove", event => {
        if (suppressHover && !nav()?.contains(event.target as Node)) suppressHover = false;
    });
    document.addEventListener("click", event => {
        const target = event.target as Element;
        const element = nav();
        if (!element) return;
        const kind = (["selector", "progress"] as const).find(item => target.closest(trigger(item)));
        if (kind) {
            if (active(element) === kind) { close(); suppressHover = true; }
            else { suppressHover = false; open(kind); }
        } else if (target.closest(".article-page-grid a")) {
            if (target.closest('[aria-current="page"]')) event.preventDefault();
            suppressHover = true;
            close();
        } else if (!element.contains(target)) close();
    });
    document.addEventListener("focusout", event => {
        const element = nav();
        if (element?.contains(event.target as Node) && !element.contains(event.relatedTarget as Node | null)) close();
    });
    document.addEventListener("keydown", event => {
        const element = nav();
        const kind = element && active(element);
        if (event.key === "Escape" && kind) {
            close();
            suppressHover = true;
            element.querySelector<HTMLButtonElement>(trigger(kind))?.focus();
        }
    });
    window.addEventListener("resize", () => { const element = nav(); if (element && active(element)) position(element); });
    window.addEventListener("scroll", () => { const element = nav(); if (element && active(element)) position(element); }, { passive: true });
    document.addEventListener("swup:visit:start", close);
}

function setupArticlePagination() {
    setupPageSelector();
    const swup = window.swup;
    swup.hooks.on("content:scroll", (visit: ArticleVisit & { trigger: { el?: Element }; history: { popstate: boolean } }) => {
        if (!visit.history.popstate && visit.trigger.el?.closest('#article-pagination a[rel="prev"]')) followArticleEnd();
    });
    const preloader = swup.findPlugin("SwupPreloadPlugin");
    if (preloader) {
        const shouldPreload = preloader.shouldPreload.bind(preloader);
        // TOC attention must not fetch a distant page before the reader clicks it.
        preloader.shouldPreload = (url: string, options: { el?: Element } = {}) =>
            !options.el?.closest("#toc, #article-pagination") && shouldPreload(url, options);
        const preload = preloader.preload.bind(preloader);
        // Preload 3 uses absolute link keys; Swup looks up local URLs during navigation.
        preloader.preload = (target: string | string[] | HTMLAnchorElement | SVGAElement, options?: { priority?: boolean }) => {
            if (target instanceof Element) {
                const href = target.getAttribute("href") || target.getAttribute("xlink:href");
                if (!href || !preloader.shouldPreload(href, { el: target })) return Promise.resolve();
                target = href;
            }
            if (typeof target === "string") {
                const url = new URL(target, location.href);
                if (url.origin === location.origin) target = url.pathname + url.search;
            }
            return preload(target, options);
        };
        swup.preload = preloader.preload;
    }
    let idle = 0;
    let frame = 0;
    const cancelPreload = () => {
        cancelAnimationFrame(frame);
        window.clearTimeout(idle);
    };
    const trimCache = () => {
        const articles = [...(swup.cache.all as Map<string, PageResponse>)]
            .filter(([, page]) => /id=["']?article-page["'\s>]/.test(page.html));
        const keep = new Set(articles.slice(-3).map(([url]) => url));
        // Keep a hovered article on archive/home pages until the reader clicks it.
        swup.cache.prune((url: string, page: PageResponse) => /id=["']?article-page["'\s>]/.test(page.html) && !keep.has(url));
    };
    const preloadAdjacent = () => {
        cancelPreload();
        const article = document.getElementById("article-page");
        const manifest = currentManifest();
        if (!article || !manifest) {
            trimCache();
            return;
        }
        const index = Number(article.dataset.articleIndex);
        for (const url of [manifest.pages[index - 1], manifest.pages[index + 1], location.pathname + location.search]) {
            const page = url && swup.cache.get(url);
            if (!page) continue;
            swup.cache.delete(url);
            swup.cache.set(url, page);
        }
        trimCache();
        // Two frames give the current fragment a paint before background requests start.
        frame = requestAnimationFrame(() => {
            frame = requestAnimationFrame(() => {
                idle = window.setTimeout(() => {
                    if (!article.isConnected || swup.navigating) return;
                    const neighbors = [manifest.pages[index - 1], manifest.pages[index + 1]].filter((url): url is string => !!url);
                    void swup.preload?.(neighbors).then(trimCache).catch(() => {});
                }, 150);
            });
        });
    };
    // Route same-page TOC links through the same fragment transition as cross-page links.
    swup.hooks.replace("link:anchor", (
        visit: ArticleVisit & { trigger: { el?: Element; event?: Event } },
        args: { hash: string },
        next: (visit: ArticleVisit, args: { hash: string }) => void,
    ) => {
        const { el, event } = visit.trigger;
        if (!el?.closest("#toc") || !document.getElementById("article-page")) return next(visit, args);
        swup.navigate(visit.to.url + args.hash, {}, { el, event });
    });
    // Resolve old /posts/slug/#anchor links before Swup parses or mounts the response.
    swup.hooks.replace("page:load", async (visit: ArticleVisit, args: LoadArgs, next: (visit: ArticleVisit, args: LoadArgs) => Promise<PageResponse>) => {
        const page = await next(visit, args);
        if (!visit.to.hash || visit.done) return page;
        const json = page.html.match(/<script\b[^>]*\bid=["']?article-manifest["']?[^>]*>([\s\S]*?)<\/script>/)?.[1];
        const manifest = json ? JSON.parse(json) as ArticleManifest : undefined;
        const target = resolveArticleHash(manifest, visit.to.hash);
        if (!target || new URL(visit.to.url, location.href).pathname === target) return page;
        const resolved = swup.cache.get(target) || await swup.fetchPage(target, args.options);
        return visit.done ? page : { ...resolved, url: target + visit.to.hash };
    });
    swup.hooks.on("visit:start", cancelPreload);
    swup.hooks.on("page:view", preloadAdjacent);
    swup.hooks.on("page:preload", trimCache);
    const redirectHash = () => {
        const target = resolveArticleHash(currentManifest(), location.hash);
        if (target && target !== location.pathname) {
            swup.navigate(target + location.search + location.hash, { history: "replace", animate: false });
            return true;
        }
        return false;
    };
    window.addEventListener("hashchange", () => {
        if (!swup.navigating && !redirectHash()) followArticleAnchor(location.hash);
    });
    if (!redirectHash()) {
        if (location.hash) followArticleAnchor(location.hash);
        preloadAdjacent();
    }
}
if (window.swup) setupArticlePagination();
else document.addEventListener("swup:enable", setupArticlePagination, { once: true });
