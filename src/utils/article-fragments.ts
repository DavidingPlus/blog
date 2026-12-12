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
    let timer = 0;
    let suppressHover = false;
    const nav = () => document.querySelector<HTMLElement>("#article-pagination");
    const close = () => {
        window.clearTimeout(timer);
        const element = nav();
        element?.removeAttribute("data-selector-open");
        element?.querySelector(".article-page-selector")?.setAttribute("aria-expanded", "false");
        element?.querySelector<HTMLElement>(".article-page-grid")?.setAttribute("inert", "");
    };
    const position = (element: HTMLElement) => {
        const bounds = element.getBoundingClientRect();
        const below = Math.max(0, innerHeight - bounds.bottom - 8);
        const above = Math.max(0, bounds.top - 8);
        const upward = below < 120 && above > below;
        element.toggleAttribute("data-selector-up", upward);
        element.style.setProperty("--selector-height", `${Math.min(280, upward ? above : below)}px`);
    };
    const open = () => {
        const element = nav();
        const grid = element?.querySelector<HTMLElement>(".article-page-grid");
        if (!element || !grid) return;
        window.clearTimeout(timer);
        position(element);
        element.setAttribute("data-selector-open", "");
        element.querySelector(".article-page-selector")?.setAttribute("aria-expanded", "true");
        grid.removeAttribute("inert");
        const current = grid.querySelector<HTMLElement>('[aria-current="page"]');
        if (current) {
            const offset = current.getBoundingClientRect().top - grid.getBoundingClientRect().top + grid.scrollTop;
            grid.scrollTop = offset - (grid.clientHeight - current.offsetHeight) / 2;
        }
    };
    document.addEventListener("pointerover", event => {
        if (event.pointerType !== "mouse") return;
        const target = event.target as Element;
        const element = nav();
        if (!element?.contains(target)) return;
        if (target.closest(".article-page-selector")?.contains(event.relatedTarget as Node | null)) return;
        window.clearTimeout(timer);
        if (target.closest(".article-page-selector") && !suppressHover && !element.hasAttribute("data-selector-open"))
            timer = window.setTimeout(open, 120);
    });
    document.addEventListener("pointerout", event => {
        if (event.pointerType !== "mouse") return;
        const element = nav();
        if (!element?.contains(event.target as Node)) return;
        if (element.contains(event.relatedTarget as Node | null)) {
            if ((event.target as Element).closest(".article-page-selector") && !(event.relatedTarget as Element | null)?.closest(".article-page-selector, .article-page-grid")) window.clearTimeout(timer);
            return;
        }
        window.clearTimeout(timer);
        if (!element.querySelector(":focus-visible")) timer = window.setTimeout(close, 180);
    });
    document.addEventListener("pointermove", event => {
        if (suppressHover && !nav()?.contains(event.target as Node)) suppressHover = false;
    });
    document.addEventListener("click", event => {
        const target = event.target as Element;
        const element = nav();
        if (!element) return;
        if (target.closest(".article-page-selector")) {
            if (element.hasAttribute("data-selector-open")) { close(); suppressHover = true; }
            else { suppressHover = false; open(); }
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
        if (event.key === "Escape" && element?.hasAttribute("data-selector-open")) {
            close();
            suppressHover = true;
            element.querySelector<HTMLButtonElement>(".article-page-selector")?.focus();
        }
    });
    window.addEventListener("resize", () => { const element = nav(); if (element?.hasAttribute("data-selector-open")) position(element); });
    window.addEventListener("scroll", () => { const element = nav(); if (element?.hasAttribute("data-selector-open")) position(element); }, { passive: true });
}

function setupArticlePagination() {
    setupPageSelector();
    const swup = window.swup;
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
