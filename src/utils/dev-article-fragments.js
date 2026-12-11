import { defineMiddleware } from "astro:middleware";
import { splitArticle } from "../../scripts/split-articles.mjs";

const fragments = new Map();

export const onRequest = defineMiddleware(async (context, next) => {
    if (!context.url.pathname.startsWith("/posts/")) return next();

    const pathname = context.url.pathname;
    if (pathname.includes("/_fragments/") || pathname.endsWith("/_full.html")) {
        const content = fragments.get(pathname);
        return content === undefined
            ? new Response("Not found", { status: 404 })
            : new Response(content, { headers: { "Content-Type": "text/html; charset=utf-8" } });
    }

    const response = await next();
    if (context.request.method !== "GET" || !response.ok || !response.headers.get("content-type")?.includes("text/html")) return response;

    const source = await response.clone().text();
    const result = splitArticle(source);
    if (!result) return response;

    const pagePath = pathname.endsWith("/") ? pathname : `${pathname}/`;
    fragments.set(`${pagePath}_full.html`, source);
    for (const [file, content] of result.fragments) fragments.set(`${pagePath}${file}`, content);
    const headers = new Headers(response.headers);
    headers.delete("content-length");
    return new Response(result.html, { status: response.status, statusText: response.statusText, headers });
});
