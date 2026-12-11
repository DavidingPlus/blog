import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { splitArticles } from "./split-articles.mjs";
import { devArticleCache } from "./dev-article-cache.mjs";

export function articleFragments(sitemapPages = []) {
    let site;
    return {
        name: "article-fragments",
        hooks: {
            "astro:config:done": ({ config }) => { site = config.site; },
            "astro:config:setup": ({ command, addMiddleware, updateConfig }) => {
                if (command === "dev") {
                    addMiddleware({ entrypoint: "./src/utils/dev-article-fragments.js", order: "post" });
                    updateConfig({
                        vite: {
                            plugins: [{
                                name: "invalidate-article-pagination",
                                configureServer(server) {
                                    const cache = devArticleCache();
                                    cache.clear();
                                    const invalidate = (_event, file) => {
                                        if (/[/\\](src|scripts|\.astro)[/\\]/.test(file)) cache.clear();
                                    };
                                    server.watcher.on("all", invalidate);
                                    server.httpServer?.once("close", () => server.watcher.off("all", invalidate));
                                },
                            }]
                        }
                    });
                }
            },
            "astro:build:done": async ({ dir }) => {
                const output = fileURLToPath(dir);
                const pagefind = fileURLToPath(new URL("../node_modules/pagefind/lib/runner/bin.cjs", import.meta.url));
                execFileSync(process.execPath, [pagefind, "--site", output], { stdio: "inherit" });
                const routes = await splitArticles(output);
                if (site) sitemapPages.splice(0, sitemapPages.length, ...routes.map(pathname => new URL(pathname, site).href));
            },
        },
    };
}
