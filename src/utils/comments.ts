const utterancesOrigin = "https://utteranc.es";

function getTheme() {
	return document.documentElement.classList.contains("dark")
		? "photon-dark"
		: "github-light";
}

function mountComments() {
	const container = document.querySelector<HTMLElement>(
		"#comments[data-issue-term]",
	);
	const issueTerm = container?.dataset.issueTerm;
	if (!container || !issueTerm || container.firstElementChild) return;

	const pageUrl = new URL(window.location.href);
	const sessionKey = "utterances-session";
	const session = pageUrl.searchParams.get("utterances");
	if (session) {
		localStorage.setItem(sessionKey, session);
		pageUrl.searchParams.delete("utterances");
		history.replaceState(history.state, "", pageUrl);
	}
	pageUrl.hash = "";

	const frameUrl = new URL("/utterances.html", utterancesOrigin);
	const theme = getTheme();
	frameUrl.search = new URLSearchParams({
		repo: "DavidingPlus/blog-comments",
		label: "utterances",
		"issue-term": issueTerm,
		origin: pageUrl.origin,
		url: pageUrl.href,
		title: document.title,
		theme,
		session: localStorage.getItem(sessionKey) ?? "",
	}).toString();

	// The upstream client adds a window resize listener per embed. Share one across Swup visits.
	const frame = document.createElement("iframe");
	frame.className =
		"block w-px min-w-full max-w-full border-0 [color-scheme:light]";
	frame.title = "评论";
	frame.height = "0";
	frame.loading = "lazy";
	frame.setAttribute("scrolling", "no");
	frame.dataset.theme = theme;
	frame.src = frameUrl.href;
	container.append(frame);
}

function syncTheme(frame: HTMLIFrameElement) {
	const theme = getTheme();
	if (frame.dataset.theme === theme) return;
	frame.contentWindow?.postMessage(
		{ type: "set-theme", theme },
		utterancesOrigin,
	);
	frame.dataset.theme = theme;
}

window.addEventListener("message", (event) => {
	if (event.origin !== utterancesOrigin || event.data?.type !== "resize")
		return;
	const frame = document.querySelector<HTMLIFrameElement>("#comments iframe");
	if (!frame || event.source !== frame.contentWindow) return;
	const { height } = event.data;
	if (!Number.isFinite(height) || height <= 0) return;

	// The first measurement also confirms the frame can receive theme changes.
	if (frame.height === "0") syncTheme(frame);
	frame.height = String(height);
});

new MutationObserver(() => {
	const frame = document.querySelector<HTMLIFrameElement>("#comments iframe");
	if (frame && frame.height !== "0") syncTheme(frame);
}).observe(document.documentElement, {
	attributes: true,
	attributeFilter: ["class"],
});

mountComments();
document.addEventListener("swup:page:view", mountComments);
