import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { splitArticles } from "./split-articles.mjs";

export function articleFragments() {
    return {
        name: "article-fragments",
        hooks: {
            "astro:config:setup": ({ command, addMiddleware }) => {
                if (command === "dev") {
                    addMiddleware({ entrypoint: "./src/utils/dev-article-fragments.js", order: "post" });
                }
            },
            "astro:build:done": async ({ dir }) => {
                const output = fileURLToPath(dir);
                const pagefind = fileURLToPath(new URL("../node_modules/pagefind/lib/runner/bin.cjs", import.meta.url));
                execFileSync(process.execPath, [pagefind, "--site", output], { stdio: "inherit" });
                await splitArticles(output);
            },
        },
    };
}
