const progress =
	document.querySelector<HTMLProgressElement>("#reading-progress");
let article: HTMLElement | null;
let part: HTMLElement | null;
let pendingFrame = 0;

function updateProgress() {
	pendingFrame = 0;
	if (!progress || !article) return;
	const { top, height } = article.getBoundingClientRect();
	const distance = height - window.innerHeight;
	const ratio =
		distance > 0
			? Math.min(1, Math.max(0, -top / distance))
			: Number(top + height <= window.innerHeight);
	const start = Number(part?.dataset.articleStart || 0);
	const end = Number(part?.dataset.articleEnd || 1);
	progress.value = start + (end - start) * ratio;
}

function scheduleProgress() {
	if (article && !pendingFrame)
		pendingFrame = requestAnimationFrame(updateProgress);
}

function useCurrentArticle() {
	article = document.querySelector("#post-container .markdown-content");
	part = document.getElementById("article-page");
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
