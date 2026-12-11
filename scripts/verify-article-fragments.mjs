import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { parse, parseFragment, serialize } from "parse5";

const root = path.resolve(process.argv[2] || "dist");
const attr = (node, name) => node.attrs?.find(item => item.name === name)?.value;
function* walk(node) {
    if (["include-fragment", "noscript"].includes(node.tagName)) return;
    yield node;
    for (const child of node.childNodes || []) yield* walk(child);
}
const articleNode = document => [...walk(document)].find(node => attr(node, "class")?.split(/\s+/).includes("markdown-content"));
const signature = nodes => nodes.filter(node => /^h[1-6]$/.test(node.tagName || "") || ["pre", "table", "img", "script"].includes(node.tagName))
    .map(node => [node.tagName, node.attrs, serialize(node)]);
const texts = nodes => nodes.filter(node => node.nodeName === "#text" && node.value.trim()).map(node => node.value);
let articles = 0;
let fragments = 0;
for (const filename of await readdir(path.join(root, "posts"), { recursive: true })) {
    if (path.basename(filename) !== "index.html") continue;
    const file = path.join(root, "posts", filename);
    const document = parse(await readFile(file, "utf8"));
    const article = articleNode(document);
    if (!article || !attr(article, "data-article-fragments")) continue;
    const original = articleNode(parse(await readFile(path.join(path.dirname(file), "_full.html"), "utf8")));
    const nodes = [...walk(article)];
    let loader = article.childNodes.find(node => node.tagName === "include-fragment");
    const visited = new Set();
    while (loader) {
        const src = attr(loader, "src");
        assert.ok(!visited.has(src), `Fragment cycle in ${file}`);
        visited.add(src);
        const fragmentFile = path.resolve(root, `.${src}`);
        assert.ok(fragmentFile.startsWith(root + path.sep));
        const fragment = parseFragment(await readFile(fragmentFile, "utf8"));
        nodes.push(...walk(fragment));
        loader = fragment.childNodes.find(node => node.tagName === "include-fragment");
    }
    assert.equal(visited.size + 1, Number(attr(article, "data-article-fragments")), file);
    assert.deepEqual(signature(nodes), signature([...walk(original)]), `${file}: headings/code/tables/images/scripts`);
    assert.deepEqual(texts(nodes), texts([...walk(original)]), `${file}: ordered text`);
    articles++;
    fragments += visited.size;
}
assert.ok(articles > 0, "No fragmented articles found; run pnpm build first.");
console.log(`Verified ordered text and complete headings/code/tables/images/scripts in ${articles} articles and ${fragments} deferred fragments.`);
