// 남의 섬에서 온 "사진 전용 코드"를 안전하게 모델로 바꾸는 작업자(Worker)예요.
// 화면(DOM)·저장소(localStorage)·내 쿠키에 닿을 수 없는 별도 공간에서만 코드를 실행하고, 결과는 코드가 아니라 "모양 데이터(JSON)"로만 돌려줘요.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'caches', 'BroadcastChannel', 'navigator', 'Worker', 'SharedWorker']) {
  try { Object.defineProperty(self, k, { value: undefined, writable: false, configurable: false }); } catch (e) { /* 막지 못해도 계속 */ }
}

self.onmessage = e => {
  const { id, code } = e.data || {};
  try {
    if (typeof code !== 'string' || code.length > 24000) throw new Error('코드가 너무 길어요');
    // AI가 함수만 정의하고 부르지 않는 경우가 있어요 → 함수 이름을 찾아 대신 불러 줘요(이미 return 하면 이 줄은 안 쓰여요).
    const m = code.match(/^function\s+([A-Za-z_$][\w$]*)\s*\(\s*\)/m);
    const fn = new Function('THREE', '"use strict";\n' + code + (m ? '\n;return ' + m[1] + '();' : ''));
    const out = fn(THREE);
    if (!out || !out.isObject3D) throw new Error('모양이 만들어지지 않았어요');
    let meshes = 0; out.traverse(o => { if (o.isMesh) meshes++; });
    if (meshes < 1 || meshes > 400) throw new Error('조각 수가 범위를 벗어났어요');
    const json = out.toJSON();
    delete json.images; delete json.textures;                          // 바깥 주소를 불러오는 그림은 넣지 않아요
    if (Array.isArray(json.materials)) json.materials.forEach(m => { for (const k of Object.keys(m)) if (/map$/i.test(k) || k === 'envMap') delete m[k]; });
    const s = JSON.stringify(json); if (s.length > 3e6) throw new Error('모양 데이터가 너무 커요');
    self.postMessage({ id, json });
  } catch (err) { self.postMessage({ id, error: String((err && err.message) || err) }); }
};
