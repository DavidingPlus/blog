import assert from 'node:assert/strict';
import {writeFile,unlink} from 'node:fs/promises';
const origin=process.env.BROWSER_ORIGIN || 'http://127.0.0.1:4325';
const suffix=Date.now();
const slug=`codex-pagination-cache-${suffix}`;
const marker=`cache-v1-${suffix}`;
const route=`/posts/${slug}/`;
const file=new URL(`../../src/content/posts/${slug}.md`,import.meta.url);
const checks=[], timings=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function request(route){const start=performance.now();const response=await fetch(origin+route);const ttfb=performance.now()-start;const body=await response.text();return{status:response.status,body,ttfb};}
async function until(route,predicate){for(let i=0;i<120;i++){try{const result=await request(route);if(predicate(result))return result;}catch(error){if(error.cause?.code!== 'ECONNREFUSED')throw error;}await sleep(250)}throw Error('Content did not update: '+route)}
function manifest(html){return JSON.parse(html.match(/<script[^>]*id=["']?article-manifest["']?[^>]*>([\s\S]*?)<\/script>/)[1]);}
let created=false;
try{
 await until('/about/',r=>r.status===200);
 await writeFile(file,`---\ntitle: Pagination cache regression\npublished: 2024-01-01\n---\n# ${marker}\n\n${'Cache paragraph. '.repeat(12000)}\n\n# final-${marker}\n\nFinal text.\n`,{flag:'wx'});created=true;
 const first=await until(route,r=>r.status===200&&r.body.includes(marker));const meta=manifest(first.body);assert.ok(meta.pages.length>1);
 assert.equal((await request(meta.pages[1])).status,200);checks.push('A new article and direct second page are rendered');
 for(const path of ['/posts/ff333d31/','/posts/ff333d31/','/posts/ff333d31/page/65/','/posts/ff333d31/page/64/','/posts/ff333d31/page/65/']){const r=await request(path);assert.equal(r.status,200);timings.push({path,ttfb:r.ttfb});}
 const fresh=`cache-v2-${suffix}`;
 await writeFile(file,`---\ntitle: Pagination cache regression\npublished: 2024-01-01\n---\n# ${fresh}\n\nShort updated text.\n`);
 const updated=await until(route,r=>r.status===200&&r.body.includes(fresh));assert.equal(manifest(updated.body).pages.length,1);
 assert.equal((await request(meta.pages[1])).status,404);checks.push('Editing an article invalidates cached HTML and removes stale pages');
 await unlink(file);created=false;await until(route,r=>r.status===404);checks.push('Deleting the fixture invalidates the cached article');
 console.log(JSON.stringify({checks,timings},null,2));await writeFile('docs/performance/pagination/dev-cache-checks.json',JSON.stringify({checks,timings},null,2));
}finally{if(created)await unlink(file)}
