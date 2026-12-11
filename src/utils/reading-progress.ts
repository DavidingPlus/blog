const progress =
	document.querySelector<HTMLProgressElement>("#reading-progress");
let article: HTMLElement | null;
let parts: HTMLElement[] = [];
let hasMoreParts = false;
let pendingFrame = 0;

function updateProgress() {
	pendingFrame = 0;
	if (!progress || !article) return;
	if (hasMoreParts && parts.length) {
		let index = parts.length - 1;
		while (index > 0 && parts[index].getBoundingClientRect().top > 0) index--;
		const part = parts[index];
		const top = part.getBoundingClientRect().top;
		const next =
			parts[index + 1] ||
			article.querySelector("include-fragment[data-article-next]");
		const bottom = next
			? next.getBoundingClientRect().top
			: article.getBoundingClientRect().bottom - innerHeight;
		const ratio = Math.min(1, Math.max(0, -top / Math.max(1, bottom - top)));
		const start = Number(part.dataset.articleStart);
		progress.value = start + (Number(part.dataset.articleEnd) - start) * ratio;
		return;
	}
	const { top, height } = article.getBoundingClientRect();
	const distance = height - window.innerHeight;
	progress.value =
		distance > 0
			? Math.min(1, Math.max(0, -top / distance))
			: Number(top + height <= window.innerHeight);
}

function scheduleProgress() {
	if (article && !pendingFrame)
		pendingFrame = requestAnimationFrame(updateProgress);
}

function useCurrentArticle() {
	article = document.querySelector("#post-container .markdown-content");
	parts = Array.from(
		article?.querySelectorAll<HTMLElement>("[data-article-part]") || [],
	);
	hasMoreParts = !!article?.querySelector(
		"include-fragment[data-article-next]",
	);
	if (progress) {
		progress.hidden = !article;
		progress.value = 0;
	}
	scheduleProgress();
}

useCurrentArticle();
window.addEventListener("scroll", scheduleProgress, { passive: true });
window.addEventListener("resize", scheduleProgress);
document.addEventListener("load", scheduleProgress, true);
document.addEventListener("swup:page:view", useCurrentArticle);
document.addEventListener("article:fragment-loaded", () => {
	parts = Array.from(
		article?.querySelectorAll<HTMLElement>("[data-article-part]") || [],
	);
	hasMoreParts = !!article?.querySelector(
		"include-fragment[data-article-next]",
	);
	scheduleProgress();
});
