#!/usr/bin/env node
/*
 * L2DMZ 無頭驗收測試：對「已用 l2dmz_import.py --install-plugin --demo-event 匯入」的 MZ 專案跑一輪。
 *
 * 安裝（一次）：mkdir -p ~/mzrunner && cd ~/mzrunner && npm init -y && npm i @sparticuz/chromium puppeteer-core
 * 用法：NODE_PATH=~/mzrunner/node_modules node l2dmz_headless_test.js <MZ專案> <輸出資料夾> --id=<素材ID>
 *
 * 檢查：標題→新遊戲→地圖；啟動 L2DMZ_demo_<id> 事件；立繪載入並淡入；對話吐字時對嘴、停字時閉嘴；
 *       換表情；隱藏；雙槽位＋說話者暗化；開選單再回地圖後立繪還原；不存在的 ID 會報清楚的錯；
 *       全程 0 個非預期 JS 錯誤。產出截圖與 report.json，結束碼 0＝通過。
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const pos = args.filter((a) => !a.startsWith('--'));
const opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v === undefined ? true : v]; }));
if (!pos[0] || !opt.id) { console.error('用法：node l2dmz_headless_test.js <MZ專案> [輸出] --id=<素材ID> [--timeout=SEC]'); process.exit(2); }
const ROOT = path.resolve(pos[0]);
const OUT = path.resolve(pos[1] || './l2dmz_test_out');
const ID = opt.id;
const TIMEOUT = (Number(opt.timeout) || 60) * 1000;
fs.mkdirSync(OUT, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.css': 'text/css', '.png': 'image/png', '.ogg': 'audio/ogg', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.otf': 'font/otf', '.wasm': 'application/wasm', '.moc3': 'application/octet-stream' };
const startServer = () => new Promise((resolve) => {
  const srv = http.createServer((req, res) => {
    let p;
    try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400); return res.end(); }
    const file = path.join(ROOT, p === '/' ? 'index.html' : p);
    if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
      res.end(buf);
    });
  });
  srv.listen(0, '127.0.0.1', () => resolve(srv));
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let chromium = require('@sparticuz/chromium'); if (chromium.default) chromium = chromium.default;
  let puppeteer = require('puppeteer-core'); if (!puppeteer.launch && puppeteer.default) puppeteer = puppeteer.default;
  const srv = await startServer();
  const url = `http://127.0.0.1:${srv.address().port}/index.html`;
  const report = { project: ROOT, id: ID, steps: [], consoleErrors: [], expectedErrors: [], pageErrors: [], requestFailures: [] };
  let failed = false;
  const step = (name, ok, extra) => { report.steps.push(Object.assign({ name, ok }, extra || {})); console.log(`${ok ? '✓' : '✗'} ${name}${extra ? ' ' + JSON.stringify(extra) : ''}`); if (!ok) failed = true; };

  const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: chromium.args.concat(['--autoplay-policy=no-user-gesture-required']), headless: true, defaultViewport: { width: 816, height: 624 } });
  const page = await browser.newPage();
  const IGNORE = [/Permissions policy violation: unload is not allowed/];
  const EXPECTED = [/__l2dmz_missing_test__/].concat(opt['expect-no-core'] ? [/Cubism Core 沒有安裝/] : []);
  page.on('console', (m) => { if (m.type() !== 'error' || IGNORE.some((r) => r.test(m.text()))) return; (EXPECTED.some((r) => r.test(m.text())) ? report.expectedErrors : report.consoleErrors).push(m.text()); });
  page.on('pageerror', (e) => report.pageErrors.push(String((e && e.stack) || e)));
  let expected404 = 0;
  page.on('response', (r) => { if (r.status() < 400) return; if (/__l2dmz_missing_test__/.test(r.url()) || (opt['expect-no-core'] && /live2dcubismcore/.test(r.url()))) expected404++; else report.requestFailures.push(r.url() + ' HTTP ' + r.status()); });
  await page.evaluateOnNewDocument(() => {
    const t = setInterval(() => { if (window.StorageManager) { StorageManager.saveObject = () => Promise.resolve(); clearInterval(t); } }, 1);
  });

  const waitFor = async (desc, fn, arg, ms) => {
    try { await page.waitForFunction(fn, { timeout: ms || TIMEOUT, polling: 50 }, arg); return true; } catch (e) { step(desc, false, { error: 'timeout' }); return false; }
  };
  const press = async (key, ms = 120) => { await page.keyboard.down(key); await sleep(ms); await page.keyboard.up(key); await sleep(80); };
  const info = () => page.evaluate(() => window.L2DMZ && L2DMZ.debugInfo());
  const shot = (n) => page.screenshot({ path: path.join(OUT, n) });
  const msgState = () => page.evaluate(() => { const w = SceneManager._scene._messageWindow; return { open: w.isOpen(), printing: !!w._textState, pause: w.pause }; });

  try {
    await page.goto(url, { waitUntil: 'load', timeout: TIMEOUT });
    if (!(await waitFor('標題畫面', () => window.SceneManager && SceneManager._scene && SceneManager._scene.constructor.name === 'Scene_Title' && SceneManager._scene._commandWindow && SceneManager._scene._commandWindow.isOpen() && !SceneManager.isSceneChanging()))) throw new Error('stop');
    step('插件已載入', await page.evaluate(() => !!window.L2DMZ && !!L2DMZ.backends.static));
    await page.evaluate(() => SceneManager._scene._commandWindow.selectSymbol('newGame'));
    await press('Enter');
    if (!(await waitFor('進入地圖', () => SceneManager._scene && SceneManager._scene.constructor.name === 'Scene_Map' && SceneManager._scene.isReady() && !SceneManager.isSceneChanging() && !SceneManager._scene.isFading()))) throw new Error('stop');
    await sleep(500);

    // 0. 入口 A 沒有 Cubism Core 時：確認報錯清楚、pixi-live2d-display 能在這版 PixiJS 上載入
    if (opt['expect-no-core']) {
      const r = await page.evaluate((id) => new Promise((res) => {
        L2DMZ.show('center', id, { fade: 0 });
        const t = setInterval(() => {
          if (L2DMZ.isLoading()) return;
          clearInterval(t);
          const e = L2DMZ.takeError();
          L2DMZ.hide('', 0);
          // 這個程式庫一載入就要求 Live2DCubismCore 存在：放一個只有空殼的替身讓它完成載入，只為了檢查它能不能掛上 MZ 的 PIXI。
          // 替身不能畫任何模型；真的顯示要使用者自備 Core。檢查完就拿掉替身。
          window.Live2DCubismCore = { Version: { csmGetVersion: () => 0x04020000 }, Logging: { csmSetLogFunction() {} }, Moc: {}, Model: {}, Utils: {} };
          const s = document.createElement('script');
          s.src = 'js/libs/pixi-live2d-display-0.3.1.cubism4.min.js';
          s.onload = () => { const out = ({ err: e && e.message, pixi: PIXI.VERSION, lib: !!(PIXI.live2d && PIXI.live2d.Live2DModel), keys: PIXI.live2d ? Object.keys(PIXI.live2d).length : 0, from: !!(PIXI.live2d && PIXI.live2d.Live2DModel && PIXI.live2d.Live2DModel.from),
            extendsContainer: !!(PIXI.live2d && PIXI.live2d.Live2DModel && PIXI.live2d.Live2DModel.prototype instanceof PIXI.Container) }); delete window.Live2DCubismCore; res(out); };
          s.onerror = () => res({ err: e && e.message, lib: false, loadFail: true });
          document.body.appendChild(s);
        }, 20);
      }), ID);
      step('沒有 Cubism Core 時報清楚的錯', !!r.err && /Cubism Core 沒有安裝/.test(r.err), { message: r.err });
      step('pixi-live2d-display 0.3.1 在 MZ 的 PixiJS 上載入（Core 用替身）', r.lib && r.from && r.extendsContainer, { pixi: r.pixi, exports: r.keys });
      await sleep(300);
      throw new Error('stop');
    }

    // 1. 啟動測試事件
    const evId = await page.evaluate((id) => { const e = $gameMap.events().find((ev) => ev.event().name === 'L2DMZ_demo_' + id); if (!e) return 0; e.start(); return e.eventId(); }, ID);
    step('找到測試事件', evId > 0, { eventId: evId });
    if (!evId) throw new Error('stop');
    if (await waitFor('立繪載入', () => { const i = L2DMZ.debugInfo(); return i.slots.center && i.pending === 0; })) {
      // 吐字期間取樣對嘴
      let talkSeen = false;
      for (let k = 0; k < 40 && !talkSeen; k++) { const i = await info(); if (i.slots.center && i.slots.center.talking) talkSeen = true; await sleep(25); }
      await waitFor('第一句出現', () => SceneManager._scene._messageWindow.isOpen() && SceneManager._scene._messageWindow.pause);
      await sleep(400);
      const i1 = await info();
      await shot('04_show_talk_done.png');
      step('淡入完成', i1.slots.center.alpha === 1, { alpha: i1.slots.center.alpha });
      step('吐字時對嘴', talkSeen);
      step('停字後閉嘴', i1.slots.center.talking === false);
      step('說話者存檔狀態', i1.saved.speaker === 'center' && i1.saved.slots.center.id === ID, i1.saved);
      await press('Enter');
      await waitFor('第二句', () => { const w = SceneManager._scene._messageWindow; return w.isOpen() && w.pause && L2DMZ.debugInfo().slots.center; });
      await sleep(300);
      const i2 = await info();
      await shot('05_expression.png');
      step('換表情', i2.slots.center.expression !== undefined && i2.saved.slots.center.expression !== 'default', { expression: i2.slots.center.expression });
      await press('Enter');
      await waitFor('隱藏立繪', () => !L2DMZ.debugInfo().slots.center && !$gameMap.isEventRunning());
      step('事件結束且立繪移除', true);
    }

    // 2. 雙槽位＋說話者暗化
    await page.evaluate((id) => { L2DMZ.show('left', id, { fade: 0 }); L2DMZ.show('right', id, { fade: 0, expression: 'smile' }); }, ID);
    await waitFor('雙槽位載入', () => { const i = L2DMZ.debugInfo(); return i.slots.left && i.slots.right && i.pending === 0; });
    await page.evaluate(() => L2DMZ.setSpeaker('left'));
    await sleep(600);
    const i3 = await info();
    await shot('06_two_slots_dim.png');
    step('說話者高亮、另一側暗化', i3.slots.left.brightness === 1 && Math.abs(i3.slots.right.brightness - 0.6) < 0.05, { left: i3.slots.left.brightness, right: i3.slots.right.brightness });

    // 2b. 視線、動作、移動（不報錯、狀態有存）
    await page.evaluate(() => { L2DMZ.setGaze('left', 1, 0.5); L2DMZ.playMotion('left', 'hop'); L2DMZ.playMotion('right', 'poke'); L2DMZ.move('right', 600, 624, 0.5, 10); });
    await sleep(700);
    const i3b = await info();
    step('視線／動作／移動', JSON.stringify(i3b.saved.slots.left.gaze) === '[1,0.5]' && Math.abs(i3b.slots.right.scale - 0.5) < 0.01 && i3b.slots.right.x === 600, { gaze: i3b.saved.slots.left.gaze, right: { x: i3b.slots.right.x, scale: i3b.slots.right.scale } });
    await shot('06b_gaze_move.png');

    // 3. 開選單回地圖：立繪還原
    await press('Escape');
    await waitFor('進選單', () => SceneManager._scene.constructor.name === 'Scene_Menu' && !SceneManager.isSceneChanging());
    await sleep(300);
    await press('Escape');
    await waitFor('回地圖', () => SceneManager._scene.constructor.name === 'Scene_Map' && !SceneManager.isSceneChanging() && SceneManager._scene.isReady());
    await waitFor('立繪還原', () => { const i = L2DMZ.debugInfo(); return i.slots.left && i.slots.right && i.pending === 0; });
    await sleep(600);
    const i4 = await info();
    await shot('07_after_menu.png');
    step('選單往返後還原（含表情、暗化）', i4.slots.right.expression === 'smile' && Math.abs(i4.slots.right.brightness - 0.6) < 0.05, { right: i4.slots.right });
    await page.evaluate(() => L2DMZ.hide('', 0));
    await sleep(200);

    // 4. 錯誤處理：不存在的 ID 要報清楚的錯
    const errMsg = await page.evaluate(() => new Promise((res) => {
      L2DMZ.show('center', '__l2dmz_missing_test__', { fade: 0 });
      const t = setInterval(() => { if (!L2DMZ.isLoading()) { clearInterval(t); const e = L2DMZ.takeError(); L2DMZ.hide('', 0); res(e ? e.message : null); } }, 20);
    }));
    step('缺素材時報清楚的錯', !!errMsg && /l2dmz/.test(errMsg), { message: errMsg });
  } catch (e) {
    if (e.message !== 'stop') step('執行例外', false, { error: String(e.message || e) });
  }

  // 缺素材測試故意造成的 404，瀏覽器會另記一行不含網址的 console 錯誤，扣掉同樣次數
  for (let k = 0; k < expected404; k++) { const j = report.consoleErrors.findIndex((t) => /Failed to load resource: .*404/.test(t)); if (j >= 0) report.expectedErrors.push(report.consoleErrors.splice(j, 1)[0]); }
  const engineErr = await page.evaluate(() => { const el = document.getElementById('errorPrinter'); return el && el.innerText.trim() ? el.innerText.trim() : null; }).catch(() => null);
  if (engineErr) step('引擎錯誤畫面', false, { text: engineErr });
  step('0 個非預期 JS 錯誤', !report.consoleErrors.length && !report.pageErrors.length && !report.requestFailures.length,
    { console: report.consoleErrors.length, page: report.pageErrors.length, http: report.requestFailures.length });
  report.passed = !failed;
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log((failed ? '失敗' : '全部通過') + '，報告：' + path.join(OUT, 'report.json'));
  if (report.consoleErrors.length) console.log(report.consoleErrors.join('\n'));
  if (report.pageErrors.length) console.log(report.pageErrors.join('\n'));
  await browser.close(); srv.close();
  process.exit(failed ? 1 : 0);
})();
