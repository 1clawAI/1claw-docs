// Fails the build when a page carries an inline script the Content-Security-Policy
// in vercel.json does not allow by hash.
//
// The docs are served on 1claw.co, the same origin as the signed-in app, so
// the policy names each inline script by its sha256 and does not allow
// 'unsafe-inline'. A Docusaurus upgrade or a new headTag changes a script's
// text, and without this check the page would silently lose it in production.
//
// Run with --print to list the hashes the build needs.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const csp = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8"))
  .headers.flatMap((h) => h.headers)
  .find((h) => h.key === "Content-Security-Policy").value;
const scriptSrc = csp.split(";").map((d) => d.trim()).find((d) => d.startsWith("script-src ")) ?? "";
const allowed = new Set([...scriptSrc.matchAll(/'(sha256-[A-Za-z0-9+/=]+)'/g)].map((m) => m[1]));

// A redirect stub from @docusaurus/plugin-client-redirects: the page also has
// a <meta http-equiv="refresh">, so it works with its script blocked. There is
// one distinct script per redirect, which is why they are not listed.
const REDIRECT = /^\s*window\.location\.href = '\/docs\/[^'<>]*'( \+ window\.location\.search \+ window\.location\.hash)?;\s*$/;

function* pages(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* pages(p);
    else if (name.endsWith(".html")) yield p;
  }
}

const needed = new Map();
for (const page of pages(join(root, "build"))) {
  const html = readFileSync(page, "utf8");
  const refresh = html.includes('http-equiv="refresh"');
  for (const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    const [, attrs, body] = m;
    if (/\ssrc=/.test(attrs) || !body.trim()) continue;
    if (/type="application\/(ld\+)?json"/.test(attrs)) continue; // data, never run
    if (refresh && REDIRECT.test(body)) continue;
    const hash = "sha256-" + createHash("sha256").update(body, "utf8").digest("base64");
    if (!needed.has(hash)) needed.set(hash, { page: page.slice(root.length), start: body.trim().slice(0, 70) });
  }
  const handler = html.match(/<[^>]+\son[a-z]+="[^"]*"/);
  if (handler) {
    console.error(`check-csp: inline event handler in ${page.slice(root.length)}: ${handler[0].slice(0, 100)}`);
    process.exit(1);
  }
}

if (process.argv.includes("--print")) {
  for (const [hash, at] of needed) console.log(`'${hash}'  ${at.start}`);
  process.exit(0);
}
if (scriptSrc.includes("'unsafe-inline'")) {
  console.error("check-csp: script-src allows 'unsafe-inline'; name inline scripts by hash instead");
  process.exit(1);
}
const missing = [...needed].filter(([hash]) => !allowed.has(hash));
const unused = [...allowed].filter((hash) => !needed.has(hash));
for (const [hash, at] of missing) console.error(`check-csp: not allowed by vercel.json: '${hash}' (${at.page}: ${at.start})`);
for (const hash of unused) console.error(`check-csp: listed in vercel.json but no page uses it: '${hash}'`);
if (missing.length || unused.length) process.exit(1);
console.log(`check-csp: ${needed.size} inline scripts, all allowed by hash`);
