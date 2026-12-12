let article: HTMLElement | null;
let part: HTMLElement | null;
let panel: HTMLElement | null;
let pendingFrame = 0;

function updateProgress(): void {
	pendingFrame = 0;
	if (!panel || !article) return;
	const { top, height } = article.getBoundingClientRect();
	const distance = height - window.innerHeight;
	const page = distance > 0
		? Math.min(1, Math.max(0, -top / distance))
		: Number(top + height <= window.innerHeight);
	const start = Number(part?.dataset.articleStart ?? 0);
	const end = Number(part?.dataset.articleEnd ?? 1);
	for (const [kind, value] of [["total", start + (end - start) * page], ["page", page]] as const) {
		const percent = `${(value * 100).toFixed(1)}%`;
		panel.querySelectorAll<HTMLElement>(`[data-progress-bar="${kind}"]`).forEach(bar => { bar.style.width = percent; });
		panel.querySelectorAll<HTMLElement>(`[data-progress-value="${kind}"]`).forEach(label => { label.textContent = percent; });
		if (kind === "total") panel.querySelector(".reading-progress-trigger")?.setAttribute("aria-label", `全文阅读进度 ${percent}，查看详情`);
	}
}

function scheduleProgress(): void {
	if (article && !pendingFrame) pendingFrame = requestAnimationFrame(updateProgress);
}

const observer: ResizeObserver = new ResizeObserver(scheduleProgress);
function useCurrentArticle(): void {
	observer.disconnect();
	article = document.querySelector("#post-container .markdown-content");
	part = document.getElementById("article-page");
	panel = document.getElementById("article-pagination");
	if (article) observer.observe(article);
	scheduleProgress();
}

useCurrentArticle();
window.addEventListener("scroll", scheduleProgress, { passive: true });
window.addEventListener("resize", scheduleProgress);
document.addEventListener("load", scheduleProgress, true);
document.addEventListener("swup:page:view", useCurrentArticle);
