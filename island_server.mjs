// 섬꾸 저장 서버: 내 섬을 파일로 저장해 두고, 공유 링크로 다른 사람이 구경할 수 있게 해 줘요.
// 실행: node island_server.mjs   (기본: 이 PC에서만 열려요. 다른 사람이 보게 하려면 인터넷에 올려야 해요)
// - 섬 한 개는 "열쇠"(무작위 32글자)로 저장돼요. 열쇠를 아는 사람만 고칠 수 있어요.
// - 공유 링크는 별도의 짧은 번호예요. 번호를 아는 사람은 "보기만" 할 수 있어요.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.PORT) || 5175;
const HOST = process.env.HOST || '127.0.0.1';                                // 폰에서도 쓰려면 HOST=0.0.0.0 으로 켜요 (같은 와이파이의 기기만 접속)
const LAN_ORIGIN = /^http:\/\/(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+):5173$/;
const ORIGINS = (process.env.ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173').split(',');
const DIR = process.env.DATA_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '섬저장소');
const SHARES = path.join(DIR, '_shares.json');
const MAX_BODY = 20 * 1024 * 1024;                                        // 사진이 많아도 20MB까지
fs.mkdirSync(DIR, { recursive: true });

const KEY_RE = /^[a-f0-9]{32}$/, ID_RE = /^[a-z0-9]{10}$/;
const readShares = () => { try { return JSON.parse(fs.readFileSync(SHARES, 'utf8')); } catch { return {}; } };    // { 공유번호: 열쇠 }
const writeShares = s => { fs.writeFileSync(SHARES + '.tmp', JSON.stringify(s)); fs.renameSync(SHARES + '.tmp', SHARES); };
const fileOf = key => path.join(DIR, key + '.json');
const loadIsland = key => { try { return JSON.parse(fs.readFileSync(fileOf(key), 'utf8')); } catch { return null; } };
const newId = () => Array.from(crypto.randomBytes(10), b => (b % 36).toString(36)).join('');

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > MAX_BODY) { reject(new Error('너무 커요')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(new Error('잘못된 데이터')); } });
    req.on('error', reject);
  });
}

/* 남용 막기: 한 주소에서 1분에 120번까지, 저장된 섬은 500개까지, 섬 하나의 아이템은 200개까지만 받아요 */
const hits = new Map(), RATE = 120, MAX_ISLANDS = 500, MAX_ITEMS = 200, MAX_PHOTOS = 600, MAX_PHOTO_LEN = 1.5e6;   // 섬 하나의 사진은 600장, 한 장은 약 1.1MB(글자 1.5MB)까지
setInterval(() => hits.clear(), 60000).unref();
/* 사진 검사: 섬 안의 사진(items·tiles 의 photos)이 data:image 형식인지, 너무 많거나 크지 않은지 */
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
function photoCheck(data) {
  let n = 0;
  const each = o => { if (!o || typeof o !== 'object' || !Array.isArray(o.photos)) return null;
    for (const p of o.photos) { n++; const s = p && p.s; if (typeof s !== 'string' || s.length > MAX_PHOTO_LEN || !PHOTO_RE.test(s)) return '사진 형식이 잘못됐거나 너무 커요'; }
    return null; };
  for (const o of [...(Array.isArray(data.items) ? data.items : []), ...Object.values(data.tiles && typeof data.tiles === 'object' ? data.tiles : {})]) { const e = each(o); if (e) return e; }
  return n > MAX_PHOTOS ? `사진은 섬 하나에 ${MAX_PHOTOS}장까지만 저장할 수 있어요` : null;
}
const tooMany = ip => { const n = (hits.get(ip) || 0) + 1; hits.set(ip, n); return n > RATE; };
/* 공유 구경용으로 내보낼 때, 주인이 허락하지 않았다면 메모와 내관 사진은 빼요 */
function publicView(rec) {
  const d0 = { ...(rec.data || {}) };                                      // 주인이 "공유 때 숨기기"로 표시한 장소는 항상 빼요
  if (Array.isArray(d0.items)) d0.items = d0.items.filter(i => !(i && i.priv));
  if (d0.tiles && typeof d0.tiles === 'object') d0.tiles = Object.fromEntries(Object.entries(d0.tiles).filter(([, t]) => !(t && t.priv)));
  rec = { ...rec, data: d0 };
  if (rec.pubMemo) return rec;
  const strip = o => { if (!o || typeof o !== 'object') return o; const c = { ...o }; delete c.memo; delete c.who; if (Array.isArray(c.photos)) c.photos = c.photos.filter(p => p && p.k !== 'in').map(p => ({ ...p, c: '' })); return c; };
  const d = { ...(rec.data || {}) };
  if (Array.isArray(d.items)) d.items = d.items.map(strip);
  if (d.tiles && typeof d.tiles === 'object') d.tiles = Object.fromEntries(Object.entries(d.tiles).map(([k, t]) => [k, strip(t)]));
  return { ...rec, data: d };
}

/* ===== 대화: 실시간 말풍선 채팅(메모리에만, 잠깐 머물러요) + 방명록(파일에 남아요) =====
   방 = 공유 번호. 공유를 켠 섬에서만 대화할 수 있어요 (주인은 열쇠로, 손님은 공유 번호로 들어와요) */
const GUEST = path.join(DIR, '_guest'); fs.mkdirSync(GUEST, { recursive: true });
const CID_RE = /^[a-z0-9]{8,16}$/;
const clean = (t, n) => String(t ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const rooms = new Map();                                                   // 공유번호 → { people: Map(cid → {who,x,z,look,ts}), msgs: [{n,cid,who,text,ts}], seq }
const room = id => rooms.get(id) || rooms.set(id, { people: new Map(), msgs: [], seq: 0 }).get(id);
const STALE = 12000, KEEP_MSG = 10 * 60000;
setInterval(() => { const now = Date.now(); for (const [id, r] of rooms) { for (const [c, p] of r.people) if (now - p.ts > STALE) r.people.delete(c); r.msgs = r.msgs.filter(m => now - m.ts < KEEP_MSG); if (!r.people.size && !r.msgs.length) rooms.delete(id); } }, 5000).unref();
const lookOf = l => { const o = {}; if (l && typeof l === 'object') for (const k of ['base', 'tone', 'skin', 'hair', 'face', 'head', 'body', 'hand']) if (typeof l[k] === 'string') o[k] = l[k].slice(0, 16); return o; };
const guestFile = key => path.join(GUEST, key + '.json');
const readGuest = key => { try { return JSON.parse(fs.readFileSync(guestFile(key), 'utf8')); } catch { return []; } };
const writeGuest = (key, a) => { fs.writeFileSync(guestFile(key) + '.tmp', JSON.stringify(a)); fs.renameSync(guestFile(key) + '.tmp', guestFile(key)); };
const roomKey = (id, key) => { const s = readShares(); if (ID_RE.test(id || '') && s[id]) return { id, key: s[id] }; if (KEY_RE.test(key || '')) { const i = Object.keys(s).find(k => s[k] === key); if (i) return { id: i, key }; } return null; };

http.createServer(async (req, res) => {
  const origin = req.headers.origin, url = new URL(req.url, 'http://x');
  const okOrigin = !origin || ORIGINS.includes(origin) || (HOST !== '127.0.0.1' && LAN_ORIGIN.test(origin));
  const cors = origin && okOrigin ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' } : {};
  const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cors }); res.end(JSON.stringify(obj)); };
  if (!okOrigin) return send(403, { error: '허용되지 않은 출처' });
  if (req.method === 'OPTIONS') return send(204, {});
  if (tooMany(req.socket.remoteAddress || '')) return send(429, { error: '요청이 너무 많아요. 잠시 뒤에 다시 해 주세요' });
  try {
    if (req.method === 'GET' && url.pathname === '/api/health') return send(200, { ok: true });

    if (req.method === 'POST' && url.pathname === '/api/island') {                    // 저장
      const { key, name, data, pubMemo, listed } = await readBody(req);
      if (!KEY_RE.test(key || '') || !data || typeof data !== 'object') return send(400, { error: '열쇠나 데이터가 잘못됐어요' });
      if (Array.isArray(data.items) && data.items.length > MAX_ITEMS) return send(400, { error: `아이템은 ${MAX_ITEMS}개까지만 저장할 수 있어요` });
      const ph = photoCheck(data); if (ph) return send(400, { error: ph });
      if (!fs.existsSync(fileOf(key)) && fs.readdirSync(DIR).filter(f => KEY_RE.test(f.replace(/\.json$/, ''))).length >= MAX_ISLANDS) return send(507, { error: '저장 공간이 가득 찼어요' });
      const rec = { name: String(name || '내 섬').slice(0, 30), data, updated: Date.now(), pubMemo: !!pubMemo, listed: !!listed };
      fs.writeFileSync(fileOf(key) + '.tmp', JSON.stringify(rec)); fs.renameSync(fileOf(key) + '.tmp', fileOf(key));
      return send(200, { ok: true, updated: rec.updated });
    }
    if (req.method === 'GET' && url.pathname === '/api/island') return send(405, { error: '열쇠는 주소가 아니라 본문으로 보내 주세요 (POST /api/island/load)' });
    if (req.method === 'POST' && url.pathname === '/api/island/load') {               // 열쇠로 불러오기 (열쇠가 주소·기록에 남지 않게 본문으로 받아요)
      const { key } = await readBody(req); if (!KEY_RE.test(key || '')) return send(400, { error: '열쇠 모양이 아니에요' });
      const rec = loadIsland(key); return rec ? send(200, rec) : send(404, { error: '그 열쇠로 저장된 섬이 없어요' });
    }
    if (req.method === 'POST' && url.pathname === '/api/share') {                     // 공유 링크 만들기 (이미 있으면 그대로)
      const { key } = await readBody(req); if (!KEY_RE.test(key || '') || !loadIsland(key)) return send(404, { error: '먼저 섬을 저장해야 해요' });
      const s = readShares(); let id = Object.keys(s).find(k => s[k] === key); if (!id) { id = newId(); s[id] = key; writeShares(s); }
      return send(200, { id });
    }
    if (req.method === 'POST' && url.pathname === '/api/unshare') {                   // 공유 끄기
      const { key } = await readBody(req); if (!KEY_RE.test(key || '')) return send(400, { error: '열쇠가 잘못됐어요' });
      const s = readShares(); Object.keys(s).forEach(k => { if (s[k] === key) delete s[k]; }); writeShares(s); return send(200, { ok: true });
    }
    if (req.method === 'GET' && url.pathname === '/api/list') {                       // 놀러갈 수 있는 섬 목록 (열쇠·사진은 넣지 않아요)
      const s = readShares(), out = [];
      for (const id of Object.keys(s)) { const rec = loadIsland(s[id]); if (!rec || !rec.listed) continue; const d = rec.data || {};      // "목록에 공개"를 고른 섬만 보여요
        out.push({ id, name: rec.name, lv: d.lv || 1, photos: Array.isArray(d.items) ? d.items.filter(i => !(i && i.priv)).length : 0, updated: rec.updated || 0 }); }
      out.sort((a, b) => b.updated - a.updated); return send(200, { islands: out.slice(0, 100) });
    }
    if (req.method === 'GET' && url.pathname === '/api/shared') {                     // 공유 번호로 구경 (열쇠는 알려 주지 않아요)
      const id = url.searchParams.get('id') || ''; if (!ID_RE.test(id)) return send(400, { error: '공유 번호가 잘못됐어요' });
      const key = readShares()[id]; const rec = key && loadIsland(key); if (!rec) return send(404, { error: '공유가 꺼졌거나 없는 섬이에요' });
      return send(200, publicView(rec));
    }
    if (req.method === 'POST' && url.pathname === '/api/room') {                      // 실시간 대화: 내 자리·모습을 알리고(+할 말), 같은 섬 사람들과 새 말을 받아요
      const b = await readBody(req), rk = roomKey(b.id, b.key); if (!rk) return send(404, { error: '공유를 켠 섬에서만 대화할 수 있어요' });
      if (!CID_RE.test(b.cid || '')) return send(400, { error: '잘못된 요청' });
      const r = room(rk.id), now = Date.now(), who = clean(b.who, 20) || '손님', owner = !!(b.key && rk.key === b.key);
      if (b.leave) { r.people.delete(b.cid); return send(200, { ok: true }); }
      r.people.set(b.cid, { who, owner, x: Number.isFinite(b.x) ? Math.max(-40, Math.min(40, b.x)) : null, z: Number.isFinite(b.z) ? Math.max(-40, Math.min(40, b.z)) : null, look: lookOf(b.look), ts: now });
      if (r.people.size > 30) return send(429, { error: '지금 이 섬에 사람이 너무 많아요' });
      const text = clean(b.text, 120);
      if (text) { r.msgs.push({ n: ++r.seq, cid: b.cid, who, owner, text, ts: now }); if (r.msgs.length > 100) r.msgs.shift(); }
      const since = Number(b.since) || 0;
      return send(200, { id: rk.id, seq: r.seq, people: [...r.people].filter(([, p]) => now - p.ts < STALE).map(([cid, p]) => ({ cid, ...p, ts: undefined })), msgs: r.msgs.filter(m => m.n > since).slice(-40) });
    }
    if (req.method === 'GET' && url.pathname === '/api/guest') {                      // 방명록 읽기 (손님은 공유 번호로)
      if (url.searchParams.has('key')) return send(405, { error: '열쇠는 주소가 아니라 본문으로 보내 주세요 (POST /api/guest/list)' });
      const rk = roomKey(url.searchParams.get('id'), null); if (!rk) return send(404, { error: '공유를 켠 섬에만 방명록이 있어요' });
      return send(200, { notes: readGuest(rk.key).slice(-100).reverse() });
    }
    if (req.method === 'POST' && url.pathname === '/api/guest/list') {                // 방명록 읽기 (주인은 열쇠를 본문으로)
      const b = await readBody(req), rk = roomKey(b.id, b.key); if (!rk) return send(404, { error: '공유를 켠 섬에만 방명록이 있어요' });
      return send(200, { notes: readGuest(rk.key).slice(-100).reverse() });
    }
    if (req.method === 'POST' && url.pathname === '/api/guest') {                     // 방명록 남기기
      const b = await readBody(req), rk = roomKey(b.id, null); if (!rk) return send(404, { error: '공유를 켠 섬에만 방명록을 남길 수 있어요' });
      const text = clean(b.text, 200); if (!text) return send(400, { error: '남길 말을 적어 주세요' });
      const a = readGuest(rk.key); a.push({ n: Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), who: clean(b.who, 20) || '손님', text, ts: Date.now() }); writeGuest(rk.key, a.slice(-300));
      return send(200, { ok: true });
    }
    if (req.method === 'POST' && url.pathname === '/api/guest/del') {                 // 방명록 지우기 (주인만)
      const b = await readBody(req); if (!KEY_RE.test(b.key || '')) return send(400, { error: '열쇠가 잘못됐어요' });
      writeGuest(b.key, readGuest(b.key).filter(x => x.n !== b.n)); return send(200, { ok: true });
    }
    return send(404, { error: '없는 주소예요' });
  } catch (e) { return send(400, { error: e.message || '오류' }); }
}).listen(PORT, HOST, () => {
  console.log(`섬꾸 저장 서버: http://${HOST}:${PORT}  (저장 폴더: ${DIR})`);
  if (HOST !== '127.0.0.1' && HOST !== 'localhost') console.log(`
!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
!!  주의: HOST=${HOST} 로 켰어요.
!!  같은 와이파이의 다른 사람도 이 서버에 접속을 시도할 수 있어요.
!!  카페·숙소 같은 공용 와이파이에서는 켜지 마세요.
!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!`);
});
