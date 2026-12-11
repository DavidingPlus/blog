import type { IncludeFragmentElement } from "@github/include-fragment-element";

let elementReady: Promise<unknown> | undefined;
let anchorController: AbortController | undefined;
let navigationController = new AbortController();

function anchorId(hash: string) {
	try {
		return decodeURIComponent(hash.slice(1));
	} catch {
		return undefined;
	}
}

function registerElement() {
	return (elementReady ??= import("@github/include-fragment-element"));
}

function initArticleFragments() {
	if (!document.querySelector("include-fragment[data-article-next]")) return;
	void registerElement().catch(() => {
		document
			.querySelectorAll("include-fragment[data-article-next]")
			.forEach((element) => element.classList.add("is-error"));
	});
}

// Navigation asks the library for the missing prefix; normal reading uses its own lazy observer.
export async function revealArticleTarget(
	hash?: string,
	top?: number,
	signal?: AbortSignal,
) {
	const article = document.querySelector<HTMLElement>(
		".markdown-content[data-article-fragments]",
	);
	if (!article) return true;
	const id = hash ? anchorId(hash) : undefined;
	if (hash && !id) return false;
	signal ??= navigationController.signal;
	try {
		await registerElement();
	} catch {
		return false;
	}
	while (article.isConnected && !signal?.aborted) {
		if (id && document.getElementById(id)) return true;
		const loader = article.querySelector<IncludeFragmentElement>(
			"include-fragment[data-article-next]",
		);
		const end = (loader || article).getBoundingClientRect();
		if (
			!hash &&
			(top === undefined ||
				(loader ? end.top : end.bottom) + scrollY >= top + innerHeight)
		)
			return true;
		if (!loader) return !hash;
		if (loader.classList.contains("is-error")) return false;
		const replaced = new Promise<boolean>((resolve) => {
			const done = () => {
				cleanup();
				resolve(true);
			};
			const failed = () => {
				cleanup();
				resolve(false);
			};
			const cleanup = () => {
				loader.removeEventListener("include-fragment-replaced", done);
				loader.removeEventListener("error", failed);
				signal.removeEventListener("abort", failed);
			};
			loader.addEventListener("include-fragment-replaced", done);
			loader.addEventListener("error", failed);
			signal.addEventListener("abort", failed, { once: true });
			loader.loading = "eager";
		});
		if (!(await replaced)) return false;
	}
	return false;
}

function stopAnchorNavigation() {
	anchorController?.abort();
}

function cancelArticleNavigation() {
	stopAnchorNavigation();
	navigationController.abort();
}

// Keep the heading aligned while late images, fonts and diagrams change the prefix geometry.
export function followArticleAnchor(hash: string, animated = false) {
	const id = anchorId(hash);
	const target = id ? document.getElementById(id) : null;
	const article = target?.closest(".markdown-content[data-article-fragments]");
	if (!target || !article) return;
	stopAnchorNavigation();
	const controller = new AbortController();
	anchorController = controller;
	let frame = 0;
	const align = () => {
		frame = 0;
		if (!target.isConnected) {
			controller.abort();
			return;
		}
		const offset =
			parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) ||
			0;
		const delta = target.getBoundingClientRect().top - offset;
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
	const offset =
		parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) ||
		0;
	if (animated && Math.abs(target.getBoundingClientRect().top - offset) > 1)
		document.addEventListener("swup:scroll:end", start, {
			once: true,
			signal: controller.signal,
		});
	else start();
}

for (const event of ["wheel", "touchmove", "pointerdown"]) {
	window.addEventListener(event, cancelArticleNavigation, { passive: true });
}
window.addEventListener("keydown", (event) => {
	if (
		[
			"ArrowUp",
			"ArrowDown",
			"PageUp",
			"PageDown",
			"Home",
			"End",
			" ",
			"Tab",
			"Escape",
			"Enter",
		].includes(event.key)
	)
		cancelArticleNavigation();
});

// Swup's same-page anchor hook is synchronous; replay the original link after its target exists.
document.addEventListener(
	"click",
	(event) => {
		if (
			event.defaultPrevented ||
			event.button !== 0 ||
			event.ctrlKey ||
			event.metaKey ||
			event.shiftKey ||
			event.altKey ||
			!(event.target instanceof Element)
		)
			return;
		const link = event.target.closest<HTMLAnchorElement>("a[href]");
		if (link?.origin === location.origin && link.pathname !== location.pathname)
			cancelArticleNavigation();
		const anchor = event.target.closest<HTMLAnchorElement>(
			"#toc a[href^='#'], .markdown-content a[href^='#']",
		);
		if (
			!anchor?.hash ||
			anchor.closest("[data-no-swup]") ||
			anchor.hasAttribute("download") ||
			(anchor.target && anchor.target !== "_self")
		)
			return;
		stopAnchorNavigation();
		const id = anchorId(anchor.hash);
		if (
			!id ||
			document.getElementById(id) ||
			!document.querySelector(
				".markdown-content include-fragment[data-article-next]",
			)
		)
			return;
		event.preventDefault();
		event.stopPropagation();
		const controller = new AbortController();
		anchorController = controller;
		void revealArticleTarget(anchor.hash, undefined, controller.signal).then(
			async (revealed) => {
				await new Promise<void>((resolve) =>
					requestAnimationFrame(() => resolve()),
				);
				if (revealed && !controller.signal.aborted && anchor.isConnected)
					anchor.click();
			},
		);
	},
	true,
);
document.addEventListener("swup:visit:start", () => {
	stopAnchorNavigation();
	navigationController.abort();
	navigationController = new AbortController();
});

document.addEventListener(
	"include-fragment-replace",
	(event) => {
		const loader = event.target;
		if (
			!(loader instanceof HTMLElement) ||
			!loader.hasAttribute("data-article-next")
		)
			return;
		const article = loader.closest(".markdown-content");
		const scripts = Array.from(
			(
				event as CustomEvent<{ fragment: DocumentFragment }>
			).detail.fragment.querySelectorAll<HTMLScriptElement>(
				"script:not([data-swup-ignore-script])",
			),
		);
		queueMicrotask(() => {
			if (event.defaultPrevented || !article?.isConnected) return;
			const plugin = window.swup?.findPlugin("SwupScriptsPlugin");
			for (const script of scripts) plugin?.runScript(script);
			document.dispatchEvent(new Event("article:fragment-loaded"));
		});
	},
	true,
);

initArticleFragments();
document.addEventListener("swup:content:replace", initArticleFragments);
const initialHash = location.hash;
const initialId = anchorId(initialHash);
const initialArticle = initialHash
	? document.querySelector(".markdown-content[data-article-fragments]")
	: null;
if (initialId && initialArticle) {
	const controller = new AbortController();
	anchorController = controller;
	void revealArticleTarget(initialHash, undefined, controller.signal).then(
		(revealed) => {
			if (
				revealed &&
				!controller.signal.aborted &&
				initialArticle.isConnected &&
				location.hash === initialHash
			)
				followArticleAnchor(initialHash);
		},
	);
}
