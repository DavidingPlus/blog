import { visit } from "unist-util-visit";

// Keep diagrams out of the code highlighter and preserve their source without JavaScript.
export function remarkMermaid() {
	return (tree) => {
		visit(tree, "code", (node) => {
			if (node.lang !== "mermaid") return;
			const source = node.value
				.replaceAll("&", "&amp;")
				.replaceAll("<", "&lt;")
				.replaceAll(">", "&gt;");
			node.type = "html";
			node.value = `<pre class="mermaid">${source}</pre>`;
		});
	};
}
