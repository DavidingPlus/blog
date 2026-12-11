import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { minify } from "html-minifier-terser";
import minifyJson from "node-json-minify";

export async function compressDist(directory = "dist") {
    let files = 0;
    let saved = 0;
    for (const entry of await readdir(directory, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const extension = path.extname(entry.name).toLowerCase();
        if (extension !== ".html" && extension !== ".json") continue;
        const filename = path.join(entry.parentPath, entry.name);
        const source = await readFile(filename, "utf8");
        let result;
        if (extension === ".html") {
            // Keep text, comments and inline code intact, including whitespace-sensitive content.
            result = await minify(source, { removeAttributeQuotes: true });
        } else {
            JSON.parse(source);
            result = minifyJson(source);
        }
        if (Buffer.byteLength(result) >= Buffer.byteLength(source)) continue;
        await writeFile(filename, result);
        files++;
        saved += Buffer.byteLength(source) - Buffer.byteLength(result);
    }
    console.log(`Content compression: ${files} files, ${saved} bytes saved.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    await compressDist();
}
