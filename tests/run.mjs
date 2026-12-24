// Loads the real extension in Chromium and clicks its button on sample pages.
// Setup: npm install playwright && npx playwright install chromium
// Run:   node tests/run.mjs
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFileSync, readdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");

const here = dirname(fileURLToPath(import.meta.url));
const ext = join(here, "..", "extension");
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  " + detail}`);
};

// 1. Privacy: permissions stay minimal and no code can phone home or store anything.
const manifest = JSON.parse(readFileSync(join(ext, "manifest.json"), "utf8"));
check("only activeTab and scripting are requested",
  JSON.stringify([...manifest.permissions].sort()) === '["activeTab","scripting"]' &&
  !manifest.host_permissions && !manifest.optional_permissions && !manifest.content_scripts &&
  !manifest.optional_host_permissions && !manifest.externally_connectable);
const banned = /https?:|\bfetch\b|XMLHttpRequest|sendBeacon|WebSocket|EventSource|new Image|\bimport\b|\beval\b|Function\(|cookie\s*[.=]|localStorage|sessionStorage|indexedDB|chrome\.(storage|cookies|history|tabs|webRequest|identity)/;
for (const f of readdirSync(ext).filter((f) => f.endsWith(".js"))) {
  const hit = readFileSync(join(ext, f), "utf8").match(banned);
  check(`${f} has no network, storage or tracking calls`, !hit, hit?.[0]);
}

// 2. Behaviour, on local pages.
const filler = "<p>" + "Real page content that you came here to read. ".repeat(12) + "</p>";
const page = (extra, { attrs = "", content = filler.repeat(40) } = {}) =>
  `<!doctype html><meta charset=utf-8><title>t</title><body ${attrs}><header id=head style="position:fixed;top:0;left:0;right:0;height:60px;background:#eee;z-index:50"><nav>Home Subscribe Sign up</nav></header><div id=content>${content}</div>${extra}</body>`;
const dim = 'position:fixed;inset:0;background:#0009;z-index:900';
const card = 'position:fixed;left:30%;top:30%;width:40%;height:40%;background:#fff;z-index:901';
const cases = {
  "popup with dimmer and scroll lock": { html: page(`<div class=gone style="${dim}"></div><div class=gone style="${card}">Hi</div>`, { attrs: 'style="overflow:hidden"' }) },
  "bottom cookie bar": { html: page(`<div class=gone style="position:fixed;bottom:0;left:0;right:0;height:120px;background:#fff">We use cookies</div>`) },
  "corner newsletter card": { html: page(`<div class=gone style="position:fixed;bottom:10px;right:10px;width:300px;height:200px;background:#fff">Join our newsletter</div>`) },
  "native modal dialog": { html: page(`<dialog class=gone>Stop</dialog><script>document.querySelector("dialog").showModal()</script>`) },
  "popup inside shadow DOM": { html: page(`<x-p></x-p><script>document.querySelector("x-p").attachShadow({mode:"open"}).innerHTML='<div class=gone style="${dim}">Hi</div>'</script>`) },
  "consent iframe": { html: page(`<iframe class=gone id=sp_message_iframe_1 srcdoc="x" style="position:fixed;bottom:0;left:0;width:100%;height:200px"></iframe>`) },
  "mouse-transparent dimmer": { html: page(`<div class=gone style="${dim};pointer-events:none"></div>`) },
  "absolute overlay with scroll lock": { html: page(`<div class=gone style="position:absolute;top:0;left:0;width:100%;height:100vh;background:#0009;z-index:10">Hi</div>`, { attrs: 'style="overflow:hidden"' }) },
  "blurred and inert page": { html: page(`<div class=gone style="${dim}">Hi</div><script>content.style.filter="blur(6px)";content.inert=true</script>`) },
  "fixed body keeps scroll position": { html: page(`<div class=gone style="${dim}">Hi</div>`, { attrs: 'style="position:fixed;top:-400px;width:100%"' }), scrollY: 400 },
  "clean page is left alone": { html: page(""), expect: 0 },
  "bottom navigation is left alone": { html: page(`<div class=keep style="position:fixed;bottom:0;left:0;right:0;height:60px;background:#eee">Home Search Profile</div>`), expect: 0 },
  "full-screen app shell is left alone": { html: `<!doctype html><body><div id=content class=keep style="position:fixed;inset:0;overflow:auto;z-index:5">${filler.repeat(12)}</div></body>`, expect: 0, noScroll: true },
  "background behind the text is left alone": { html: page(`<div class=keep style="position:fixed;inset:0;background:#eef;z-index:-1"></div>`), expect: 0 },
  "repeat clicks do no harm": { html: page(`<div class=gone style="${dim}">Hi</div>`), clicks: 3, expect: 0 },
};
const names = Object.keys(cases);
const server = createServer((q, r) => {
  r.setHeader("content-type", "text/html");
  r.end(cases[names[+q.url.slice(1)]]?.html ?? "");
}).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const base = `http://127.0.0.1:${server.address().port}/`;

const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "layoff-")), {
  channel: "chromium",
  viewport: { width: 1200, height: 800 },
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, "--enable-unsafe-extension-debugging"],
});
const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
const id = new URL(worker.url()).host;
const cdp = await context.browser().newBrowserCDPSession();
const tab = await context.newPage();
const requests = [];
context.on("request", (r) => requests.push(r.url()));

async function click() {
  const { targetInfos } = await cdp.send("Target.getTargets", { filter: [{ type: "tab" }] });
  const target = targetInfos.find((t) => t.url === tab.url());
  await cdp.send("Extensions.triggerAction", { id, targetId: target.targetId });
  await tab.waitForTimeout(400);
}

for (const [i, name] of names.entries()) {
  const c = cases[name];
  await tab.goto(base + i);
  await tab.bringToFront();
  requests.length = 0;
  for (let n = 0; n < (c.clicks ?? 1); n++) await click();
  const badge = await worker.evaluate(async () => {
    const [t] = await chrome.tabs.query({ active: true });
    return chrome.action.getBadgeText({ tabId: t.id });
  });
  const s = await tab.evaluate(async () => {
    const all = (sel) => [document, ...[...document.querySelectorAll("*")].map((e) => e.shadowRoot).filter(Boolean)].flatMap((r) => [...r.querySelectorAll(sel)]);
    const shown = (e) => getComputedStyle(e).display !== "none";
    const content = document.getElementById("content");
    const y = scrollY;
    scrollTo(0, y + 100);
    return { gone: all(".gone").every((e) => !shown(e)), kept: all(".keep, #head, #content").every(shown), y, scrolls: scrollY > y, clear: getComputedStyle(content).filter === "none" && !content.inert };
  });
  const ok = s.gone && s.kept && s.clear && (c.noScroll || s.scrolls) && (c.scrollY === undefined || s.y === c.scrollY) &&
    (c.expect === undefined ? Number(badge) > 0 : Number(badge) === c.expect) && badge !== "" && requests.length === 0;
  check(name, ok, JSON.stringify({ badge, ...s, requests }));
}

// 3. Even if someone slipped in a network call, the background page's security policy blocks it.
const blocked = await worker.evaluate((u) => fetch(u).then(() => false, () => true), base);
check("background network access is blocked", blocked);

await context.close();
server.close();
console.log(failed ? `\n${failed} failed` : "\nAll passed");
process.exit(failed ? 1 : 0);
