import { visit } from "unist-util-visit";

export function rehypeExternalLinks({ site }) {
	const origin = new URL(site).origin;
	return (tree) => {
		visit(tree, "element", (node) => {
			if (node.tagName !== "a" || typeof node.properties.href !== "string") return;
			let url;
			try { url = new URL(node.properties.href, site); } catch { return; }
			if (!["http:", "https:"].includes(url.protocol) || url.origin === origin) return;
			node.properties.target = "_blank";
			const rel = node.properties.rel || [];
			node.properties.rel = [...new Set([...(Array.isArray(rel) ? rel : rel.split(/\s+/)), "noopener", "noreferrer"])];
		});
	};
}
