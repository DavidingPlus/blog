const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const clickWords =
	"富强 民主 文明 和谐 自由 平等 公正 法治 爱国 敬业 诚信 友善".split(" ");
let wordIndex = 0;

function animateParticle(
	element: HTMLElement,
	keyframes: Keyframe[],
	duration: number,
) {
	element.dataset.siteParticle = "";
	Object.assign(element.style, {
		position: "fixed",
		pointerEvents: "none",
		zIndex: "100000",
	});
	element.setAttribute("aria-hidden", "true");
	document.body.append(element);
	element
		.animate(keyframes, { duration, easing: "ease-out" })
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
	animateParticle(
		label,
		[
			{ transform: "translate(-50%, -1rem)", opacity: 1 },
			{ transform: "translate(-50%, -8rem)", opacity: 0 },
		],
		1500,
	);
});

let shake: Animation | undefined;
document.addEventListener("input", (event) => {
	const field = event.target;
	if (
		reducedMotion.matches ||
		!(field instanceof HTMLElement) ||
		!field.matches(
			"textarea, input:not([type]), input[type='text'], input[type='search'], [contenteditable='true']",
		)
	)
		return;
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
		animateParticle(
			particle,
			[
				{ transform: "translate(0, 0)", opacity: 1 },
				{ transform: `translate(${x}px, ${y}px)`, opacity: 0 },
			],
			380,
		);
	}
	shake?.cancel();
	shake = field.animate(
		[
			{ transform: "translateX(0)" },
			{ transform: "translateX(-2px)" },
			{ transform: "translateX(2px)" },
			{ transform: "translateX(0)" },
		],
		{ duration: 90 },
	);
});

let pageTitle = document.title;
let titleTimer = 0;
document.addEventListener("visibilitychange", () => {
	window.clearTimeout(titleTimer);
	if (document.hidden) {
		document.title = `🤡快回来,粗大事了~~${pageTitle}`;
	} else {
		document.title = `😚欢迎回来!~${pageTitle}`;
		titleTimer = window.setTimeout(() => {
			document.title = pageTitle;
		}, 2000);
	}
});
document.addEventListener("swup:page:view", () => {
	window.clearTimeout(titleTimer);
	pageTitle = document.title;
	document
		.querySelectorAll("[data-site-particle]")
		.forEach((particle) => particle.remove());
});

const canvas = document.querySelector<HTMLCanvasElement>("#canvas-nest");
const context = canvas?.getContext("2d");
if (canvas && context) {
	const points = Array.from({ length: 99 }, () => ({
		x: Math.random() * window.innerWidth,
		y: Math.random() * window.innerHeight,
		vx: Math.random() * 2 - 1,
		vy: Math.random() * 2 - 1,
		max: 6000,
	}));
	const pointer: { x: number | null; y: number | null; max: number } = {
		x: null,
		y: null,
		max: 20000,
	};
	const neighbors = [...points, pointer];
	let frame = 0;

	function resize() {
		canvas!.width = window.innerWidth;
		canvas!.height = window.innerHeight;
	}
	function render() {
		const { width, height } = canvas!;
		const ctx = context!;
		ctx.clearRect(0, 0, width, height);
		ctx.fillStyle = "#000";
		// Preserve the legacy canvas-nest motion, attraction, and distance-based strokes.
		for (const [index, point] of points.entries()) {
			point.x += point.vx;
			point.y += point.vy;
			if (point.x < 0 || point.x > width) point.vx *= -1;
			if (point.y < 0 || point.y > height) point.vy *= -1;
			ctx.fillRect(point.x - 0.5, point.y - 0.5, 1, 1);
			for (let next = index + 1; next < neighbors.length; next++) {
				const other = neighbors[next];
				if (other.x === null || other.y === null) continue;
				const dx = point.x - other.x;
				const dy = point.y - other.y;
				const distance = dx * dx + dy * dy;
				if (distance >= other.max) continue;
				if (other === pointer && distance >= other.max / 2) {
					point.x -= dx * 0.03;
					point.y -= dy * 0.03;
				}
				const weight = (other.max - distance) / other.max;
				ctx.lineWidth = weight / 2;
				ctx.strokeStyle = `rgba(255,255,255,${weight + 0.2})`;
				ctx.beginPath();
				ctx.moveTo(point.x, point.y);
				ctx.lineTo(other.x, other.y);
				ctx.stroke();
			}
		}
		frame = requestAnimationFrame(render);
	}
	function syncAnimation() {
		cancelAnimationFrame(frame);
		if (!document.hidden && !reducedMotion.matches)
			frame = requestAnimationFrame(render);
	}

	resize();
	syncAnimation();
	window.addEventListener("resize", resize);
	window.addEventListener(
		"mousemove",
		(event) => {
			pointer.x = event.clientX;
			pointer.y = event.clientY;
		},
		{ passive: true },
	);
	window.addEventListener("mouseout", () => {
		pointer.x = pointer.y = null;
	});
	document.addEventListener("visibilitychange", syncAnimation);
	reducedMotion.addEventListener("change", syncAnimation);
}
