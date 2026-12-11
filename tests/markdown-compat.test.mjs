import assert from "node:assert/strict";
import test from "node:test";
import { rehypeExcerpt } from "../src/plugins/rehype-excerpt.js";
import { remarkMermaid } from "../src/plugins/remark-mermaid.mjs";

test("excerpt preserves rendered lists and images and stops at a nested more marker", () => {
	const file = { data: { astro: { frontmatter: {} } } };
	const tree = { type: "root", children: [{ type: "element", tagName: "section", properties: { id: "heading" }, children: [
		{ type: "element", tagName: "ul", properties: {}, children: [{ type: "element", tagName: "li", properties: {}, children: [{ type: "text", value: "列表" }] }] },
		{ type: "element", tagName: "img", properties: { src: "image.png", alt: "图片" }, children: [] },
		{ type: "raw", value: "<!-- more -->" }, { type: "text", value: "正文" },
	] }] };
	rehypeExcerpt()(tree, file);
	assert.equal(file.data.astro.frontmatter.excerpt, '<section><ul><li>列表</li></ul><img src="image.png" alt="图片"></section>');
	assert.equal(tree.children[0].properties.id, "heading");
});

test("excerpt uses the whole post without a marker", () => {
	const file = { data: { astro: { frontmatter: {} } } };
	rehypeExcerpt()({ type: "root", children: [{ type: "text", value: "全文" }] }, file);
	assert.equal(file.data.astro.frontmatter.excerpt, "全文");
});

test("Mermaid preserves text and escapes markup instead of treating it as HTML", () => {
	const diagram = { type: "code", lang: "mermaid", value: 'graph TD\nA[<b> & 中文] --> B' };
	const code = { type: "code", lang: "cpp", value: "int main() {}" };
	const tree = { type: "root", children: [diagram, code] };
	remarkMermaid()(tree);
	assert.equal(diagram.type, "html");
	assert.equal(diagram.value, '<pre class="mermaid">graph TD\nA[&lt;b&gt; &amp; 中文] --&gt; B</pre>');
	assert.equal(code.type, "code");
});
