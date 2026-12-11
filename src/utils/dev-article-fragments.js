import { defineMiddleware } from "astro:middleware";
import { prepareArticle } from "../../scripts/split-articles.mjs";
import { devArticleCache } from "../../scripts/dev-article-cache.mjs";

const cache = devArticleCache();

function pageResponse(article, index) {
    if (!article.pages.has(index)) {
        const content = article.plan.renderPage(index);
        if (content === undefined) return new Response("Not found", { status: 404 });
        article.pages.set(index, content);
        if (article.pages.size > 3) article.pages.delete(article.pages.keys().next().value);
    }
    return new Response(article.pages.get(index), { headers: article.headers });
}

export const onRequest = defineMiddleware(async (context, next) => {
    if (context.request.method !== "GET" || !context.url.pathname.startsWith("/posts/")) return next();

    const pathname = context.url.pathname;
    const pageRoute = pathname.match(/^(.*\/)page\/(\d+)\/$/);
    if (pageRoute) {
        if (!cache.get(pageRoute[1])) await context.rewrite(new URL(pageRoute[1], context.url));
        const article = cache.get(pageRoute[1]);
        return article === undefined
            ? new Response("Not found", { status: 404 })
            : pageResponse(article, Number(pageRoute[2]) - 1);
    }

    const pagePath = pathname.endsWith("/") ? pathname : `${pathname}/`;
    let original;
    const article = await cache.load(pagePath, async () => {
        original = await next();
        if (!original.ok || !original.headers.get("content-type")?.includes("text/html")) return;
        const plan = prepareArticle(await original.clone().text());
        if (!plan) return;
        const headers = new Headers(original.headers);
        headers.delete("content-length");
        return { plan, headers, pages: new Map() };
    });
    return article ? pageResponse(article, 0) : original || next();
});
