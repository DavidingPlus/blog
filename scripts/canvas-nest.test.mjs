import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const legacy = await readFile(new URL("./fixtures/legacy-canvas-nest.js", import.meta.url), "utf8");
const effects = await readFile(new URL("../src/utils/site-effects.ts", import.meta.url), "utf8");
const current = ts.transpileModule(effects.slice(effects.indexOf("const canvas =")), {
	compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

function renderer(source, width, height) {
	let seed = 42;
	let nextFrame = 0;
	const frames = new Map();
	const commands = [];
	const math = Object.create(Math);
	math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
	const ctx = {
		fillStyle: "#000",
		clearRect: (...args) => commands.push(["clear", ...args]),
		fillRect: (...args) => commands.push(["point", ...args, ctx.fillStyle]),
		beginPath: () => commands.push(["begin"]),
		moveTo: (...args) => commands.push(["from", ...args]),
		lineTo: (...args) => commands.push(["to", ...args]),
		stroke: () => commands.push(["stroke", ctx.lineWidth, ctx.strokeStyle]),
	};
	const canvas = { getContext: () => ctx, style: {} };
	const target = (properties = {}) => {
		const listeners = new Map();
		return Object.assign(properties, {
			addEventListener(type, callback) {
				const callbacks = listeners.get(type) ?? [];
				callbacks.push(callback);
				listeners.set(type, callbacks);
			},
			dispatch(type, event = {}) {
				this[`on${type}`]?.(event);
				for (const callback of listeners.get(type) ?? []) callback(event);
			},
		});
	};
	const requestAnimationFrame = callback => {
		frames.set(++nextFrame, callback);
		return nextFrame;
	};
	const cancelAnimationFrame = id => frames.delete(id);
	const window = target({ innerWidth: width, innerHeight: height, requestAnimationFrame });
	const reducedMotion = target({ matches: false });
	const document = target({
		hidden: false,
		querySelector: () => canvas,
		createElement: () => canvas,
		getElementsByTagName: tag => tag === "body" ? [{ appendChild() {} }] : [{
			getAttribute: name => ({ color: "255,255,255", count: "99", opacity: "1", zIndex: "-1" })[name],
		}],
	});
	runInNewContext(source, { window, document, Math: math, reducedMotion,
		requestAnimationFrame, cancelAnimationFrame, setTimeout: requestAnimationFrame });
	return { window, document, reducedMotion, frames,
		step() {
			commands.length = 0;
			for (const [id, callback] of [...frames]) {
				frames.delete(id);
				callback();
			}
			return structuredClone(commands);
		},
	};
}

test("canvas-nest matches the legacy drawing commands with the same random seed", () => {
	for (const [width, height] of [[390, 844], [1440, 1000], [2000, 1000]]) {
		const old = renderer(legacy, width, height);
		const restored = renderer(current, width, height);
		for (let frame = 0; frame < 20; frame++) {
			for (const instance of [old, restored]) {
				if (frame === 3) instance.window.dispatch("mousemove", { clientX: width / 2, clientY: height / 2 });
				if (frame === 8) instance.window.dispatch("mousemove", { clientX: 40, clientY: height - 40 });
				if (frame === 12) instance.window.dispatch("mouseout");
				if (frame === 15) {
					instance.window.innerWidth = 320;
					instance.window.innerHeight = 500;
					instance.window.dispatch("resize");
				}
			}
			assert.deepEqual(restored.step(), old.step(), `${width}x${height}, frame ${frame}`);
		}
	}
});

test("canvas-nest pauses for reduced motion or a hidden page and resumes a single loop", () => {
	const instance = renderer(current, 1440, 1000);
	for (const [target, property, event] of [
		[instance.reducedMotion, "matches", "change"],
		[instance.document, "hidden", "visibilitychange"],
	]) {
		target[property] = true;
		target.dispatch(event);
		assert.equal(instance.frames.size, 0);
		assert.deepEqual(instance.step(), []);
		target[property] = false;
		target.dispatch(event);
		target.dispatch(event);
		assert.equal(instance.frames.size, 1);
		assert(instance.step().length > 0);
		assert.equal(instance.frames.size, 1);
	}
});
