/**
 * Checks every URL from the old site's sitemap against a deployment of the new site.
 *   node scripts/check-redirects.mjs https://staging.example.com
 * Each URL must answer with ONE redirect hop to a page that returns 200.
 * Exit code 1 if any URL fails. Article targets fail until their drafts are published.
 */
import { readFileSync } from "node:fs";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const paths = readFileSync(new URL("../db/import/legacy-urls.txt", import.meta.url), "utf8").split("\n").filter(Boolean);
const results = { ok: 0, targetMissing: [], notRedirected: [], multiHop: [] };

async function check(path) {
  const first = await fetch(base + path, { redirect: "manual" });
  const loc = first.headers.get("location");
  if (path === "/" || path.startsWith("/?")) return first.status === 200 ? results.ok++ : results.notRedirected.push(`${path} -> ${first.status}`);
  // Same page, trailing slash removed (e.g. /contact/ -> /contact): fine if that page is live.
  if (first.status === 308 && loc && new URL(loc, base).pathname === path.replace(/\/$/, "")) {
    const r = await fetch(new URL(loc, base), { redirect: "manual" });
    return r.status === 200 ? results.ok++ : results.targetMissing.push(`${path} (${r.status})`);
  }
  if (first.status !== 301 || !loc) return results.notRedirected.push(`${path} -> ${first.status}`);
  const target = new URL(loc, base);
  const second = await fetch(target, { redirect: "manual" });
  if (second.status >= 300 && second.status < 400) return results.multiHop.push(`${path} -> ${target.pathname} -> ${second.headers.get("location")}`);
  if (second.status !== 200) return results.targetMissing.push(`${path} -> ${target.pathname} (${second.status})`);
  results.ok++;
}

for (let i = 0; i < paths.length; i += 8) await Promise.all(paths.slice(i, i + 8).map(check));
console.log(`${paths.length} legacy URLs checked against ${base}`);
console.log(`  OK (single 301 to a live page): ${results.ok}`);
for (const [k, label] of [["notRedirected", "Not redirected"], ["multiHop", "More than one hop"], ["targetMissing", "Target not live yet"]]) {
  console.log(`  ${label}: ${results[k].length}`);
  for (const line of results[k]) console.log(`    ${line}`);
}
process.exit(results.notRedirected.length || results.multiHop.length || results.targetMissing.length ? 1 : 0);
