import assert from "node:assert/strict";
import test from "node:test";
import { remarkExcerpt } from "../src/plugins/remark-excerpt.js";
import { remarkMermaid } from "../src/plugins/remark-mermaid.mjs";

const paragraph = (value) => ({ type: "paragraph", children: [{ type: "text", value }] });

test("Hexo excerpt includes the introduction and stops at the more marker", () => {
	const file = { data: { astro: { frontmatter: {} } } };
	remarkExcerpt()({ children: [
		{ type: "html", value: '<meta name="referrer" content="no-referrer"/>' },
		paragraph("第一段"), paragraph("第二段"),
		{ type: "html", value: "<!-- more -->" }, paragraph("正文"),
	] }, file);
	assert.equal(file.data.astro.frontmatter.excerpt, "第一段\n\n第二段");
});

test("posts without a more marker retain the first-paragraph fallback", () => {
	const file = { data: { astro: { frontmatter: {} } } };
	remarkExcerpt()({ children: [paragraph("首段"), paragraph("正文")] }, file);
	assert.equal(file.data.astro.frontmatter.excerpt, "首段");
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
