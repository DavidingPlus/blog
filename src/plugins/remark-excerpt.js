// biome-ignore lint/suspicious/noShadowRestrictedNames: <toString from mdast-util-to-string>
import { toString } from "mdast-util-to-string";

/* Preserve Hexo's excerpt boundary; otherwise use the first paragraph. */
export function remarkExcerpt() {
	return (tree, { data }) => {
		const moreIndex = tree.children.findIndex(
			(node) =>
				node.type === "html" && /^<!--\s*more\s*-->$/.test(node.value.trim()),
		);
		if (moreIndex >= 0) {
			data.astro.frontmatter.excerpt = tree.children
				.slice(0, moreIndex)
				.filter((node) => node.type !== "html")
				.map((node) => toString(node))
				.filter(Boolean)
				.join("\n\n");
			return;
		}
		let excerpt = "";
		for (const node of tree.children) {
			if (node.type !== "paragraph") {
				continue;
			}
			excerpt = toString(node);
			break;
		}
		data.astro.frontmatter.excerpt = excerpt;
	};
}
