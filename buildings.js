import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/* ---------- 프리셋 (AI가 돌려줄 법한 값) ---------- */
const PRESETS = {
  stoneHouse: { type:"house", name:"초록 지붕 돌담집", color:"#3f3f46", floors:1, width:3.2, depth:2.4, roof:"gable", wallColor:"#4b4b52", roofColor:"#3b8f5b", wallMaterial:"stone", windows:2, chimney:true },
  photoCafe:  { type:"house", name:"하얀 타일 카페", color:"#f6f3ec", floors:1, width:3.2, depth:3.5, roof:"gable", wallColor:"#f8f5ee", roofColor:"#dcd6c8", wallMaterial:"plaster", windows:1, chimney:false, panels:true, panelColor:"#b98b6a", doorColor:"#9a6b3f", steps:true, bigWindow:true, sideWindows:4, bushes:true },
  kiosk:      { type:"house", name:"청록 문 노란 카페", color:"#d9d27c", floors:1, width:2.5, depth:2.1, wallHeight:2.1, roof:"flat", wallColor:"#ddd57e", roofColor:"#d6cf78", wallMaterial:"plaster", windows:1, chimney:false, panels:true, panelStyle:"metal", panelColor:"#9fabaa", frontOpening:true, doorColor:"#6cc3b8", steps:true, bigWindow:false, sideWindows:0, bushes:false, sideFace:"right", sideAwning:true, sideSlab:true, sidePipe:true },
  cafe:       { type:"house", name:"바다 앞 카페", color:"#f4efe6", floors:2, width:3.6, depth:2.6, roof:"flat", wallColor:"#f4efe6", roofColor:"#6b7f8c", wallMaterial:"plaster", windows:3, chimney:false },
  lighthouse: { type:"lighthouse", name:"하얀 등대", color:"#ffffff", height:4.5, stripeColor:"#d9453d" },
  oreum:      { type:"oreum", name:"구름 쓴 오름", color:"#5a9e5c", height:2.2, peakColor:"#8cc77d", cloud:true },
  tree:       { type:"tree", name:"귤나무", color:"#58b368", height:2.2, fruit:true, fruitColor:"#ff9f1c" },
  hallasan:   { type:"hallasan", name:"눈 덮인 한라산", color:"#62ad6e", peakColor:"#f4f8f6", cloud:true },
  flower:     { type:"flower", name:"동백꽃", color:"#ff7a93" },
  canola:     { type:"canola", name:"유채꽃밭", color:"#ffd23f" },
  bush:       { type:"bush", name:"수국 덤불", color:"#8bb8e8" },
  rock:       { type:"rock", name:"현무암 바위", color:"#55555c" },
  wall:       { type:"wall", name:"제주 돌담", color:"#55555c" },
  statue:     { type:"statue", name:"돌하르방", color:"#8e8e8a" },
  bench:      { type:"bench", name:"나무 벤치", color:"#c08a5a" },
  palm:       { type:"palm", name:"야자수", color:"#4fa65a" },
  turbine:    { type:"turbine", name:"풍력발전기", color:"#f5f5f2" },
  lamp:       { type:"lamp", name:"가로등", color:"#4a4a52" },
  fence:      { type:"fence", name:"나무 울타리", color:"#c08a5a" },
  mushroom:   { type:"mushroom", name:"빨간 버섯", color:"#e0645a" },
  pony:       { type:"pony", name:"제주 조랑말", color:"#a9784f" },
  stoneTower: { type:"stoneTower", name:"방사탑", color:"#55555c" },
  crate:      { type:"crate", name:"귤 상자", color:"#ff9f1c" },
  mailbox:    { type:"mailbox", name:"우체통", color:"#e0645a" },
  parasol:    { type:"parasol", name:"해변 파라솔", color:"#ff7a93" },
  pond:       { type:"pond", name:"작은 연못", color:"#7fd3e8" },
  pampas:     { type:"pampas", name:"억새", color:"#f0e2b8" },
  cat:        { type:"cat", name:"길고양이", color:"#e8a24c" },
  dog:        { type:"dog", name:"누렁이", color:"#d9a066" },
  chicken:    { type:"chicken", name:"꼬꼬닭", color:"#ffffff" }
};

/* ---------- 값 검사: AI 응답이 이상해도 안전하게 ---------- */
const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const col = (v, d) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)) ? v : d;
const pick = (v, list, d) => list.includes(v) ? v : d;

function cleanParts(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 70).map(q => q && typeof q === 'object' ? ({
    label: String(q.label || '').slice(0, 16),
    kind: pick(q.kind, ['box', 'glass', 'frame', 'cylinder', 'ball', 'rock', 'gable'], 'box'),
    face: pick(q.face, ['front', 'back', 'left', 'right', 'roof', 'ground'], 'front'),
    u: num(q.u, -0.3, 1.3, 0.5), v: num(q.v, -0.2, 1.3, 0.5), w: num(q.w, 0.01, 1.5, 0.2), h: num(q.h, 0.01, 1.5, 0.2),
    t: num(q.t, 0.02, 0.9, 0.06), o: num(q.o, 0, 1, 0), color: col(q.color, '#888888'), guess: !!q.guess }) : null).filter(Boolean);
}

// 건물을 이루는 덩어리 하나(본채, 증축부, 낮은 부속채, 탑 등)를 건물 조립 값으로 바꿔요. x,z는 본채 중심 기준 위치.
function cleanVolumes(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 8).map(v => {
    if (!v || typeof v !== 'object') return null;
    const wc = col(v.wallColor, '#e8e2d4');
    return { label: String(v.label || '').slice(0, 16), x: num(v.x, -4, 4, 0), z: num(v.z, -4, 4, 0), y: num(v.y, 0, 4, 0),
      floors: 1, width: num(v.w, 0.5, 6, 2), depth: num(v.d, 0.5, 6, 2), wallHeight: num(v.h, 0.4, 4.5, 1.2),
      roof: pick(v.roof, ['gable','hip','flat','shed','none'], 'flat'), ridge: pick(v.ridge, ['z','x'], 'z'), shedHigh: pick(v.shedHigh, ['left','right'], 'right'),
      roofH: num(v.roofH, 0.1, 1.8, 0.6), eave: num(v.eave, 0, 0.4, 0.02), wallColor: wc, roofColor: col(v.roofColor, '#a09a90'),
      wallMaterial: pick(v.wallMaterial, ['stone','plaster'], 'plaster'), parts: cleanParts(v.parts), bare: true, windows: 1, chimney: false };
  }).filter(Boolean);
}
/* 사진 전용 코드: AI가 그 사진의 건물만을 위해 쓴 Three.js 코드를 실행해서 모델을 만들어요 (THREE 외에는 접근하지 못하게 막아 둠) */
function buildCode(f) {
  const g = new THREE.Group();
  if (f.json) {                                                        // 남에게서 받은 아이템: 코드를 실행하지 않고 이미 안전하게 만들어 둔 모양 데이터만 읽어요
    try { const o = new THREE.ObjectLoader().parse(f.json); if (o && o.isObject3D) g.add(o); } catch (e) { g.userData.error = String(e && e.message || e); }
    return g;
  }
  try {
    const fn = new Function('THREE', 'window', 'document', 'fetch', 'localStorage', 'globalThis', 'self', 'XMLHttpRequest', '"use strict";\n' + f.code);
    const out = fn(THREE);
    if (out && out.isObject3D) g.add(out);
  } catch (e) { console.warn('사진 전용 코드 오류:', e); g.userData.error = String(e && e.message || e); }
  return g;
}
function sanitize(r) {
  if (r && r.type === 'code') return { type: 'code', name: String(r.name || '이름 없는 아이템').slice(0, 20), color: col(r.color, '#cccccc'), code: String(r.code || '').slice(0, 24000), json: r.json && typeof r.json === 'object' ? r.json : undefined };
  const type = pick(r.type, ['house','lighthouse','oreum','hallasan','tree','flower','canola','bush','rock','wall','statue','bench','palm','turbine','lamp','fence','mushroom','pony','stoneTower','crate','mailbox','parasol','pond','pampas','cat','dog','chicken'], 'house');
  const o = { type, name: String(r.name || '이름 없는 아이템').slice(0, 20), color: col(r.color, '#cccccc') };
  if (type === 'house') Object.assign(o, {
    floors: Math.round(num(r.floors, 1, 3, 1)), width: num(r.width, 2, 4.5, 3), depth: num(r.depth, 2, 3.5, 2.5),
    roof: pick(r.roof, ['gable','hip','flat','shed','none'], 'gable'), ridge: pick(r.ridge, ['z','x'], 'z'), shedHigh: pick(r.shedHigh, ['left','right'], 'right'), roofH: num(r.roofH, 0.15, 1.5, 0.9), wallColor: col(r.wallColor, o.color), roofColor: col(r.roofColor, '#a0522d'),
    wallMaterial: pick(r.wallMaterial, ['stone','plaster'], 'plaster'), windows: Math.round(num(r.windows, 1, 4, 2)), chimney: !!r.chimney,
    panels: !!r.panels, panelColor: col(r.panelColor, '#b98b6a'), doorColor: col(r.doorColor, '#6b4a2f'),
    wallHeight: num(r.wallHeight, 0, 3, 0),
    sideFace: pick(r.sideFace, ['left','right'], 'left'), sideAwning: !!r.sideAwning, sidePipe: !!r.sidePipe, sideSlab: !!r.sideSlab,
    panelStyle: pick(r.panelStyle, ['tile','metal'], 'tile'), frontOpening: !!r.frontOpening,
    volumes: cleanVolumes(r.volumes),
    parts: cleanParts(r.parts), eave: num(r.eave, 0, 0.4, Array.isArray(r.parts) && r.parts.length ? 0.02 : 0.25),
    balcony: !!r.balcony, longGlass: !!r.longGlass, glassFront: !!r.glassFront, frameColor: col(r.frameColor, '#5a4038'),
    steps: !!r.steps, bigWindow: !!r.bigWindow, sideWindows: Math.round(num(r.sideWindows, 0, 6, 0)), bushes: !!r.bushes });
  if (type === 'lighthouse') Object.assign(o, { height: num(r.height, 3, 6, 4.5), stripeColor: col(r.stripeColor, '#d9453d') });
  if (type === 'oreum') Object.assign(o, { height: num(r.height, 1, 3, 2), peakColor: col(r.peakColor, '#8cc77d'), cloud: !!r.cloud, wide: num(r.wide, 0.8, 1.4, 1.3) });
  if (type === 'tree') Object.assign(o, { height: num(r.height, 1.5, 3, 2.2), fruit: !!r.fruit, fruitColor: col(r.fruitColor, '#ff9f1c') });
  if (type === 'hallasan') Object.assign(o, { peakColor: col(r.peakColor, '#f4f8f6'), cloud: !!r.cloud });
  return o;
}

/* ---------- 건물 조립 ---------- */
// 동물의 숲 느낌: 파스텔로 살짝 풀어 주고, 윤기 없는 매끈한 재질
const CREAM = new THREE.Color('#fff6e8');
const mat = (c) => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).lerp(CREAM, 0.12), roughness: 1, metalness: 0 });
// 모서리가 둥근 상자
const box = (w,h,d,c,x,y,z) => {
  const r = Math.min(0.09, Math.min(w, h, d) * 0.3);
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat(c)); m.position.set(x,y,z); return m;
};

// 색을 살짝 밝게/어둡게 흔들어 돌 느낌을 낸다
function jitter(hex, amt) {
  const c = new THREE.Color(hex); const k = 1 + (Math.random() - 0.5) * amt;
  c.multiplyScalar(k); return '#' + c.getHexString();
}

// AI가 나열한 특징 하나하나를 건물 면 위에 놓는다. u=면의 왼→오른쪽(0~1), v=벽 높이 방향 중심(0~1), w·h=면 크기에 대한 비율, t=튀어나온 두께, o=벽에서 띄운 거리
function addParts(g, parts, W, D, H) {
  // 유리는 AI가 적은 색(어두운 실내, 반사된 하늘 등)이 창마다 달라도 유리처럼 보이게: 유리 톤으로 70% 맞추고 광택을 줘요
  const GLASS = new THREE.Color('#8fc9dc');
  const glassMat = c => { const col = new THREE.Color(c).lerp(GLASS, 0.7); return new THREE.MeshStandardMaterial({ color: col, roughness: 0.12, metalness: 0.25, emissive: col.clone().multiplyScalar(0.18) }); };
  for (const q of parts) {
    const faceLen = (q.face === 'front' || q.face === 'back') ? W : D;
    const pw = Math.max(0.05, q.w * faceLen), ph = Math.max(0.05, q.h * H), t = q.t, o = q.o, hu = (q.u - 0.5) * faceLen;
    let x = 0, y = q.v * H, z = 0, bw = pw, bd = t, ry = 0;
    if (q.face === 'front')      { x = hu;  z = D / 2 + o + t / 2; }
    else if (q.face === 'back')  { x = -hu; z = -D / 2 - o - t / 2; ry = Math.PI; }
    else if (q.face === 'left')  { x = -W / 2 - o - t / 2; z = hu;  bw = t; bd = pw; ry = -Math.PI / 2; }
    else if (q.face === 'right') { x = W / 2 + o + t / 2;  z = -hu; bw = t; bd = pw; ry = Math.PI / 2; }
    else if (q.face === 'roof')  { x = (q.u - 0.5) * W; z = (0.5 - q.v) * D; y = H + 0.7; bw = pw; bd = pw; }
    else                         { x = (q.u - 0.5) * (W + 3); z = (q.v - 0.5) * (D + 3); y = ph / 2; bw = pw; bd = pw; }   // ground
    let m;
    if (q.kind === 'cylinder') m = new THREE.Mesh(new THREE.CylinderGeometry(pw / 2, pw / 2, ph, 16), mat(q.color));
    else if (q.kind === 'ball') m = new THREE.Mesh(new THREE.SphereGeometry(pw / 2, 20, 14), mat(q.color));
    else if (q.kind === 'rock') { m = new THREE.Mesh(new THREE.DodecahedronGeometry(pw / 2, 0), mat(q.color)); m.scale.y = 0.6; y = pw * 0.3; }
    else if (q.kind === 'gable') {                                            // 지붕 밑 박공 삼각형 (유리나 벽)
      const s = new THREE.Shape(); s.moveTo(-pw / 2, 0); s.lineTo(pw / 2, 0); s.lineTo(0, ph); s.closePath();
      m = new THREE.Mesh(new THREE.ShapeGeometry(s), glassMat(q.color));
      const zz = q.face === 'back' ? -D / 2 - o - 0.06 : D / 2 + o + 0.06; m.position.set(q.face === 'back' ? -hu : hu, q.v * H, zz); if (q.face === 'back') m.rotation.y = Math.PI; g.add(m); continue;
    }
    else { m = box(bw, ph, bd, q.color, 0, 0, 0); if (q.kind === 'glass') m.material = glassMat(q.color); }
    m.position.set(x, y, z); g.add(m);
  }
}

// 여러 덩어리로 된 건물: 덩어리마다 따로 만들어 제 위치에 놓고, 전체 크기를 섬 칸에 맞춰요
function buildMulti(p) {
  const g = new THREE.Group();
  p.volumes.forEach(v => { const sub = buildHouse(v); sub.position.set(v.x, v.y, v.z); g.add(sub); });
  const bb = new THREE.Box3().setFromObject(g), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
  g.children.forEach(ch => { ch.position.x -= c.x; ch.position.z -= c.z; ch.position.y -= bb.min.y; });
  const k = Math.min(1, 4.6 / Math.max(sz.x, sz.z, 0.1), 4.2 / Math.max(sz.y, 0.1));
  if (k < 1) g.scale.setScalar(k);
  return g;
}
function buildHouse(p) {
  if (p.volumes && p.volumes.length) return buildMulti(p);
  const g = new THREE.Group();
  const fh = 1.15, H = p.wallHeight || p.floors * fh, W = p.width, D = p.depth;
  g.add(box(W, H, D, p.wallColor, 0, H/2, 0));

  if (p.wallMaterial === 'stone') {            // 돌담 느낌: 작은 돌 조각을 벽면에 붙임
    const s = 0.34;
    for (let y = 0.15; y < H - 0.1; y += 0.28) {
      if (Math.abs(y - fh) < 0.05) continue;
      for (let x = -W/2 + 0.17; x < W/2 - 0.1; x += s) {
        for (const side of [1, -1]) {
          const st = box(0.3, 0.22, 0.06, jitter(p.wallColor, 0.5), x + (Math.random()-0.5)*0.04, y, side * (D/2 + 0.02));
          g.add(st);
        }
      }
      for (let z = -D/2 + 0.17; z < D/2 - 0.1; z += s) {
        for (const side of [1, -1]) {
          g.add(box(0.06, 0.22, 0.3, jitter(p.wallColor, 0.5), side * (W/2 + 0.02), y, z + (Math.random()-0.5)*0.04));
        }
      }
    }
  }

  const baseCount = g.children.length;
  const custom = p.bare || (p.parts && p.parts.length > 0);                                // AI가 나열한 특징 목록이 있으면 그대로 조립
  // 문과 창문 (앞면 = +z)
  const fz = D / 2, glass = '#9fd3e6', dark = '#2b3640';
  const tilePanels = p.panels && p.panelStyle === 'tile';
  const doorX = tilePanels ? W * 0.1 : (p.frontOpening ? -W * 0.12 : (p.balcony ? W * 0.24 : 0));
  if (p.floors > 1) g.add(box(W + 0.05, 0.07, D + 0.05, '#8d8074', 0, fh, 0));   // 층 구분선
  if (p.frontOpening) {                                                        // 정면이 뚫린 가게 입구
    g.add(box(W * 0.64, H * 0.82, 0.08, '#4a3a30', 0, H * 0.44, fz + 0.02));
    g.add(box(W * 0.56, H * 0.7, 0.06, '#2a2420', 0, H * 0.44, fz + 0.06));
    g.add(box(0.3, 0.3, 0.05, '#f0b050', W * 0.1, H * 0.62, fz + 0.1));          // 안쪽 따뜻한 조명
  }
  const dh = p.frontOpening ? H * 0.78 : 1.0;                                  // 문 높이 (벽 높이에 비례)
  g.add(box(0.8, dh, 0.08, p.frontOpening ? '#4a3a30' : '#efe9dc', doorX, dh / 2, fz + 0.04));  // 문틀
  g.add(box(0.34, dh * 0.9, 0.06, p.doorColor, doorX - 0.18, dh * 0.47, fz + 0.1));     // 쌍여닫이 문 (왼쪽)
  g.add(box(0.34, dh * 0.9, 0.06, p.doorColor, doorX + 0.18, dh * 0.47, fz + 0.1));     // 쌍여닫이 문 (오른쪽)
  g.add(box(0.26, dh * 0.42, 0.04, glass, doorX - 0.18, dh * 0.66, fz + 0.14));
  g.add(box(0.26, dh * 0.42, 0.04, glass, doorX + 0.18, dh * 0.66, fz + 0.14));
  if (p.steps) {                                                               // 문 앞 계단
    g.add(box(1.3, 0.07, 0.42, '#b9b2a6', doorX, 0.035, fz + 0.21));
    g.add(box(1.1, 0.07, 0.3, '#c9c2b6', doorX, 0.105, fz + 0.15));
  }
  if (p.panels && p.panelStyle === 'metal') {                                  // 양옆 금속 패널 (문처럼 열린 모양)
    [-1, 1].forEach(s => g.add(box(0.62, H * 0.8, 0.07, p.panelColor, s * W * 0.43, H * 0.46, fz + 0.1)));
  }
  if (tilePanels) {                                                            // 타일 장식 패널 + 창
    const panel = (cx, withWindow) => {
      const pw = 0.86, ph = H * 0.62, cy = H * 0.58;
      g.add(box(pw, ph, 0.05, p.panelColor, cx, cy, fz + 0.03));
      for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) {
        if ((i + j) % 2) continue;
        g.add(box(pw / 5 * 0.62, ph / 6 * 0.62, 0.02, '#ecdcbf', cx + (i - 2) * pw / 5, cy + (j - 2.5) * ph / 6, fz + 0.065));
      }
      if (withWindow) {
        g.add(box(pw * 0.55, ph * 0.55, 0.07, '#f7f3ea', cx, cy, fz + 0.09));
        g.add(box(pw * 0.42, ph * 0.42, 0.08, dark, cx, cy, fz + 0.1));
      }
    };
    panel(-W * 0.28, true);
    panel(W * 0.36, false);
  } else if (!p.glassFront) {
    for (let f = 0; f < p.floors; f++) {
      const y = f * fh + 0.75;
      for (let i = 0; i < p.windows; i++) {
        const x = ((i + 1) / (p.windows + 1) - 0.5) * W;
        if (f === 0 && Math.abs(x - doorX) < 0.6) continue;
        if (p.balcony && f >= 1 && x > -0.2) continue;
        g.add(box(0.4, 0.4, 0.1, '#bfe6f5', x, y, fz + 0.07));
      }
    }
  }
  // 옆면(-x): 큰 창 + 작은 창 줄
  const sx = p.sideFace === 'right' ? 1 : -1;                                  // 사진에서 보이는 옆면 방향
  const sideX = sx * (W / 2);
  if (p.bigWindow) {
    g.add(box(0.07, H * 0.68, 0.82, '#f7f3ea', sideX + sx * 0.03, H * 0.52, fz - 0.7));
    g.add(box(0.08, H * 0.58, 0.68, dark, sideX + sx * 0.04, H * 0.52, fz - 0.7));
  }
  for (let i = 0; i < p.sideWindows; i++) {
    g.add(box(0.06, 0.3, 0.2, dark, sideX + sx * 0.03, H * 0.62, fz - 1.5 - i * 0.42));
  }
  if (p.longGlass) {                                                           // 옆면 긴 유리창 띠 (위층 크게, 아래층 작게)
    const gl = '#8cc4d6';
    const band = (y, h, len, z) => { g.add(box(0.06, h + 0.1, len + 0.1, '#3d3a37', sideX + sx * 0.03, y, z)); g.add(box(0.07, h, len, gl, sideX + sx * 0.05, y, z)); };
    band(H * 0.72, 0.62, D * 0.62, -D * 0.06);
    if (p.floors > 1) band(0.62, 0.55, D * 0.34, -D * 0.2);
  }
  if (p.balcony) {                                                             // 2층 정면 발코니: 바닥판 + 유리 난간 + 유리문
    const bw = W * 0.46, bx = W * 0.24, by = fh, bz = fz + 0.3;
    g.add(box(bw, 0.08, 0.6, '#b9b6ae', bx, by, bz));
    g.add(box(bw, 0.38, 0.03, '#a8dbeb', bx, by + 0.24, fz + 0.58));
    [-1, 1].forEach(s => g.add(box(0.03, 0.38, 0.5, '#a8dbeb', bx + s * bw / 2, by + 0.24, bz)));
    g.add(box(bw + 0.04, 0.04, 0.04, '#d8d8d4', bx, by + 0.45, fz + 0.58));
    g.add(box(bw * 0.8, 0.78, 0.05, '#2f3b44', bx, by + 0.45, fz + 0.03));
    g.add(box(bw * 0.7, 0.68, 0.06, '#7ab5c8', bx, by + 0.45, fz + 0.05));
  }
  if (p.sideAwning) {                                                          // 옆면 창 + 비스듬히 열린 차양
    g.add(box(0.07, H * 0.42, 0.72, '#4a3a30', sideX + sx * 0.03, H * 0.46, fz - 0.75));
    g.add(box(0.08, H * 0.32, 0.58, '#1f2a30', sideX + sx * 0.05, H * 0.46, fz - 0.75));
    const aw = box(0.5, 0.05, 0.8, '#3a3430', sideX + sx * 0.28, H * 0.74, fz - 0.75);
    aw.rotation.z = -sx * 0.55; g.add(aw);
  }
  if (p.sideSlab) {                                                            // 옆으로 튀어나온 콘크리트 처마
    g.add(box(0.55, 0.12, 0.9, '#bdb7aa', sideX + sx * 0.28, H * 0.86, fz - 0.55));
  }
  if (p.sidePipe) {                                                            // 모서리 세로 배관 + 흰 벽등
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, H * 0.95, 14), mat('#e2e2de'));
    pipe.position.set(sideX + sx * 0.06, H * 0.48, fz - 0.02); g.add(pipe);
    g.add(box(0.14, 0.22, 0.14, '#f5f5f2', sideX + sx * 0.07, H * 0.97, fz + 0.01));
  }
  if (p.bushes) {                                                              // 화단 덤불
    [[-W * 0.46, fz + 0.3, 0.3], [W * 0.3, fz + 0.4, 0.26], [W * 0.5, fz + 0.25, 0.3]].forEach(([x, z, r]) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat('#6fb35f')); b.position.set(x, r * 0.8, z); g.add(b);
    });
  }

  if (custom) {
    while (g.children.length > baseCount) g.remove(g.children[g.children.length - 1]);   // 기본 장식은 걷어내고
    addParts(g, p.parts, W, D, H);                                                       // 목록의 부품만 올려요
  }
  if (!custom && p.glassFront) {                                               // 정면 전체가 유리: 프레임 + 유리 + 격자 + 박공 유리
    const gw = W * 0.9, gh = H * 0.94, gy = gh / 2 + 0.03, gz = fz + 0.05, fc = p.frameColor, gl = '#86bfd3';
    g.add(box(gw + 0.1, gh + 0.1, 0.06, fc, 0, gy, gz));
    g.add(box(gw, gh, 0.07, gl, 0, gy, gz + 0.03));
    for (let i = 1; i < 4; i++) g.add(box(0.05, gh, 0.05, fc, -gw / 2 + gw * i / 4, gy, gz + 0.08));
    const rows = p.floors * 2; for (let j = 1; j < rows; j++) g.add(box(gw, 0.04, 0.05, fc, 0, 0.03 + gh * j / rows, gz + 0.08));
    g.add(box(gw + 0.1, 0.1, 0.09, fc, 0, p.floors > 1 ? fh : H * 0.55, gz + 0.06));   // 층 구분 프레임
    if (p.roof === 'gable') {
      const tw = W / 2 - 0.05, th = 0.78, sh2 = new THREE.Shape(); sh2.moveTo(-tw, 0); sh2.lineTo(tw, 0); sh2.lineTo(0, th); sh2.closePath();
      const tri = new THREE.Mesh(new THREE.ShapeGeometry(sh2), new THREE.MeshStandardMaterial({ color: gl, roughness: 0.4 })); tri.position.set(0, H + 0.1, D / 2 + 0.31); g.add(tri);
      g.add(box(0.05, th, 0.03, fc, 0, H + 0.1 + th / 2, D / 2 + 0.33));
      g.add(box(tw * 2, 0.05, 0.03, fc, 0, H + 0.12, D / 2 + 0.33));
    }
  }

  // 지붕
  if (p.roof === 'gable' || p.roof === 'shed') {
    const e = p.eave, bv = Math.min(0.07, 0.03 + e * 0.2);                     // e: 처마가 벽 밖으로 나오는 길이 (0이면 벽과 지붕이 바로 이어져요)
    const alongX = p.ridge === 'x', span = alongX ? D : W, len = alongX ? W : D;   // 지붕마루 방향: z=앞뒤로 길게, x=좌우로 길게
    const sh = new THREE.Shape(); const rw = span / 2 + e - bv * 0.5, rh = p.roofH;
    if (p.roof === 'gable') { sh.moveTo(-rw, 0); sh.lineTo(rw, 0); sh.lineTo(0, rh); }
    else { sh.moveTo(-rw, 0); sh.lineTo(rw, 0); sh.lineTo(p.shedHigh === 'left' ? -rw : rw, rh); }   // 한쪽으로만 기운 지붕
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: len + e * 2 - bv, bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelSegments: 3 });
    const r = new THREE.Mesh(geo, mat(p.roofColor)); r.position.set(0, 0, -len / 2 - e + bv * 0.5);
    const rg = new THREE.Group(); rg.add(r); rg.position.y = H - 0.02; rg.rotation.y = alongX ? -Math.PI / 2 : 0; g.add(rg);
  } else if (p.roof === 'hip') {
    const r = new THREE.Mesh(new THREE.ConeGeometry(Math.max(W, D) * 0.78, 1, 4), mat(p.roofColor));
    r.rotation.y = Math.PI / 4; r.scale.set(W / Math.max(W, D), 1, D / Math.max(W, D)); r.position.y = H + 0.5; g.add(r);
  } else if (p.roof !== 'none') {
    const e = p.eave; g.add(box(W + e * 1.2, 0.3, D + e * 2.8, p.roofColor, 0, H + 0.13, e * 0.8));      // 납작 지붕 (처마 값만큼 앞으로 나옴)
  }
  if (p.chimney && p.roof !== 'flat') g.add(box(0.3, 0.7, 0.3, '#7a6a5a', W/4, H + 0.8, -D/6));
  return g;
}

function buildLighthouse(p) {
  const g = new THREE.Group(); const H = p.height, n = 5, seg = H / n;
  for (let i = 0; i < n; i++) {
    const rb = 0.8 - (i / n) * 0.35, rt = 0.8 - ((i + 1) / n) * 0.35;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, seg, 32), mat(i % 2 ? p.stripeColor : p.color));
    m.position.y = seg * i + seg / 2; g.add(m);
  }
  const gal = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.1, 10), mat('#333')); gal.position.y = H + 0.05; g.add(gal);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.5, 10), new THREE.MeshStandardMaterial({ color: '#ffe680', emissive: '#ffcc33', emissiveIntensity: 0.6 }));
  lamp.position.y = H + 0.35; g.add(lamp);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.45, 10), mat(p.stripeColor)); cap.position.y = H + 0.82; g.add(cap);
  return g;
}

function buildOreum(p) {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2, 40, 20, 0, Math.PI*2, 0, Math.PI/2), mat(p.color));
  dome.scale.set(p.wide, p.height / 2, p.wide); g.add(dome);
  const peak = new THREE.Mesh(new THREE.SphereGeometry(1.1, 32, 16, 0, Math.PI*2, 0, Math.PI/2), mat(p.peakColor));
  peak.scale.set(1.0, p.height / 2 * 0.55, 1.0); peak.position.y = p.height * 0.55; g.add(peak);
  if (p.cloud) {
    const cl = new THREE.Group();
    [[0,0,0,0.5],[0.45,-0.05,0.1,0.38],[-0.45,-0.08,0,0.36],[0.1,0.1,-0.2,0.34]].forEach(([x,y,z,r]) => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshStandardMaterial({ color:'#ffffff', roughness: 1 })); s.position.set(x,y,z); cl.add(s);
    });
    cl.position.set(0.2, p.height + 0.7, 0); g.add(cl);
  }
  return g;
}

// 동글동글한 귤나무: 두 톤의 통통한 잎 뭉치 + 반짝이는 귤 + 작은 꼭지잎
function buildTree(p) {
  const g = new THREE.Group(), H = p.height;
  const mk1 = (r, c, x, y, z, sy = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), mat(c)); m.position.set(x, y, z); m.scale.y = sy; return m; };
  const light = '#' + new THREE.Color(p.color).lerp(new THREE.Color('#d8ff9a'), 0.28).getHexString();
  const deep = '#' + new THREE.Color(p.color).lerp(new THREE.Color('#1f6b4a'), 0.25).getHexString();
  // 줄기 (아래가 살짝 넓고 부드럽게)
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, H * 0.36, 14), mat('#a8704a')); trunk.position.y = H * 0.18; g.add(trunk);
  const flare = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.27, 0.09, 14), mat('#97613f')); flare.position.y = 0.045; g.add(flare);
  const R = H * 0.33, cy = H * 0.64;
  g.add(mk1(R * 0.98, deep, 0, cy - R * 0.12, 0, 0.9));                  // 아래쪽 깊은 초록
  g.add(mk1(R, p.color, 0, cy, 0, 0.94));                                  // 중심 잎 뭉치
  g.add(mk1(R * 0.62, light, R * 0.12, cy + R * 0.82, -R * 0.05));        // 윗부분 밝은 초록
  g.add(mk1(R * 0.5, light, -R * 0.62, cy + R * 0.35, R * 0.25));         // 옆 둥근 잎
  if (p.fruit) {                                                           // 귤: 잎 뭉치 표면에 고르게
    for (let k = 0; k < 11; k++) {
      const a = k * 2.4, y = 0.55 - (k % 5) * 0.27, rr = Math.sqrt(1 - y * y);
      const fx = Math.cos(a) * rr * R * 1.0, fy = cy + y * R * 0.94, fz = Math.sin(a) * rr * R * 1.0;
      g.add(mk1(0.115, p.fruitColor, fx * 1.02, fy, fz * 1.02));
      const leaf = mk1(0.045, '#3a9a4c', fx * 1.02, fy + 0.11, fz * 1.02, 0.5); g.add(leaf);
    }
  }
  return g;
}

// 한라산: 넓게 퍼진 방패 화산 + 평평한 정상 + 백록담(분화구 호수) + 눈
function buildHallasan(p) {
  const g = new THREE.Group();
  const prof = [[2.35, 0], [2.15, 0.3], [1.8, 0.8], [1.45, 1.3], [1.1, 1.8], [0.85, 2.15], [0.7, 2.4], [0.56, 2.36], [0.34, 2.24], [0, 2.2]];
  const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 64);
  const pos = geo.attributes.position, cols = [];
  const green = new THREE.Color(p.color), forest = green.clone().lerp(new THREE.Color('#2f6b4a'), 0.35), rock = new THREE.Color('#9b8f80'), snow = new THREE.Color(p.peakColor);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i); let c;
    if (y < 0.9) c = green.clone().lerp(forest, y / 0.9);
    else if (y < 1.6) c = forest.clone().lerp(rock, (y - 0.9) / 0.7);
    else if (y < 2.05) c = rock.clone().lerp(snow, (y - 1.6) / 0.45);
    else c = snow;
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })); g.add(body);
  const lake = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 28), new THREE.MeshStandardMaterial({ color: '#7fd6ec', roughness: 0.3 }));
  lake.position.y = 2.27; g.add(lake);
  [[1.95, 1.0, 0.5], [-1.9, 1.3, 0.42], [0.6, -2.0, 0.38]].forEach(([x, z, r]) => {          // 산자락의 작은 오름들
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat('#7fb36a')); m.scale.y = 0.8; m.position.set(x, 0, z); g.add(m);
  });
  if (p.cloud) [[0.9, 0.05, 0.2, 0.34], [1.25, -0.04, 0.35, 0.26], [0.55, -0.05, 0.4, 0.24]].forEach(([x, y, z, r]) => {
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 })); s.position.set(x, 2.75 + y, z); g.add(s);
  });
  return g;
}

/* ---------- 장식 아이템 (꽃, 돌담, 돌하르방 등) ---------- */
const sph = (r, c, x, y, z, sy = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), mat(c)); m.position.set(x, y, z); m.scale.y = sy; return m; };
const cylM = (rt, rb, h, c, x, y, z, seg = 16) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(c)); m.position.set(x, y, z); return m; };

function buildFlower(p) {
  const g = new THREE.Group();
  [[0, 0, 0.45], [0.28, 0.12, 0.32], [-0.25, 0.15, 0.38], [0.05, -0.3, 0.3]].forEach(([x, z, h]) => {
    g.add(cylM(0.02, 0.02, h, '#5fa854', x, h / 2, z, 8));
    g.add(sph(0.11, p.color, x, h + 0.04, z)); g.add(sph(0.045, '#ffe27a', x, h + 0.12, z));
  });
  return g;
}
function buildCanola(p) {
  const g = new THREE.Group(); g.add(cylM(0.55, 0.6, 0.1, '#7dc46a', 0, 0.05, 0, 24));
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4, r = 0.08 + (i % 5) * 0.09, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.25 + (i % 3) * 0.06;
    g.add(cylM(0.015, 0.015, h, '#5fa854', x, 0.1 + h / 2, z, 6)); g.add(sph(0.075, p.color, x, 0.12 + h, z));
  }
  return g;
}
function buildBush(p) {
  const g = new THREE.Group();
  g.add(sph(0.36, '#6fb35f', 0, 0.28, 0, 0.85)); g.add(sph(0.26, '#78bd68', 0.3, 0.2, 0.1)); g.add(sph(0.24, '#78bd68', -0.28, 0.2, 0.12));
  [[0, 0.62, 0.1], [0.2, 0.5, 0.25], [-0.2, 0.5, 0.22], [0.32, 0.38, 0.1], [-0.3, 0.36, 0.14]].forEach(([x, y, z]) => g.add(sph(0.11, p.color, x, y, z)));
  return g;
}
function buildRock(p) {
  const g = new THREE.Group(); g.add(sph(0.4, p.color, 0, 0.22, 0, 0.62)); g.add(sph(0.25, '#64646b', 0.42, 0.13, 0.1, 0.6)); g.add(sph(0.16, '#4a4a50', -0.3, 0.08, 0.3, 0.6)); return g;
}
function buildWall(p) {
  const g = new THREE.Group(); const tones = ['#55555c', '#62626a', '#4a4a50', '#6a6a72'];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4 - (r % 2); k++) {
    g.add(box(0.3, 0.19, 0.28, tones[(r * 3 + k) % 4], (k - (3 - (r % 2)) / 2) * 0.3, 0.1 + r * 0.2, 0));
  }
  return g;
}
function buildStatue(p) {
  const g = new THREE.Group(); const c = p.color;
  g.add(cylM(0.27, 0.33, 0.7, c, 0, 0.35, 0)); g.add(sph(0.3, c, 0, 0.95, 0));
  g.add(cylM(0.42, 0.42, 0.06, '#7d7d79', 0, 1.14, 0, 20)); g.add(cylM(0.2, 0.3, 0.16, '#7d7d79', 0, 1.24, 0, 20));
  g.add(sph(0.035, '#333', -0.11, 0.98, 0.27)); g.add(sph(0.035, '#333', 0.11, 0.98, 0.27)); g.add(sph(0.06, '#7d7d79', 0, 0.9, 0.3));
  g.add(sph(0.1, c, -0.14, 0.45, 0.28)); g.add(sph(0.1, c, 0.14, 0.45, 0.28));
  return g;
}
function buildBench(p) {
  const g = new THREE.Group();
  g.add(box(1.0, 0.07, 0.36, p.color, 0, 0.36, 0)); g.add(box(1.0, 0.32, 0.06, '#a77a4b', 0, 0.58, -0.16));
  [[-0.42, 0.14], [0.42, 0.14], [-0.42, -0.14], [0.42, -0.14]].forEach(([x, z]) => g.add(box(0.07, 0.34, 0.07, '#7a5a3a', x, 0.17, z)));
  return g;
}
function buildPalm(p) {
  const g = new THREE.Group();
  for (let k = 0; k < 4; k++) { const t = cylM(0.09 - k * 0.01, 0.1 - k * 0.01, 0.5, '#a88458', k * k * 0.04, 0.25 + k * 0.48, 0, 10); t.rotation.z = -0.1 * k; g.add(t); }
  const top = new THREE.Group(); top.position.set(0.36, 2.0, 0); g.add(top);
  for (let k = 0; k < 7; k++) {
    const lg = new THREE.Group(); lg.rotation.y = k * Math.PI * 2 / 7;
    const leaf = sph(0.5, p.color, 0.45, 0, 0, 1); leaf.scale.set(1, 0.12, 0.3); leaf.rotation.z = -0.35; lg.add(leaf); top.add(lg);
  }
  top.add(sph(0.09, '#7a5230', 0.08, -0.08, 0.06)); top.add(sph(0.09, '#7a5230', -0.07, -0.08, -0.05));
  return g;
}
function buildTurbine(p) {
  const g = new THREE.Group();
  g.add(cylM(0.06, 0.11, 3.0, p.color, 0, 1.5, 0)); g.add(box(0.18, 0.16, 0.42, p.color, 0, 3.05, 0.05));
  const hub = new THREE.Group(); hub.position.set(0, 3.05, 0.3); hub.userData.spin = true; g.add(hub);
  hub.add(sph(0.09, '#e8e8e4', 0, 0, 0));
  for (let k = 0; k < 3; k++) { const b = new THREE.Group(); b.rotation.z = k * Math.PI * 2 / 3; b.add(box(0.1, 1.0, 0.03, '#fbfbf8', 0, 0.55, 0)); hub.add(b); }
  return g;
}

/* ---------- 새 장식들 ---------- */
// 걸을 때 흔들리는 다리: 몸에 붙는 위치(hipY)에서 아래로 뻗고, userData.leg 에 박자(0 또는 1)를 달아 둬요
const legG = (c, x, z, hipY, h, t, ph) => { const gp = new THREE.Group(); gp.position.set(x, hipY, z); gp.add(box(t, h, t, c, 0, -h / 2, 0)); gp.userData.leg = ph; return gp; };
function buildLamp(p) {
  const g = new THREE.Group();
  g.add(cylM(0.1, 0.13, 0.08, '#4a4a52', 0, 0.04, 0, 14)); g.add(cylM(0.035, 0.045, 1.0, '#555a63', 0, 0.55, 0, 10));
  g.add(cylM(0.12, 0.08, 0.06, '#4a4a52', 0, 1.08, 0, 12));
  const bulb = sph(0.13, '#fff3b0', 0, 1.22, 0); bulb.material.emissive = new THREE.Color('#ffd66b'); bulb.material.emissiveIntensity = 0.7; bulb.userData.bulb = true; g.add(bulb);
  g.add(cylM(0.02, 0.14, 0.1, '#4a4a52', 0, 1.36, 0, 12)); return g;
}
function buildFence(p) {
  const g = new THREE.Group(); g.add(box(1.0, 0.05, 0.05, p.color, 0, 0.22, 0)); g.add(box(1.0, 0.05, 0.05, p.color, 0, 0.4, 0));
  [-0.45, -0.15, 0.15, 0.45].forEach(x => g.add(box(0.07, 0.5, 0.07, '#a77a4b', x, 0.25, 0))); return g;
}
function buildMushroom(p) {
  const g = new THREE.Group(); g.add(cylM(0.09, 0.12, 0.3, '#fff3df', 0, 0.15, 0, 12)); g.add(sph(0.3, p.color, 0, 0.32, 0, 0.62));
  [[0.1, 0.5, 0.12], [-0.14, 0.46, 0.06], [0.0, 0.5, -0.17]].forEach(([x, y, z]) => g.add(sph(0.045, '#ffffff', x, y, z)));
  g.add(sph(0.1, p.color, 0.42, 0.1, 0.1, 0.7)); g.add(cylM(0.03, 0.04, 0.12, '#fff3df', 0.42, 0.05, 0.1, 8)); return g;
}
function buildPony(p) {
  const g = new THREE.Group(), c = p.color, dark = '#4a3a30';
  g.add(box(0.85, 0.4, 0.38, c, 0, 0.62, 0)); [[-0.3, 0.14, 0], [0.3, -0.14, 0], [0.3, 0.14, 1], [-0.3, -0.14, 1]].forEach(([x, z, ph]) => g.add(legG(dark, x, z, 0.44, 0.44, 0.1, ph)));
  const neck = box(0.22, 0.5, 0.26, c, 0.45, 0.88, 0); neck.rotation.z = -0.35; g.add(neck);
  g.add(box(0.36, 0.22, 0.24, c, 0.7, 1.08, 0)); g.add(sph(0.03, '#222', 0.82, 1.14, 0.1)); g.add(sph(0.03, '#222', 0.82, 1.14, -0.1));
  g.add(box(0.07, 0.12, 0.05, c, 0.55, 1.26, 0.07)); g.add(box(0.07, 0.12, 0.05, c, 0.55, 1.26, -0.07));
  g.add(box(0.12, 0.34, 0.06, dark, 0.38, 1.0, 0)); const tail = box(0.1, 0.4, 0.1, dark, -0.46, 0.62, 0); tail.rotation.z = 0.35; g.add(tail); return g;
}
function buildCat(p) {
  const g = new THREE.Group(), c = p.color, dark = '#3d3430';
  g.add(box(0.5, 0.22, 0.22, c, 0, 0.3, 0)); [[-0.17, 0.07, 0], [0.17, -0.07, 0], [0.17, 0.07, 1], [-0.17, -0.07, 1]].forEach(([x, z, ph]) => g.add(legG(c, x, z, 0.2, 0.2, 0.06, ph)));
  g.add(sph(0.14, c, 0.32, 0.42, 0)); [0.07, -0.07].forEach(z => { const e = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.1, 4), mat(c)); e.position.set(0.3, 0.57, z); g.add(e); g.add(sph(0.022, '#222', 0.44, 0.45, z * 0.9)); });
  g.add(sph(0.025, '#ffb3b3', 0.46, 0.41, 0));
  const tail = cylM(0.03, 0.025, 0.4, c, -0.3, 0.44, 0, 8); tail.rotation.z = 0.8; g.add(tail); g.userData.tail = tail; return g;
}
function buildDog(p) {
  const g = new THREE.Group(), c = p.color, dark = '#4a3a30';
  g.add(box(0.62, 0.3, 0.28, c, 0, 0.4, 0)); [[-0.2, 0.09, 0], [0.2, -0.09, 0], [0.2, 0.09, 1], [-0.2, -0.09, 1]].forEach(([x, z, ph]) => g.add(legG(c, x, z, 0.27, 0.27, 0.08, ph)));
  g.add(sph(0.18, c, 0.42, 0.55, 0)); g.add(box(0.16, 0.1, 0.14, '#fff3df', 0.58, 0.5, 0)); g.add(sph(0.035, '#222', 0.66, 0.52, 0));
  [0.1, -0.1].forEach(z => { g.add(sph(0.025, '#222', 0.56, 0.6, z)); g.add(box(0.07, 0.16, 0.05, dark, 0.38, 0.52, z * 1.7)); });
  const tail = cylM(0.035, 0.03, 0.3, c, -0.36, 0.55, 0, 8); tail.rotation.z = 0.9; g.add(tail); g.userData.tail = tail; return g;
}
function buildChicken(p) {
  const g = new THREE.Group(), c = p.color;
  g.add(sph(0.2, c, 0, 0.3, 0, 0.9)); g.add(sph(0.11, c, 0.17, 0.5, 0));
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.09, 6), mat('#ffb02e')); beak.rotation.z = -Math.PI / 2; beak.position.set(0.3, 0.49, 0); g.add(beak);
  g.add(sph(0.025, '#222', 0.24, 0.54, 0.06)); g.add(sph(0.025, '#222', 0.24, 0.54, -0.06)); g.add(sph(0.045, '#e0453d', 0.17, 0.62, 0, 1.2));
  const tl = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 5), mat(c)); tl.position.set(-0.22, 0.4, 0); tl.rotation.z = 1.1; g.add(tl);
  [[0.0, 0.07, 0], [0.0, -0.07, 1]].forEach(([x, z, ph]) => g.add(legG('#ffb02e', x, z, 0.13, 0.13, 0.03, ph))); return g;
}
function buildStoneTower(p) {
  const g = new THREE.Group(), tones = ['#55555c', '#62626a', '#4a4a50', '#6a6a72'];
  [[0.5, 0.28], [0.42, 0.26], [0.34, 0.24], [0.26, 0.22], [0.18, 0.2]].forEach(([r, h], k, a) => {
    const y = a.slice(0, k).reduce((s, v) => s + v[1], 0) + h / 2; const m = cylM(r, r + 0.05, h, tones[k % 4], 0, y, 0, 9); m.rotation.y = k * 0.5; g.add(m);
  });
  g.add(sph(0.12, '#62626a', 0, 1.3, 0)); return g;
}
function buildCrate(p) {
  const g = new THREE.Group(); g.add(box(0.7, 0.3, 0.5, '#c9985f', 0, 0.15, 0)); g.add(box(0.72, 0.04, 0.52, '#a77a4b', 0, 0.3, 0));
  for (let i = 0; i < 9; i++) g.add(sph(0.11, p.color, -0.22 + (i % 3) * 0.22, 0.4, -0.15 + Math.floor(i / 3) * 0.15));
  g.add(sph(0.08, '#58b368', 0.0, 0.5, 0)); return g;
}
function buildMailbox(p) {
  const g = new THREE.Group(); g.add(cylM(0.04, 0.05, 0.6, '#8a6a4a', 0, 0.3, 0, 8));
  g.add(box(0.42, 0.28, 0.3, p.color, 0, 0.72, 0)); const top = cylM(0.15, 0.15, 0.42, p.color, 0, 0.86, 0, 14); top.rotation.x = Math.PI / 2; g.add(top);
  g.add(box(0.2, 0.03, 0.02, '#2b2b2b', 0, 0.72, 0.16)); g.add(box(0.03, 0.14, 0.03, '#ffd66b', 0.22, 0.86, 0)); return g;
}
function buildParasol(p) {
  const g = new THREE.Group(); g.add(cylM(0.025, 0.025, 1.15, '#f4efe6', 0, 0.58, 0, 8));
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.32, 16), mat(p.color)); cone.position.y = 1.28; g.add(cone);
  const rim = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.32, 16, 1, true, 0, Math.PI / 4), mat('#ffffff')); rim.position.y = 1.28; g.add(rim);
  g.add(cylM(0.3, 0.3, 0.04, '#f4efe6', 0.0, 0.42, 0.55, 20)); g.add(cylM(0.04, 0.05, 0.4, '#f4efe6', 0, 0.2, 0.55, 8)); return g;
}
function buildPond(p) {
  const g = new THREE.Group(); const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.58, 0.06, 28), mat('#a6a6aa')); rim.position.y = 0.03; g.add(rim);
  const w = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 28), new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.15, metalness: 0.1 })); w.position.y = 0.045; g.add(w);
  const pad = cylM(0.1, 0.1, 0.012, '#5fb064', 0.14, 0.075, 0.08, 10); g.add(pad); g.add(sph(0.04, '#ffb3c8', 0.14, 0.09, 0.08)); g.add(cylM(0.07, 0.07, 0.012, '#5fb064', -0.2, 0.075, -0.1, 10)); return g;
}
function buildPampas(p) {
  const g = new THREE.Group(); g.add(cylM(0.38, 0.42, 0.06, '#8fc77a', 0, 0.03, 0, 18));
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, r = 0.05 + (i % 5) * 0.07, h = 0.5 + (i % 4) * 0.12, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const st = cylM(0.012, 0.016, h, '#a8a06a', x, 0.05 + h / 2, z, 5); st.rotation.z = Math.cos(a) * 0.16; st.rotation.x = Math.sin(a) * 0.16; g.add(st);
    g.add(sph(0.05, p.color, x + Math.cos(a) * 0.04, 0.08 + h, z + Math.sin(a) * 0.04, 2.0));
  }
  return g;
}

const BUILDERS = { cat: buildCat, dog: buildDog, chicken: buildChicken, lamp: buildLamp, fence: buildFence, mushroom: buildMushroom, pony: buildPony, stoneTower: buildStoneTower, crate: buildCrate, mailbox: buildMailbox, parasol: buildParasol, pond: buildPond, pampas: buildPampas,
  code: buildCode, house: buildHouse, lighthouse: buildLighthouse, oreum: buildOreum, hallasan: buildHallasan, tree: buildTree,
  flower: buildFlower, canola: buildCanola, bush: buildBush, rock: buildRock, wall: buildWall, statue: buildStatue, bench: buildBench, palm: buildPalm, turbine: buildTurbine };

// 섬 위 크기 규칙: span = 차지하는 칸 수(한 변), fit = 목표 너비(칸 단위), cat = 분류
const META = {
  photoCafe: { cat: 'build', span: 1, fit: 1.05 }, kiosk: { cat: 'build', span: 1, fit: 1.05 }, stoneHouse: { cat: 'build', span: 1, fit: 1.05 },
  lighthouse: { cat: 'build', span: 1, fit: 0.85 },
  oreum: { cat: 'build', span: 2, fit: 1.9 }, hallasan: { cat: 'build', span: 2, fit: 2.0 },   // 오름·한라산은 일반 집의 2배 크기
  // 장식은 hmax(최대 높이)로 건물보다 작게 맞춘다. 건물 높이는 약 0.55
  tree: { cat: 'decor', span: 1, fit: 0.85, hmax: 0.95 }, flower: { cat: 'decor', span: 1, fit: 0.5, hmax: 0.17 }, canola: { cat: 'decor', span: 1, fit: 0.85, hmax: 0.2 },
  bush: { cat: 'decor', span: 1, fit: 0.6, hmax: 0.22 }, rock: { cat: 'decor', span: 1, fit: 0.55, hmax: 0.14 }, wall: { cat: 'decor', span: 1, fit: 0.95, hmax: 0.2 },
  statue: { cat: 'decor', span: 1, fit: 0.4, hmax: 0.3 }, bench: { cat: 'decor', span: 1, fit: 0.55, hmax: 0.17 }, palm: { cat: 'decor', span: 1, fit: 0.8, hmax: 1.0 },
  turbine: { cat: 'decor', span: 1, fit: 1.0, hmax: 1.5 },
  lamp: { cat: 'decor', span: 1, fit: 0.3, hmax: 0.75 }, fence: { cat: 'decor', span: 1, fit: 0.9, hmax: 0.3 }, mushroom: { cat: 'decor', span: 1, fit: 0.5, hmax: 0.3 },
  pony: { cat: 'decor', span: 1, fit: 0.6, hmax: 0.45 }, stoneTower: { cat: 'decor', span: 1, fit: 0.5, hmax: 0.8 }, crate: { cat: 'decor', span: 1, fit: 0.5, hmax: 0.3 },
  mailbox: { cat: 'decor', span: 1, fit: 0.3, hmax: 0.5 }, parasol: { cat: 'decor', span: 1, fit: 0.8, hmax: 0.8 }, pond: { cat: 'decor', span: 1, fit: 0.85, hmax: 0.1 }, pampas: { cat: 'decor', span: 1, fit: 0.6, hmax: 0.45 },
  cat: { cat: 'decor', span: 1, fit: 0.3, hmax: 0.2 }, dog: { cat: 'decor', span: 1, fit: 0.4, hmax: 0.27 }, chicken: { cat: 'decor', span: 1, fit: 0.22, hmax: 0.2 }
};
const ANIMALS = new Set(['pony', 'cat', 'dog', 'chicken']);          // 섬 위를 돌아다니는 동물들

export { PRESETS, sanitize, BUILDERS, META, mat, box, ANIMALS };
