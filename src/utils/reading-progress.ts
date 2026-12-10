const progress =
	document.querySelector<HTMLProgressElement>("#reading-progress");
let article: HTMLElement | null;
let pendingFrame = 0;

function updateProgress() {
	pendingFrame = 0;
	if (!progress || !article) return;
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
