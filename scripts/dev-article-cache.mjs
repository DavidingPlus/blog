// The Astro middleware and Vite config can load separate module instances in one process.
const key = Symbol.for("fuwari.dev-article-cache");

export function createDevArticleCache() {
    const articles = new Map();
    const pending = new Map();
    let revision = 0;
    return {
        get: pathname => articles.get(pathname),
        async load(pathname, create) {
            if (articles.has(pathname)) return articles.get(pathname);
            if (pending.has(pathname)) return pending.get(pathname);
            const started = revision;
            const work = Promise.resolve().then(create).then(article => {
                if (revision === started && article) articles.set(pathname, article);
                return article;
            }).finally(() => {
                if (pending.get(pathname) === work) pending.delete(pathname);
            });
            pending.set(pathname, work);
            return work;
        },
        clear() {
            revision++;
            articles.clear();
            pending.clear();
        },
    };
}

export function devArticleCache() {
    return globalThis[key] ??= createDevArticleCache();
}
