import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { parse, serialize } from "parse5";

const root = path.resolve(process.argv[2] || "dist");
const originals = process.env.ARTICLE_ORIGINALS;
const attr = (node, name) => node.attrs?.find(item => item.name === name)?.value;
function* walk(node) { yield node; for (const child of node.childNodes || []) yield* walk(child); }
const articleNode = doc => [...walk(doc)].find(node => attr(node, "class")?.split(/\s+/).includes("markdown-content"));
const texts = nodes => nodes.filter(node => node.nodeName === "#text" && node.value.trim()).map(node => node.value);
const normalizeLinks = html => html.replace(/href="([^"]*)"/g, (match, href) => {
    if (!href.startsWith("#") && !/^\/posts\/[^#]*#/.test(href)) return match;
    return `href="#${decodeURIComponent(href.slice(href.indexOf("#") + 1))}"`;
});
const signature = nodes => nodes.filter(node => !(node.tagName === "script" && attr(node, "src"))).filter(node => /^h[1-6]$/.test(node.tagName || "") || ["pre", "table", "img", "script"].includes(node.tagName)).map(node => [node.tagName, node.attrs, normalizeLinks(serialize(node))]);
let articles = 0, pages = 0, maxElements = 0;
for (const entry of await readdir(path.join(root, "posts"), { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const source = await readFile(path.join(root, "posts", entry.name, "index.html"), "utf8");
    const doc = parse(source);
    const manifestNode = [...walk(doc)].find(node => attr(node, "id") === "article-manifest");
    assert.ok(manifestNode, entry.name);
    const manifest = JSON.parse(manifestNode.childNodes[0].value);
    const joined = [];
    for (const [index, url] of manifest.pages.entries()) {
        const file = path.resolve(root, `.${url}`, "index.html");
        assert.ok(file.startsWith(root + path.sep));
        const doc = parse(await readFile(file, "utf8"));
        const nodes = [...walk(doc)];
        assert.equal(nodes.filter(node => attr(node, "data-article-part") !== undefined).length, 1, file);
        assert.equal(nodes.filter(node => node.tagName === "include-fragment").length, 0);
        const content = [...walk(articleNode(doc))];
        maxElements = Math.max(maxElements, content.filter(node => node.tagName).length);
        for (const [id, owner] of Object.entries(manifest.anchors)) {
            if (owner === index) assert.ok(content.some(node => attr(node, "id") === id), `${file}#${id}`);
        }
        joined.push(...content); pages++;
    }
    if (originals) {
        const original = [...walk(articleNode(parse(await readFile(path.join(originals, entry.name + ".html"), "utf8"))))];
        assert.deepEqual(texts(joined), texts(original), entry.name + ": ordered complete text");
        assert.deepEqual(signature(joined), signature(original), entry.name + ": headings/code/tables/images/scripts");
    }
    articles++;
}
assert.ok(articles > 0);
console.log(JSON.stringify({ articles, pages, maxElements, comparedOriginals: !!originals }));
