// 섬꾸 자체 검사: node 검사.mjs
// 1) 모든 자바스크립트 문법 검사 (HTML 안의 module 스크립트 포함)  2) 저장 서버를 임시 폴더로 따로 띄워 저장·공유·비공개 처리 확인
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
let fail = 0;
const ok = (m) => console.log('  ✔ ' + m);
const bad = (m) => { fail++; console.log('  ✘ ' + m); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'seomkku-check-'));

console.log('[1] 문법 검사');
for (const f of ['agent_server.mjs', 'island_server.mjs', 'buildings.js', 'sandbox_worker.js', 'photo_store.js', 'relay/lib/relay.js', 'relay/api/analyze.js']) {
  const src = path.join(root, f), copy = path.join(tmp, f.replace(/[\\/]/g, '_').replace(/\.js$/, '.mjs'));
  fs.copyFileSync(src, copy);
  const r = spawnSync(process.execPath, ['--check', copy], { encoding: 'utf8' });
  r.status === 0 ? ok(f) : bad(f + '\n' + r.stderr);
}
// 중계 서버(Vercel)용 지시문 복사본이 원본(prompts/system-prompt.md)과 같은지: 다르면 "node relay/지시문_복사.mjs" 로 맞춰요
fs.readFileSync(path.join(root, 'prompts/system-prompt.md'), 'utf8') === fs.readFileSync(path.join(root, 'relay/prompts/system-prompt.md'), 'utf8') ? ok('relay/prompts 가 prompts 와 같음') : bad('relay/prompts/system-prompt.md 가 원본과 달라요 → node relay/지시문_복사.mjs');
{ const r = spawnSync(process.execPath, [path.join(root, 'relay/test.mjs')], { encoding: 'utf8' }); r.status === 0 ? ok('중계 서버 자체 시험 통과') : bad('중계 서버 시험 실패\n' + (r.stdout || '').split('\n').filter(l => /✘|❌/.test(l)).join('\n') + (r.stderr || '')); }
for (const f of ['index.html', 'island.html']) {
  const html = fs.readFileSync(path.join(root, f), 'utf8');
  const blocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter(m => !/\bsrc=|importmap/.test(m[1]) && m[2].trim());
  blocks.forEach((m, i) => {
    const copy = path.join(tmp, `${f}-${i}.mjs`); fs.writeFileSync(copy, m[2]);
    const r = spawnSync(process.execPath, ['--check', copy], { encoding: 'utf8' });
    r.status === 0 ? ok(`${f} 스크립트 ${i + 1}`) : bad(`${f} 스크립트 ${i + 1}\n${r.stderr.split('\n').slice(0, 6).join('\n')}`);
    // 한 줄 주석이 같은 줄의 코드를 삼켜 버리는 실수를 찾아요 (예: "// 설명 ... ; foo();" 처럼 뒤에 코드가 이어지는 경우는 눈으로 보기 어려워요)
  });
}

console.log('[2] 저장 서버 동작');
const PORT = 5199, base = `http://127.0.0.1:${PORT}`;
const srv = spawn(process.execPath, [path.join(root, 'island_server.mjs')], { env: { ...process.env, PORT: String(PORT), DATA_DIR: path.join(tmp, 'data') }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1200));
const post = (p, b) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(async r => ({ s: r.status, j: await r.json() }));
const get = p => fetch(base + p).then(async r => ({ s: r.status, j: await r.json() }));
try {
  const key = 'a'.repeat(32);
  const data = { lv: 2, items: [{ key: 'i1', name: '가게', memo: '비밀 메모', photos: [{ s: 'data:image/png;base64,AAAA', k: 'out', c: '' }, { s: 'data:image/jpeg;base64,BBBB', k: 'in', c: '안쪽' }] }], tiles: {} };
  (await post('/api/island', { key, name: '시험', data })).s === 200 ? ok('저장') : bad('저장');
  (await post('/api/island', { key: 'zz', name: 'x', data })).s === 400 ? ok('잘못된 열쇠 거절') : bad('잘못된 열쇠를 받아 버림');
  (await post('/api/island', { key, name: '시험', data: { items: [{ key: 'b', photos: [{ s: 'javascript:alert(1)' }] }] } })).s === 400 ? ok('사진이 아닌 주소는 거절') : bad('사진이 아닌 주소를 받아 버림');
  (await post('/api/island', { key, name: '시험', data: { items: Array.from({ length: 7 }, (_, i) => ({ key: 'p' + i, photos: Array(100).fill({ s: 'data:image/png;base64,AA' }) })) } })).s === 400 ? ok('사진 수 제한 (600장)') : bad('사진 수 제한 없음');
  (await get('/api/island?key=' + key)).s === 405 ? ok('열쇠를 주소로 보내면 거절') : bad('열쇠가 주소로 오가요');
  (await post('/api/island/load', { key })).j.name === '시험' ? ok('열쇠를 본문으로 보내 불러오기') : bad('본문 열쇠로 불러오기 실패');
  await post('/api/island', { key, name: '시험', data });
  const id = (await post('/api/share', { key })).j.id; /^[a-z0-9]{10}$/.test(id || '') ? ok('공유 번호 만들기') : bad('공유 번호');
  const v1 = (await get('/api/shared?id=' + id)).j.data.items[0];
  !v1.memo && v1.photos.length === 1 && v1.photos[0].k === 'out' ? ok('기본은 메모·내관 사진 숨김') : bad('메모나 내관 사진이 그대로 공개됨');
  await post('/api/island', { key, name: '시험', data, pubMemo: true });
  const v2 = (await get('/api/shared?id=' + id)).j.data.items[0];
  v2.memo && v2.photos.length === 2 ? ok('허락하면 메모·내관 사진 공개') : bad('공개 허용이 반영되지 않음');
  (await get('/api/list')).j.islands.length === 0 ? ok('링크 공개는 목록에 안 나옴') : bad('목록 공개를 고르지 않았는데 목록에 나옴');
  const data2 = { ...data, items: [...data.items, { key: 'i2', name: '숨길 곳', priv: true, photos: [] }], tiles: { '0,0': { preset: 'cafe', name: '숨길 곳', priv: true } } };
  await post('/api/island', { key, name: '시험', data: data2, pubMemo: true, listed: true });
  const lst = (await get('/api/list')).j.islands; lst.length === 1 && lst[0].photos === 1 ? ok('목록 공개를 고르면 목록에 나옴 (숨긴 장소는 세지 않음)') : bad('섬 목록');
  const v3 = (await get('/api/shared?id=' + id)).j.data; v3.items.length === 1 && !Object.keys(v3.tiles).length ? ok('"공유 때 숨기기" 장소는 공개에서 빠짐') : bad('숨기기로 표시한 장소가 공개됨');
  JSON.stringify((await get('/api/list')).j).includes(key) ? bad('목록에 열쇠가 새어 나감') : ok('목록에 열쇠 없음');
  // 대화: 실시간 말풍선 + 방명록
  const r1 = await post('/api/room', { id, cid: 'guest0001', who: '손님', x: 1, z: 2, look: { face: 'curious' }, text: '안녕하세요', since: 0 });
  r1.s === 200 && r1.j.msgs.length === 1 && r1.j.people.length === 1 ? ok('대화방: 손님이 말하기') : bad('대화방 말하기 ' + JSON.stringify(r1.j));
  const r2 = await post('/api/room', { key, cid: 'owner0001', who: '주인', since: 0 });
  r2.j.people.length === 2 && r2.j.people.some(p => p.owner) && r2.j.msgs[0].text === '안녕하세요' ? ok('대화방: 주인도 열쇠로 들어와 말을 받음') : bad('주인 대화방 ' + JSON.stringify(r2.j));
  JSON.stringify(r2.j).includes(key) ? bad('대화방에 열쇠가 새어 나감') : ok('대화방에 열쇠 없음');
  (await post('/api/room', { id: 'zzzzzzzzzz', cid: 'guest0001' })).s === 404 ? ok('공유 안 한 섬은 대화방 없음') : bad('없는 섬에 대화방이 열림');
  (await post('/api/guest', { id, who: '손님', text: '또 올게요\u0000<b>' })).s === 200 ? ok('방명록 남기기') : bad('방명록 남기기');
  const g1 = (await post('/api/guest/list', { key })).j.notes; g1.length === 1 && !/\u0000/.test(g1[0].text) ? ok('주인이 방명록 읽기 (제어 문자 제거)') : bad('방명록 읽기 ' + JSON.stringify(g1));
  await post('/api/guest/del', { key, n: g1[0].n }); (await get('/api/guest?id=' + id)).j.notes.length === 0 ? ok('주인이 방명록 지우기') : bad('방명록 지우기');
  await post('/api/unshare', { key }); (await get('/api/shared?id=' + id)).s === 404 ? ok('공유 끄면 404') : bad('공유를 꺼도 열림');
  const many = { items: Array.from({ length: 201 }, (_, i) => ({ key: 'k' + i })) };
  (await post('/api/island', { key: 'b'.repeat(32), name: 'x', data: many })).s === 400 ? ok('아이템 개수 제한') : bad('아이템 개수 제한 없음');
} catch (e) { bad('서버 검사 중 오류: ' + e.message); }
srv.kill();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(fail ? `\n❌ 실패 ${fail}건` : '\n✅ 모두 통과');
// 선택: node 검사.mjs --phone  → 위 검사 뒤에 폰 화면 자동 시험(도구/폰시험.mjs)도 이어서 돌려요 (playwright 필요, 몇 분 걸려요. 폰 시험 결과는 위 "모두 통과"와 따로 보여 줘요)
let phoneFail = 0;
if (process.argv.some(a => a === '--phone' || a.startsWith('--phone=') || a.startsWith('--only='))) {
  console.log('\n[폰 자동 시험] node 도구/폰시험.mjs');
  const r = spawnSync(process.execPath, [path.join(root, '도구/폰시험.mjs'), ...process.argv.filter(a => /^--(only|phone)=/.test(a))], { stdio: 'inherit' });
  phoneFail = r.status === 0 ? 0 : r.status === 2 ? 2 : 1;
  console.log(r.status === 0 ? '\n📱 폰 시험 모두 통과' : r.status === 2 ? '\n📱 폰 시험을 못 돌렸어요 (playwright 설치 안내 참고)' : '\n📱 폰 시험에서 실패한 항목이 있어요 (위 "실패 항목" 참고)');
}
process.exit(fail || phoneFail ? 1 : 0);
