/**
 * 视觉验证:用系统 Edge 无头模式走真实流程截图(桌面 + 手机)。
 * 需先启动服务:node server.js
 * 用法:node tools/visual-check.js [输出目录]
 */
const path = require('path');
const fs = require('fs');
const puppeteer = require('puppeteer-core');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = process.env.SGS_URL || 'http://localhost:3000';
const OUT = process.argv[2] || path.join(process.env.TEMP || require('os').tmpdir(), 'qwenwork', 'sgs-shots');
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function shoot(page, name) {
  const f = path.join(OUT, name + '.png');
  await page.screenshot({ path: f });
  console.log('shot', name);
  return f;
}

async function playFlow(browser, label, viewport, mobile) {
  const page = await browser.newPage();
  await page.setViewport(viewport);
  if (mobile) {
    await page.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1');
  }
  page.on('pageerror', (e) => console.log(`[${label}] pageerror:`, e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log(`[${label}] console:`, m.text()); });

  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await sleep(400);
  await shoot(page, `${label}-1-home`);

  // 创建房间
  await page.type('#input-name', '视觉测试');
  await page.click('#btn-create');
  await page.waitForSelector('#screen-room.active', { timeout: 8000 });
  await sleep(300);

  // 加 5 个 AI
  for (let i = 0; i < 5; i++) { await page.click('#btn-ai-plus'); await sleep(120); }
  await shoot(page, `${label}-2-room`);

  // 开始 → 选将
  await page.click('#btn-start');
  await page.waitForSelector('#modal-hero.show', { timeout: 8000 });
  await sleep(500);
  await shoot(page, `${label}-3-pick`);

  // 选第一个武将
  await page.evaluate(() => {
    const el = document.querySelector('#hero-options .hero-card:not(.taken)');
    if (el) el.click();
  });
  await page.waitForSelector('#screen-game.active', { timeout: 15000 });
  await sleep(1200);
  await shoot(page, `${label}-4-game`);

  // 武将详情弹窗
  await page.evaluate(() => {
    const el = document.querySelector('#seat-ring .seat:not(.is-me) [data-info-hero]');
    if (el) el.click();
  });
  await sleep(400);
  await shoot(page, `${label}-5-hero-info`);
  await page.evaluate(() => document.querySelector('#btn-info-close').click());

  // 手牌详情
  await page.evaluate(() => {
    const el = document.querySelector('#hand-row .card .c-info');
    if (el) el.click();
  });
  await sleep(400);
  await shoot(page, `${label}-6-card-info`);
  await page.evaluate(() => document.querySelector('#btn-info-close').click());

  // 等到自己回合(最多 60s),截操作界面
  try {
    await page.waitForFunction(() => {
      const g = window.SGS && window.SGS.state.game;
      return g && g.pending && g.pending.kind === 'turn';
    }, { timeout: 60000 });
    await sleep(400);
    await shoot(page, `${label}-7-myturn`);
    // 点一张手牌看出牌交互
    await page.evaluate(() => {
      const el = document.querySelector('#hand-row .card');
      if (el) el.click();
    });
    await sleep(300);
    await shoot(page, `${label}-8-select`);
  } catch (e) {
    console.log(`[${label}] 未等到自己回合:`, e.message);
  }

  await page.close();
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1'],
  });
  try {
    await playFlow(browser, 'desktop', { width: 1280, height: 800 }, false);
    await playFlow(browser, 'mobile', { width: 390, height: 844, isMobile: true, hasTouch: true }, true);
    await playFlow(browser, 'small', { width: 360, height: 640, isMobile: true, hasTouch: true }, true);
  } finally {
    await browser.close();
  }
  console.log('截图输出目录:', OUT);
})();