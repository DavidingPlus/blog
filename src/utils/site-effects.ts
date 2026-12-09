const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const clickWords = "富强 民主 文明 和谐 自由 平等 公正 法治 爱国 敬业 诚信 友善".split(" ");
let wordIndex = 0;

function animateParticle(element: HTMLElement, keyframes: Keyframe[], duration: number) {
	element.dataset.siteParticle = "";
	Object.assign(element.style, {
		position: "fixed",
		pointerEvents: "none",
		zIndex: "100000",
	});
	element.setAttribute("aria-hidden", "true");
	document.body.append(element);
	element.animate(keyframes, { duration, easing: "ease-out" })
		.addEventListener("finish", () => element.remove(), { once: true });
}

document.addEventListener("click", (event) => {
	if (reducedMotion.matches || event.detail === 0) return;
	const label = document.createElement("span");
	label.textContent = clickWords[wordIndex];
	wordIndex = (wordIndex + 1) % clickWords.length;
	Object.assign(label.style, {
		left: `${event.clientX}px`,
		top: `${event.clientY}px`,
		color: "#ff7a45",
		fontWeight: "bold",
		whiteSpace: "nowrap",
	});
	animateParticle(label, [
		{ transform: "translate(-50%, -1rem)", opacity: 1 },
		{ transform: "translate(-50%, -8rem)", opacity: 0 },
	], 1500);
});

let shake: Animation | undefined;
document.addEventListener("input", (event) => {
	const field = event.target;
	if (reducedMotion.matches || !(field instanceof HTMLElement) ||
		!field.matches("textarea, input:not([type]), input[type='text'], input[type='search'], [contenteditable='true']")) return;
	const { left, top, width, height } = field.getBoundingClientRect();
	for (let index = 0; index < 8; index++) {
		const particle = document.createElement("span");
		Object.assign(particle.style, {
			left: `${left + Math.min(width / 2, 80)}px`,
			top: `${top + height / 2}px`,
			width: "3px",
			height: "3px",
			background: `hsl(${Math.random() * 360} 95% 62%)`,
		});
		const x = (Math.random() - 0.5) * 42;
		const y = -10 - Math.random() * 26;
		animateParticle(particle, [
			{ transform: "translate(0, 0)", opacity: 1 },
			{ transform: `translate(${x}px, ${y}px)`, opacity: 0 },
		], 380);
	}
	shake?.cancel();
	shake = field.animate([
		{ transform: "translateX(0)" },
		{ transform: "translateX(-2px)" },
		{ transform: "translateX(2px)" },
		{ transform: "translateX(0)" },
	], { duration: 90 });
});

let pageTitle = document.title;
let titleTimer = 0;
document.addEventListener("visibilitychange", () => {
	window.clearTimeout(titleTimer);
	if (document.hidden) {
		document.title = `🤡快回来,粗大事了~~${pageTitle}`;
	} else {
		document.title = `😚欢迎回来!~${pageTitle}`;
		titleTimer = window.setTimeout(() => { document.title = pageTitle; }, 2000);
	}
});
document.addEventListener("swup:page:view", () => {
	window.clearTimeout(titleTimer);
	pageTitle = document.title;
	document.querySelectorAll("[data-site-particle]").forEach((particle) => particle.remove());
});

const canvas = document.querySelector<HTMLCanvasElement>("#canvas-nest");
const context = canvas?.getContext("2d");
if (canvas && context) {
	const points = Array.from({ length: 99 }, () => ({
		x: Math.random(),
		y: Math.random(),
		vx: (Math.random() - 0.5) * 0.32,
		vy: (Math.random() - 0.5) * 0.32,
	}));
	let pointer: { x: number; y: number } | undefined;
	let frame = 0;
	let lastFrame = 0;

	function resize() {
		canvas!.width = window.innerWidth;
		canvas!.height = window.innerHeight;
	}
	function render(now: number) {
		frame = requestAnimationFrame(render);
		if (now - lastFrame < 1000 / 30) return;
		lastFrame = now;
		const { width, height } = canvas!;
		const ctx = context!;
		ctx.clearRect(0, 0, width, height);
		ctx.fillStyle = "rgb(255 255 255 / 45%)";
		for (const point of points) {
			point.x += point.vx / width;
			point.y += point.vy / height;
			if (point.x < 0 || point.x > 1) point.vx *= -1;
			if (point.y < 0 || point.y > 1) point.vy *= -1;
			ctx.fillRect(point.x * width, point.y * height, 1, 1);
		}
		for (const [index, point] of points.entries()) {
			const x = point.x * width;
			const y = point.y * height;
			for (let next = index + 1; next < points.length; next++) {
				const other = points[next];
				drawLine(x, y, other.x * width, other.y * height, 100);
			}
			if (pointer) drawLine(x, y, pointer.x, pointer.y, 150);
		}
	}
	function drawLine(x: number, y: number, toX: number, toY: number, limit: number) {
		const distance = (x - toX) ** 2 + (y - toY) ** 2;
		if (distance >= limit ** 2) return;
		const ctx = context!;
		ctx.strokeStyle = `rgb(255 255 255 / ${0.55 * (1 - distance / limit ** 2)})`;
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.lineTo(toX, toY);
		ctx.stroke();
	}
	function syncAnimation() {
		cancelAnimationFrame(frame);
		if (!document.hidden && !reducedMotion.matches) frame = requestAnimationFrame(render);
	}

	resize();
	syncAnimation();
	window.addEventListener("resize", resize);
	window.addEventListener("pointermove", (event) => {
		if (event.pointerType === "mouse") pointer = { x: event.clientX, y: event.clientY };
	}, { passive: true });
	document.documentElement.addEventListener("pointerleave", () => { pointer = undefined; });
	document.addEventListener("visibilitychange", syncAnimation);
	reducedMotion.addEventListener("change", syncAnimation);
}
