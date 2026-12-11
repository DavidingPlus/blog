export function scrollToMainGrid() {
	document.getElementById("main-grid")?.scrollIntoView({
		block: "start",
		behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
	});
}
