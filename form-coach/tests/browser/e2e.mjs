// Headless Chrome check: page loads, pose model loads, fake camera (real squat video) gets counted,
// workout flow runs and ends in a summary. Usage: node e2e.mjs <baseUrl> <y4m>
import puppeteer from 'puppeteer-core';
const [base = 'http://localhost:8765/', y4m] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`); };

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required',
    '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist', ...(y4m ? [`--use-file-for-fake-video-capture=${y4m}`] : [])],
});
const page = await browser.newPage();
await page.setViewport({ width: 430, height: 932, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(base, { waitUntil: 'networkidle0' });
check('page loads with setup screen', await page.$eval('#startBtn', (b) => b.textContent.includes('Start')));
check('plan info rendered', (await page.$eval('#planInfo', (e) => e.textContent)).includes('3 rounds'));

// practice squats with the real squat video as the camera
await page.click('details summary');
await page.click('.practice button[data-move="squat"]');
const t0 = Date.now();
await page.waitForFunction(() => window.__formCoach && 'modelReady' in window.__formCoach, { timeout: 90000 });
const mc = await page.evaluate(() => window.__formCoach);
check('pose model loads', mc.modelReady, JSON.stringify(mc) + ` in ${Date.now() - t0} ms`);
await sleep(4000);
const seen = await page.evaluate(() => { const S = window.__formCoachDebug.S; return { hasLms: !!S.lastLms, fps: S.fps }; });
check('person detected in camera frames', seen.hasLms, JSON.stringify(seen));
await page.screenshot({ path: 'shot-practice.png' });
const startReps = await page.evaluate(() => window.__formCoachDebug.S.counter.reps);
await sleep(Number(process.env.WATCH_MS || 22000));
const info = await page.evaluate(() => { const S = window.__formCoachDebug.S; return { reps: S.counter.reps, fps: S.fps, cue: document.querySelector('#cue').textContent, warn: document.querySelector('#frameWarn').className }; });
console.log('practice squat:', JSON.stringify({ startReps, ...info }));
check('squats counted from real video', info.reps - startReps >= 2, `reps=${info.reps}`);
await page.screenshot({ path: 'shot-practice2.png' });
await page.click('#stopBtn');
check('practice ends in summary', await page.$eval('#summary', (e) => !e.classList.contains('hidden')));
await page.click('#againBtn');

// workout flow: start, check HUD, skip through everything, summary
await page.click('#startBtn');
await sleep(500);
check('workout starts on warm-up', (await page.$eval('#segLabel', (e) => e.textContent)).includes('Warm-up'));
await page.click('#skipBtn'); await sleep(300);
check('skip -> kettlebell swing round 1', (await page.$eval('#segLabel', (e) => e.textContent)) === 'Kettlebell swing' && (await page.$eval('#segSub', (e) => e.textContent)) === 'Round 1 of 3');
await page.click('#pauseBtn'); const tA = await page.$eval('#timer', (e) => e.textContent); await sleep(2200);
const tB = await page.$eval('#timer', (e) => e.textContent);
check('pause freezes timer', tA === tB, `${tA} ${tB}`);
await page.click('#pauseBtn');
await page.screenshot({ path: 'shot-workout.png' });
const n = await page.evaluate(() => window.__formCoachDebug.S.plan.length);
for (let i = 1; i < n; i++) { await page.click('#skipBtn'); await sleep(40); }
await sleep(500);
check('workout ends in summary table', await page.$eval('#summary', (e) => !e.classList.contains('hidden') && e.querySelectorAll('tr').length >= 6));
await page.screenshot({ path: 'shot-summary.png' });
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const fails = results.filter((r) => !r.ok).length;
console.log(`${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
