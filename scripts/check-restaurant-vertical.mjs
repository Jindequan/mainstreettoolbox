#!/usr/bin/env node
// 餐饮垂直化改版验收闸（规格 v2 §5 上线前验收清单的机器化版本）。
// 用法：先 pnpm build，再 node scripts/check-restaurant-vertical.mjs
// 退出码 0 = 全过；1 = 有失败项（逐条打印）。
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const DIST = 'dist';
const failures = [];
const passes = [];
const check = (name, ok, detail = '') => {
  if (ok) passes.push(name);
  else failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
};

const read = (p) => readFileSync(join(DIST, p), 'utf8');
const has = (p) => existsSync(join(DIST, p));

// ---------- helpers ----------
const stripTags = (html) =>
  html
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;|&rsquo;|’/g, "'")
    .replace(/&ldquo;|&rdquo;|“|”/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();

const metaTag = (html, name) => {
  const m = html.match(new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]*content=["']([^"']*)["']`, 'i'))
    ?? html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:name|property)=["']${name}["']`, 'i'));
  return m ? m[1] : '';
};

const STOP = new Set(
  'a an the and or but of to in on for with at by from as is are was were be been being it its this that these those your you our we they their there here what which who whom how when where why should can could would will do does did not no yes if then than so into over after before under about across per each every most more less only just also very much many any all one two three five ten use using used make makes made get gets got keep keeps kept need needs want wants add adds added print prints printed save saves saved tick ticks ticked task tasks'.split(/\s+/)
);
function ngramCounts(text, n) {
  const toks = text.toLowerCase().match(/[a-z]+(?:['’][a-z]+)?/g) ?? [];
  const map = new Map();
  for (let i = 0; i <= toks.length - n; i++) {
    const gram = toks.slice(i, i + n);
    if (gram.some((w) => STOP.has(w))) continue;
    const key = gram.join(' ');
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}
const phraseCount = (text, phrase) => (text.toLowerCase().match(new RegExp(`\\b${phrase.replace(/ /g, '\\s+')}\\b`, 'g')) ?? []).length;

// ---------- 0. robots & crawlers (GEO 反向检查) ----------
const robots = read('robots.txt');
for (const bot of ['OAI-SearchBot', 'GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']) {
  check(`robots.txt allows ${bot}`, new RegExp(`User-agent:\\s*${bot}[\\s\\S]*?Allow:\\s*/`).test(robots));
}
check('robots.txt points at sitemap', robots.includes('Sitemap: https://mainstreettoolbox.com/sitemap-index.xml'));

// ---------- 1. sitemap ----------
const sitemap = read('sitemap-0.xml');
const sitemapUrls = new Set((sitemap.match(/<loc>([^<]+)<\/loc>/g) ?? []).map((s) => s.replace(/<\/?loc>/g, '')));
const NEW_PAGES = [
  '/restaurant-checklist/',
  '/food-cost-calculator/',
  '/bar-pour-cost-calculator/',
  '/catering-pricing-calculator/',
  '/restaurant-startup-costs-spreadsheet/',
  '/how-much-does-a-food-truck-cost/',
  '/more-tools/',
];
for (const p of NEW_PAGES) {
  check(`new page built: ${p}`, has(p.replace(/\/$/, '/index.html').replace(/^\//, '')) || has(p.slice(1) + 'index.html'));
  check(`new page in sitemap: ${p}`, sitemapUrls.has(`https://mainstreettoolbox.com${p}`));
}

// ---------- 2. footer /more-tools/ link on every built page ----------
const allHtml = [];
const walk = (dir) => {
  let entries;
  try { entries = readdir(dir); } catch { return; }
  for (const e of entries) {
    const full = join(dir, e);
    if (statDir(full)) walk(full);
    else if (e === 'index.html') allHtml.push(full);
  }
};
import { readdirSync as readdir, statSync } from 'node:fs';
const statDir = (p) => { try { return statSync(p).isDirectory(); } catch { return false; } };
walk(DIST);

let footerOk = 0;
// /d/<hash>/ 是 robots Disallow 的付费交付页，用独立极简布局，无全站页脚 —— 计入例外。
const scanned = allHtml.filter((f) => !/^dist\/d\//.test(f));
for (const file of scanned) {
  const html = readFileSync(file, 'utf8');
  if (html.includes('href="/more-tools/"')) footerOk += 1;
}
check(`footer /more-tools/ link present on all ${scanned.length} public pages`, footerOk === scanned.length, `${footerOk}/${scanned.length}`);

// ---------- 3. non-restaurant tool pages keep index,follow + carry crosslinks ----------
const CORE_LINKS = ['/restaurant-checklist/', '/food-cost-calculator/', '/bar-pour-cost-calculator/', '/catering-pricing-calculator/'];
const crosslinkTargets = allHtml.filter((f) => {
  const rel = f.slice(DIST.length + 1);
  return (
    /^(cleaning|lawn|construction|salon|retail|auto|landlord)\//.test(rel) ||
    ['estimate-generator', 'mileage-deduction-calculator', 'minimum-wage-calculator', 'tools/amazon-fba-box-content-converter'].some((p) => rel === `${p}/index.html`)
  );
});
let crossOk = 0;
const crossMissing = [];
for (const file of crosslinkTargets) {
  const html = readFileSync(file, 'utf8');
  const hasModule = html.includes('Also on Main Street Toolbox') && CORE_LINKS.every((l) => html.includes(`href="${l}"`));
  const noNoindex = !/name=["']robots["'][^>]*noindex/i.test(html) && !/noindex[^>]*name=["']robots["']/i.test(html);
  if (hasModule && noNoindex) crossOk += 1;
  else crossMissing.push(file.replace(/^dist\//, '') + (hasModule ? '' : ' [no crosslink]') + (noNoindex ? '' : ' [noindex?!]'));
}
check(`crosslink module + index,follow on ${crosslinkTargets.length} non-restaurant tool pages`, crossOk === crosslinkTargets.length, crossMissing.slice(0, 6).join('; '));
for (const file of crosslinkTargets.slice(0, 200)) {
  const rel = file.slice(DIST.length + 1).replace(/\/index\.html$/, '/');
  check(`in sitemap: /${rel}`, sitemapUrls.has(`https://mainstreettoolbox.com/${rel}`));
}

// ---------- 4. homepage main content 100% restaurant（导航/页脚站点骨架除外） ----------
const home = read('index.html');
const homeBody = home
  .replace(/<nav[\s\S]*?<\/nav>/g, ' ')
  .replace(/<footer[\s\S]*?<\/footer>/g, ' ')
  .replace(/<header[^>]*class="[^"]*hero[\s\S]*?<\/header>/, ' ');
const homeHrefs = [...homeBody.matchAll(/<a[^>]+href="(\/[^"#?]*)"/g)].map((m) => m[1]);
const allowed = /^\/(restaurant-checklist\/|food-cost-calculator\/|bar-pour-cost-calculator\/|catering-pricing-calculator\/|restaurant-startup-costs-spreadsheet\/|how-much-does-a-food-truck-cost\/|restaurant\/|menu-maker\/|guides\/food-cost-percentage\/)?$|^\/restaurant\/[a-z0-9-]+\/$/;
const badHrefs = [...new Set(homeHrefs.filter((h) => !allowed.test(h)))];
check('homepage content links only to restaurant vertical pages', badHrefs.length === 0, badHrefs.join(', '));
check('homepage title is restaurant positioning', home.includes('Free Restaurant Operations, Cost &amp; Pricing Tools') || home.includes('Free Restaurant Operations, Cost & Pricing Tools'));
for (const p of ['/restaurant-checklist/', '/food-cost-calculator/', '/bar-pour-cost-calculator/', '/catering-pricing-calculator/', '/restaurant-startup-costs-spreadsheet/', '/how-much-does-a-food-truck-cost/']) {
  check(`homepage links to ${p}`, home.includes(`href="${p}"`));
}

// ---------- 5. /restaurant-checklist/ detailed spec ----------
const cl = read('restaurant-checklist/index.html');
check('checklist title exact', /<title>Free Restaurant Checklist: Opening, Closing &amp;? Cleaning PDF<\/title>/.test(cl));
check(
  'checklist meta description exact',
  metaTag(cl, 'description') === 'Interactive, printable restaurant checklists for daily opening, closing, and kitchen cleaning. Check off tasks, track shift progress, and print or save as PDF free.'
);
check('checklist H1 exact', cl.includes('Free Restaurant Checklist: Opening, Closing &amp; Kitchen Cleaning'));
check('checklist trust line exact', cl.includes('Free Forever · No Signup · Print / PDF Ready · Runs 100% in your browser (your shift data never leaves your device)'));
check('checklist canonical', cl.includes('rel="canonical" href="https://mainstreettoolbox.com/restaurant-checklist/"'));
check('checklist 3 tabs', ['Opening Checklist', 'Closing Checklist', 'Kitchen Cleaning Checklist'].every((t) => cl.includes(t)));
check('checklist role filter buttons', ['Front of House (FOH)', 'Kitchen &amp; BOH'].every((t) => cl.includes(t)));
check('checklist custom task control', cl.includes('+ Add Custom Task'));
check('checklist reset shift control', cl.includes('Reset Shift'));
check('checklist print control', cl.includes('Print / Save PDF'));
check('checklist print sign-off block', cl.includes('Shift Manager Sign-Off'));
{
  // 打印样式可能打包进外部 CSS（inlineStylesheets: auto）—— 校验页面引用的 CSS bundle
  const cssHrefs = [...cl.matchAll(/rel="stylesheet" href="(\/_astro\/[^"]+\.css)"/g)].map((m) => m[1]);
  const cssText = cssHrefs.map((h) => { try { return read(h.slice(1)); } catch { return ''; } }).join('\n');
  check('checklist print CSS bundled', cssText.includes('@media print') && cssText.includes('rc-print-sign'), cssHrefs.join(','));
}
check('checklist lightbox back button', cl.includes('Back to Checklist'));
check('checklist $29 pack hook', cl.includes('Editable Restaurant Checklist Pack') && cl.includes('$29'));
check('checklist affiliate rel', cl.includes('rel="sponsored nofollow noopener"'));
check('checklist affiliate disclosure inline', cl.includes('Affiliate disclosure') && cl.includes('href="/affiliate-disclosure/"'));
check('checklist internal loop links', ['/food-cost-calculator/', '/bar-pour-cost-calculator/', '/catering-pricing-calculator/', '/restaurant-startup-costs-spreadsheet/'].every((l) => cl.includes(`href="${l}"`)));
check('checklist tip-out link', cl.includes('href="/restaurant/tip-out-calculator/"'));
check('checklist screenshot badges (2+)', (cl.match(/rc-shot-badge/g) ?? []).length >= 2 && (cl.match(/Screenshot</g) ?? []).length >= 2);

const faqMatch = cl.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?"@type":\s*"FAQPage"[\s\S]*?)<\/script>/);
check('FAQPage JSON-LD present', !!faqMatch);
if (faqMatch) {
  try {
    const faq = JSON.parse(faqMatch[1].replace(/^[^{]*{/, '{'));
    check('FAQPage has 6 questions', faq.mainEntity?.length === 6, `got ${faq.mainEntity?.length}`);
  } catch (e) {
    check('FAQPage JSON parses', false, String(e));
  }
}
const artMatch = cl.match(/<article[^>]*id="rc-guide"[^>]*>([\s\S]*?)<\/article>/);
check('article body present', !!artMatch);
if (artMatch) {
  const text = stripTags(artMatch[1]);
  const words = text.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
  check('article words 1,200–1,600', words.length >= 1200 && words.length <= 1600, `got ${words.length}`);
  const rcCount = phraseCount(text, 'restaurant checklist');
  check('exact "restaurant checklist" 12–18', rcCount >= 12 && rcCount <= 18, `got ${rcCount} (density ${(rcCount / words.length * 100).toFixed(2)}%)`);
  const g1 = [...ngramCounts(text, 1).entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => k);
  const g2 = [...ngramCounts(text, 2).entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => k);
  const g3 = [...ngramCounts(text, 3).entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => k);
  const top1 = ['checklist', 'restaurant', 'kitchen', 'cleaning', 'shift'];
  const top2 = ['restaurant checklist', 'opening checklist', 'closing checklist', 'cleaning checklist', 'kitchen cleaning'];
  const top3 = ['restaurant opening checklist', 'restaurant closing checklist', 'restaurant cleaning checklist', 'kitchen cleaning checklist', 'restaurant checklist app'];
  const setEq = (arr, want) => want.every((w) => arr.slice(0, 5).includes(w));
  check('1-gram top5', setEq(g1, top1), JSON.stringify(g1));
  check('2-gram top5', setEq(g2, top2), JSON.stringify(g2));
  check('3-gram top5', setEq(g3, top3), JSON.stringify(g3));
}

// ---------- 6. new page meta discipline ----------
for (const p of NEW_PAGES.slice(0, 6)) {
  const file = p.slice(1) + 'index.html';
  if (!has(file)) continue;
  const html = read(file);
  const t = metaTag(html, 'title') || ((html.match(/<title>([^<]*)<\/title>/) ?? [])[1] ?? '');
  const d = metaTag(html, 'description');
  check(`title ≤ 65: ${p}`, t.length > 0 && t.length <= 65, `got ${t.length}`);
  // /restaurant-checklist/ 的 description 为规格 v2 逐字指定（164 字符，见规格 §4.1），豁免 ≤160 纪律。
  if (p === '/restaurant-checklist/') {
    check('description spec-exact: /restaurant-checklist/', d.startsWith('Interactive, printable restaurant checklists'), `got ${d.length} chars (spec-mandated, exceeds site ≤160 discipline by ${d.length - 160})`);
  } else {
    check(`description ≤ 160: ${p}`, d.length > 0 && d.length <= 160, `got ${d.length}`);
  }
  check(`canonical: ${p}`, html.includes(`rel="canonical" href="https://mainstreettoolbox.com${p}"`));
  check(`WebApplication schema: ${p}`, html.includes('"WebApplication"'));
  check(`FAQPage schema: ${p}`, html.includes('"FAQPage"'));
}

// ---------- 7. internal links on new pages resolve ----------
const linkTargets = new Set(allHtml.map((f) => '/' + f.slice(DIST.length + 1).replace(/\/index\.html$/, '/')));
let brokenInternal = [];
for (const p of NEW_PAGES) {
  const file = p.slice(1) + 'index.html';
  if (!has(file)) continue;
  const html = read(file);
  // 只校验 <a href>（favicon/sitemap/CSS 等资源链接不属于页面内链）
  const hrefs = [...html.matchAll(/<a[^>]+href="(\/[^"#?]*)"/g)].map((m) => m[1]);
  for (const h of [...new Set(hrefs)]) {
    const norm = h.endsWith('/') ? h : h + '/';
    if (norm !== '/' && !linkTargets.has(norm)) brokenInternal.push(`${p} -> ${h}`);
  }
}
check('all internal links on new pages resolve', brokenInternal.length === 0, brokenInternal.slice(0, 8).join('; '));

// ---------- 8. /more-tools/ covers non-restaurant pages ----------
const more = read('more-tools/index.html');
const moreHrefs = new Set([...more.matchAll(/href="(\/[^"#?]*)/g)].map((m) => m[1]));
const missingFromMore = crosslinkTargets
  .map((f) => '/' + f.slice(DIST.length + 1).replace(/\/index\.html$/, '/'))
  .filter((u) => !moreHrefs.has(u));
check('/more-tools/ links every non-restaurant tool page', missingFromMore.length === 0, missingFromMore.slice(0, 8).join('; '));

// ---------- 9. llms.txt ----------
const llms = read('../public/llms.txt');
for (const p of NEW_PAGES.slice(0, 6)) check(`llms.txt lists ${p}`, llms.includes(`https://mainstreettoolbox.com${p}`));

// ---------- report ----------
console.log(`\n=== 餐饮垂直化验收: ${passes.length} PASS, ${failures.length} FAIL ===`);
if (failures.length) {
  for (const f of failures) console.log('  ✗ ' + f);
  process.exit(1);
} else {
  console.log('全部通过。');
}
