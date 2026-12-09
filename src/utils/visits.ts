const counts = ["site_uv", "site_pv", "page_pv"] as const;
type Count = (typeof counts)[number];
type VisitCounts = Record<Count, number>;

let lastPath = "";
let visit: Promise<Partial<VisitCounts>> | undefined;

async function recordVisit(page: URL): Promise<Partial<VisitCounts>> {
	const cookieName = `vercount_uv_${page.host.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
	const isNewUv = !document.cookie.split("; ").includes(`${cookieName}=1`);
	const response = await fetch("https://events.vercount.one/api/v2/log", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ url: page.href, isNewUv }),
		signal: AbortSignal.timeout(5000),
	});
	if (!response.ok) throw new Error(`Vercount HTTP ${response.status}`);

	const result = await response.json();
	const data = result.status === "success" ? result.data : result;
	if (result.status === "error" || !data) return {};
	if (isNewUv) {
		document.cookie = `${cookieName}=1; path=/; max-age=31536000; samesite=lax`;
	}
	return data;
}

function updateCounters() {
	const groups = document.querySelectorAll<HTMLElement>("[data-counter-group]");
	const page = new URL(location.pathname, location.origin);
	const oldPostPath = document.querySelector<HTMLElement>("[data-counter-path]")
		?.dataset.counterPath;
	// Vercount keys article totals by URL. Keep the last Hexo article path.
	if (oldPostPath) page.pathname = oldPostPath;
	if (lastPath !== page.pathname || !visit) {
		lastPath = page.pathname;
		visit = recordVisit(page).catch(() => ({}));
	}
	const currentVisit = visit;
	for (const group of groups) group.hidden = true;
	void currentVisit.then((data) => {
		if (visit !== currentVisit) return;
		for (const group of groups) {
			const values = [...group.querySelectorAll<HTMLElement>("[data-counter]")];
			group.hidden = !values.every((node) => {
				const value = data[node.dataset.counter as Count];
				if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
					return false;
				}
				node.textContent = value.toLocaleString("zh-CN");
				return true;
			});
		}
	});
}

updateCounters();
document.addEventListener("swup:page:view", updateCounters);
