// Records the Zero-Day Cemetery demo video from the real local app (fresh synthetic seed).
// Frames come from the Chrome screencast; ffmpeg encodes them at a constant 30 fps.
// Captions, a pointer, and title/end cards are an overlay layer added for the video only.
// The script checks five on-screen values and stops the take if one is wrong or an expected
// element is missing. Caption text is fixed and is not compared with the screen.
//
// Usage (see docs/demo-storyboard.md, "Automated recording"):
//   1. API on a fresh database:  cd packages/server && env DATABASE_PATH=/tmp/zdc-video.sqlite PORT=8799 npx tsx src/index.ts
//   2. Web app against that API: cd packages/web && env ZDC_API_PROXY=http://127.0.0.1:8799 npx vite --host 127.0.0.1 --port 5179 --strictPort
//   3. node scripts/record-demo.mjs   (writes recordings/zero-day-cemetery-demo.mp4, .en.srt, chapters.json)
// Needs ffmpeg with libx264 and a Playwright Chromium (npx playwright install chromium).
// Optional env: ZDC_DEMO_URL, FFMPEG_PATH, ZDC_CHROMIUM_PATH, ZDC_ENCODER.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const BASE = process.env.ZDC_DEMO_URL || 'http://127.0.0.1:5179';
const OUT_DIR = fileURLToPath(new URL('../recordings', import.meta.url));
const VIDEO = `${OUT_DIR}/zero-day-cemetery-demo.mp4`;
const SRT = `${OUT_DIR}/zero-day-cemetery-demo.en.srt`;
const MARKS = `${OUT_DIR}/chapters.json`;
const FPS = 30;
const ENCODER = process.env.ZDC_ENCODER || 'libx264';
mkdirSync(OUT_DIR, { recursive: true });

const TITLE_CARD = `<div class="dc-wrap">
  <div class="dc-kicker">KIROWEEN 2026 · BUILT WITH KIRO</div>
  <div class="dc-title">Zero-Day Cemetery</div>
  <div class="dc-tag">Bury vulnerabilities before they rise.</div>
  <div class="dc-sub">Defensive vulnerability triage with a haunted cemetery interface,<br>where severity is never mistaken for exploitation.</div>
  <div class="dc-chips"><span>SYNTHETIC DEMO DATA</span><span>RUNS OFFLINE</span><span>NO SCANNING</span><span>NO EXPLOITS</span></div>
</div>`;

const END_CARD = `<div class="dc-wrap">
  <div class="dc-kicker">BUILT WITH KIRO</div>
  <div class="dc-cols">
    <pre class="dc-tree">.kiro/
├─ steering/  product.md · tech.md · structure.md
├─ specs/zero-day-cemetery/
│     requirements.md · design.md · tasks.md
├─ hooks/     evidence-integrity
│             test-after-spec-task
│             secret-guard-before-publish
└─ agents/    evidence-integrity-reviewer</pre>
    <ul class="dc-facts">
      <li>Steering rules became code and tests</li>
      <li>Spec: 57 acceptance criteria, design, tasks</li>
      <li>Hooks: evidence guard, test run, secret guard</li>
      <li>A custom agent reviews docs and UI copy</li>
      <li>242 automated tests, 15 fast-check properties</li>
    </ul>
  </div>
  <div class="dc-links">Try it: hy3yh.github.io/zero-day-cemetery<br>Code: github.com/HY3YH/zero-day-cemetery</div>
  <div class="dc-tag">Bury vulnerabilities before they rise.</div>
  <div class="dc-small">All data shown is synthetic. No scanning or exploitation is performed.</div>
</div>`;

function overlayInit() {
  const STYLE = `
#demo-overlay-root{position:fixed;inset:0;pointer-events:none;z-index:2147483647;font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
#demo-caption{position:absolute;left:50%;bottom:24px;transform:translateX(-50%);max-width:84%;padding:12px 24px;border-radius:14px;background:rgba(9,7,20,.9);border:1px solid rgba(214,255,154,.4);color:#f7f4ff;font-size:21px;font-weight:600;line-height:1.38;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.5);opacity:0;transition:opacity .35s ease}
#demo-caption.show{opacity:1}
#demo-cursor{position:absolute;left:0;top:0;width:28px;height:28px;transform:translate(-80px,-80px);transition:transform .5s cubic-bezier(.4,0,.2,1);filter:drop-shadow(0 2px 4px rgba(0,0,0,.7))}
.demo-ripple{position:absolute;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;border:3px solid #d5ff9a;animation:demo-ripple .6s ease-out forwards}
@keyframes demo-ripple{from{transform:scale(.4);opacity:.95}to{transform:scale(2.6);opacity:0}}
#demo-card{position:absolute;inset:0;display:none;align-items:center;justify-content:center;opacity:0;transition:opacity .6s ease;text-align:center;color:#f7f4ff;background:radial-gradient(900px 520px at 82% 0%,rgba(124,77,255,.3),transparent 60%),radial-gradient(800px 480px at 0% 100%,rgba(182,243,107,.11),transparent 60%),linear-gradient(180deg,#150f2a,#0b0816)}
#demo-card.show{opacity:1}
.dc-wrap{max-width:1080px;padding:0 40px}
.dc-kicker{font:700 15px/1.4 Menlo,monospace;letter-spacing:.14em;color:#b6f36b}
.dc-title{margin:14px 0 6px;font:500 80px/1.05 Georgia,"Times New Roman",serif;color:#f7f4ff;text-shadow:0 0 40px rgba(167,139,250,.4)}
.dc-tag{font:600 30px/1.3 Georgia,serif;color:#ffad6e;margin:8px 0 18px}
.dc-sub{font:500 21px/1.5 Inter,system-ui,sans-serif;color:#dcd6ec;margin:0 0 24px}
.dc-chips{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.dc-chips span{padding:9px 15px;border-radius:999px;border:1px solid rgba(214,255,154,.45);color:#d5ff9a;font:700 15px/1 Inter,system-ui,sans-serif;letter-spacing:.05em;background:rgba(182,243,107,.08)}
.dc-cols{display:grid;grid-template-columns:1.15fr 1fr;gap:34px;text-align:left;margin:20px 0 18px;align-items:center}
.dc-tree{margin:0;padding:18px 22px;border-radius:14px;background:rgba(9,7,20,.72);border:1px solid rgba(196,181,253,.28);font:500 15px/1.62 Menlo,monospace;color:#ece8f6;white-space:pre}
.dc-facts{margin:0;padding:0;list-style:none;display:grid;gap:12px}
.dc-facts li{position:relative;padding-left:28px;font:600 19px/1.4 Inter,system-ui,sans-serif;color:#f7f4ff}
.dc-facts li::before{content:"✓";position:absolute;left:0;color:#b6f36b}
.dc-links{font:600 19px/1.6 Menlo,monospace;color:#67e8c8;margin:4px 0 2px}
.dc-small{font:500 15px/1.4 Inter,system-ui,sans-serif;color:#a9a1c2}`;
  const CURSOR = '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M4 2l16 9.6-7.2 1.5-3.7 6.6z" fill="#ffffff" stroke="#120d24" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  const ensure = () => {
    let root = document.getElementById('demo-overlay-root');
    if (root) return root;
    root = document.createElement('div');
    root.id = 'demo-overlay-root';
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = `<style>${STYLE}</style><div id="demo-card"></div><div id="demo-caption"></div><div id="demo-cursor">${CURSOR}</div>`;
    (document.body || document.documentElement).appendChild(root);
    return root;
  };
  window.__demo = {
    caption(text) {
      ensure();
      const el = document.getElementById('demo-caption');
      if (text) { el.textContent = text; el.classList.add('show'); } else { el.classList.remove('show'); }
    },
    card(html, instant) {
      ensure();
      const el = document.getElementById('demo-card');
      if (html) {
        el.innerHTML = html;
        el.style.display = 'flex';
        if (instant) { el.style.transition = 'none'; el.classList.add('show'); requestAnimationFrame(() => { el.style.transition = ''; }); }
        else requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('show')));
      } else {
        el.classList.remove('show');
        setTimeout(() => { el.style.display = 'none'; }, 700);
      }
    },
    move(x, y) { ensure(); document.getElementById('demo-cursor').style.transform = `translate(${x - 4}px, ${y - 2}px)`; },
    ripple(x, y) {
      const root = ensure();
      const ring = document.createElement('div');
      ring.className = 'demo-ripple';
      ring.style.left = `${x}px`;
      ring.style.top = `${y}px`;
      root.appendChild(ring);
      setTimeout(() => ring.remove(), 700);
    },
  };
  document.addEventListener('DOMContentLoaded', ensure);
}

const browser = await chromium.launch(process.env.ZDC_CHROMIUM_PATH ? { executablePath: process.env.ZDC_CHROMIUM_PATH } : {});
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
await context.addInitScript(overlayInit);
const page = await context.newPage();
page.setDefaultTimeout(10_000);
await page.goto(`${BASE}/#/cemetery`);
await page.evaluate((html) => window.__demo.card(html, true), TITLE_CARD);
await page.waitForTimeout(500);

// ---------- recorder ----------
const ffmpeg = spawn(process.env.FFMPEG_PATH || 'ffmpeg', [
  '-hide_banner', '-loglevel', 'error', '-y',
  '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', 'pipe:0',
  // Chrome's JPEG frames are full-range BT.601; players and YouTube expect limited-range BT.709.
  '-vf', 'scale=1920:1080:flags=lanczos:in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p,setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709',
  ...(ENCODER === 'libx264' ? ['-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-profile:v', 'high'] : ['-c:v', ENCODER, '-b:v', '10M']),
  '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
  '-r', String(FPS), '-movflags', '+faststart', VIDEO,
], { stdio: ['pipe', 'ignore', 'inherit'] });
const ffmpegClosed = new Promise((resolve) => ffmpeg.on('close', resolve));
let firstTs = null;
let lastBuf = null;
let written = 0;
let received = 0;
let recording = true;
let writing = Promise.resolve();
const enqueue = (buf, count) => {
  writing = writing.then(async () => {
    for (let index = 0; index < count; index += 1) {
      if (!ffmpeg.stdin.write(buf)) await new Promise((resolve) => ffmpeg.stdin.once('drain', resolve));
    }
  });
};
const advance = (ts) => {
  const target = Math.floor((ts - firstTs) * FPS);
  if (target > written) { enqueue(lastBuf, target - written); written = target; }
};
const cdp = await context.newCDPSession(page);
cdp.on('Page.screencastFrame', ({ data, sessionId }) => {
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  if (!recording) return;
  const now = Date.now() / 1000;
  const buf = Buffer.from(data, 'base64');
  received += 1;
  if (firstTs === null) { firstTs = now; lastBuf = buf; return; }
  advance(now);
  lastBuf = buf;
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
await page.waitForTimeout(300);

// ---------- helpers ----------
const t = () => (firstTs === null ? 0 : Date.now() / 1000 - firstTs);
const captions = [];
const marks = [];
const mark = (name) => { marks.push({ t: t(), name }); console.log(`[${t().toFixed(1)}s] ${name}`); };
const hold = (ms) => page.waitForTimeout(ms);
async function caption(text) { captions.push({ t: t(), text }); await page.evaluate((value) => window.__demo.caption(value), text); }
async function say(text, ms) { await caption(text); await hold(ms); }
// Scrolls only when the target is outside the band that the caption bar leaves free.
async function scrollTo(locator, block = 'center', force = false) {
  const visible = await locator.first().evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return rect.top >= 64 && rect.bottom <= window.innerHeight - 130;
  });
  if (visible && !force) return;
  await locator.first().evaluate((el, value) => el.scrollIntoView({ behavior: 'smooth', block: value }), block);
  await hold(450);
  // Long smooth scrolls can outlast a fixed wait; read the box only once the target stops moving.
  let last = await locator.first().evaluate((el) => el.getBoundingClientRect().top);
  for (let check = 0; check < 14; check += 1) {
    await hold(90);
    const now = await locator.first().evaluate((el) => el.getBoundingClientRect().top);
    if (Math.abs(now - last) < 0.5) break;
    last = now;
  }
  await hold(120);
}
async function point(locator, block = 'center') {
  const target = locator.first();
  await scrollTo(target, block);
  const box = await target.boundingBox();
  if (!box) return null;
  const x = box.x + Math.min(box.width / 2, 170);
  const y = box.y + box.height / 2;
  await page.evaluate(([px, py]) => window.__demo.move(px, py), [x, y]);
  await hold(560);
  return { x, y, box };
}
async function tap(locator, block = 'center') {
  const spot = await point(locator, block);
  if (spot) await page.evaluate(([px, py]) => window.__demo.ripple(px, py), [spot.x, spot.y]);
  await locator.first().click(spot ? { position: { x: spot.x - spot.box.x, y: spot.y - spot.box.y } } : {});
  await hold(380);
}
async function typeInto(locator, text) {
  await tap(locator);
  await locator.first().fill('');
  await locator.first().pressSequentially(text, { delay: 28 });
  await hold(300);
}
const nav = (label) => page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('button', { name: label });
const graves = page.locator('[data-grave="true"]');
const dialog = page.getByRole('dialog');

// ---------- S0 title ----------
mark('Title');
await hold(4600);
await page.evaluate(() => window.__demo.card(null));
await page.evaluate(() => window.__demo.move(760, 330));
await hold(900);

// ---------- S1 cemetery ----------
mark('The living cemetery');
await point(page.getByTestId('synthetic-banner'));
await say('Every record in this demo is synthetic. CVE IDs use the fictional year 2099.', 4200);
await tap(page.getByRole('button', { name: 'Got it' }));
await caption(null);
await tap(page.locator('details.cem-legend > summary'));
await scrollTo(page.locator('.cem-legend-body'), 'center', true);
await say('How to read a grave: ornaments are decoration, and the legend maps each one to its rule.', 4800);
await caption(null);
await scrollTo(page.getByRole('heading', { name: 'Vulnerability graves' }), 'start', true);
await point(graves.first().locator('.tomb-metrics'));
await say('Each vulnerability is a tombstone. CVSS, EPSS, KEV, official state, and internal priority are printed on it as text.', 5800);
await caption(null);

// ---------- S2 CVE-2099-10131 ----------
mark('Severity is not exploitation');
await typeInto(page.getByPlaceholder('Search by CVE ID…'), '10131');
await point(graves.first());
await say('CVE-2099-10131: CVSS 10.0 and EPSS 99%.', 2000);
await tap(graves.first());
await hold(800);
await point(dialog.locator('.definition-grid > div', { hasText: 'CISA KEV' }));
await say('No KEV listing and no exploitation evidence, so it stays Watchlist, not Known Exploited.', 4800);
await point(dialog.locator('.priority-score-large'));
await say('Internal priority 48.32/100 is our own score, separate from CVSS and EPSS.', 4200);
await caption(null);
await page.keyboard.press('Escape');
await hold(700);

// ---------- S3 sort and CVE-2099-10399 ----------
mark('Low severity, high priority');
await page.getByPlaceholder('Search by CVE ID…').fill('');
await hold(200);
await scrollTo(page.getByRole('heading', { name: 'Vulnerability graves' }), 'start', true);
const sort = page.getByLabel('Sort graves by');
await point(sort, 'nearest');
await sort.selectOption({ label: 'CVSS score' });
await say('Sorting by CVSS changes the order, never an official state.', 3600);
await sort.selectOption({ label: 'Internal priority' });
await hold(200);
const secondLabel = await graves.nth(1).getAttribute('aria-label');
console.log('second grave by internal priority:', secondLabel);
if (!secondLabel?.startsWith('CVE-2099-10399')) throw new Error(`unexpected second grave: ${secondLabel}`);
await point(graves.nth(1));
await say('By internal priority, a low-severity record ranks second.', 2600);
await tap(graves.nth(1));
await hold(700);
await say('CVE-2099-10399: CVSS 1.7, yet Known Exploited.', 2400);
await point(dialog.locator('.definition-grid > div', { hasText: 'CISA KEV' }));
await say('A synthetic KEV flag, synthetic confirmed evidence, and an internet-exposed asset lift its internal priority to 80.56.', 5600);
await caption(null);
await page.keyboard.press('Escape');
await hold(600);

// ---------- S4 simulator ----------
mark('Zombie Outbreak Simulator');
await tap(nav('Zombie Outbreak Simulator'), 'nearest');
await hold(700);
await say('Zombie Outbreak Simulator: a deterministic what-if. Nothing is scanned or attacked.', 3600);
await tap(page.getByRole('button', { name: 'Run deterministic scenario' }));
// The page opens with a labeled preview; the caption must describe a computed run.
await page.getByText('Illustrative baseline preview').waitFor({ state: 'detached' });
await hold(700);
const heroText = await page.locator('.result-hero').innerText();
if (!/\b3\s*days\b/u.test(heroText) || !heroText.includes('97.8') || !heroText.includes('21 days')) throw new Error(`unexpected simulator result: ${heroText}`);
await point(page.locator('.result-hero'));
await say('Isolate, then patch: 3 days instead of 21, and 97.8% less modeled exposure.', 4400);
const strategy = page.locator('main select').first();
await point(strategy);
await strategy.selectOption('ACCELERATED_PATCH');
await tap(page.getByRole('button', { name: 'Run deterministic scenario' }));
await hold(800);
await point(page.locator('.chart-wrap'));
await say('Every result is labeled hypothetical. The same inputs always give the same output.', 4600);
await caption(null);

// ---------- S5 AI Gravedigger ----------
mark('AI Gravedigger');
await tap(nav('AI Gravedigger'), 'nearest');
await hold(700);
await caption('AI Gravedigger writes grounded briefs from validated record fields.');
const recordSelect = page.locator('main select').first();
const value = await recordSelect.locator('option', { hasText: 'CVE-2099-10131' }).first().getAttribute('value');
if (!value) throw new Error('CVE-2099-10131 is not in the Gravedigger record list');
await point(recordSelect);
await recordSelect.selectOption(value);
await tap(page.locator('.mode-picker label').filter({ hasText: /^\s*Evidence\s*$/u }));
await tap(page.getByRole('button', { name: 'Generate grounded analysis' }));
await hold(1000);
await point(page.locator('.ai-answer-meta'));
await say('It runs a deterministic local provider. No API key, no network.', 3800);
await point(page.getByText('Known exploitation is not established').first());
await say('It restates the record and says plainly that exploitation is not established.', 4400);
await caption(null);

// ---------- S6 Patch Necromancer ----------
mark('Patch Necromancer');
await tap(nav('Patch Necromancer'), 'nearest');
await hold(800);
await say('Patch Necromancer enforces the remediation lifecycle.', 1200);
await tap(page.locator('.task-card', { hasText: 'CVE-2099-10019' }));
await tap(page.getByRole('button', { name: 'Start work' }));
await hold(400);
await tap(page.getByRole('button', { name: 'Send to verification' }));
await hold(400);
await caption('Pass or fail, a verification result needs written evidence.');
await typeInto(page.getByRole('textbox', { name: /Verification evidence/u }), 'Synthetic regression test failed.');
await tap(page.getByRole('button', { name: 'Verification failed · reopen' }));
await hold(700);
await point(page.locator('.task-detail-body dl div', { hasText: 'Official state' }));
await say('A failed verification reopens the record instead of hiding it.', 3800);
await caption('Back to work, then a second verification.');
await tap(page.getByRole('button', { name: 'Return to work' }));
await hold(400);
await tap(page.getByRole('button', { name: 'Send to verification' }));
await hold(400);
await typeInto(page.getByRole('textbox', { name: /Verification evidence/u }), 'Synthetic inventory shows the fixed build.');
await tap(page.getByRole('button', { name: 'Verification succeeded' }));
await hold(700);
await point(page.locator('.task-detail-body dl div', { hasText: 'Official state' }));
await say('Verified, so the official state is now Remediated. Every change adds an audit event.', 4600);
await caption(null);

// ---------- S7 cemetery after, audit trail ----------
mark('Audit trail');
await tap(nav('Cemetery Overview'), 'nearest');
await hold(700);
await typeInto(page.getByPlaceholder('Search by CVE ID…'), '10019');
await point(graves.first().locator('.tomb-official'));
await say('Back in the cemetery, the grave now reads Remediated.', 2700);
await caption(null);
await tap(nav('Reports'), 'nearest');
await hold(700);
const newestAudit = page.locator('table tbody tr').first();
const newestText = await newestAudit.innerText();
if (!newestText.includes('CVE-2099-10019') || !newestText.includes('REMEDIATED')) throw new Error(`newest audit row is not the 10019 closure: ${newestText}`);
await point(newestAudit.locator('.audit-detail'));
await say('The audit trail keeps each transition and the resulting official state.', 4300);
await caption(null);

// ---------- S8 settings ----------
mark('Settings');
await tap(nav('Settings'), 'nearest');
await hold(700);
await tap(page.locator('.toggle-row', { hasText: 'Ghost commentary' }));
const humorStillOn = await page.getByRole('checkbox', { name: /Ghost commentary/u }).isChecked();
if (humorStillOn) throw new Error('Ghost commentary toggle did not switch off');
await say('Humor and motion are optional. Turning them off changes no state, score, or label.', 4600);
await caption(null);

// ---------- S9 end card ----------
mark('Built with Kiro');
await page.evaluate(() => window.__demo.move(-80, -80));
await page.evaluate((html) => window.__demo.card(html), END_CARD);
await hold(7600);
const endCardTime = t();

// ---------- finish ----------
recording = false;
await cdp.send('Page.stopScreencast').catch(() => {});
advance(Date.now() / 1000);
await writing;
ffmpeg.stdin.end();
const exitCode = await ffmpegClosed;
await browser.close();

const duration = written / FPS;
const stamp = (seconds) => {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = String(Math.floor(ms / 3_600_000)).padStart(2, '0');
  const m = String(Math.floor((ms % 3_600_000) / 60_000)).padStart(2, '0');
  const s = String(Math.floor((ms % 60_000) / 1000)).padStart(2, '0');
  return `${h}:${m}:${s},${String(ms % 1000).padStart(3, '0')}`;
};
const entries = [{ start: 0, stop: marks[1].t, text: 'Zero-Day Cemetery. Bury vulnerabilities before they rise.' }];
captions.forEach((item, index) => {
  if (!item.text) return;
  const next = captions[index + 1];
  entries.push({ start: item.t, stop: next ? next.t : endCardTime, text: item.text });
});
entries.push({ start: marks.at(-1).t, stop: duration, text: 'Built with Kiro. All data shown is synthetic.' });
writeFileSync(SRT, entries.map((entry, index) => `${index + 1}\n${stamp(entry.start)} --> ${stamp(entry.stop)}\n${entry.text}\n`).join('\n'));
writeFileSync(MARKS, JSON.stringify(marks.map((item) => ({ ...item, t: Number(item.t.toFixed(2)) })), null, 2));
console.log(`ffmpeg exit ${exitCode}; frames received ${received}; frames written ${written}; duration ${duration.toFixed(1)} s`);
console.log(`video: ${VIDEO}`);
console.log(`captions: ${SRT} (${entries.length} entries)`);
