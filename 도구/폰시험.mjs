// 섬꾸 폰 자동 시험: node 도구/폰시험.mjs
// 폰 화면 크기(iPhone 13 390×664, 작은 안드로이드 폭 320)로 핵심 흐름을 자동으로 눌러 보고, 통과/실패와 화면 사진을 남겨요.
// - 매번 빈 브라우저(새 프로필)에서 시작해요. 내 섬·내 저장소는 절대 건드리지 않아요 (이 시험 안에서만 쓰는 임시 주소·임시 저장소).
// - 이 시험은 고치지 않고 "지금 상태"만 알려 줘요. 실패한 항목은 사진으로 어느 화면에서 왜 실패했는지 볼 수 있어요.
// - 필요한 것: playwright (없으면 안내만 하고 끝나요. 설치는 직접 해 주세요)
// 옵션: --only=a,b,c   (예: --only=a,d  → 일부 흐름만)   --phone=iphone | small | iphone_land | small_land (쉼표로 여러 개)
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, '도구', '폰시험_결과');
const arg = n => (process.argv.find(a => a.startsWith('--' + n + '=')) || '').split('=')[1] || '';
const ONLY = arg('only') ? arg('only').split(',') : null, PHONE = arg('phone');

let chromium;
try { chromium = createRequire(import.meta.url)('playwright').chromium; }
catch {
  console.log('playwright 가 없어서 폰 시험을 못 돌려요. 아래 순서로 설치한 뒤 다시 실행해 주세요 (설치는 직접 해 주세요):');
  console.log('  1) npm install --no-save playwright');
  console.log('  2) npx playwright install chromium');
  console.log('  3) node 도구/폰시험.mjs');
  process.exit(2);
}

const PHONES = [
  { id: 'iphone', name: 'iPhone 13 (390×664)', w: 390, h: 664, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1' },
  { id: 'small', name: '작은 안드로이드 (320×568)', w: 320, h: 568, ua: 'Mozilla/5.0 (Linux; Android 10; SM-A105F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36' },
  { id: 'iphone_land', name: 'iPhone 13 가로 (750×336)', w: 750, h: 336, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1' },
  { id: 'small_land', name: '작은 안드로이드 가로 (568×320)', w: 568, h: 320, ua: 'Mozilla/5.0 (Linux; Android 10; SM-A105F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36' },
].filter(p => !PHONE || PHONE.split(',').includes(p.id));

/* ---------- 이 폴더를 임시 주소로 열어 주는 작은 서버 (내 저장 서버·내 섬과 무관) ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.md': 'text/plain; charset=utf-8' };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent((q.url || '/').split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root + path.sep) || /(^|[\\/])(옮기기|섬저장소|테스트사진|\.git|분석서버_토큰)/.test(p.slice(1)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end('no'); }
  r.setHeader('content-type', MIME[path.extname(f)] || 'application/octet-stream'); r.setHeader('cache-control', 'no-store'); fs.createReadStream(f).pipe(r);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + server.address().port + '/';

fs.rmSync(outDir, { recursive: true, force: true }); fs.mkdirSync(outDir, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'seomkku-phone-'));
const browser = await chromium.launch();

/* ---------- 결과 기록 ---------- */
const results = [];   // { phone, id, name, ok, why, shot }
const KNOWN_404 = /\/(%EC%97%90%EC%85%8B|에셋)\//;   // 에셋/자연팩 폴더는 저장소에 없는 선택 사항(없으면 불러오기 실패만 떠요): 알려진 예외
async function record(ph, id, name, fn, page) {
  let ok = false, why = '', shot = '';
  try { const r = await fn(); ok = r === true || (r && r.ok === true); why = ok ? '' : (r && r.why) || '조건을 못 채웠어요'; if (r && r.ok && r.note) why = r.note; }
  catch (e) { why = '시험 중 오류: ' + String(e && e.message || e).split('\n')[0]; }
  if (page) { shot = path.join(outDir, `${ph.id}_${id}_${ok ? '통과' : '실패'}.png`); try { await page.screenshot({ path: shot }); } catch { shot = ''; } }
  results.push({ phone: ph.name, id, name, ok, why, shot });
  console.log(`  ${ok ? '✔' : '✘'} [${id}] ${name}${why ? ' — ' + why : ''}`);
}

/* ---------- 도우미 ---------- */
async function newCtx(ph) {
  const ctx = await browser.newContext({ viewport: { width: ph.w, height: ph.h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, userAgent: ph.ua, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block' });
  await ctx.route('**/config.js', r => r.fulfill({ contentType: 'text/javascript', body: "window.SEOMKKU_CONFIG={aiMode:'off'};" }));   // AI 연결 끔 → 체험판 건물 (돈·키 안 씀)
  await ctx.route('**/trial_buildings.json', r => r.fulfill({ path: path.join(root, 'play', 'trial_buildings.json'), contentType: 'application/json' }));
  return ctx;
}
async function openPage(ctx, url, errs) {
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push('페이지 오류: ' + String(e.message || e).split('\n')[0]));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('콘솔 오류: ' + m.text().slice(0, 120)); });
  p.on('response', r => { if (r.status() >= 400 && !KNOWN_404.test(r.url())) errs.push(`${r.status()} ${r.url().replace(BASE, '/')}`); });
  await p.goto(BASE + url); return p;
}
const booted = p => p.waitForFunction(() => window.__bootMs && window.__test, null, { timeout: 25000 });
const rectOf = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return (r.width && r.height && cs.visibility !== 'hidden' && cs.display !== 'none') ? { x: r.x, y: r.y, w: r.width, h: r.height } : null; }, sel);
const inter = (a, b) => { const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return w > 1 && h > 1 ? Math.round(w * h) : 0; };
const wait = (p, ms) => p.waitForTimeout(ms);
/* 아이폰에서 처음 열면 나오는 "홈 화면에 추가" 안내 카드: 사람이 하듯 "알겠어요"를 눌러 닫아요 (한 번만 나오는 안내라 누른 횟수에 넣지 않아요) */
async function dismissIos(p) { if (!/iPhone/.test(await p.evaluate(() => navigator.userAgent))) return false; const b = p.locator('#safeCard button', { hasText: '알겠어요' }); if (await b.waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false)) { await b.click(); await wait(p, 500); return true; } return false; }

/* 시험 사진: 그림 하나 (noisy=true 면 용량이 큰 사진) */
async function makePhoto(ctx, name, noisy, idx = 0) {
  const f = path.join(tmp, name + '.jpg'), q = await ctx.newPage(); await q.setViewportSize({ width: noisy ? 1400 : 300, height: noisy ? 1000 : 220 });
  await q.setContent(`<body style="margin:0;background:linear-gradient(#8cd,#fed)"><canvas id=c></canvas><div style="position:absolute;left:60px;top:80px;width:180px;height:110px;background:#c96"></div><script>
    const c=document.getElementById('c');c.width=innerWidth;c.height=innerHeight;if(${!!noisy}){const x=c.getContext('2d'),d=x.createImageData(c.width,c.height);for(let i=0;i<d.data.length;i+=4){d.data[i]=Math.random()*255;d.data[i+1]=Math.random()*255;d.data[i+2]=Math.random()*255;d.data[i+3]=255}x.putImageData(d,0,0);const W=c.width/8,H=c.height/5,i=${idx|0};x.fillStyle='#fff';x.fillRect((i%8)*W,(Math.floor(i/8)%5)*H,W*2,H*2);x.fillStyle='#000';x.fillRect(((i*3+5)%8)*W,(Math.floor(i/3)%5)*H,W,H*2)}</script></body>`);
  await q.screenshot({ path: f, type: 'jpeg', quality: 90 }); await q.close(); return f;
}

/* 기록하기 화면에서 건물 하나 만들어 "인벤토리에 저장"까지 (끝나면 저장 버튼 뒤의 화면에 있어요) */
async function recordOne(p, photos, name, memo) {
  await p.setInputFiles('#fGal', photos); await wait(p, 700); await p.click('#to2'); await wait(p, 500);
  await p.fill('#bname', name); await p.fill('#memo', memo);
  await p.evaluate(() => document.getElementById('make').scrollIntoView()); await p.click('#make');
  await p.waitForSelector('#saveBtn', { state: 'visible', timeout: 40000 });
  await p.click('#saveBtn'); await wait(p, 1000);
}

/* 눌러볼 수 있는 모든 것의 크기 (화면에 보이는 것만) */
async function smallTargets(p) {
  return p.evaluate(() => {
    const out = [], seen = new Set();
    for (const e of document.querySelectorAll('button, a[href], [role=button], input[type=checkbox], input[type=radio], input[type=range], select, summary')) {
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity < 0.05) continue;
      if (r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) continue;          // 화면 밖(스크롤 아래 등)은 안 봐요
      let hid = false; for (let a = e; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) { hid = true; break; } } if (hid) continue;
      if (r.width >= 44 && r.height >= 44) continue;
      const label = (e.id ? '#' + e.id : '') + ' ' + (e.getAttribute('aria-label') || e.textContent || e.className || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 14);
      const k = label + Math.round(r.width) + 'x' + Math.round(r.height); if (seen.has(k)) continue; seen.add(k);
      out.push(`${label.trim()} ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    return out;
  });
}
/* 예외 목록: 일부러 44px 보다 작게 둔 것 (이유와 함께). 지금은 비어 있어요. 늘리려면 이유를 꼭 적어 주세요. */
const SMALL_OK = [];   // 예: { match: /글자 링크/, reason: '문장 속 링크라 크기를 못 키움' }
const filterSmall = l => l.filter(t => !SMALL_OK.some(x => x.match.test(t)));

/* ---------- 흐름 a: 첫 화면 ---------- */
async function flowA(ph) {
  const ctx = await newCtx(ph), errs = [], p = await openPage(ctx, 'island.html?test=1', errs);
  await booted(p); await wait(p, 1500);
  await record(ph, 'a1', '첫 화면: 페이지 오류 0개', async () => ({ ok: !errs.length, why: errs.slice(0, 4).join(' / ') }), p);
  await record(ph, 'a2', '첫 화면: 아래 큰 버튼 3개(추억·기록하기·꾸미기)가 화면 안에 보임', async () => {
    const bad = []; for (const [s, n] of [['#navbar [data-nav=memo]', '추억'], ['#recBtn', '기록하기'], ['#navbar [data-nav=deco]', '꾸미기']]) {
      const r = await rectOf(p, s); if (!r) { bad.push(n + ' 안 보임'); continue; }
      if (r.x < 0 || r.y < 0 || r.x + r.w > ph.w + 0.5 || r.y + r.h > ph.h + 0.5) { bad.push(`${n} 화면 밖(${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.w)}×${Math.round(r.h)})`); continue; }
      const cover = await p.evaluate(([s, x, y]) => { const top = document.elementFromPoint(x, y), e = document.querySelector(s); return top && !e.contains(top) && !top.contains(e) ? (top.closest('[id]')?.id || top.tagName) : ''; }, [s, r.x + r.w / 2, r.y + r.h / 2]);
      if (cover) bad.push(`${n}이(가) #${cover} 에 가려져 못 눌러요`);
    }
    return { ok: !bad.length, why: bad.join(', ') };
  }, p);
  await record(ph, 'a3', '첫 화면: 섬(땅) 전체가 화면 안에 들어옴', async () => {
    const m = await p.evaluate(() => { const T = __test, v = new T.THREE.Vector3(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const t of T.tiles()) { t.updateWorldMatrix(true, false); const a = t.geometry.attributes.position; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(t.matrixWorld).project(T.camera); const X = (v.x + 1) / 2 * innerWidth, Y = (1 - v.y) / 2 * innerHeight; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } }
      return { x0, x1, y0, y1, w: innerWidth, h: innerHeight }; });
    const ok = m.x0 >= 0 && m.x1 <= m.w && m.y0 >= 0 && m.y1 <= m.h; return { ok, why: ok ? '' : `화면 ${m.w}×${m.h} 에서 섬 땅이 x ${Math.round(m.x0)}~${Math.round(m.x1)}, y ${Math.round(m.y0)}~${Math.round(m.y1)} (밖으로 나감)` };
  }, p);
  await dismissIos(p);
  await record(ph, 'a4', '첫 화면: 오른쪽·왼쪽 도구 버튼(미션·이웃·🔄전체 등)이 하나도 안 잘리고 모두 화면 안에 보임', async () => {
    const bad = await p.evaluate(() => [...document.querySelectorAll('#rightTools button, #sideTools button, #navbar > *, #panelBtn')].filter(b => { const r = b.getBoundingClientRect(), cs = getComputedStyle(b); return r.width && r.height && cs.visibility !== 'hidden' && cs.display !== 'none'; }).filter(b => { const r = b.getBoundingClientRect(); return r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5; }).map(b => (b.id || b.dataset.nav || b.textContent.trim().slice(0, 6)) + ' 아래 ' + Math.round(b.getBoundingClientRect().bottom - innerHeight) + 'px 밖'));
    return { ok: !bad.length, why: bad.slice(0, 5).join(', ') };
  }, p);
  await ctx.close();
}

/* ---------- 흐름 b·c: 기록 → 설치 → 카드 ---------- */
async function flowBC(ph) {
  const ctx = await newCtx(ph), errs = [];
  const p0 = await openPage(ctx, 'island.html?test=1', errs); await booted(p0); await p0.close();           // 섬 데이터를 한 번 만들어 둬요 (기록 화면이 필요로 해요)
  const photo = await makePhoto(ctx, 'basic', false);
  const p = await openPage(ctx, 'index.html', errs); await wait(p, 1200);
  let saved = false;
  await record(ph, 'b1', '기록: 사진 → 이름·메모 → 아이템 만들기 → 저장 → "섬에서 설치하기" 버튼', async () => {
    await recordOne(p, photo, '시험 건물', '시험용 메모예요'); const t = await p.evaluate(() => document.querySelector('#acts a.btn')?.textContent || '');
    saved = /설치하기/.test(t); return { ok: saved, why: saved ? '' : '저장 뒤에 "섬에서 설치하기"가 안 보여요 (보이는 것: ' + (t || '없음') + ')' };
  }, p);
  if (!saved) { await ctx.close(); return; }
  await record(ph, 'e1', '기록 화면: 눌러야 하는 버튼이 모두 44×44px 이상', async () => { const l = filterSmall(await smallTargets(p)); return { ok: !l.length, why: l.slice(0, 6).join(', ') + (l.length > 6 ? ` 외 ${l.length - 6}개` : '') }; }, p);
  await p.evaluate(() => { const a = document.querySelector('#acts a.btn'); a.href += (a.href.includes('?') ? '&' : '?') + 'test=1'; }); await p.click('#acts a.btn'); await booted(p);   // 시험 확인창을 켜려고 주소 끝에 ?test=1 만 붙여요 (누르는 동작은 그대로)
  await wait(p, 2500); await dismissIos(p);                                          // "섬에서 설치하기" (아이폰의 홈 화면 안내 카드는 사람처럼 닫아요)
  /* b2: 섬에 도착한 뒤 몇 번 눌러야 건물이 놓이나 */
  let taps = 0, placedKey = null;
  await record(ph, 'b2', '설치: 섬에 도착한 뒤 두 번 이하로 눌러 건물이 섬에 놓임', async () => {
    const before = await p.evaluate(() => Object.keys(__test.user().tiles));
    const hasDock = async () => !!(await rectOf(p, '#dock'));
    const tryTap = async (fn) => { taps++; await fn(); await wait(p, 900); };
    const picked = () => p.evaluate(() => /놓을 빈 칸/.test(document.getElementById('hint')?.innerText || ''));   // 건물이 이미 골라져 있나 (설치하기가 미리 해 준 경우)
    if (!(await hasDock())) await tryTap(() => p.click('#navbar [data-nav=deco]'));                  // 꾸미기 열기
    if (!(await hasDock())) return { ok: false, why: '꾸미기 창이 안 열려요' };
    if (!(await picked())) await tryTap(() => p.click('.it.photo'));                                       // 건물 고르기
    for (const [fx, fy] of [[0.5, 0.36], [0.35, 0.34], [0.65, 0.34], [0.5, 0.3], [0.4, 0.4]]) {                // 섬의 빈 땅을 눌러 보기(막혀도 🌿자동 꾸미기가 알아서 빈 곳을 찾아요)
      await tryTap(() => p.touchscreen.tap(ph.w * fx, ph.h * fy));
      const after = await p.evaluate(() => Object.keys(__test.user().tiles)); const nk = after.filter(k => !before.includes(k) && !k.includes('#'));
      if (nk.length) { placedKey = nk[0]; break; }
    }
    if (!placedKey) return { ok: false, why: `${taps}번 눌렀지만 건물이 놓이지 않았어요` };
    return { ok: taps <= 2, why: taps <= 2 ? '' : `건물이 놓이기까지 ${taps}번 눌러야 해요 (꾸미기 열기 → 건물 고르기 → 칸 누르기). "섬에서 설치하기"를 눌러 섬에 와도 바로 놓을 수 없어요` };
  }, p);
  if (!placedKey) { await ctx.close(); return; }
  /* c: 카드 */
  const buildingXY = () => p.evaluate(k => { const T = __test; let r = null; T.itemsGroup.children.forEach(o => { if (o.userData && o.userData.key === k) { const c = new T.THREE.Box3().setFromObject(o).getCenter(new T.THREE.Vector3()).project(T.camera); r = [(c.x + 1) / 2 * innerWidth, (1 - c.y) / 2 * innerHeight]; } }); return r; }, placedKey);
  const overlaps = async (extra) => {                                                                       // 카드와 겹치는 것들
    const pop = await rectOf(p, '#pop'); if (!pop) return { none: true };
    const hit = [];
    for (const s of ['#hud', '#navbar', ...extra]) { const r = await rectOf(p, s); if (r) { const a = inter(pop, r); if (a) hit.push(`${s}(${a}px²)`); } }
    const btns = await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => !b.closest('#pop') && !b.closest('#navbar') && !b.closest('#dock')).map(b => { const r = b.getBoundingClientRect(), cs = getComputedStyle(b); const ok = r.width && r.height && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.3 && !b.closest('[style*="display: none"]'); return ok ? { id: b.id || b.textContent.trim().slice(0, 6), x: r.x, y: r.y, w: r.width, h: r.height } : null; }).filter(Boolean));
    for (const b of btns) { const a = inter(pop, b); if (a) hit.push(`버튼 ${b.id}(${a}px²)`); }
    return { pop, hit, inView: pop.x >= 0 && pop.y >= 0 && pop.x + pop.w <= ph.w + 0.5 && pop.y + pop.h <= ph.h + 0.5 };
  };
  if (await rectOf(p, '#pop')) {                                                                         // 건물을 놓은 직후 카드가 저절로 떠 있는 폰: 그 상태에서 겹침을 먼저 재요
    await record(ph, 'c0', '건물을 놓은 직후 떠 있는 카드가 꾸미기 창·완료 버튼과 안 겹침', async () => { const o = await overlaps(['#dock', '#dockClose']); const why = [o.hit.length ? '겹침: ' + o.hit.join(', ') : '', o.inView ? '' : '카드가 화면 밖으로 나감'].filter(Boolean).join(' / '); return { ok: !why, why }; }, p);
    await p.keyboard.press('Escape'); await wait(p, 700);                                                    // Esc 로 카드를 닫아요 (앱이 지원하는 방법)
  }
  let dockClosed = true, dockWhy = '';
  { await p.locator('#dockClose').click({ timeout: 4000 }).catch(() => {}); await wait(p, 700);
    if (await rectOf(p, '#dock')) { const r = await rectOf(p, '#dockClose'); if (r) await p.touchscreen.tap(r.x + r.w / 2, r.y + r.h / 2); await wait(p, 700); }
    dockClosed = !(await rectOf(p, '#dock'));
    if (!dockClosed) dockWhy = await p.evaluate(() => { const b = document.getElementById('dockClose').getBoundingClientRect(), t = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return t ? (t.closest('[id]')?.id || t.tagName) : '없음'; }); }
  await record(ph, 'c1', '건물 누르기 → 사진·메모 카드가 뜨고 상단 막대·아래 버튼 줄과 안 겹침', async () => {
    if (!dockClosed) return { ok: false, why: '꾸미기 창의 "완료" 버튼을 눌러도 창이 안 닫혀요 (그 자리를 덮고 있는 것: #' + dockWhy + ')' };
    const xy = await buildingXY(); if (!xy) return { ok: false, why: '놓은 건물의 화면 위치를 못 찾았어요' };
    await p.touchscreen.tap(xy[0], xy[1]); await wait(p, 1300);
    const txt = await p.evaluate(() => (document.getElementById('pop')?.innerText || '')); const hasPhoto = await p.evaluate(() => { const e = document.getElementById('pop'); return !!e && !!(e.querySelector('img, canvas') || [...e.querySelectorAll('*')].some(x => /url\(/.test(getComputedStyle(x).backgroundImage))); });
    if (!txt.includes('시험용 메모예요')) return { ok: false, why: '카드가 안 떴거나 메모가 안 보여요' };
    if (!hasPhoto) return { ok: false, why: '카드에 사진이 안 보여요' };
    const o = await overlaps([]); if (o.none) return { ok: false, why: '건물을 눌러도 카드(#pop)가 안 떠요' }; const why = [o.hit.length ? '겹침: ' + o.hit.join(', ') : '', o.inView ? '' : '카드가 화면 밖으로 나감'].filter(Boolean).join(' / ');
    return { ok: !why, why };
  }, p);
  await record(ph, 'e2', '섬 화면(카드 열림): 눌러야 하는 버튼이 모두 44×44px 이상', async () => { const l = filterSmall(await smallTargets(p)); return { ok: !l.length, why: l.slice(0, 7).join(', ') + (l.length > 7 ? ` 외 ${l.length - 7}개` : '') }; }, p);
  await p.touchscreen.tap(ph.w / 2, ph.h * 0.12); await wait(p, 600);
  await record(ph, 'c2', '꾸미기 창을 연 채로 건물 누르기 → 카드가 꾸미기 창·완료 버튼과 안 겹침', async () => {
    if (!(await rectOf(p, '#dock'))) { await p.click('#navbar [data-nav=deco]'); await wait(p, 900); }
    const dk = await rectOf(p, '#dock'); if (!dk) return { ok: false, why: '꾸미기 창이 안 열려요' };
    const cdp = await ctx.newCDPSession(p);
    const side = dk.h > ph.h * 0.7 && dk.w < ph.w * 0.8;                                                   // 가로 화면: 꾸미기 창이 오른쪽 옆에 붙어요
    let xy = await buildingXY();
    const hidden = () => xy && (side ? xy[0] > dk.x - 40 : xy[1] > dk.y - 70);
    for (let k = 0; k < 3 && hidden(); k++) {                                                              // 건물이 창에 가려졌으면, 사람처럼 한 손가락으로 섬을 끌어서 옮겨요
      const T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 0 }] });
      let x0, y0, dx = 0, dy = 0;
      if (side) { x0 = Math.max(130, dk.x - 30); y0 = ph.h * 0.55; dx = -Math.min(xy[0] - dk.x * 0.5, x0 - 120); } else { x0 = ph.w * 0.3; y0 = dk.y - 30; dy = -Math.min(xy[1] - dk.y * 0.4, dk.y - 90); }
      await T('touchStart', x0, y0); for (let i = 1; i <= 15; i++) { await T('touchMove', x0 + dx * i / 15, y0 + dy * i / 15); await wait(p, 8); } await T('touchEnd', 0, 0); await wait(p, 600); xy = await buildingXY();
    }
    if (!xy || hidden()) return { ok: false, why: '건물이 꾸미기 창에 가려져 누를 수 없어요 (끌어서 옮겨도 창 밖으로 못 와요)' };
    await p.touchscreen.tap(xy[0], xy[1]); await wait(p, 1300);
    if (await rectOf(p, '#chooser')) { await p.locator('#chooser').getByText('시험 건물').first().click(); await wait(p, 1200); }   // 여러 개가 겹쳐 있으면 뜨는 목록에서 내 건물을 골라요 (한 번 더 누름)
    const o = await overlaps(['#dock', '#dockClose']); if (o.none) return { ok: false, why: '꾸미기 창이 열린 채 건물을 눌러도 카드가 안 떠요 (또는 건물이 창에 가려졌어요)' };
    const why = [o.hit.length ? '겹침: ' + o.hit.join(', ') : '', o.inView ? '' : '카드가 화면 밖으로 나감'].filter(Boolean).join(' / ');
    return { ok: !why, why };
  }, p);
  await record(ph, 'e3', '섬 화면(꾸미기 창 열림): 눌러야 하는 버튼이 모두 44×44px 이상', async () => { const l = filterSmall(await smallTargets(p)); return { ok: !l.length, why: l.slice(0, 7).join(', ') + (l.length > 7 ? ` 외 ${l.length - 7}개` : '') }; }, p);
  await ctx.close();
}

/* ---------- 흐름 e(첫 화면 크기) ---------- */
async function flowE0(ph) {
  const ctx = await newCtx(ph), errs = [], p = await openPage(ctx, 'island.html?test=1', errs); await booted(p); await wait(p, 1500);
  await record(ph, 'e0', '섬 첫 화면: 눌러야 하는 버튼이 모두 44×44px 이상', async () => { const l = filterSmall(await smallTargets(p)); return { ok: !l.length, why: l.slice(0, 7).join(', ') + (l.length > 7 ? ` 외 ${l.length - 7}개` : '') }; }, p);
  await ctx.close();
}

/* ---------- 흐름 d: 손동작 ---------- */
async function flowD(ph) {
  const ctx = await newCtx(ph), errs = [], p = await openPage(ctx, 'island.html?test=1', errs); await booted(p); await wait(p, 1500);
  await dismissIos(p);
  await p.evaluate(() => { document.querySelectorAll('#hint,#toast,#bubbles').forEach(e => (e.style.display = 'none')); });   // 안내 말풍선이 손가락을 가리지 않게 (카메라와 무관)
  const cdp = await ctx.newCDPSession(p);
  const tp = pts => pts.map((q, i) => ({ x: q[0], y: q[1], id: i }));
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: tp(pts) });
  const cam = () => p.evaluate(() => { const T = __test; return { az: T.controls.getAzimuthalAngle() * 180 / Math.PI, d: T.camera.position.distanceTo(T.controls.target) }; });
  const dAng = (a, b) => { let d = (b - a) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; return d; };
  const cx = ph.w / 2, cy = ph.h * 0.38;
  async function gesture(a0, b0, a1, b1, n = 24) {                                                          // 두 손가락 (a0,b0) → (a1,b1)
    await touch('touchStart', [a0]); await touch('touchStart', [a0, b0]);
    for (let k = 1; k <= n; k++) { const t = k / n, L = (u, v) => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t]; await touch('touchMove', [L(a0, a1), L(b0, b1)]); await wait(p, 8); }
    await touch('touchEnd', []); await wait(p, 600);
  }
  const home = await cam();
  const twist = deg => { const r = 45, t = deg * Math.PI / 180; return [[cx - r, cy], [cx + r, cy], [cx - r * Math.cos(t), cy - r * Math.sin(t)], [cx + r * Math.cos(t), cy + r * Math.sin(t)]]; };
  await record(ph, 'd1', '손동작: 두 손가락 비틀기 90° → 섬이 70~95° 돌아감', async () => {
    const c0 = await cam(), [a0, b0, a1, b1] = twist(90); await gesture(a0, b0, a1, b1); const c1 = await cam(), d = Math.abs(dAng(c0.az, c1.az));
    return { ok: d >= 70 && d <= 95, why: `돌아간 각도 ${d.toFixed(1)}° (기준 70~95°)` };
  }, p);
  await record(ph, 'd3', '손동작: 🔄(전체) 버튼 → 처음 시점으로 돌아옴', async () => {
    await p.click('#sideHome'); await wait(p, 2200); const c = await cam(), da = Math.abs(dAng(home.az, c.az)), dd = Math.abs(c.d - home.d) / home.d;
    return { ok: da < 2 && dd < 0.03, why: `처음과의 차이: 방향 ${da.toFixed(1)}°, 거리 ${(dd * 100).toFixed(1)}% (기준 2° · 3%)` };
  }, p);
  await record(ph, 'd2', '손동작: 어긋난 확대(손이 살짝 기울어짐) → 회전 3° 이하', async () => {
    const c0 = await cam(), t = 7 * Math.PI / 180, r0 = 30, r1 = 95;                                       // 손가락 사이 선이 7° 기울면서 벌어짐
    await gesture([cx - r0, cy], [cx + r0, cy], [cx - r1 * Math.cos(t), cy - r1 * Math.sin(t)], [cx + r1 * Math.cos(t), cy + r1 * Math.sin(t)]);
    const c1 = await cam(), rot = Math.abs(dAng(c0.az, c1.az)), zoomed = Math.abs(c1.d - c0.d) / c0.d;
    if (zoomed < 0.1) return { ok: false, why: `확대가 안 됐어요(거리 변화 ${(zoomed * 100).toFixed(1)}%) → 회전 검사를 못 믿어요` };
    return { ok: rot <= 3, why: `회전 ${rot.toFixed(1)}° (기준 3° 이하), 확대 ${(zoomed * 100).toFixed(0)}%` };
  }, p);
  await ctx.close();
}

/* ---------- 흐름 f: 저장 공간 ---------- */
async function flowF(ph) {
  const N = 6, ctx = await newCtx(ph), errs = [];
  const p0 = await openPage(ctx, 'island.html?test=1', errs); await booted(p0); await p0.close();
  const set = i => Promise.all([0, 1, 2].map(k => makePhoto(ctx, `big${i}_${k}`, true, i * 3 + k)));   // 기록마다 서로 다른 사진 (같은 사진은 앱이 "이미 만든 사진"이라고 빼요)
  const p = await openPage(ctx, 'index.html', errs); await wait(p, 1000);
  let fails = [], mb = 0;
  await record(ph, 'f1', `저장 공간: 큰 사진 3장짜리 기록 ${N}개(약 ${N * 10}MB)를 저장해도 저장 실패 없음`, async () => {
    for (let i = 0; i < N; i++) {
      const photos = await set(i); for (const f of photos) mb += fs.statSync(f).size / 1e6;
      try { await recordOne(p, photos, '사진 많은 기록 ' + (i + 1), '메모 ' + (i + 1)); } catch (e) { fails.push(`${i + 1}번째: 저장 단계까지 못 감 (${String(e.message).split('\n')[0]})`); break; }
      if (await rectOf(p, '#failBk')) fails.push(`${i + 1}번째: 저장 실패 안내가 떴어요`);
      await p.evaluate(() => document.getElementById('again2')?.click()); await wait(p, 600);
    }
    return { ok: !fails.length, why: fails.slice(0, 3).join(' / ') };
  }, p);
  await record(ph, 'f2', `저장 공간: 다시 열었을 때 기록 ${N}개와 사진이 그대로 있음`, async () => {
    const q = await openPage(ctx, 'island.html?test=1', errs); await booted(q);
    const r = await q.evaluate(async () => { const PS = await import('./photo_store.js'); const d = (await PS.loadDB()).db, u = d.users[d.current], n = PS.countItems(d); let bad = 0; for (const it of u.items || []) { const s = await PS.photoToData(it.photo); if (!/^data:image/.test(s || '')) bad++; } return { n, bad }; });
    await q.close(); return { ok: r.n === N && r.bad === 0, why: `다시 열어 보니 기록 ${r.n}개(기대 ${N}), 사진이 안 열리는 기록 ${r.bad}개` };
  }, p);
  await ctx.close();
}

/* ---------- 실행 ---------- */
const FLOWS = [['a', '첫 화면', flowA], ['e', '첫 화면 버튼 크기', flowE0], ['b', '기록→설치→카드(b·c·e)', flowBC], ['d', '손동작', flowD], ['f', '저장 공간', flowF]];
console.log(`폰 자동 시험 (임시 주소 ${BASE}, 내 섬은 쓰지 않아요)\n`);
for (const ph of PHONES) {
  console.log(`■ ${ph.name}`);
  for (const [k, n, fn] of FLOWS) {
    if (ONLY && !ONLY.includes(k) && !(k === 'b' && (ONLY.includes('c')))) continue;
    try { await fn(ph); } catch (e) { results.push({ phone: ph.name, id: k, name: n, ok: false, why: '흐름 전체가 멈췄어요: ' + String(e && e.message || e).split('\n')[0], shot: '' }); console.log(`  ✘ [${k}] ${n} — 흐름 전체가 멈췄어요: ${String(e && e.message || e).split('\n')[0]}`); }
  }
  console.log('');
}
await browser.close(); server.close(); fs.rmSync(tmp, { recursive: true, force: true });

const ok = results.filter(r => r.ok).length, bad = results.filter(r => !r.ok);
console.log('════════ 요약 ════════');
for (const ph of PHONES) { const rs = results.filter(r => r.phone === ph.name); console.log(`${ph.name}: 통과 ${rs.filter(r => r.ok).length} / 전체 ${rs.length}`); }
console.log(`합계: 통과 ${ok} / 전체 ${results.length}, 실패 ${bad.length}`);
if (bad.length) {
  console.log('\n실패 항목 (어느 화면에서 왜 실패했는지):');
  for (const r of bad) console.log(`  ✘ ${r.phone} · [${r.id}] ${r.name}\n      이유: ${r.why}${r.shot ? '\n      화면 사진: ' + path.relative(root, r.shot) : ''}`);
}
console.log('\n화면 사진 폴더: ' + path.relative(root, outDir) + '  (통과·실패 모두 저장돼요. 이 폴더는 GitHub에 올라가지 않아요)');
process.exit(bad.length ? 1 : 0);
