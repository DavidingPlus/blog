import { toHtml } from "hast-util-to-html";

/* Capture the rendered content before the more marker without changing the post. */
export function rehypeExcerpt() {
	return (tree, { data }) => {
		let ended = false;
		function copy(node) {
			if (
				(node.type === "comment" && /^\s*more\s*$/.test(node.value)) ||
				(node.type === "raw" && /^\s*<!--\s*more\s*-->\s*$/.test(node.value))
			) {
				ended = true;
				return null;
			}
			if (
				(node.type === "raw" && /^\s*<meta\b/i.test(node.value)) ||
				(node.type === "element" &&
					(node.tagName === "meta" ||
						node.properties?.className?.includes("anchor")))
			)
				return null;
			const result = { ...node };
			if (node.properties) {
				result.properties = { ...node.properties };
				delete result.properties.id;
			}
			if (node.children) {
				result.children = [];
				for (const child of node.children) {
					if (ended) break;
					const excerptChild = copy(child);
					if (excerptChild) result.children.push(excerptChild);
				}
			}
			return result;
		}
		data.astro.frontmatter.excerpt = toHtml(copy(tree), {
			allowDangerousHtml: true,
		});
	};
}
