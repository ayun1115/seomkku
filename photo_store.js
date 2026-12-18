// 섬꾸 저장소: 섬 데이터(글자)와 사진(Blob)을 IndexedDB 에 나눠 저장해요.
// - 섬 데이터 안의 사진 자리에는 "idb:사진번호"만 남고, 사진 자체는 photos 저장소에 Blob 으로 들어가요.
// - 화면에 보여 줄 때는 photoSrc() 가 사진번호를 blob: 주소로 바꿔 줘요.
// - 서버 동기화·앨범·백업처럼 밖으로 내보낼 때는 inlinePhotos() 가 다시 data:image 주소로 바꿔요.
// - IndexedDB 를 쓸 수 없는 브라우저에서는 예전처럼 localStorage 에 통째로 저장해요.
export const STORE = 'seomkku_v2';
export const BEFORE = 'seomkku_v2_before_idb';                          // 처음 옮길 때 남겨 두는 옛 데이터 백업
const DB_NAME = 'seomkku', KV = 'kv', PH = 'photos', REF = 'idb:';
export let mode = 'idb';                                               // 'idb' | 'ls'(IndexedDB 를 못 쓸 때)

const urls = new Map();                                                // 사진번호 → blob: 주소
const pending = new Map();                                             // 아직 저장이 끝나지 않은 사진 (저장에 실패해도 잃지 않게 들고 있어요)
const dataCache = new Map();                                           // 사진번호 → data: 주소 (내보낼 때 다시 읽지 않게)

let dbp = null;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    if (!globalThis.indexedDB) return rej(new Error('이 브라우저는 IndexedDB 를 쓸 수 없어요'));
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains(KV)) d.createObjectStore(KV); if (!d.objectStoreNames.contains(PH)) d.createObjectStore(PH); };
    r.onsuccess = () => { const d = r.result; d.onversionchange = () => d.close(); res(d); };
    r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('다른 창이 저장소를 쓰고 있어요'));
  });
  dbp.catch(() => { dbp = null; });
  return dbp;
}
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const done = tx => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('저장이 취소됐어요')); });

/* ---------- 사진 주소 ---------- */
export const isRef = s => typeof s === 'string' && s.startsWith(REF);
export function photoSrc(s) {                                          // <img src> 에 넣을 주소
  if (!isRef(s)) return s || '';
  const id = s.slice(REF.length); let u = urls.get(id);
  if (!u && pending.has(id)) { u = URL.createObjectURL(pending.get(id)); urls.set(id, u); }
  return u || '';
}
function hashStr(s) {                                                  // 같은 사진은 같은 번호 (cyrb53)
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36) + s.length.toString(36);
}
const DATA_RE = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/;
function dataToBlob(s) {
  const m = DATA_RE.exec(s); if (!m) return null;
  const bin = atob(m[2]), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return new Blob([a], { type: m[1] });
}
const blobToData = b => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(b); });

/* 섬 데이터 안에서 사진이 들어가는 자리: items[].photo, items[].photos[].s, tiles{}.photo, tiles{}.photos[].s */
function eachPhoto(d, fn) {
  for (const u of Object.values((d && d.users) || {})) {
    if (!u) continue;
    for (const o of [...(Array.isArray(u.items) ? u.items : []), ...Object.values(u.tiles || {})]) {
      if (!o || typeof o !== 'object') continue;
      if (typeof o.photo === 'string') { const v = fn(o.photo); if (v !== undefined) o.photo = v; }
      if (Array.isArray(o.photos)) for (const p of o.photos) if (p && typeof p.s === 'string') { const v = fn(p.s); if (v !== undefined) p.s = v; }
    }
  }
}
/* data: 사진을 꺼내 Blob 으로 바꾸고, 그 자리에 사진번호를 남겨요 (그 자리에서 바로 바꿔요) */
function externalize(d) {
  eachPhoto(d, s => {
    if (!s.startsWith('data:image/')) return;
    const id = hashStr(s);
    if (!urls.has(id) && !pending.has(id)) { const b = dataToBlob(s); if (!b) return; pending.set(id, b); dataCache.set(id, s); }
    return REF + id;
  });
}
function refsOf(d) { const set = new Set(); eachPhoto(d, s => { if (isRef(s)) set.add(s.slice(REF.length)); }); return set; }
async function idToData(id) {
  if (dataCache.has(id)) return dataCache.get(id);
  let b = pending.get(id);
  if (!b) { const d = await open(); b = await req(d.transaction(PH).objectStore(PH).get(id)); }
  if (!b) return '';
  const s = await blobToData(b); dataCache.set(id, s); return s;
}
/* 여러 장을 한 번에 읽어요 (한 장씩 기다리면 사진이 많을 때 아주 느려요) */
async function idsToData(ids) {
  const map = new Map(), need = [];
  for (const id of ids) { if (dataCache.has(id)) map.set(id, dataCache.get(id)); else need.push(id); }
  if (!need.length) return map;
  const blobs = new Map(need.filter(id => pending.has(id)).map(id => [id, pending.get(id)])), rest = need.filter(id => !blobs.has(id));
  if (rest.length) { const d = await open(), st = d.transaction(PH).objectStore(PH); (await Promise.all(rest.map(id => req(st.get(id)).catch(() => null)))).forEach((b, i) => { if (b) blobs.set(rest[i], b); }); }
  await Promise.all([...blobs].map(async ([id, b]) => { try { const s = await blobToData(b); dataCache.set(id, s); map.set(id, s); } catch (e) {} }));
  return map;
}
/* 밖으로 내보낼 복사본: 사진번호를 data: 주소로 바꿔요 (원본은 그대로) */
export async function inlinePhotos(obj) {
  const c = JSON.parse(JSON.stringify(obj)), wrap = c && c.users ? c : { users: { _: c } }, ids = new Set();
  eachPhoto(wrap, s => { if (isRef(s)) ids.add(s.slice(REF.length)); });
  const map = await idsToData([...ids]);
  eachPhoto(wrap, s => (isRef(s) ? map.get(s.slice(REF.length)) || '' : undefined));
  return c;
}
export const pendingIds = () => [...pending.keys()];
export const photoToData = s => (isRef(s) ? idToData(s.slice(REF.length)).catch(() => '') : Promise.resolve(s || ''));

/* ---------- 불러오기 ---------- */
async function loadUrls(d) {
  const st = d.transaction(PH).objectStore(PH), [keys, vals] = await Promise.all([req(st.getAllKeys()), req(st.getAll())]);
  keys.forEach((k, i) => { if (!urls.has(k) && vals[i]) urls.set(k, URL.createObjectURL(vals[i])); });
}
/* 처음 한 번: localStorage 의 옛 섬을 IndexedDB 로 옮겨요. 중간에 실패하면 옛 데이터는 그대로 둬요 */
async function migrate(d) {
  const raw = localStorage.getItem(STORE); if (!raw) return null;
  let data; try { data = JSON.parse(raw); } catch (e) { return null; }
  if (!data || !data.users) return null;
  const n0 = countItems(data);
  externalize(data);
  const tx = d.transaction([KV, PH], 'readwrite'), ph = tx.objectStore(PH), kv = tx.objectStore(KV);
  for (const id of refsOf(data)) if (pending.has(id)) ph.put(pending.get(id), id);
  kv.put(raw, BEFORE); kv.put(JSON.stringify(data), STORE);
  await done(tx);
  const back = JSON.parse(await req(d.transaction(KV).objectStore(KV).get(STORE)) || 'null');      // 제대로 들어갔는지 다시 읽어 봐요
  if (!back || countItems(back) !== n0 || Object.keys(back.users).length !== Object.keys(data.users).length) {
    const t2 = d.transaction(KV, 'readwrite'); t2.objectStore(KV).delete(STORE); await done(t2).catch(() => {});
    throw new Error('옮긴 데이터가 원본과 달라서 옮기기를 취소했어요');
  }
  for (const id of refsOf(data)) pending.delete(id);
  // 옮기기가 끝난 뒤에만 localStorage 를 비워요 (옛 데이터는 백업 키에 남겨요)
  try { localStorage.setItem(BEFORE, raw); localStorage.removeItem(STORE); }
  catch (e) { try { localStorage.removeItem(STORE); localStorage.setItem(BEFORE, raw); } catch (e2) { /* 공간이 모자라면 백업은 IndexedDB 에만 있어요 */ } }
  return data;
}
export const countItems = d => Object.values((d && d.users) || {}).reduce((n, u) => n + ((u && u.items) || []).length, 0);

/* 섬 데이터를 불러와요. 없으면 null. { db, migrated } */
export async function loadDB() {
  let d;
  try { d = await open(); }
  catch (e) { mode = 'ls'; try { return { db: JSON.parse(localStorage.getItem(STORE) || 'null'), migrated: false }; } catch (e2) { return { db: null, migrated: false }; } }
  mode = 'idb';
  const raw = await req(d.transaction(KV).objectStore(KV).get(STORE));
  let db = null, migrated = false;
  if (raw) { try { db = JSON.parse(raw); } catch (e) {} }
  else {
    try { db = await migrate(d); migrated = !!db; }
    catch (e) { console.warn('[섬꾸] 옮기기 실패, 이번에는 옛 저장 방식을 써요', e); mode = 'ls'; try { db = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e2) {} return { db, migrated: false, error: e }; }
  }
  await loadUrls(d);
  return { db, migrated };
}

/* ---------- 저장 ---------- */
let chain = Promise.resolve();
const chan = globalThis.BroadcastChannel ? new BroadcastChannel('seomkku') : null;
export const TAB = Math.random().toString(36).slice(2);
export function onOtherTabSave(fn) { if (chan) chan.onmessage = e => { if (e.data && e.data.t === 'saved' && e.data.tab !== TAB) fn(); }; }
export let failTest = false;                                           // 시험용: true 면 저장이 일부러 실패해요
export function setFailTest(v) { failTest = !!v; }
/* 섬 데이터를 저장해요. 사진은 따로 Blob 으로. 글자 데이터와 새 사진은 한 번에(트랜잭션) 들어가요 */
export function saveDB(db) {
  const p = chain.then(async () => {
    if (failTest) throw new Error('시험용 저장 실패');
    if (mode === 'ls') { localStorage.setItem(STORE, JSON.stringify(db)); return; }
    externalize(db);
    const json = JSON.stringify(db), need = [...refsOf(db)].filter(id => pending.has(id));
    const d = await open(), tx = d.transaction([KV, PH], 'readwrite'), ph = tx.objectStore(PH);
    for (const id of need) ph.put(pending.get(id), id);
    tx.objectStore(KV).put(json, STORE);
    await done(tx);
    for (const id of need) { if (!urls.has(id)) urls.set(id, URL.createObjectURL(pending.get(id))); pending.delete(id); }
    if (chan) chan.postMessage({ t: 'saved', tab: TAB });
  });
  chain = p.catch(() => {});
  return p;
}
/* 다른 창에서 바뀐 섬을 다시 읽어요 */
export async function reloadDB() { if (mode === 'ls') return JSON.parse(localStorage.getItem(STORE) || 'null'); const d = await open(); await loadUrls(d); return JSON.parse(await req(d.transaction(KV).objectStore(KV).get(STORE)) || 'null'); }

/* 쓰지 않는 사진을 정리해요 (섬 화면을 열 때 한 번). 저장된 섬 데이터를 같은 트랜잭션에서 읽어서 판단해요 */
export async function cleanPhotos() {
  if (mode !== 'idb') return 0;
  const d = await open(), tx = d.transaction([KV, PH], 'readwrite'), kv = tx.objectStore(KV), ph = tx.objectStore(PH);
  const raw = await req(kv.get(STORE)); if (!raw) return 0;
  const used = refsOf(JSON.parse(raw)), keys = await req(ph.getAllKeys()); let n = 0;
  for (const k of keys) if (!used.has(k)) { ph.delete(k); n++; }
  await done(tx); return n;
}

/* ---------- 저장 공간 ---------- */
export async function storageInfo(ask) {
  const s = navigator.storage, out = { persisted: null, usage: null, quota: null };
  try { if (s && s.persisted) out.persisted = await s.persisted(); if (ask && s && s.persist && !out.persisted) out.persisted = await s.persist(); } catch (e) {}
  try { if (s && s.estimate) { const e = await s.estimate(); out.usage = e.usage; out.quota = e.quota; } } catch (e) {}
  return out;
}
export const mb = n => (n == null ? '?' : n >= 1e9 ? (n / 1e9).toFixed(1) + 'GB' : (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + 'MB');

/* ---------- 백업 ---------- */
/* 백업 파일: 예전 형식 그대로 { app, made, from, localStorage: { seomkku_v2: 사진이 들어간 섬 JSON, ... } }. 키(*_key) 값은 절대 넣지 않아요 */
export async function makeBackup(db, extraItem) {
  const full = await inlinePhotos(db);
  if (extraItem && full.users && full.users[full.current]) { (full.users[full.current].items = full.users[full.current].items || []).push(JSON.parse(JSON.stringify(extraItem))); }
  const data = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('seomkku') && !/_key$/.test(k) && !/_before_/.test(k) && k !== STORE) data[k] = localStorage.getItem(k); }
  data[STORE] = JSON.stringify(full);
  return { app: '섬꾸', made: new Date().toISOString(), from: location.origin, localStorage: data };
}
export function downloadJSON(obj, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
/* 백업 파일로 되살리기: 섬은 IndexedDB 로(사진은 Blob 으로), 나머지 설정은 localStorage 로 */
export async function restoreBackup(b) {
  const ls = b.localStorage || {}, db = JSON.parse(ls[STORE]);
  if (!db || !db.users) throw new Error('섬 데이터가 없어요');
  await loadDB().catch(() => {});
  await saveDB(db);
  for (const [k, v] of Object.entries(ls)) if (k !== STORE && !/_key$/.test(k)) { try { localStorage.setItem(k, v); } catch (e) {} }
  if (mode === 'idb') { try { localStorage.removeItem(STORE); } catch (e) {} }
  return db;
}

/* ---------- 사진 줄이기 (저장 공간이 모자랄 때) ---------- */
export function shrinkPhoto(s, max = 900, q = 0.6) {
  return new Promise(res => {
    if (!s || !s.startsWith('data:image/')) return res(s);
    const img = new Image(); img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); const out = c.toDataURL('image/jpeg', q); res(out.length < s.length ? out : s);
    }; img.onerror = () => res(s); img.src = s;
  });
}
