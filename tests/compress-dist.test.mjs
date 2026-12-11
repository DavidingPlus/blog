import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { parseFragment, serialize } from "parse5";
import { compressDist } from "../scripts/compress-dist.mjs";

test("compresses HTML fragments and JSON without changing their content", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "compress-dist-"));
    try {
        const fragments = path.join(directory, "posts", "_fragments");
        await mkdir(fragments, { recursive: true });
        const html = '<section class="code"><pre>  x\n  y</pre><!-- keep --><span title="ok"> a  b </span><script>const x = " a  b ";</script></section>';
        const json = '{ "large": 123456789012345678901, "text": " a  b ", "escaped": "x\\\" y" }';
        await writeFile(path.join(fragments, "1.html"), html);
        await writeFile(path.join(directory, "data.json"), json);
        await writeFile(path.join(directory, "binary.pf_index"), "  unchanged  ");
        await compressDist(directory);
        const compressed = await readFile(path.join(fragments, "1.html"), "utf8");
        assert.ok(compressed.length < html.length);
        assert.equal(serialize(parseFragment(compressed)), serialize(parseFragment(html)));
        const compressedJson = await readFile(path.join(directory, "data.json"), "utf8");
        assert.ok(compressedJson.length < json.length);
        assert.deepEqual(JSON.parse(compressedJson), JSON.parse(json));
        assert.match(compressedJson, /123456789012345678901/);
        assert.equal(await readFile(path.join(directory, "binary.pf_index"), "utf8"), "  unchanged  ");
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});
