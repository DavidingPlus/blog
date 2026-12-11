import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import test from "node:test";
import nesting from "tailwindcss/nesting/index.js";
import tailwind from "tailwindcss";
import config from "../postcss.config.mjs";

const require = createRequire(import.meta.url);
const postcss = require(require.resolve("postcss", { paths: [require.resolve("tailwindcss")] }));

test("global styles compile shared classes without relying on another CSS compilation", async () => {
    const from = fileURLToPath(new URL("../src/styles/global.css", import.meta.url));
    const result = await postcss([...config.plugins, nesting(), tailwind()])
        .process(await readFile(from, "utf8"), { from });
    const unresolved = [];
    result.root.walkAtRules(rule => {
        if (rule.name === "apply" || rule.name === "import") unresolved.push(rule.toString());
    });
    assert.deepEqual(unresolved, []);
    assert.match(result.css, /\.custom-md a:not\(\.no-styling\)/);
    assert.match(result.css, /\.card-base/);
    assert.match(result.css, /\.copy-btn/);
});
