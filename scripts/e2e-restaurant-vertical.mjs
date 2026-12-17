#!/usr/bin/env node
// 餐饮垂直化 E2E 验收：真浏览器（Playwright-core + 本机 headless chrome shell）驱动 dist 静态站。
// 覆盖：/restaurant-checklist/ 全部交互（Tab/筛选/勾选/localStorage/自定义任务/Reset/灯箱/打印视图）、
//       5 个新计算器的取数与持久化、桌面+移动端无横向溢出、控制台零报错。
// 顺带产出规格 §4 要求的两张真实操作截图 → public/images/。
// 用法：先 pnpm build，再 node scripts/e2e-restaurant-vertical.mjs
import { createRequire } from 'node:module';
import http from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('/Users/devin/code/joinplanet.pet/mobile-v3/node_modules/playwright-core'));
} catch {
  ({ chromium } = require('playwright-core'));
}
const EXECUTABLE =
  process.env.CHROME_BIN ??
  '/Users/devin/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell';

const DIST = resolve('dist');
const PORT = 4173;
const BASE = `http://127.0.0.1:${PORT}`;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.xml': 'application/xml', '.txt': 'text/plain', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, BASE).pathname);
  let filePath = join(DIST, urlPath);
  if (existsSync(filePath) && statIsDir(filePath)) filePath = join(filePath, 'index.html');
  else if (!existsSync(filePath)) filePath = join(DIST, urlPath.replace(/\/$/, '') + '/index.html');
  if (!existsSync(filePath)) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'content-type': MIME[extname(filePath)] ?? 'application/octet-stream' });
  res.end(readFileSync(filePath));
});
function statIsDir(p) { try { return require('node:fs').statSync(p).isDirectory(); } catch { return false; } }

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail && !ok ? ' — ' + detail : ''}`);
};

async function noHorizontalOverflow(page, label) {
  const m = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    body: document.body.scrollWidth - document.body.clientWidth,
  }));
  check(`${label}: no horizontal overflow`, m.doc <= 0 && m.body <= 0, `doc+${m.doc}px body+${m.body}px`);
}

async function main() {
  await new Promise((r) => server.listen(PORT, r));
  const browser = await chromium.launch({ executablePath: EXECUTABLE, headless: true });
  const consoleErrors = [];

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const url = msg.location()?.url ?? '';
    if (url && !url.includes('127.0.0.1')) return;
    consoleErrors.push(`console: ${msg.text()}`);
  });

  const shotDir = resolve('public/images');
  mkdirSync(shotDir, { recursive: true });

  // ============ /restaurant-checklist/ ============
  await page.goto(`${BASE}/restaurant-checklist/`, { waitUntil: 'load', timeout: 60000 });
  await noHorizontalOverflow(page, 'checklist desktop 1440');

  // 初始进度
  const initial = await page.textContent('#rc-progress-text');
  check('checklist initial progress 0/20', initial.trim() === '0 / 20 tasks completed (0%)', initial);

  // Tab 切换
  await page.click('[data-tab="closing"]');
  await page.waitForTimeout(100);
  const closingVisible = await page.isVisible('#panel-closing');
  const openingHidden = await page.isHidden('#panel-opening');
  const closingProgress = (await page.textContent('#rc-progress-text')).trim();
  check('tab switch to Closing', closingVisible && openingHidden && closingProgress === '0 / 20 tasks completed (0%)', closingProgress);
  const hashAfterTab = await page.evaluate(() => location.hash);
  check('tab switch updates hash', hashAfterTab === '#closing-checklist', hashAfterTab);

  // 勾选 3 个任务
  const boxes = page.locator('#panel-closing input[data-check]');
  await boxes.nth(0).check();
  await boxes.nth(1).check();
  await boxes.nth(2).check();
  const after3 = (await page.textContent('#rc-progress-text')).trim();
  check('progress counts 3/20 (15%)', after3 === '3 / 20 tasks completed (15%)', after3);

  // localStorage 持久化（新开页面，同一 context 共享 storage）
  const page2 = await ctx.newPage();
  await page2.goto(`${BASE}/restaurant-checklist/`, { waitUntil: 'load', timeout: 60000 });
  const persistedTab = await page2.evaluate(() => document.querySelector('[role="tab"][aria-selected="true"]')?.dataset.tab);
  const persistedProgress = (await page2.textContent('#rc-progress-text')).trim();
  check('reload restores tab + ticks from localStorage', persistedTab === 'closing' && persistedProgress === '3 / 20 tasks completed (15%)', `${persistedTab} / ${persistedProgress}`);

  // 自定义任务添加
  await page2.click('#rc-add-toggle');
  await page2.fill('#rc-new-text', 'Water the patio plants');
  await page2.selectOption('#rc-new-role', 'boh');
  await page2.click('#rc-add-form button[type="submit"]');
  const customLi = page2.locator('#panel-closing .rc-task[data-custom="true"]');
  const customCount = await customLi.count();
  const progressCustom = (await page2.textContent('#rc-progress-text')).trim();
  check('custom task added (Kitchen & BOH)', customCount === 1 && progressCustom === '3 / 21 tasks completed (14%)', `${customCount} / ${progressCustom}`);

  // 空任务校验
  await page2.click('#rc-add-form button[type="submit"]');
  const errVisible = await page2.isVisible('#rc-new-err');
  check('empty custom task shows error', errVisible);
  await page2.fill('#rc-new-text', '');

  // 删除自定义任务
  await page2.click('#panel-closing [data-delete]');
  const customAfterDelete = await page2.locator('#panel-closing .rc-task[data-custom="true"]').count();
  const progressAfterDelete = (await page2.textContent('#rc-progress-text')).trim();
  check('custom task deleted', customAfterDelete === 0 && progressAfterDelete === '3 / 20 tasks completed (15%)', progressAfterDelete);

  // 角色筛选
  await page2.click('[data-tab="opening"]');
  await page2.click('[data-filter="foh"]');
  const fohVisible = await page2.locator('#panel-opening .rc-task:visible').count();
  const fohProgress = (await page2.textContent('#rc-progress-text')).trim();
  check('FOH filter shows only FOH tasks (10)', fohVisible === 10 && fohProgress === '0 / 10 tasks completed (0%)', `${fohVisible} / ${fohProgress}`);
  await page2.click('[data-filter="all"]');

  // Reset Shift：两步确认，勾选清空、自定义任务保留
  await page2.click('[data-tab="closing"]');
  await page2.locator('#panel-closing input[data-check]').nth(3).check();
  await page2.click('#rc-reset');
  const armedText = (await page2.textContent('#rc-reset')).trim();
  await page2.click('#rc-reset');
  const resetProgress = (await page2.textContent('#rc-progress-text')).trim();
  check('reset shift two-step clears ticks', armedText.includes('Click again') && resetProgress === '0 / 20 tasks completed (0%)', resetProgress);

  // 深链 hash 直达 Tab
  const page3 = await ctx.newPage();
  await page3.goto(`${BASE}/restaurant-checklist/#kitchen-cleaning-checklist`, { waitUntil: 'load', timeout: 60000 });
  const deepTab = await page3.evaluate(() => document.querySelector('[role="tab"][aria-selected="true"]')?.dataset.tab);
  const deepCount = await page3.locator('#panel-cleaning .rc-task:visible').count();
  check('deep link hash opens Kitchen Cleaning tab (24 tasks)', deepTab === 'cleaning' && deepCount === 24, `${deepTab} / ${deepCount}`);
  await page3.close();

  // 灯箱
  const shotBtn = page2.locator('[data-lightbox]').first();
  await shotBtn.scrollIntoViewIfNeeded();
  await shotBtn.click();
  const dialogOpen = await page2.evaluate(() => document.getElementById('rc-lightbox')?.open === true);
  const backBtnVisible = await page2.isVisible('[data-lightbox-back]');
  check('lightbox opens with Back to Checklist button', dialogOpen && backBtnVisible);
  await page2.click('[data-lightbox-back]');
  const dialogClosed = await page2.evaluate(() => !document.getElementById('rc-lightbox')?.open);
  check('Back to Checklist closes lightbox', dialogClosed);

  // 键盘 Tab 导航
  await page2.focus('[role="tab"][data-tab="closing"]');
  await page2.keyboard.press('ArrowRight');
  const kbTab = await page2.evaluate(() => document.querySelector('[role="tab"][aria-selected="true"]')?.dataset.tab);
  check('arrow key moves tab selection', kbTab === 'cleaning', kbTab);
  await page2.keyboard.press('ArrowLeft');

  // —— 截图 1：操作中状态（Opening tab，勾选 8 项 + 自定义任务 + 进度条）——
  await page2.click('[data-tab="opening"]');
  const openBoxes = page2.locator('#panel-opening input[data-check]');
  for (const idx of [0, 1, 2, 4, 10, 11, 12, 14]) await openBoxes.nth(idx).check();
  if (await page2.isHidden('#rc-new-text')) await page2.click('#rc-add-toggle');
  await page2.fill('#rc-new-text', 'Brew the iced tea and check the patio heaters');
  await page2.selectOption('#rc-new-role', 'foh');
  await page2.click('#rc-add-form button[type="submit"]');
  await page2.waitForTimeout(250);
  const tool = page2.locator('#checklist-tool');
  await page2.evaluate(() => document.getElementById('checklist-tool').scrollIntoView());
  await page2.waitForTimeout(200);
  await tool.screenshot({ path: join(shotDir, 'restaurant-checklist-progress.png') });

  // —— 截图 2：打印 / PDF 视图（Date/Time/Sign-Off）——
  await page2.emulateMedia({ media: 'print' });
  await page2.waitForTimeout(250);
  const printHeadVisible = await page2.isVisible('#rc-print-title');
  const navHidden = await page2.isHidden('nav.nav');
  const dateFilled = (await page2.textContent('#rc-print-date')).trim();
  const signVisible = await page2.isVisible('.rc-print-sign');
  check('print view: head visible, nav hidden, date auto-filled, sign-off visible', printHeadVisible && navHidden && dateFilled.length > 5 && signVisible, `date="${dateFilled}"`);
  await page2.locator('.rc-tool').screenshot({ path: join(shotDir, 'restaurant-checklist-print.png') });
  await page2.emulateMedia({ media: 'screen' });
  await page2.close();
  await page.close();
  await ctx.close();

  // ============ 计算器页面 ============
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx2.newPage();
  p.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));
  p.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    // 忽略外部资源加载失败（沙箱断网：stats beacon / GA 等），只计站内资源与 JS 错误
    const url = msg.location()?.url ?? '';
    if (url && !url.includes('127.0.0.1')) return;
    consoleErrors.push(`console: ${msg.text()}`);
  });

  // food cost
  await p.goto(`${BASE}/food-cost-calculator/`, { waitUntil: 'load', timeout: 60000 });
  await noHorizontalOverflow(p, 'food-cost desktop');
  check('food cost default 28.9%', (await p.textContent('#fc-pct')).trim() === '28.9%');
  await p.fill('#fc-cost', '7');
  await p.fill('#fc-price', '16');
  const fcPct = (await p.textContent('#fc-pct')).trim();
  const fcVerdict = (await p.textContent('#fc-verdict-txt')).trim();
  check('food cost math 43.8% danger', fcPct === '43.8%' && fcVerdict.includes('danger'), `${fcPct} — ${fcVerdict.slice(0, 60)}`);

  // bar pour cost
  await p.goto(`${BASE}/bar-pour-cost-calculator/`, { waitUntil: 'load', timeout: 60000 });
  await noHorizontalOverflow(p, 'bar-pour desktop');
  check('pour cost default 15.1%', (await p.textContent('#pc-pct')).trim() === '15.1%');
  await p.selectOption('#pc-category', 'draft');
  await p.waitForTimeout(120);
  const draftPct = (await p.textContent('#pc-pct')).trim();
  const draftBand = (await p.textContent('#pc-b-band')).trim();
  check('draft keg preset recalculates (20.7%, band 20–28%·24%)', draftPct === '20.7%' && draftBand === '20–28% · 24%', `${draftPct} / ${draftBand}`);
  await p.selectOption('#pc-category', 'wine');
  const winePct = (await p.textContent('#pc-pct')).trim();
  check('wine preset recalculates (29.6%)', winePct === '29.6%', winePct);

  // catering
  await p.goto(`${BASE}/catering-pricing-calculator/`, { waitUntil: 'load', timeout: 60000 });
  await noHorizontalOverflow(p, 'catering desktop');
  check('catering default quote $1,130.00', (await p.textContent('#cat-price')).trim() === '$1,130.00');
  check('catering per guest $22.60', (await p.textContent('#cat-b-ppg')).trim() === '$22.60');
  await p.fill('#cat-guests', '80');
  const cat80 = (await p.textContent('#cat-price')).trim();
  const cat80ppg = (await p.textContent('#cat-b-ppg')).trim();
  check('catering recalculates 80 guests ($1,494.29 / $18.68)', cat80 === '$1,494.29' && cat80ppg === '$18.68', `${cat80} / ${cat80ppg}`);

  // startup spreadsheet
  await p.goto(`${BASE}/restaurant-startup-costs-spreadsheet/`, { waitUntil: 'load', timeout: 60000 });
  await noHorizontalOverflow(p, 'startup desktop');
  check('startup default total $133,870', (await p.textContent('#ss-total')).trim() === '$133,870');
  const firstInput = p.locator('input[data-cost="legal-entity"]');
  await firstInput.fill('2000');
  const totalAfterEdit = (await p.textContent('#ss-total')).trim();
  check('startup edit updates total ($134,970)', totalAfterEdit === '$134,970', totalAfterEdit);
  await p.fill('#ss-add-name', 'Patio permit');
  await p.fill('#ss-add-cost', '350');
  await p.click('#ss-add-form button[type="submit"]');
  const customLineTotal = (await p.textContent('#ss-total')).trim();
  check('startup custom line adds ($135,355)', customLineTotal === '$135,355', customLineTotal);
  await p.click('[data-delete-custom]');
  check('startup custom line removes ($134,970)', (await p.textContent('#ss-total')).trim() === '$134,970');
  // contingency 滑杆改动会真实持久化——改回 10% 再继续，保证后续 reload 断言稳定
  await p.evaluate(() => {
    const el = document.getElementById('ss-contingency');
    el.value = '10';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await p.waitForTimeout(80);
  check('startup contingency back to 10%', (await p.textContent('#ss-total')).trim() === '$134,970');

  // food truck
  await p.goto(`${BASE}/how-much-does-a-food-truck-cost/`, { waitUntil: 'load', timeout: 60000 });
  await noHorizontalOverflow(p, 'food-truck desktop');
  check('food truck used preset $81,840', (await p.textContent('#ft-startup-total')).trim() === '$81,840');
  await p.click('[data-preset="new"]');
  const ftNew = (await p.textContent('#ft-startup-total')).trim();
  check('food truck new preset $153,890', ftNew === '$153,890', ftNew);
  await p.click('[data-ft-tab="rental"]');
  const rentalVisible = await p.isVisible('#ft-panel-rental');
  const rentalBig = (await p.textContent('#ft-rental-big')).trim();
  check('rental tab event mode $1,900', rentalVisible && rentalBig === '$1,900', rentalBig);
  await p.click('[data-rental-mode="lease"]');
  const leaseBig = (await p.textContent('#ft-rental-big')).trim();
  const leaseSub = (await p.textContent('#ft-rental-sub')).trim();
  check('lease mode $2,500 with contract total', leaseBig === '$2,500' && leaseSub.includes('$15,000'), `${leaseBig} — ${leaseSub.slice(0, 50)}`);

  // 持久化：startup 编辑后 reload 保留
  await p.goto(`${BASE}/restaurant-startup-costs-spreadsheet/`, { waitUntil: 'load', timeout: 60000 });
  const persistedTotal = (await p.textContent('#ss-total')).trim();
  check('startup edits persist after reload', persistedTotal === '$134,970', persistedTotal);

  // ============ 移动端 390px ============
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mp = await mctx.newPage();
  mp.on('pageerror', (e) => consoleErrors.push(`mobile pageerror: ${e.message}`));
  for (const path of ['/', '/restaurant-checklist/', '/food-cost-calculator/', '/bar-pour-cost-calculator/', '/catering-pricing-calculator/', '/restaurant-startup-costs-spreadsheet/', '/how-much-does-a-food-truck-cost/', '/more-tools/', '/cleaning/cleaning-estimate-calculator/']) {
    await mp.goto(`${BASE}${path}`, { waitUntil: 'load' });
    await noHorizontalOverflow(mp, `mobile 390 ${path}`);
  }
  // 移动端 checklist 关键交互
  await mp.goto(`${BASE}/restaurant-checklist/`, { waitUntil: 'load', timeout: 60000 });
  await mp.locator('#panel-opening input[data-check]').nth(0).check();
  const mobProgress = (await mp.textContent('#rc-progress-text')).trim();
  check('mobile checklist interaction works', mobProgress === '1 / 20 tasks completed (5%)', mobProgress);
  await mctx.close();

  // 桌面端 homepage / more-tools 溢出
  const ctx3 = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const p3 = await ctx3.newPage();
  await p3.goto(`${BASE}/`, { waitUntil: 'load', timeout: 60000 });
  await noHorizontalOverflow(p3, 'home desktop');
  await p3.goto(`${BASE}/more-tools/`, { waitUntil: 'load', timeout: 60000 });
  await noHorizontalOverflow(p3, 'more-tools desktop');
  const miniFoodCost = (await p3.evaluate(() => localStorage.removeItem('mst-recent'), undefined));
  await ctx3.close();

  check('zero console/page errors across all pages', consoleErrors.length === 0, consoleErrors.slice(0, 5).join(' | '));

  await browser.close();
  server.close();

  const fails = results.filter((r) => !r.ok);
  console.log(`\n=== E2E 验收: ${results.length - fails.length} PASS, ${fails.length} FAIL ===`);
  if (fails.length) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
