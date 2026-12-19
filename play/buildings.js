import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
/* 몽글몽글: 같은 색 면끼리 꼭짓점을 이어 붙이고 부드러운 법선을 다시 계산 → 각진 모형이 둥글게 보여요 (색 경계는 그대로 또렷) */
const soften = g => { const s = g.clone(); s.deleteAttribute('normal'); const m = mergeVertices(s, 1e-3); m.computeVertexNormals(); return m; };

/* ---------- 자연 장식 팩 (Low Poly Nature Pack Lite, CC0) ----------
   에셋/자연팩/models/*.fbx 를 한 번만 불러와 두고, 섬에는 복제본을 놓아요. 키 → [파일, 이름, 아이콘, 칸 너비(fit), 최대 높이(hmax)] */
const NATURE = {
  n_pine: ['pine01', '소나무', '🌲', 0.8, 1.05], n_citrus: ['tree01', '귤나무', '🍊', 0.85, 0.95], n_tree: ['tree01', '활엽수', '🌳', 0.85, 0.95], n_deadTree: ['dead_tree', '고목', '🪵', 0.7, 0.9],
  n_bushBlue: ['bush_berries_blue', '블루베리 덤불', '🫐', 0.6, 0.35], n_bushRed: ['bush_berries_red', '산딸기 덤불', '🍓', 0.6, 0.35], n_bush: ['simple_bush', '풀 덤불', '🌿', 0.6, 0.32],
  n_grass: ['grass_array01', '풀밭', '🌱', 0.7, 0.22], n_plant: ['plant02', '큰 잎 풀', '🪴', 0.5, 0.3], n_log: ['log', '통나무', '🪵', 0.6, 0.18],
  n_stone: ['stone01', '작은 돌', '🪨', 0.35, 0.15], n_rock: ['rock', '바위', '🪨', 0.5, 0.2], n_rockBig: ['rock_big01', '큰 바위', '⛰️', 0.75, 0.4],
  n_mushBrown: ['mushrooom01_brown', '갈색 버섯', '🍄', 0.45, 0.28], n_mushRed: ['hat_mushroom_red', '붉은 갓 버섯', '🍄', 0.45, 0.3],
  n_tentRed: ['tent_red', '빨간 텐트', '⛺', 0.9, 0.55], n_tentBlue: ['tent_blue', '파란 텐트', '⛺', 0.9, 0.55], n_fence: ['fence', '낮은 울타리', '🚧', 0.9, 0.3],
  n_hills: ['hills01', '작은 언덕', '🏞️', 1.0, 0.35]
};
const NAT_FILES = {};                                                 // 파일 이름 → 불러 둔 3D 모델
let natMat = null;
/* 섬 화면을 그리기 전에 한 번 불러와요. 하나가 실패해도 나머지는 쓸 수 있고, 실패한 모양은 작은 돌로 대신해요. */
async function loadNature(base) {
  const tex = await new Promise(res => new THREE.TextureLoader().load(base + 'colormap.png', t => res(t), undefined, () => res(null)));
  if (tex) { tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; }      // 색 칸이 번지지 않게 가장 가까운 칸 색을 그대로 써요
  natMat = new THREE.MeshStandardMaterial({ map: tex || null, color: tex ? '#ffffff' : '#8fb98a', roughness: 1, metalness: 0 });
  const mgr = new THREE.LoadingManager(); mgr.setURLModifier(u => (/\.png$/i.test(u) ? base + 'colormap.png' : u));         // FBX 안에 적힌 그림 주소는 이 팩의 colormap.png 하나로 모아요
  const loader = new FBXLoader(mgr), files = [...new Set(Object.values(NATURE).map(v => v[0]))];
  await Promise.all(files.map(f => new Promise(res => loader.load(base + 'models/' + f + '.fbx', o => { o.traverse(m => { if (m.isMesh) { m.material = natMat; try { m.geometry = soften(m.geometry); } catch (e) {} } }); NAT_FILES[f] = o; res(); }, undefined, () => res()))));
  return Object.keys(NAT_FILES).length;
}
function buildNat(p) {
  if (SOFT_NAT[p.model]) return SOFT_NAT[p.model](p);                 // 나무·덤불·바위·풀·버섯·통나무는 몽글 그림체로 (텐트·울타리·언덕은 팩 모형 그대로)
  const g = new THREE.Group(), src = NAT_FILES[(NATURE[p.model] || [])[0]];
  if (src) { const c = src.clone(true); g.add(c); if (p.model === 'n_citrus') addFruit(g); } else g.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), mat('#8e8e8a')));
  return g;
}
/* 활엽수에 작은 감귤 달기: 나무 윗부분 겉면의 점을 골라 작은 주황 공을 붙여요 (항상 같은 자리, 같은 개수) */
let fruitMat = null;
function addFruit(g) {
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g), H = box.max.y - box.min.y, cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, pts = [], v = new THREE.Vector3();
  g.traverse(m => { if (!m.isMesh || !m.geometry.attributes.position) return; const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 3) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); const r = Math.hypot(v.x - cx, v.z - cz); if (v.y > box.min.y + H * 0.5 && v.y < box.max.y - H * 0.08 && r > H * 0.1) pts.push(v.clone()); } });
  if (!pts.length) return;
  fruitMat = fruitMat || new THREE.MeshStandardMaterial({ color: '#ff9f1c', roughness: 0.55, metalness: 0 });
  const geo = new THREE.SphereGeometry(H * 0.03, 10, 8); let seed = 7; const SEC = 14, bins = Array.from({ length: SEC }, () => []);
  for (const q of pts) bins[Math.min(SEC - 1, Math.floor((Math.atan2(q.z - cz, q.x - cx) + Math.PI) / (2 * Math.PI) * SEC))].push(q);          // 나무 둘레를 14칸으로 나눠 앞뒤 모두에 골고루 달아요
  for (const bin of bins) {
    if (!bin.length) continue; seed = (seed * 16807) % 2147483647; const p = bin[seed % bin.length], dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz) || 1;
    const f = new THREE.Mesh(geo, fruitMat); f.position.set(p.x - dx / d * H * 0.006, p.y, p.z - dz / d * H * 0.006); g.add(f);      // 잎 속에 살짝 파묻혀서 열매가 잎에 달린 것처럼 보여요
  }
}

/* ---------- 프리셋 (AI가 돌려줄 법한 값) ---------- */
const PRESETS = {
  stoneHouse: { type:"house", name:"초록 지붕 돌담집", color:"#3f3f46", floors:1, width:3.2, depth:2.4, roof:"gable", wallColor:"#4b4b52", roofColor:"#3b8f5b", wallMaterial:"stone", windows:2, chimney:true },
  photoCafe:  { type:"house", name:"하얀 타일 카페", color:"#f6f3ec", floors:1, width:3.2, depth:3.5, roof:"gable", wallColor:"#f8f5ee", roofColor:"#dcd6c8", wallMaterial:"plaster", windows:1, chimney:false, panels:true, panelColor:"#b98b6a", doorColor:"#9a6b3f", steps:true, bigWindow:true, sideWindows:4, bushes:true },
  kiosk:      { type:"house", name:"청록 문 노란 카페", color:"#d9d27c", floors:1, width:2.5, depth:2.1, wallHeight:2.1, roof:"flat", wallColor:"#ddd57e", roofColor:"#d6cf78", wallMaterial:"plaster", windows:1, chimney:false, panels:true, panelStyle:"metal", panelColor:"#9fabaa", frontOpening:true, doorColor:"#6cc3b8", steps:true, bigWindow:false, sideWindows:0, bushes:false, sideFace:"right", sideAwning:true, sideSlab:true, sidePipe:true },
  cafe:       { type:"house", name:"바다 앞 카페", color:"#f4efe6", floors:2, width:3.6, depth:2.6, roof:"flat", wallColor:"#f4efe6", roofColor:"#6b7f8c", wallMaterial:"plaster", windows:3, chimney:false },
  lighthouse: { type:"lighthouse", name:"하얀 등대", color:"#ffffff", height:4.5, stripeColor:"#d9453d" },
  oreum:      { type:"oreum", name:"아기자기 오름", color:"#5a9e5c", height:2.2, peakColor:"#8cc77d", cloud:true },
  hallasan:   { type:"hallasan", name:"한라산", color:"#62ad6e", peakColor:"#f4f8f6", cloud:true },
  seongsan:   { type:"seongsan", name:"성산일출봉", color:"#8a7a66" },
  sanbang:    { type:"sanbang", name:"산방산", color:"#8f877a" },
  yongmeori:  { type:"yongmeori", name:"용머리해안", color:"#c9a26c" },
  jusang:     { type:"jusang", name:"주상절리", color:"#4a4750" },
  waterfall:  { type:"waterfall", name:"시원한 폭포", color:"#63c4dc" },
  flower:     { type:"flower", name:"들꽃", color:"#ff7a93" },
  camellia:   { type:"camellia", name:"동백꽃", color:"#d42d43" },
  canola:     { type:"canola", name:"유채꽃밭", color:"#ffe233" },
  cherry:     { type:"cherry", name:"왕벚나무", color:"#ffb7cf" },
  hydrangea:  { type:"hydrangea", name:"수국", color:"#8fa8ff" },
  buckwheat:  { type:"buckwheat", name:"메밀꽃밭", color:"#ffffff" },
  pinkMuhly:  { type:"pinkMuhly", name:"핑크뮬리", color:"#f59cc4" },
  silverGrass:{ type:"silverGrass", name:"억새", color:"#efe3c4" },
  azalea:     { type:"azalea", name:"철쭉", color:"#ff5fa2" },
  wall:       { type:"wall", name:"제주 돌담", color:"#4a4a52" },
  hedge:      { type:"hedge", name:"풀 담장", color:"#5fb84a" },
  bigTree:    { type:"bigTree", name:"큰 팽나무", color:"#87c951" },
  treeBench:  { type:"treeBench", name:"나무 둘레 의자", color:"#c9a08e" },
  p_well:     { type:"p_well", name:"돌우물", color:"#8d8b86" },
  p_lamp:     { type:"p_lamp", name:"나무 가로등", color:"#6b4f3a" },
  p_jars:     { type:"p_jars", name:"장독대", color:"#6e4029" },
  p_sign:     { type:"p_sign", name:"갈림길 표지판", color:"#c99a5e" },
  p_mail:     { type:"p_mail", name:"빨간 우체통", color:"#d9453d" },
  p_laundry:  { type:"p_laundry", name:"빨래줄", color:"#8cc8e8" },
  p_bench:    { type:"p_bench", name:"나무 벤치", color:"#8f6d4f" },
  p_bed:      { type:"p_bed", name:"꽃 화단", color:"#ff7a93" },
  p_veggie:   { type:"p_veggie", name:"텃밭", color:"#7cc24f" },
  p_pond:     { type:"p_pond", name:"작은 연못", color:"#6cc3dc" },
  p_pots:     { type:"p_pots", name:"화분", color:"#c8734a" },
  p_picket:   { type:"p_picket", name:"흰 울타리", color:"#f7f4ec" },
  s_tree:     { type:"s_tree", name:"몽글 나무 (견본)", color:"#8fd05a" },
  s_bush:     { type:"s_bush", name:"몽글 덤불 (견본)", color:"#6fbf55" },
  s_rock:     { type:"s_rock", name:"조약돌 바위 (견본)", color:"#b5bec7" },
  p_topiary:  { type:"p_topiary", name:"원뿔 정원수", color:"#3f8f3a" },
  pony:       { type:"pony", name:"제주 조랑말", color:"#a9784f" },
  cat:        { type:"cat", name:"길고양이", color:"#e8a24c" },
  dog:        { type:"dog", name:"누렁이", color:"#d9a066" },
  chicken:    { type:"chicken", name:"꼬꼬닭", color:"#ffffff" }
};
for (const [k, v] of Object.entries(NATURE)) PRESETS[k] = { type: 'nat', model: k, name: v[1], color: '#8fb98a' };

/* ---------- 값 검사: AI 응답이 이상해도 안전하게 ---------- */
const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const col = (v, d) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)) ? v : d;
const pick = (v, list, d) => list.includes(v) ? v : d;

function cleanParts(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 70).map(q => q && typeof q === 'object' ? ({
    label: String(q.label || '').slice(0, 16),
    kind: pick(q.kind, ['box', 'glass', 'frame', 'cylinder', 'ball',  'gable'], 'box'),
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
const SHAPES = globalThis.__seomkkuShapes || (globalThis.__seomkkuShapes = new Map());   // 코드 → 작업자가 만든 모양 데이터 (저장하지 않고 메모리에만)
/* 겹친 면 깜빡임(z-fighting) 막기: AI가 만든 건물은 벽 위에 얇은 판(창문·간판·지붕선)을 같은 높이로 겹쳐 놓는 일이 많아서,
   그대로 그리면 두 면이 번갈아 보이며 검은 점·줄무늬가 생겨요. 나중에 만든 부품일수록 아주 조금 앞으로 그려서 순서를 정해 줘요. */
function separateFaces(root) {
  let k = 0;
  root.traverse(m => {
    if (!m.isMesh || !m.material || Array.isArray(m.material)) return;
    k++; if (k < 2) return;
    const mt = m.material.clone();
    mt.polygonOffset = true; mt.polygonOffsetFactor = -1; mt.polygonOffsetUnits = -Math.min(k, 80);
    m.material = mt;
  });
}

function buildCode(f) {
  const g = new THREE.Group();
  if (!f.json && f.code && SHAPES.has(f.code)) f = { ...f, json: SHAPES.get(f.code) };
  if (f.json) {                                                        // 남에게서 받은 아이템: 코드를 실행하지 않고 이미 안전하게 만들어 둔 모양 데이터만 읽어요
    try { const o = new THREE.ObjectLoader().parse(f.json); if (o && o.isObject3D) { separateFaces(o); g.add(o); } } catch (e) { g.userData.error = String(e && e.message || e); }
    return g;
  }
  // 키 보호: AI가 쓴 코드는 키·저장소에 닿지 않는 작업자(sandbox_worker.js)에서만 실행하고, 화면에서는 모양 데이터(json)만 읽어요.
  // (개발용 페이지만 globalThis.__SEOMKKU_DEV_RUN_CODE 로 직접 실행을 켤 수 있어요. 앱 화면은 절대 켜지 않아요)
  if (globalThis.__SEOMKKU_DEV_RUN_CODE !== true) { g.userData.error = '모양 데이터를 준비하는 중'; g.userData.needSandbox = true; return g; }
  try {
    const fn = new Function('THREE', 'window', 'document', 'fetch', 'localStorage', 'globalThis', 'self', 'XMLHttpRequest', '"use strict";\n' + f.code + (/^function\s+([A-Za-z_$][\w$]*)\s*\(\s*\)/m.test(f.code) ? '\n;return ' + f.code.match(/^function\s+([A-Za-z_$][\w$]*)\s*\(\s*\)/m)[1] + '();' : ''));
    const out = fn(THREE);
    if (out && out.isObject3D) g.add(out);
  } catch (e) { console.warn('사진 전용 코드 오류:', e); g.userData.error = String(e && e.message || e); }
  return g;
}
function sanitize(r) {
  if (r && r.type === 'code') return { type: 'code', name: String(r.name || '이름 없는 아이템').slice(0, 20), color: col(r.color, '#cccccc'), code: String(r.code || '').slice(0, 24000), json: r.json && typeof r.json === 'object' ? r.json : undefined };
  if (r && r.type === 'nat') return { type: 'nat', model: pick(r.model, Object.keys(NATURE), 'n_stone'), name: String(r.name || '자연 장식').slice(0, 20), color: '#8fb98a' };
  const type = pick(r.type, ['house','lighthouse','oreum','hallasan','seongsan','sanbang','yongmeori','jusang','waterfall','flower','camellia','canola','cherry','hydrangea','buckwheat','pinkMuhly','silverGrass','azalea','wall','hedge','bigTree','treeBench','p_well','p_lamp','p_jars','p_sign','p_mail','p_laundry','p_bench','p_bed','p_veggie','p_pond','p_pots','p_picket','p_topiary','s_tree','s_bush','s_rock','pony','cat','dog','chicken'], 'house');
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


/* ---------- 새 장식들 ---------- */
// 걸을 때 흔들리는 다리: 몸에 붙는 위치(hipY)에서 아래로 뻗고, userData.leg 에 박자(0 또는 1)를 달아 둬요
const legG = (c, x, z, hipY, h, t, ph) => { const gp = new THREE.Group(); gp.position.set(x, hipY, z); gp.add(box(t, h, t, c, 0, -h / 2, 0)); gp.userData.leg = ph; return gp; };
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

/* 직접 그린 제주 꽃·유채·돌담 (자연 팩 꽃은 쓰지 않아요) */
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
/* 제주 돌담: 크기가 제각각인 거무스름한 현무암을 엉성하게 쌓은 낮은 담 (틈이 숭숭).
   한 칸을 꽉 채우는 길이라 이어 놓으면 한 줄로 길게 이어져요. 하나로 합쳐 그리고 색마다 한 번만 만들어요 */
let wallMat = null; const WALL_CACHE = {};
function buildWall(p) {
  const key = String(p.color);
  if (!WALL_CACHE[key]) {
    const base = new THREE.Color(p.color), P = [], C = [], v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], c = new THREE.Color();
    const hash = (a, b, d = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + d * 74.7) * 43758.5453; return s - Math.floor(s); };
    const rows = [{ y: 0.11, n: 7, r: 0.17 }, { y: 0.3, n: 6, r: 0.15 }, { y: 0.47, n: 5, r: 0.13 }];
    rows.forEach((row, ri) => {
      const step = 2 / row.n;
      for (let k = 0; k < row.n; k++) {
        const r = row.r * (0.85 + hash(ri, k, 1) * 0.35), x = Math.max(-1 + r * 0.8, Math.min(1 - r * 0.8, -1 + step * (k + 0.5) + (hash(ri, k, 2) - 0.5) * step * 0.35));
        const g = new THREE.DodecahedronGeometry(r, 0).toNonIndexed();
        g.rotateY(hash(ri, k, 3) * 6).rotateX((hash(ri, k, 4) - 0.5) * 0.6).rotateZ((hash(ri, k, 5) - 0.5) * 0.5);
        g.scale(1.15 + hash(ri, k, 6) * 0.35, 0.72 + hash(ri, k, 7) * 0.2, 0.75);
        g.translate(x, row.y + (hash(ri, k, 8) - 0.5) * 0.04, (hash(ri, k, 9) - 0.5) * 0.05);
        const tone = base.clone().offsetHSL(0, 0, (hash(ri, k, 10) - 0.5) * 0.12), pos = g.attributes.position;
        for (let i = 0; i < pos.count; i += 3) {
          for (let q = 0; q < 3; q++) v[q].fromBufferAttribute(pos, i + q);
          c.copy(tone).offsetHSL(0, 0, (hash(i, k + ri * 9, 11) - 0.5) * 0.05);
          for (let q = 0; q < 3; q++) { P.push(v[q].x, v[q].y, v[q].z); C.push(c.r, c.g, c.b); }
        }
      }
    });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.computeVertexNormals();
    WALL_CACHE[key] = geo;
  }
  wallMat = wallMat || new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0 });
  const g = new THREE.Group(); g.add(new THREE.Mesh(WALL_CACHE[key], wallMat)); return g;
}

/* 풀 담장: 매끈한 로우폴리 생울타리 (poly.pizza "Hedge Straight Long" 같은 그림체)
   - 모서리가 둥근 긴 덩어리에 크기가 다른 혹 2개가 불룩 (칸 경계는 오목해서 이어 놓으면 혹이 줄지어 보여요)
   - 삼각형 수백 개, 부드러운 음영 / 윗면은 연두로 밝게, 아래로 갈수록 진한 초록
   - 색마다 한 번만 만들어 모든 칸이 같이 써요 */
let hedgeMat = null; const HEDGE_CACHE = {};
function buildHedge(p) {
  const g = new THREE.Group(), key = String(p.color);
  if (!HEDGE_CACHE[key]) HEDGE_CACHE[key] = makeHedgeGeo(p.color);
  hedgeMat = hedgeMat || new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: false, roughness: 0.85, metalness: 0 });
  const m = new THREE.Mesh(HEDGE_CACHE[key], hedgeMat); m.castShadow = true; m.receiveShadow = true; g.add(m);
  return g;
}
function makeHedgeGeo(color) {
  const H = 0.26, D = 0.24, R = 0.09, Y0 = 0;                                      // 높이(무릎쯤, 나무의 1/3), 두께, 모서리 둥글기
  const base = new THREE.Color(color), bot = base.clone().multiplyScalar(0.62), top = base.clone().lerp(new THREE.Color('#e6f6a0'), 0.42);

  /* 단면 둘레 (앞면 → 둥근 윗모서리 → 윗면 → 둥근 윗모서리 → 뒷면), 아래 모서리도 살짝 둥글게 */
  const RB = 0.035, sF = H - R - RB, arc = Math.PI * R / 2, arcB = Math.PI * RB / 2, tp = D - 2 * R;
  const segs = [arcB, sF, arc, tp, arc, sF, arcB], total = segs.reduce((s, v) => s + v, 0);
  const prof = (t) => {
    let i = 0; while (i < segs.length - 1 && t > segs[i]) { t -= segs[i]; i++; } t = Math.min(t, segs[i]);
    switch (i) {
      case 0: { const a = -Math.PI / 2 + t / RB; return { z: D / 2 - RB + Math.cos(a) * RB, y: RB + Math.sin(a) * RB, nz: Math.cos(a), ny: Math.sin(a) }; }
      case 1: return { z: D / 2, y: RB + t, nz: 1, ny: 0 };
      case 2: { const a = t / R; return { z: D / 2 - R + Math.cos(a) * R, y: H - R + Math.sin(a) * R, nz: Math.cos(a), ny: Math.sin(a) }; }
      case 3: return { z: D / 2 - R - t, y: H, nz: 0, ny: 1 };
      case 4: { const a = Math.PI / 2 + t / R; return { z: -D / 2 + R + Math.cos(a) * R, y: H - R + Math.sin(a) * R, nz: Math.cos(a), ny: Math.sin(a) }; }
      case 5: return { z: -D / 2, y: H - R - t, nz: -1, ny: 0 };
      default: { const a = Math.PI + t / RB; return { z: -D / 2 + RB + Math.cos(a) * RB, y: RB + Math.sin(a) * RB, nz: Math.cos(a), ny: Math.sin(a) }; }
    }
  };
  /* 혹: 칸 안에 크기가 다른 혹 2개 (왼쪽 큼, 오른쪽 조금 작음). 칸 경계(±0.5)는 오목 */
  const bump = (x) => {
    const one = (cx, w, a) => { const d = (x - cx) / w; return d * d < 1 ? a * Math.pow(1 - d * d, 0.6) : 0; };
    return Math.max(one(-0.24, 0.3, 1), one(0.25, 0.27, 0.78));
  };
  const BX = 0.05, BY = 0.045;                                                     // 혹이 옆으로·위로 부푸는 정도

  const NX = 20, NT = 16, pos = [], col = [], idx = [], c = new THREE.Color();
  for (let i = 0; i <= NX; i++) {
    const x = -0.5 + i / NX, b = bump(x), pinch = 0.78 + 0.22 * Math.min(1, b * 1.6);   // 혹 사이는 살짝 잘록
    for (let j = 0; j <= NT; j++) {
      const p = prof(j / NT * total);
      const z = p.z * pinch + p.nz * BX * b, y = (p.y - (p.y > H / 2 ? 0 : 0)) * (0.9 + 0.1 * pinch) + Math.max(0, p.ny) * BY * b;
      pos.push(x, Math.max(0, y), z);
      const h = Math.min(1, Math.max(0, y / (H + BY)));
      c.copy(bot).lerp(base, Math.min(1, h * 1.6)).lerp(top, Math.max(0, (h - 0.62) / 0.38) * 0.9 * Math.max(0, p.ny));
      col.push(c.r, c.g, c.b);
    }
  }
  const at = (i, j) => i * (NT + 1) + j;
  for (let i = 0; i < NX; i++) for (let j = 0; j < NT; j++) idx.push(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1));
  /* 양 끝 마개 (혼자 놓아도 속이 안 보이게) */
  for (const i of [0, NX]) {
    const ci = pos.length / 3, cx = pos[at(i, 0) * 3], mid = (H * 0.5);
    pos.push(cx, mid, 0); c.copy(bot).lerp(base, 0.7); col.push(c.r, c.g, c.b);
    const ring = [];
    for (let j = 0; j <= NT; j++) { const k = at(i, j) * 3; ring.push(pos.length / 3); pos.push(pos[k], pos[k + 1], pos[k + 2]); col.push(col[k], col[k + 1], col[k + 2]); }
    for (let j = 0; j < NT; j++) i === 0 ? idx.push(ci, ring[j], ring[j + 1]) : idx.push(ci, ring[j + 1], ring[j]);
    i === 0 ? idx.push(ci, ring[NT], ring[0]) : idx.push(ci, ring[0], ring[NT]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  geo.computeVertexNormals(); geo.userData.leaves = 1;
  return geo;
}

/* ---------- 거대한 나무 (마을 가운데 폭낭) ----------
   자연 팩 활엽수(tree01)와 같은 그림체: 같은 줄기·잎 색, 각진 면(flatShading).
   여러 갈래로 벌어지는 굵은 줄기 위에, 울퉁불퉁한 잎 덩어리 10여 개가 넓게 퍼진 지붕을 이뤄요. 한 번만 만들어 같이 써요 */
let bigTreeGeo = null, bigLeafMat = null, bigBarkMat = null;
function buildBigTree(p) {
  if (!bigTreeGeo) {
    const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
    const bark = [], leaf = [];
    const limb = (x0, y0, z0, x1, y1, z1, r0, r1) => {                          // 두 점 사이 굵기가 줄어드는 6각 가지
      const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), L = a.distanceTo(b);
      const g = new THREE.CylinderGeometry(r1, r0, L, 6, 1); g.translate(0, L / 2, 0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); g.translate(x0, y0, z0);
      bark.push(g.toNonIndexed());
    };
    /* 밑동: 살짝 퍼진 뿌리 + 굵은 줄기 */
    const root = new THREE.CylinderGeometry(0.2, 0.32, 0.18, 6, 1); root.translate(0, 0.09, 0); bark.push(root.toNonIndexed());
    limb(0, 0.1, 0, 0.04, 0.95, -0.02, 0.21, 0.16);
    /* 갈래: 사진 속 팽나무처럼 사방으로 벌어지는 큰 가지 4개, 끝에서 다시 두 갈래 */
    const tips = [];
    [[0.2, 1.0], [2.0, 0.95], [3.6, 0.88], [5.1, 0.92]].forEach(([ang, len], k) => {
      const x1 = Math.cos(ang) * 0.75 * len, z1 = Math.sin(ang) * 0.75 * len, y1 = 1.55 + hash(k, 1) * 0.2;
      limb(0.04, 0.9, -0.02, x1, y1, z1, 0.13, 0.08);
      [-0.45, 0.45].forEach((da, q) => { const a2 = ang + da, x2 = x1 + Math.cos(a2) * 0.42, z2 = z1 + Math.sin(a2) * 0.42, y2 = y1 + 0.38 + hash(k, q + 3) * 0.12; limb(x1, y1, z1, x2, y2, z2, 0.075, 0.04); tips.push([x2, y2, z2]); });
    });
    limb(0.04, 0.9, -0.02, -0.05, 2.0, 0.08, 0.11, 0.05); tips.push([-0.05, 2.15, 0.08]);
    /* 잎 덩어리: 가지 끝마다 하나씩 + 가운데 위에 크게 몇 개. 꼭짓점을 조금씩 흔들어 울퉁불퉁하게 */
    const blob = (x, y, z, r, k) => {
      const g = new THREE.IcosahedronGeometry(r, 1); const pos = g.attributes.position, seen = new Map();
      for (let i = 0; i < pos.count; i++) {
        const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map(v => v.toFixed(3)).join(',');
        if (!seen.has(key)) seen.set(key, 0.86 + hash(seen.size + k * 37, 9) * 0.26);
        const s = seen.get(key); pos.setXYZ(i, pos.getX(i) * s * 1.12, pos.getY(i) * s * 0.82, pos.getZ(i) * s * 1.12);
      }
      g.translate(x, y, z); leaf.push(g.toNonIndexed());
    };
    tips.forEach(([x, y, z], k) => blob(x * 1.05, y + 0.12, z * 1.05, 0.5 + hash(k, 5) * 0.12, k));
    [[0, 2.5, 0, 0.72], [0.55, 2.35, 0.35, 0.55], [-0.5, 2.4, -0.3, 0.58], [0.3, 2.45, -0.55, 0.5], [-0.4, 2.3, 0.55, 0.52]].forEach(([x, y, z, r], k) => blob(x, y, z, r, k + 20));
    const merge = list => { const P = []; list.forEach(g => P.push(...g.attributes.position.array)); const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); m.computeVertexNormals(); return m; };
    bigTreeGeo = { bark: soften(merge(bark)), leaf: soften(merge(leaf)) };
    bigBarkMat = new THREE.MeshStandardMaterial({ color: '#8f6d4f', roughness: 1, metalness: 0 });
    bigLeafMat = new THREE.MeshStandardMaterial({ color: '#87c951', roughness: 1, metalness: 0 });
  }
  const g = new THREE.Group(); g.add(new THREE.Mesh(bigTreeGeo.bark, bigBarkMat)); g.add(new THREE.Mesh(bigTreeGeo.leaf, bigLeafMat)); return g;
}
/* 나무 둘레 의자: 나무를 빙 둘러싼 둥근 화단 겸 의자 (사진 속 아파트 광장 나무 의자처럼).
   돌 블록을 둥글게 쌓은 낮은 벽 + 걸터앉는 나무 상판 + 안쪽에 둥근 회양목 덤불. 가운데는 비워서 큰 나무를 함께 놓아요 */
let benchGeo = null; const benchMats = {};
function buildTreeBench(p) {
  if (!benchGeo) {
    const N = 16, R0 = 1.0, R1 = 0.76, H = 0.34, P = [], C = [], c = new THREE.Color();
    const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
    const push = (g, color) => { const ng = g.toNonIndexed(), pos = ng.attributes.position; for (let i = 0; i < pos.count; i++) { P.push(pos.getX(i), pos.getY(i), pos.getZ(i)); C.push(color.r, color.g, color.b); } };
    const ring = (ro, ri, y0, y1, a0, a1) => {                                // 고리의 한 조각 (블록 하나)
      const sh = new THREE.Shape(); sh.absarc(0, 0, ro, a0, a1, false); sh.absarc(0, 0, ri, a1, a0, true);
      const g = new THREE.ExtrudeGeometry(sh, { depth: y1 - y0, bevelEnabled: false, curveSegments: 3 }); g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); return g;
    };
    for (let k = 0; k < N; k++) {
      const a0 = k / N * Math.PI * 2 + 0.012, a1 = (k + 1) / N * Math.PI * 2 - 0.012;
      push(ring(R0, R1, 0, H - 0.07, a0, a1), c.set('#c9a08e').offsetHSL(0, 0, (hash(k) - 0.5) * 0.06).clone());       // 붉은빛 돌 블록
      push(ring(R0 + 0.05, R1 - 0.03, H - 0.07, H, a0 - 0.01, a1 + 0.01), c.set(k % 4 === 1 ? '#7a5236' : '#e6d6c4').offsetHSL(0, 0, (hash(k, 2) - 0.5) * 0.04).clone());   // 상판 (군데군데 짙은 나무판)
    }
    const soil = new THREE.CylinderGeometry(R1, R1, 0.04, 20); soil.translate(0, H - 0.1, 0); push(soil, c.set('#6b5140').clone());
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.computeVertexNormals();
    /* 안쪽 둥근 회양목: 각진 덤불 덩어리를 고리 모양으로 이어 붙여요 (나무 줄기 자리는 비움) */
    const L = [];
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2, r = 0.56, b = new THREE.IcosahedronGeometry(0.19 + hash(k, 4) * 0.04, 0);
      b.scale(1.2, 0.75, 1.0); b.rotateY(-a); b.translate(Math.cos(a) * r, H + 0.06, Math.sin(a) * r); L.push(...b.toNonIndexed().attributes.position.array);
    }
    const hedge = new THREE.BufferGeometry(); hedge.setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); hedge.computeVertexNormals();
    benchGeo = { geo, hedge: soften(hedge) };
    benchMats.stone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: true });
    benchMats.hedge = new THREE.MeshStandardMaterial({ color: '#4e913f', roughness: 1, metalness: 0 });
  }
  const g = new THREE.Group(); g.add(new THREE.Mesh(benchGeo.geo, benchMats.stone)); g.add(softBenchHedge()); return g;
}

/* ---------- 마을 생활 소품 (각진 로우폴리, 자연 팩과 같은 색감) ----------
   우물 · 가로등 · 장독대 · 갈림길 표지판 · 우체통 · 빨래줄 · 나무 벤치. 재질은 색마다 하나만 만들어 같이 써요 */
const FM = {};
const fm = (c) => FM[c] || (FM[c] = new THREE.MeshStandardMaterial({ color: c, roughness: 1, metalness: 0, flatShading: true }));
const pm = (geo, c, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, fm(c)); m.position.set(x, y, z); return m; };
const pbox = (w, h, d, c, x, y, z) => pm(new THREE.BoxGeometry(w, h, d), c, x, y, z);
const pcyl = (rt, rb, h, c, x, y, z, seg = 8) => pm(new THREE.CylinderGeometry(rt, rb, h, seg), c, x, y, z);
const WOOD = '#8f6d4f', WOOD_D = '#6b4f3a', STONE = '#8d8b86', STONE_D = '#6f6d69';
let bulbMat = null;
function buildWell() {                                                 // 돌우물: 각진 돌 둘레 + 맑은 물 + 나무 기둥과 작은 지붕 + 두레박
  const g = new THREE.Group();
  g.add(pcyl(0.36, 0.4, 0.32, STONE, 0, 0.16, 0, 9));
  for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2 + 0.2, s = pm(new THREE.DodecahedronGeometry(0.07, 0), k % 2 ? STONE_D : STONE, Math.cos(a) * 0.37, 0.33, Math.sin(a) * 0.37); s.scale.set(1.4, 0.7, 1); s.rotation.y = -a; g.add(s); }
  g.add(pcyl(0.29, 0.29, 0.02, '#5bb4d4', 0, 0.3, 0, 9));
  [-0.33, 0.33].forEach(x => g.add(pbox(0.06, 0.62, 0.06, WOOD_D, x, 0.55, 0)));
  const bar = pcyl(0.025, 0.025, 0.72, WOOD, 0, 0.72, 0, 6); bar.rotation.z = Math.PI / 2; g.add(bar);
  [-1, 1].forEach(sd => { const r = pbox(0.86, 0.04, 0.34, '#b5543c', 0, 0.92, sd * 0.14); r.rotation.x = sd * 0.62; g.add(r); });
  g.add(pcyl(0.008, 0.008, 0.2, '#d9d2c0', 0, 0.6, 0, 4)); g.add(pcyl(0.07, 0.055, 0.1, WOOD, 0, 0.47, 0, 7));
  return g;
}
function buildLamp() {                                                 // 나무 가로등: 기둥 + 팔 + 매달린 등 (밤이 되면 켜져요)
  const g = new THREE.Group();
  g.add(pcyl(0.09, 0.11, 0.08, STONE, 0, 0.04, 0, 6));
  g.add(pbox(0.06, 1.0, 0.06, WOOD_D, 0, 0.55, 0));
  g.add(pbox(0.32, 0.04, 0.05, WOOD_D, 0.13, 1.0, 0));
  g.add(pcyl(0.006, 0.006, 0.08, '#3a3a3a', 0.25, 0.94, 0, 4));
  g.add(pbox(0.13, 0.03, 0.13, '#3f3a36', 0.25, 0.9, 0));
  bulbMat = bulbMat || new THREE.MeshStandardMaterial({ color: '#ffe7a8', emissive: '#ffc95c', emissiveIntensity: 0.3, roughness: 0.6, flatShading: true });
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.1), bulbMat); b.position.set(0.25, 0.81, 0); b.userData.bulb = true; g.add(b);
  const cap = pm(new THREE.ConeGeometry(0.1, 0.07, 4), '#3f3a36', 0.25, 0.92, 0); cap.rotation.y = Math.PI / 4; g.add(cap);
  return g;
}
function buildJars() {                                                 // 장독대: 낮은 돌 단 위에 크고 작은 옹기 항아리
  const g = new THREE.Group();
  g.add(pbox(0.9, 0.08, 0.6, STONE, 0, 0.04, 0));
  const prof = [[0, 0], [0.1, 0], [0.16, 0.07], [0.19, 0.17], [0.16, 0.27], [0.1, 0.31], [0.1, 0.34], [0, 0.34]].map(([x, y]) => new THREE.Vector2(x, y));
  const jar = new THREE.LatheGeometry(prof, 8);
  [[-0.26, -0.1, 1.15], [0.04, -0.12, 1.0], [0.3, -0.06, 0.8], [-0.14, 0.17, 0.75], [0.18, 0.18, 0.62]].forEach(([x, z, s], k) => {
    const j = pm(jar, k % 2 ? '#5e3522' : '#6e4029', x, 0.08, z); j.scale.setScalar(s); j.rotation.y = k; g.add(j);
    const lid = pm(new THREE.ConeGeometry(0.13, 0.06, 8), '#4d2c1c', x, 0.08 + 0.36 * s, z); lid.scale.setScalar(s); g.add(lid);
  });
  return g;
}
function buildSign() {                                                 // 갈림길 표지판: 기둥에 화살표 판 두 개
  const g = new THREE.Group();
  g.add(pbox(0.06, 0.62, 0.06, WOOD_D, 0, 0.31, 0));
  [[0.5, 0.0, '#c99a5e'], [0.36, 2.3, '#b5844d']].forEach(([y, ry, col]) => {
    const a = new THREE.Group(); a.position.y = y; a.rotation.y = ry;
    a.add(pbox(0.3, 0.09, 0.03, col, 0.13, 0, 0.04));
    const tip = pm(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 3), col, 0.3, 0, 0.04); tip.rotation.x = Math.PI / 2; tip.rotation.y = 0; tip.rotation.z = -Math.PI / 2; a.add(tip);
    g.add(a);
  });
  g.add(pcyl(0.045, 0.045, 0.04, WOOD_D, 0, 0.64, 0, 4));
  return g;
}
function buildMailbox() {                                              // 빨간 우체통: 나무 기둥 위 둥근 지붕 상자
  const g = new THREE.Group();
  g.add(pbox(0.05, 0.4, 0.05, WOOD_D, 0, 0.2, 0));
  g.add(pbox(0.16, 0.12, 0.24, '#d9453d', 0, 0.45, 0));
  const top = pcyl(0.08, 0.08, 0.24, '#d9453d', 0, 0.51, 0, 8); top.rotation.x = Math.PI / 2; g.add(top);
  g.add(pbox(0.02, 0.1, 0.04, '#ffd23f', 0.09, 0.5, -0.05));
  return g;
}
function buildLaundry() {                                              // 빨래줄: 두 기둥 사이 줄에 알록달록 빨래
  const g = new THREE.Group();
  [-0.5, 0.5].forEach(x => { g.add(pbox(0.05, 0.6, 0.05, WOOD_D, x, 0.3, 0)); g.add(pbox(0.05, 0.04, 0.16, WOOD_D, x, 0.58, 0)); });
  const line = pcyl(0.006, 0.006, 1.0, '#e8e2d4', 0, 0.57, 0, 4); line.rotation.z = Math.PI / 2; g.add(line);
  [[-0.3, '#ffffff', 0.18], [-0.08, '#8cc8e8', 0.22], [0.14, '#ff9fb2', 0.16], [0.33, '#ffe07a', 0.2]].forEach(([x, col, h]) => { const cl = pbox(0.16, h, 0.015, col, x, 0.57 - h / 2, 0); cl.rotation.y = (x * 7) % 0.3; g.add(cl); });
  return g;
}
function buildBench() {                                                // 나무 벤치
  const g = new THREE.Group();
  g.add(pbox(0.7, 0.04, 0.2, WOOD, 0, 0.2, 0)); g.add(pbox(0.7, 0.12, 0.03, WOOD, 0, 0.33, -0.09));
  [-0.3, 0.3].forEach(x => { g.add(pbox(0.04, 0.2, 0.18, WOOD_D, x, 0.1, 0)); g.add(pbox(0.04, 0.16, 0.04, WOOD_D, x, 0.3, -0.09)); });
  return g;
}

/* ---------- 조경 소품: 화단 · 텃밭 · 작은 연못 · 화분 ---------- */
const hsh = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const FLOWER_COLS = ['#ff7a93', '#ffffff', '#ffd23f', '#9b7bd0', '#ff9f5a'];
const bloom = (g, x, y, z, col, s = 1) => {                           // 작은 꽃 한 송이 (줄기 + 각진 꽃송이)
  g.add(pcyl(0.008 * s, 0.008 * s, 0.07 * s, '#4e913f', x, y + 0.035 * s, z, 4));
  const h = softUnit(col, 'bloom'); h.position.set(x, y + 0.08 * s, z); h.scale.setScalar(0.035 * s); g.add(h);       // 꽃송이·잎은 몽글 덩이로
};
const leafy = (g, x, y, z, r, col = '#5aa845') => { const l = softUnit(col, 'leaf'); l.position.set(x, y, z); l.scale.set(r, r * 0.7, r); g.add(l); };
function buildBed() {                                                  // 꽃 화단: 낮은 돌 테두리 안에 잎과 알록달록한 꽃이 소복이
  const g = new THREE.Group(), W = 1.0, D = 0.55, E = '#c8bfae';
  g.add(pbox(W, 0.1, 0.07, E, 0, 0.05, D / 2)); g.add(pbox(W, 0.1, 0.07, E, 0, 0.05, -D / 2));
  g.add(pbox(0.07, 0.1, D, E, W / 2, 0.05, 0)); g.add(pbox(0.07, 0.1, D, E, -W / 2, 0.05, 0));
  g.add(pbox(W - 0.06, 0.07, D - 0.06, '#6b5140', 0, 0.04, 0));
  for (let k = 0; k < 9; k++) leafy(g, -0.4 + k * 0.1 + (hsh(k) - 0.5) * 0.05, 0.1, (hsh(k, 1) - 0.5) * 0.3, 0.07 + hsh(k, 2) * 0.03);
  for (let k = 0; k < 18; k++) bloom(g, -0.42 + hsh(k, 3) * 0.84, 0.08, (hsh(k, 4) - 0.5) * 0.38, FLOWER_COLS[k % FLOWER_COLS.length], 1 + hsh(k, 5) * 0.4);
  return g;
}
function buildVeggie() {                                               // 텃밭: 흙 이랑 세 줄에 새싹과 빨간 열매, 귀퉁이에 작은 말뚝
  const g = new THREE.Group();
  g.add(pbox(1.0, 0.04, 0.72, '#7a5a40', 0, 0.02, 0));
  [-0.22, 0, 0.22].forEach((z, r) => {
    g.add(pbox(0.92, 0.07, 0.13, '#8d6a4c', 0, 0.06, z));
    for (let k = 0; k < 6; k++) { const x = -0.38 + k * 0.152; leafy(g, x, 0.13, z, 0.055 + hsh(k, r) * 0.015, r === 1 ? '#7cc24f' : '#5aa845'); if (r !== 1 && k % 2 === r % 2) g.add(pm(new THREE.IcosahedronGeometry(0.025, 0), r ? '#ff9f1c' : '#e0453d', x + 0.04, 0.12, z + 0.04)); }
  });
  [[-0.5, -0.36], [0.5, -0.36], [-0.5, 0.36], [0.5, 0.36]].forEach(([x, z]) => g.add(pbox(0.035, 0.18, 0.035, WOOD_D, x, 0.09, z)));
  return g;
}
function buildPond() {                                                 // 작은 연못: 맑은 물, 둘레 돌, 연잎과 연꽃, 물가 풀
  const g = new THREE.Group();
  const water = pcyl(0.46, 0.46, 0.03, '#6cc3dc', 0, 0.015, 0, 10); water.scale.z = 0.72; g.add(water);
  for (let k = 0; k < 13; k++) { const a = k / 13 * Math.PI * 2, s = pm(new THREE.DodecahedronGeometry(0.065 + hsh(k) * 0.03, 0), k % 3 ? STONE : STONE_D, Math.cos(a) * 0.5, 0.03, Math.sin(a) * 0.37); s.scale.y = 0.6; s.rotation.y = hsh(k, 1) * 6; g.add(s); }
  [[-0.15, 0.05], [0.12, -0.1], [0.2, 0.12]].forEach(([x, z], k) => { g.add(pcyl(0.06, 0.06, 0.01, '#4e913f', x, 0.035, z, 7)); if (k !== 1) g.add(pm(new THREE.IcosahedronGeometry(0.025, 0), '#ff9fb2', x, 0.055, z)); });
  for (let k = 0; k < 4; k++) { const r = pm(new THREE.ConeGeometry(0.015, 0.2 + hsh(k, 2) * 0.08, 4), '#5aa845', -0.42 + k * 0.03, 0.12, 0.2 + hsh(k, 3) * 0.08); r.rotation.z = (hsh(k, 4) - 0.5) * 0.3; g.add(r); }
  return g;
}
function buildPots() {                                                 // 화분 셋: 토분에 잎 화초와 꽃 화초
  const g = new THREE.Group();
  [[-0.17, 0, 1.0, 'leaf'], [0.12, -0.06, 0.85, '#ff7a93'], [0.02, 0.17, 0.7, '#ffd23f']].forEach(([x, z, s, kind], k) => {
    g.add(pcyl(0.1 * s, 0.075 * s, 0.17 * s, '#c8734a', x, 0.085 * s, z, 8));
    g.add(pcyl(0.105 * s, 0.105 * s, 0.03 * s, '#b5623c', x, 0.17 * s, z, 8));
    leafy(g, x, 0.21 * s, z, 0.09 * s);
    if (kind !== 'leaf') for (let q = 0; q < 4; q++) g.add(pm(new THREE.IcosahedronGeometry(0.03 * s, 0), kind, x + Math.cos(q * 1.6) * 0.06 * s, 0.25 * s, z + Math.sin(q * 1.6) * 0.06 * s));
  });
  return g;
}

/* ---------- 흰 울타리 · 원뿔 정원수 (그림 속 마을 광장·앞마당 느낌) ---------- */
function buildPicket() {                                               // 흰 나무 울타리 한 칸: 끝이 뾰족한 살 7개 + 가로대 2개 (이어 놓으면 길게)
  const g = new THREE.Group(), W = '#f7f4ec';
  for (let k = 0; k < 7; k++) { const x = -0.45 + k * 0.15; g.add(pbox(0.06, 0.22, 0.025, W, x, 0.11, 0)); const t = pm(new THREE.ConeGeometry(0.043, 0.06, 4), W, x, 0.25, 0); t.rotation.y = Math.PI / 4; g.add(t); }
  g.add(pbox(1.0, 0.03, 0.02, '#e6e1d6', 0, 0.07, -0.02)); g.add(pbox(1.0, 0.03, 0.02, '#e6e1d6', 0, 0.17, -0.02));
  return g;
}
function buildTopiary() {                                              // 원뿔 모양으로 다듬은 정원수 (작은 기둥 위 각진 원뿔 두 겹)
  const g = new THREE.Group();
  g.add(pcyl(0.03, 0.035, 0.08, WOOD_D, 0, 0.04, 0, 5));
  g.add(pm(new THREE.ConeGeometry(0.15, 0.3, 7), '#3f8f3a', 0, 0.22, 0));
  g.add(pm(new THREE.ConeGeometry(0.11, 0.2, 7), '#4ea546', 0, 0.36, 0));
  return g;
}

/* ---------- 몽글몽글 그림체 견본: 통통하고 둥근 모양 + 붓칠 같은 표면 결 + 가장자리 빛 + 틈새 그늘 ----------
   모형마다 조각을 한 덩어리로 합쳐 한 번만 만들어 두고(여러 채를 놓아도 가벼워요), 색은 꼭짓점마다 칠해요. */
let softMat = null;
function smat() {
  if (softMat) return softMat;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP;
float sHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float sNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sHash(i), sHash(i + vec3(1,0,0)), f.x), mix(sHash(i + vec3(0,1,0)), sHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sHash(i + vec3(0,0,1)), sHash(i + vec3(1,0,1)), f.x), mix(sHash(i + vec3(0,1,1)), sHash(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb *= 0.9 + 0.13 * sNoise(vWP * 24.0) + 0.06 * sNoise(vWP * 70.0);   // 붓으로 칠한 듯한 얼룩`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float sRim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.4);
totalEmissiveRadiance += vec3(1.0, 0.9, 0.72) * sRim * 0.3 * diffuseColor.rgb;   // 가장자리에 햇살이 번지는 빛`);
  };
  m.customProgramCacheKey = () => 'softPaint';
  return softMat = m;
}
const sclamp = v => Math.max(0, Math.min(1, v)), sease = v => { v = sclamp(v); return v * v * (3 - 2 * v); };
const shash = (a, b = 0, c = 0) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };
const snoise = (x, y, z) => (Math.sin(x * 11.3 + 1.7) * Math.sin(y * 9.1 + 0.3) * Math.sin(z * 12.7 + 2.1) + Math.sin(x * 23.1 + z * 17.3) * 0.5) / 1.5;
function lumpy(geo, amp, seed = 1) {
  const P = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    const n = Math.sin(v.x * 9.1 / (geo.parameters?.radius || 1) + seed) * Math.sin(v.y * 7.3 / (geo.parameters?.radius || 1) + seed * 2) * Math.sin(v.z * 8.7 / (geo.parameters?.radius || 1) + seed * 3);
    v.multiplyScalar(1 + n * amp); P.setXYZ(i, v.x, v.y, v.z);
  }
  return geo;
}
/* 조각 모음: 색칠 함수 fn(x,y,z,nx,ny,nz) 로 꼭짓점 색을 정하고, 마지막에 한 덩어리로 합쳐요 */
function kit() {
  const parts = [], tmp = new THREE.Color();
  return {
    add(geo, fn) {
      geo.computeVertexNormals(); let g = geo.index ? geo.toNonIndexed() : geo;
      ['uv', 'uv1', 'uv2'].forEach(a => g.hasAttribute(a) && g.deleteAttribute(a));
      const P = g.attributes.position, N = g.attributes.normal, col = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { const c = fn(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), tmp); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(g); return g;
    },
    raw(g) { parts.push(g); return g; },
    done() { const m = new THREE.Mesh(mergeGeometries(parts), smat()); m.castShadow = m.receiveShadow = true; return m; }
  };
}
const CC = {}; const scol = h => CC[h] || (CC[h] = new THREE.Color(h));
const grad = (a, b, t, out) => out.copy(scol(a)).lerp(scol(b), sease(t));
const groundAO = (c, y) => c.multiplyScalar(0.72 + 0.28 * sease(y / 0.09));          // 땅에 닿는 곳은 살짝 어둡게
const SOFT = {};
const softOnce = (k, f) => () => { if (!SOFT[k]) SOFT[k] = f(); const g = new THREE.Group(); g.add(SOFT[k].clone()); return g; };

/* 잎 덩이 무리: 서로 맞닿은 틈은 어둡게, 아래는 짙은 초록, 위는 햇살 받은 연두, 덩이마다 색이 조금씩 달라요 */
function puffCluster(K, list, dark, light, y0, y1, seed) {
  list.forEach(([r, x, y, z], k) => {
    const g = lumpy(new THREE.SphereGeometry(r, 20, 16), 0.07, seed + k * 3.1).scale(1, 0.9, 1).translate(x, y, z), vary = 0.9 + shash(seed, k) * 0.18, warm = shash(k, seed) * 0.12;
    K.add(g, (px, py, pz, nx, ny, nz, out) => {
      grad(dark, light, (py - y0) / (y1 - y0) + ny * 0.18, out).multiplyScalar(vary); out.r += warm * 0.25; out.g += warm * 0.1;
      let occ = 0; list.forEach(([r2, x2, y2, z2], j) => { if (j !== k) occ += sclamp(1 - (Math.hypot(px - x2, py - y2, pz - z2) - r2) / (r2 * 0.45)); });
      return out.multiplyScalar(1 - Math.min(1, occ) * 0.38 - (ny < 0 ? -ny * 0.18 : 0));
    });
  });
}
function taperTube(K, pts, r0, r1, fn, seg = 16, rad = 10) {          // 굵기가 점점 줄어드는 굽은 관 (줄기·가지·뿌리)
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(curve, seg, 1, rad, false), P = g.attributes.position, cp = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { curve.getPointAt(i / seg, cp); const r = r0 + (r1 - r0) * (i / seg); for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; v.fromBufferAttribute(P, k).sub(cp).multiplyScalar(r).add(cp); P.setXYZ(k, v.x, v.y, v.z); } }
  return K.add(g, fn);
}
const bark = (px, py, pz, nx, ny, nz, out) => groundAO(grad('#5e412f', '#a87c57', py / 0.8 + nx * 0.1, out).multiplyScalar(0.92 + 0.12 * snoise(px * 3, py * 9, pz * 3)), py);

const buildSoftTree = softOnce('tree', () => {
  const K = kit();
  taperTube(K, [[0, 0, 0], [0.025, 0.28, 0.01], [-0.03, 0.52, 0], [0, 0.78, 0.02]], 0.1, 0.05, bark);
  [[[0, 0.55, 0], [0.12, 0.68, 0.03], [0.24, 0.84, 0.05]], [[-0.02, 0.6, 0], [-0.12, 0.72, -0.04], [-0.22, 0.86, -0.07]], [[0, 0.66, 0], [0.02, 0.78, -0.12], [0.05, 0.9, -0.22]]].forEach(p => taperTube(K, p, 0.045, 0.02, bark, 8, 8));
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + 0.4; taperTube(K, [[0, 0.1, 0], [Math.cos(a) * 0.1, 0.03, Math.sin(a) * 0.1], [Math.cos(a) * 0.2, -0.01, Math.sin(a) * 0.2]], 0.05, 0.012, bark, 6, 7); }   // 땅을 움켜쥔 뿌리
  const P = [[0.3, 0, 0.98, 0]];
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + 0.3; P.push([0.2 + shash(k, 1) * 0.05, Math.cos(a) * 0.3, 0.86 + shash(k, 2) * 0.08, Math.sin(a) * 0.3]); }
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + 1.1; P.push([0.19 + shash(k, 3) * 0.04, Math.cos(a) * 0.19, 1.1 + shash(k, 4) * 0.05, Math.sin(a) * 0.19]); }
  P.push([0.17, 0.03, 1.27, 0.02]);
  for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 0.7; P.push([0.14, Math.cos(a) * 0.24, 0.72, Math.sin(a) * 0.24]); }
  puffCluster(K, P, '#25663a', '#cdee78', 0.62, 1.42, 7);
  return K.done();
});
const buildSoftBush = softOnce('bush', () => {
  const K = kit(), P = [[0.17, 0, 0.14, 0]];
  for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2 + 0.2; P.push([0.11 + shash(k, 5) * 0.04, Math.cos(a) * 0.17, 0.09 + shash(k, 6) * 0.04, Math.sin(a) * 0.15]); }
  P.push([0.11, 0.04, 0.27, 0.02], [0.09, -0.08, 0.24, -0.06]);
  puffCluster(K, P, '#25663a', '#b8e46a', 0, 0.38, 3);
  const flower = (x, y, z, petal, s) => {                              // 꽃잎 다섯 장 + 노란 꽃술
    for (let p = 0; p < 5; p++) { const a = p / 5 * Math.PI * 2 + s; K.add(new THREE.SphereGeometry(0.024, 10, 8).scale(1, 0.32, 0.62).rotateY(-a).translate(x + Math.cos(a) * 0.024, y, z + Math.sin(a) * 0.024), (px, py, pz, nx, ny, nz, out) => grad(petal, '#fffafc', 0.35 + ny * 0.5, out)); }
    K.add(new THREE.SphereGeometry(0.014, 10, 8).translate(x, y + 0.008, z), (px, py, pz, nx, ny, nz, out) => grad('#e9a21f', '#ffe27a', 0.5 + ny * 0.5, out));
  };
  [[0.06, 0.37, 0.05, '#ff8fb1'], [-0.14, 0.29, 0.07, '#ffffff'], [0.2, 0.24, -0.02, '#ff8fb1'], [-0.03, 0.27, -0.17, '#ffffff'], [0.15, 0.21, 0.15, '#ffb3c8'], [-0.22, 0.17, -0.06, '#ff8fb1']].forEach(([x, y, z, c], k) => flower(x, y, z, c, k));
  return K.done();
});
const tuft = (K, x, z, n, h, seed) => {                                // 풀 한 줌: 가는 잎 여러 장
  for (let k = 0; k < n; k++) { const a = shash(seed, k) * Math.PI * 2, t = 0.25 + shash(k, seed) * 0.35, g = new THREE.ConeGeometry(h * 0.13, h * (0.7 + shash(k + 3, seed) * 0.5), 5).translate(0, h / 2, 0).rotateZ(Math.cos(a) * t).rotateX(Math.sin(a) * t).translate(x + Math.cos(a) * h * 0.18, -h * 0.05, z + Math.sin(a) * h * 0.18);
    K.add(g, (px, py, pz, nx, ny, nz, out) => grad('#2f7a3a', '#bfe56c', py / h, out)); }
};
const buildSoftRock = softOnce('rock', () => {
  const K = kit();
  const stone = (r, sx, sy, sz, x, z, seed) => K.add(lumpy(new THREE.SphereGeometry(r, 26, 18), 0.09, seed).scale(sx, sy, sz).translate(x, r * sy * 0.62, z), (px, py, pz, nx, ny, nz, out) => {
    grad('#6c7682', '#c7ced6', py / (r * sy * 1.5) + nx * 0.12, out);
    const moss = sease((ny - 0.5 + 0.22 * snoise(px * 4, py * 4, pz * 4)) / 0.18);
    if (moss > 0) out.lerp(grad('#4f9a3e', '#a9da5e', ny, new THREE.Color()), moss * 0.95);
    return groundAO(out, py);
  });
  stone(0.22, 1.25, 0.66, 1.0, 0, 0, 5); stone(0.11, 1.2, 0.7, 1, 0.29, 0.12, 9); stone(0.07, 1.1, 0.75, 1, -0.24, 0.15, 13);
  tuft(K, -0.18, -0.12, 7, 0.1, 2); tuft(K, 0.2, -0.1, 6, 0.08, 4); tuft(K, 0.05, 0.22, 5, 0.07, 6);
  return K.done();
});

/* ---------- 섬의 나무·조경을 몽글몽글 그림체로 (견본 나무와 같은 재질·색감) ----------
   종류마다 모양이 조금씩 다른 변형을 몇 개 만들어 두고 번갈아 써요(같은 나무가 줄지어 복사된 느낌이 안 나게).
   변형 하나는 한 번만 만들어 모든 칸이 같이 써요. 덩이 구는 견본보다 조금 성기게 해서 여러 그루를 놓아도 가벼워요. */
const NV = {};                                                         // 종류별로 다음에 쓸 변형 번호
const softVar = (key, n, f) => p => { const v = (p && p._v !== undefined ? p._v : (NV[key] = ((NV[key] || 0) + 1))) % n,   // _v: 섬 위 자리마다 정해진 변형 번호 (다시 그려도 모양이 그대로)
    k = key + v + (p && p.color ? p.color : ''); if (!SOFT[k]) SOFT[k] = f(v, p || {}); const g = new THREE.Group(); g.add(SOFT[k].clone()); return g; };
function puffs(K, list, dark, light, y0, y1, seed, seg = 12) {        // puffCluster 와 같지만 구를 조금 성기게
  list.forEach(([r, x, y, z], k) => {
    const g = lumpy(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.72)), 0.07, seed + k * 3.1).scale(1, 0.9, 1).translate(x, y, z), vary = 0.9 + shash(seed, k) * 0.18, warm = shash(k, seed) * 0.12;
    K.add(g, (px, py, pz, nx, ny, nz, out) => {
      grad(dark, light, (py - y0) / (y1 - y0) + ny * 0.18, out).multiplyScalar(vary); out.r += warm * 0.25; out.g += warm * 0.1;
      let occ = 0; list.forEach(([r2, x2, y2, z2], j) => { if (j !== k) occ += sclamp(1 - (Math.hypot(px - x2, py - y2, pz - z2) - r2) / (r2 * 0.45)); });
      return out.multiplyScalar(1 - Math.min(1, occ) * 0.38 - (ny < 0 ? -ny * 0.18 : 0));
    });
  });
}
const ball = (K, r, x, y, z, a, b, seg = 8) => K.add(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)).translate(x, y, z), (px, py, pz, nx, ny, nz, out) => grad(a, b, 0.45 + ny * 0.55, out));
/* 둥근 나무: 굽은 줄기 + 가지 셋 + 뿌리 + 둥근 지붕 모양 잎 덩이 (o.fruit 면 귤을 달아요) */
function softTreeGeo(v, o) {
  const K = kit(), s = v * 7 + (o.seed || 0), H = o.h || 0.78, R = o.r || 0.3, lean = (shash(s, 1) - 0.5) * 0.08;
  taperTube(K, [[0, 0, 0], [0.02 + lean, H * 0.36, 0.01], [-0.02 + lean * 2, H * 0.68, 0], [lean * 2, H, 0.02]], 0.1, 0.05, bark, 12, 9);
  for (let k = 0; k < 3; k++) { const a = k * 2.1 + shash(s, k) * 0.8; taperTube(K, [[lean * 2, H * 0.72, 0], [Math.cos(a) * 0.12 + lean * 2, H * 0.88, Math.sin(a) * 0.12], [Math.cos(a) * 0.24, H * 1.06, Math.sin(a) * 0.24]], 0.045, 0.02, bark, 6, 7); }
  for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + shash(s, k + 5); taperTube(K, [[0, 0.1, 0], [Math.cos(a) * 0.1, 0.03, Math.sin(a) * 0.1], [Math.cos(a) * 0.19, -0.01, Math.sin(a) * 0.19]], 0.045, 0.012, bark, 5, 6); }
  const C = H + 0.22, P = [[R * 1.0, lean * 2, C, 0]], sc = R / 0.3;
  const ring = (n, rr, y, r0, off) => { for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + off + shash(s, k + n) * 0.4; P.push([(r0 + shash(k, s + n) * 0.05) * sc, Math.cos(a) * rr * sc + lean * 2, y + (shash(k, s + 2) - 0.5) * 0.08, Math.sin(a) * rr * sc]); } };
  ring(7 + (v % 2), 0.3, C - 0.1, 0.2, 0.3 + v); ring(5, 0.18, C + 0.12, 0.19, 1.1 + v); ring(4, 0.24, C - 0.26, 0.14, 0.7 + v);
  P.push([0.16 * sc, 0.03 + lean * 2, C + 0.3, 0.02]);
  puffs(K, P, o.dark || '#25663a', o.light || '#cdee78', C - 0.4, C + 0.45, s + 7);
  if (o.fruit) P.forEach(([r, x, y, z], k) => { if (k === 0 || k % 2) return; const d = Math.hypot(x - lean * 2, z) || 1, a = shash(k, s) * 1.2 - 0.6; const fx = x + (x - lean * 2) / d * r * 0.88, fz = z + z / d * r * 0.88, fy = y + a * r * 0.5; if (fy < C - 0.32) return; ball(K, 0.035, fx, fy, fz, '#e86f12', '#ffc04d'); });
  return K.done();
}
/* 소나무: 곧은 줄기 위에 아래는 넓고 위로 갈수록 좁아지는 잎 덩이 층 */
function softPineGeo(v) {
  const K = kit(), s = v * 11 + 3;
  taperTube(K, [[0, 0, 0], [0.01, 0.3, 0], [0, 0.6, 0.01]], 0.075, 0.04, bark, 8, 8);
  const P = [], tiers = [[0.42, 0.3, 0.17, 7], [0.66, 0.22, 0.15, 6], [0.88, 0.15, 0.13, 5], [1.07, 0.08, 0.11, 3]];
  tiers.forEach(([y, rr, r, n], t) => { for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + t * 0.7 + v; P.push([r + shash(k, s + t) * 0.03, Math.cos(a) * rr, y + (shash(t, k + s) - 0.5) * 0.05, Math.sin(a) * rr]); } P.push([r * 1.1, 0, y + 0.05, 0]); });
  P.push([0.08, 0, 1.24, 0]);
  puffs(K, P, '#1d5737', '#8fcf63', 0.3, 1.3, s, 10);
  return K.done();
}
/* 고목: 잎 없이 갈래진 줄기 (끝에 작은 잎 몇 개) */
function softDeadGeo(v) {
  const K = kit(), gb = (px, py, pz, nx, ny, nz, out) => groundAO(grad('#5c4a3e', '#a08a74', py / 0.8 + nx * 0.1, out), py);
  taperTube(K, [[0, 0, 0], [0.04, 0.3, 0], [-0.03, 0.55, 0.02], [0.02, 0.75, 0]], 0.09, 0.04, gb, 12, 9);
  [[0.5, 0.4, 0.2], [0.6, 2.4, 0.18], [0.66, 4.3, 0.16]].forEach(([y, a, l], k) => { const x1 = Math.cos(a) * l, z1 = Math.sin(a) * l; taperTube(K, [[0, y, 0], [x1 * 0.6, y + 0.1, z1 * 0.6], [x1, y + 0.28, z1]], 0.04, 0.012, gb, 6, 7); ball(K, 0.04, x1, y + 0.3, z1, '#4f9a3e', '#a9da5e'); });
  for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 0.5; taperTube(K, [[0, 0.1, 0], [Math.cos(a) * 0.1, 0.03, Math.sin(a) * 0.1], [Math.cos(a) * 0.18, -0.01, Math.sin(a) * 0.18]], 0.04, 0.012, gb, 5, 6); }
  return K.done();
}
/* 덤불: 둥근 덩이 무리, o.berry 면 열매, o.flower 면 꽃 */
function softBushGeo(v, o) {
  const K = kit(), s = v * 5 + 2, P = [[0.16, 0, 0.13, 0]];
  for (let k = 0; k < 6 + (v % 2); k++) { const a = k / (6 + (v % 2)) * Math.PI * 2 + v * 0.6; P.push([0.1 + shash(k, s) * 0.04, Math.cos(a) * 0.16, 0.09 + shash(k, s + 1) * 0.04, Math.sin(a) * 0.14]); }
  P.push([0.1, 0.03, 0.25, 0.02]);
  puffs(K, P, o.dark || '#25663a', o.light || '#b8e46a', 0, 0.36, s);
  if (o.berry) P.forEach(([r, x, y, z], k) => { for (let q = 0; q < 2; q++) { const a = shash(k, q + s) * 6.28, e = 0.2 + shash(q, k) * 0.6, dx = Math.cos(a) * Math.cos(e), dy = Math.sin(e), dz = Math.sin(a) * Math.cos(e); if (y + dy * r < 0.08) continue; ball(K, 0.022, x + dx * r * 0.95, y + dy * r * 0.95, z + dz * r * 0.95, o.berry[0], o.berry[1], 8); } });
  return K.done();
}
/* 돌: 납작한 둥근 돌 + 윗면 이끼 */
const softStone = (K, r, sx, sy, sz, x, z, seed, moss = 0.95) => K.add(lumpy(new THREE.SphereGeometry(r, 18, 12), 0.09, seed).scale(sx, sy, sz).rotateY(seed).translate(x, r * sy * 0.55, z), (px, py, pz, nx, ny, nz, out) => {
  grad('#6c7682', '#c7ced6', py / (r * sy * 1.5) + nx * 0.12, out);
  const m = sease((ny - 0.5 + 0.22 * snoise(px * 4, py * 4, pz * 4)) / 0.18); if (m > 0) out.lerp(grad('#4f9a3e', '#a9da5e', ny, new THREE.Color()), m * moss);
  return groundAO(out, py);
});
/* 꽃 한 송이: 꽃잎 다섯 장 + 노란 꽃술 (+ 줄기) */
function softBloom(K, x, y, z, petal, s = 1, stem = 0, light = '#fffafc', lk = 0.45) {
  if (stem) K.add(new THREE.CylinderGeometry(0.008 * s, 0.01 * s, stem, 6).translate(x, y - stem / 2, z), (px, py, pz, nx, ny, nz, out) => out.copy(scol('#4e913f')));
  for (let p = 0; p < 5; p++) { const a = p / 5 * Math.PI * 2 + x * 7; K.add(new THREE.SphereGeometry(0.024 * s, 6, 4).scale(1, 0.32, 0.62).rotateY(-a).translate(x + Math.cos(a) * 0.024 * s, y, z + Math.sin(a) * 0.024 * s), (px, py, pz, nx, ny, nz, out) => grad(petal, light, 0.3 + ny * lk, out)); }
  K.add(new THREE.SphereGeometry(0.013 * s, 6, 4).translate(x, y + 0.008 * s, z), (px, py, pz, nx, ny, nz, out) => grad('#e9a21f', '#ffe27a', 0.5 + ny * 0.5, out));
}

const SOFT_NAT = {
  n_tree: softVar('n_tree', 3, v => softTreeGeo(v, {})),
  n_citrus: softVar('n_citrus', 3, v => softTreeGeo(v, { fruit: true, seed: 40, dark: '#1f5e36', light: '#a9dc63', r: 0.27, h: 0.62 })),
  n_pine: softVar('n_pine', 2, v => softPineGeo(v)),
  n_deadTree: softVar('n_deadTree', 1, v => softDeadGeo(v)),
  n_bush: softVar('n_bush', 3, v => softBushGeo(v, {})),
  n_bushBlue: softVar('n_bushBlue', 2, v => softBushGeo(v, { berry: ['#3d4fb8', '#8fa2ff'] })),
  n_bushRed: softVar('n_bushRed', 2, v => softBushGeo(v, { berry: ['#c7283a', '#ff8a8f'] })),
  n_grass: softVar('n_grass', 2, v => { const K = kit(); [[0, 0, 9, 0.2], [0.17, 0.08, 7, 0.15], [-0.15, 0.1, 7, 0.16], [0.06, -0.16, 6, 0.13], [-0.1, -0.12, 6, 0.12]].forEach(([x, z, n, h], k) => tuft(K, x + v * 0.03, z, n, h, k + v * 9)); return K.done(); }),
  n_plant: softVar('n_plant', 2, v => { const K = kit(); for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2 + v, t = 0.55 + shash(k, v) * 0.35, L = 0.16 + shash(k, v + 1) * 0.05;
      K.add(new THREE.SphereGeometry(1, 12, 8).scale(L, 0.012, L * 0.38).translate(L * 0.95, 0, 0).rotateZ(t).rotateY(-a).translate(0, 0.03, 0), (px, py, pz, nx, ny, nz, out) => grad('#2f7a3a', '#a7dc62', py / 0.22 + Math.hypot(px, pz) * 2, out)); }
    puffs(K, [[0.05, 0, 0.04, 0]], '#2f7a3a', '#9fd65e', 0, 0.1, 3, 10); return K.done(); }),
  n_stone: softVar('n_stone', 3, v => { const K = kit(); softStone(K, 0.15, 1.3, 0.62, 1.0, 0, 0, v * 4 + 1, 0.6); return K.done(); }),
  n_rock: softVar('n_rock', 3, v => { const K = kit(); softStone(K, 0.2, 1.25, 0.7, 1.0, 0, 0, v * 3 + 5); softStone(K, 0.1, 1.2, 0.72, 1, 0.26, 0.1, v + 9); tuft(K, -0.2, -0.1, 6, 0.09, v + 2); return K.done(); }),
  n_rockBig: softVar('n_rockBig', 2, v => { const K = kit(); softStone(K, 0.3, 1.2, 0.85, 1.0, 0, 0, v * 3 + 7); softStone(K, 0.13, 1.2, 0.72, 1, 0.36, 0.16, v + 11); softStone(K, 0.08, 1.1, 0.75, 1, -0.33, 0.2, v + 13); tuft(K, -0.28, -0.18, 7, 0.11, v + 4); tuft(K, 0.3, -0.16, 6, 0.09, v + 6); return K.done(); }),
  n_mushRed: softVar('n_mushRed', 2, v => softMush(v, '#d8342f', '#ff7b62', true)),
  n_mushBrown: softVar('n_mushBrown', 2, v => softMush(v, '#8a5a36', '#d6a26a', false)),
  n_log: softVar('n_log', 1, () => { const K = kit();
    K.add(new THREE.CylinderGeometry(0.1, 0.11, 0.62, 16, 1, true).rotateZ(Math.PI / 2).translate(0, 0.105, 0), (px, py, pz, nx, ny, nz, out) => { bark(px, py, pz, nx, ny, nz, out); const m = sease((ny - 0.55 + 0.2 * snoise(px * 6, py * 6, pz * 6)) / 0.2); if (m > 0) out.lerp(scol('#86c255'), m * 0.8); return out; });
    [-1, 1].forEach(sd => K.add(new THREE.CircleGeometry(0.1, 16).rotateY(sd * Math.PI / 2).translate(sd * 0.31, 0.105, 0), (px, py, pz, nx, ny, nz, out) => { const d = Math.hypot(py - 0.105, pz) / 0.1; return grad('#b07c50', '#efd3a6', 1 - d + 0.15 * Math.sin(d * 18), out); }));
    tuft(K, 0.2, 0.12, 5, 0.08, 3); tuft(K, -0.25, -0.11, 5, 0.07, 5); return K.done(); })
};
function softMush(v, capD, capL, dots) {
  const K = kit();
  [[0, 0, 1.0], [0.1, 0.06, 0.62], [-0.08, 0.08, 0.5]].slice(0, 2 + v).forEach(([x, z, s], k) => {
    const h = 0.15 * s, r = 0.1 * s;
    K.add(new THREE.CylinderGeometry(0.03 * s, 0.042 * s, h, 12).translate(x, h / 2, z), (px, py, pz, nx, ny, nz, out) => groundAO(grad('#e9dcc4', '#fffaf0', py / h, out), py));
    K.add(lumpy(new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0.04, k).scale(1, 0.68, 1).translate(x, h * 0.92, z), (px, py, pz, nx, ny, nz, out) => grad(capD, capL, 0.3 + ny * 0.6, out));
    K.add(new THREE.CircleGeometry(r * 0.98, 18).rotateX(Math.PI / 2).translate(x, h * 0.92, z), (px, py, pz, nx, ny, nz, out) => out.copy(scol('#f3e6cd')).multiplyScalar(0.8));
    if (dots) for (let q = 0; q < 6; q++) { const a = q / 6 * Math.PI * 2 + k, e = q === 0 ? 1.45 : 0.75; ball(K, r * 0.16, x + Math.cos(a) * Math.cos(e) * r, h * 0.92 + Math.sin(e) * r * 0.68, z + Math.sin(a) * Math.cos(e) * r, '#f4eee6', '#ffffff', 8); }
  });
  tuft(K, 0.13, -0.08, 5, 0.07, v + 1);
  return K.done();
}
/* 컵 모양 꽃 한 송이: 꽃잎 n장이 바깥으로 벌어지며 위로 살짝 오므라져요 (동백·철쭉). center: 꽃술 색 (없으면 생략) */
const tint = (c, k) => new THREE.Color(c).lerp(new THREE.Color(k > 0 ? '#ffffff' : '#000000'), Math.abs(k)).getStyle();
function cupBloom(K, x, y, z, color, s = 1, n = 6, open = 0.55, center = '#ffd23f', seed = 0) {
  const dk = tint(color, -0.45), lt = tint(color, 0.14);
  const ring = (m, len, wid, op, off, ly) => { for (let q = 0; q < m; q++) { const a = q / m * Math.PI * 2 + off + seed;
    K.add(new THREE.SphereGeometry(len, 7, 5).scale(1, 0.3, wid).translate(len * 0.85, 0, 0).rotateZ(op).rotateY(-a).translate(x, y + ly, z), (px, py, pz, nx, ny, nz, out) => grad(dk, lt, 0.15 + (py - y) / (len * 1.6) + ny * 0.15, out)); } };
  ring(n, 0.03 * s, 0.75, open, 0, 0); ring(Math.max(4, n - 1), 0.022 * s, 0.75, open + 0.45, 0.5, 0.006 * s);   // 겉꽃잎 + 안쪽 꽃잎
  if (center) { K.add(new THREE.CylinderGeometry(0.011 * s, 0.006 * s, 0.022 * s, 7).translate(x, y + 0.014 * s, z), (px, py, pz, nx, ny, nz, out) => grad('#f2efe0', '#fff6c8', 0.5, out));   // 동백은 꽃술이 노란 왕관처럼 소복해요
    for (let q = 0; q < 7; q++) { const a = q * 0.9 + seed; ball(K, 0.0065 * s, x + Math.cos(a) * 0.009 * s, y + 0.027 * s, z + Math.sin(a) * 0.009 * s, '#e0a010', center, 5); } }
}
/* 들꽃: 잎 덩이 위로 줄기 끝마다 작은 꽃 — 색에 따라 하얀 들꽃·노란 들꽃처럼 불러요 (길가·마당에 두루 피어요) */
const buildSoftFlower = softVar('flower', 2, (v, p) => { const K = kit(), c = p.color || '#ff7a93';
  puffs(K, [[0.13, 0, 0.07, 0], [0.1, 0.15, 0.05, 0.08], [0.1, -0.14, 0.05, 0.06], [0.09, 0.02, 0.05, -0.15]], '#25663a', '#9fd65e', 0, 0.22, v + 5, 12);
  [[0, 0, 0.38], [0.2, 0.1, 0.3], [-0.18, 0.12, 0.33], [0.05, -0.2, 0.28], [-0.12, -0.12, 0.26]].forEach(([x, z, h], k) => softBloom(K, x, h, z, c, 2.4, h - 0.12));
  return K.done(); });
/* 동백꽃: 짙고 윤기 나는 잎 덤불에 붉은 컵 모양 꽃, 노란 꽃술 — 제주 겨울 동백처럼 떨어진 꽃송이도 두어 개 */
const buildSoftCamellia = softVar('camellia', 2, (v, p) => { const K = kit(), c = p.color || '#d42d43';
  puffs(K, [[0.14, 0, 0.09, 0], [0.11, 0.15, 0.07, 0.08], [0.11, -0.14, 0.07, 0.06], [0.1, 0.02, 0.07, -0.15], [0.09, 0.04, 0.2, 0.02]], '#143d26', '#4f9446', 0, 0.3, v + 5, 12);
  [[0.02, 0.31, 0.03], [0.17, 0.2, 0.1], [-0.15, 0.22, 0.09], [0.06, 0.19, -0.17], [-0.12, 0.17, -0.12], [0.18, 0.14, -0.06]].forEach(([x, y, z], k) => cupBloom(K, x, y, z, c, 1.35, 6, 0.6, '#ffd84a', k + v));
  [[0.26, 0.012, 0.18], [-0.24, 0.012, 0.2]].slice(0, 1 + v).forEach(([x, y, z], k) => cupBloom(K, x, y, z, c, 1.2, 6, 0.75, '#ffd84a', k + 3));   // 떨어진 동백
  return K.done(); });
/* 유채꽃밭: 낮은 잎 위로 곧은 줄기가 빽빽이 서고, 줄기 끝마다 작은 노란 꽃이 동그랗게 뭉쳐 피어요 */
const buildSoftCanola = softVar('canola', 2, (v, p) => { const K = kit(), c = p.color && p.color !== '#ffd23f' && p.color !== '#ffd51f' ? p.color : '#ffe233', P = [];
  for (let k = 0; k < 9; k++) { const a = k * 2.4 + v, r = 0.1 + (k % 4) * 0.11; P.push([0.1 + shash(k, v) * 0.03, Math.cos(a) * r, 0.03, Math.sin(a) * r]); }
  puffs(K, P, '#2f7a3a', '#8fcf58', -0.06, 0.12, v + 3, 10);
  const lt = tint(c, 0.22), dk = tint(c, -0.12);
  for (let i = 0; i < 22; i++) { const a = i * 2.4 + v, r = 0.03 + (i % 6) * 0.075, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.15 + ((i * 7) % 5) * 0.02;
    K.add(new THREE.CylinderGeometry(0.008, 0.011, h, 5).translate(x, h / 2, z), (px, py, pz, nx, ny, nz, out) => grad('#3f8a3a', '#7cc04f', py / h, out));
    for (let q = 0; q < 12; q++) { const e = q / 12, b = q * 2.4 + i, rr = 0.048 * (1 - e * 0.75); ball(K, 0.026 - e * 0.008, x + Math.cos(b) * rr, h - 0.012 + e * 0.055, z + Math.sin(b) * rr, q > 9 ? '#9cc24a' : dk, q > 9 ? '#d8e77a' : lt, 6); } }   // 위쪽은 아직 안 핀 연두 꽃봉오리
  return K.done(); });
/* ---------- 제주 꽃 축제의 꽃들 ----------
   왕벚나무(제주왕벚꽃축제) · 수국(여름 수국길) · 메밀꽃밭(가을 메밀꽃) · 핑크뮬리 · 억새(새별오름 억새) · 철쭉(한라산 철쭉) */
/* 왕벚나무: 짙은 줄기 위에 연분홍 꽃구름, 발밑엔 떨어진 꽃잎 */
const buildSoftCherry = softVar('cherry', 2, (v, p) => { const g = new THREE.Group(), lt = p.color && p.color !== '#ffb7cf' ? p.color : '#fff1f7';
  g.add(softTreeGeo(v, { seed: 21, dark: '#e29bc0', light: lt, r: 0.32, h: 0.68 }));
  const K = kit(); for (let k = 0; k < 14; k++) { const a = shash(k, v + 3) * 6.28, r = 0.18 + shash(v, k) * 0.32;
    K.add(new THREE.SphereGeometry(0.022, 6, 4).scale(1, 0.2, 0.7).rotateY(a * 3).translate(Math.cos(a) * r, 0.006, Math.sin(a) * r), (px, py, pz, nx, ny, nz, out) => out.copy(scol(k % 3 ? '#ffd6e5' : '#ffffff'))); }
  g.add(K.done()); return g; });
/* 수국: 넓적한 잎 사이로 작은 꽃이 공처럼 모인 큰 꽃송이 — 한 송이 안에서도 색이 살짝 섞여요 */
const buildSoftHydrangea = softVar('hydrangea', 3, (v, p) => { const K = kit(), c = p.color && p.color !== '#8fa8ff' ? p.color : ['#7f9cff', '#b79cff', '#ff9cc4'][v], s = v * 5 + 1;
  puffs(K, [[0.15, 0, 0.11, 0], ...Array.from({ length: 6 }, (_, k) => { const a = k / 6 * Math.PI * 2 + v; return [0.1, Math.cos(a) * 0.16, 0.08, Math.sin(a) * 0.14]; })], '#1f5e36', '#7fc455', 0, 0.28, s);
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + 0.3 + v;   // 끝이 뾰족한 넓은 잎
    K.add(new THREE.SphereGeometry(0.085, 8, 5).scale(1, 0.18, 0.55).translate(0.07, 0, 0).rotateZ(0.35).rotateY(-a).translate(Math.cos(a) * 0.16, 0.1 + (k % 2) * 0.05, Math.sin(a) * 0.16), (px, py, pz, nx, ny, nz, out) => grad('#1d5a33', '#6fb84c', 0.3 + ny * 0.6, out)); }
  const mix = tint(c, 0.25), alt = new THREE.Color(c).offsetHSL(0.06, 0, 0.04).getStyle();
  [[0, 0.3, 0, 0.115], [0.17, 0.23, 0.07, 0.095], [-0.16, 0.24, 0.08, 0.095], [0.05, 0.21, -0.17, 0.09], [-0.1, 0.19, -0.13, 0.085], [0.13, 0.18, 0.16, 0.085]].forEach(([x, y, z, r], k) => {
    for (let q = 0; q < 18; q++) { const e = Math.asin(1 - (q + 0.5) / 18 * 1.45), a = q * 2.4 + k, cx = x + Math.cos(a) * Math.cos(e) * r, cy = y + Math.sin(e) * r * 0.85, cz = z + Math.sin(a) * Math.cos(e) * r;
      const col = (q + k) % 4 === 0 ? alt : c;
      K.add(new THREE.SphereGeometry(r * 0.34, 7, 5).scale(1, 0.6, 1).translate(cx, cy, cz), (px, py, pz, nx, ny, nz, out) => grad(tint(col, -0.35), (q % 3 ? mix : '#ffffff'), 0.35 + ny * 0.5, out)); } });
  return K.done(); });
/* 메밀꽃밭: 붉은 줄기 끝에 자잘한 흰 꽃이 소복이 — 소금을 뿌린 듯한 하얀 들판 */
const buildSoftBuckwheat = softVar('buckwheat', 2, (v, p) => { const K = kit(), c = p.color || '#ffffff', P = [];
  for (let k = 0; k < 9; k++) { const a = k * 2.4 + v, r = 0.12 + (k % 4) * 0.12; P.push([0.11 + shash(k, v) * 0.03, Math.cos(a) * r, 0.03, Math.sin(a) * r]); }
  puffs(K, P, '#2f7a3a', '#9ad460', -0.08, 0.14, v + 3, 12);
  for (let i = 0; i < 20; i++) { const a = i * 2.4 + v, r = 0.04 + (i % 5) * 0.085, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.13 + (i % 3) * 0.035;
    K.add(new THREE.CylinderGeometry(0.009, 0.011, h, 5).translate(x, h / 2, z), (px, py, pz, nx, ny, nz, out) => grad('#b4544c', '#6a9a45', py / h, out));   // 메밀은 줄기 아래가 붉어요
    for (let q = 0; q < 8; q++) ball(K, 0.032, x + Math.cos(q * 2.4) * 0.05 * ((q % 3) / 2 + 0.3), h + (q % 3) * 0.02, z + Math.sin(q * 2.4) * 0.05 * ((q % 3) / 2 + 0.3), q % 4 ? '#ddd3d6' : '#f2c9d2', c, 6); }
  return K.done(); });
/* 핑크뮬리: 가는 이삭 털이 수백 가닥 퍼져서 멀리서 보면 분홍 안개처럼 보여요 */
const buildSoftPinkMuhly = softVar('pinkMuhly', 2, (v, p) => { const K = kit(), c = p.color || '#f59cc4', dk = tint(c, -0.4), lt = tint(c, 0.45);
  for (let k = 0; k < 6; k++) { const a = k * 2.4 + v * 1.3, r = k ? 0.16 + (k % 3) * 0.06 : 0, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.24 + shash(k, v) * 0.06;
    tuft(K, x, z, 7, 0.1, k + v);
    for (let q = 0; q < 16; q++) { const b = q * 2.4 + k, t = 0.2 + (q % 7) / 7 * 0.7, len = h * (0.6 + shash(q, k + 2) * 0.45);   // 가는 이삭 줄기
      K.add(new THREE.CylinderGeometry(0.0025, 0.005, len, 3).translate(0, len / 2, 0).rotateZ(-Math.cos(b) * t).rotateX(Math.sin(b) * t).translate(x, 0.04, z), (px, py, pz, nx, ny, nz, out) => grad(dk, c, (py - 0.04) / len, out)); }
    for (let q = 0; q < 60; q++) { const b = q * 2.4 + k * 1.7, e = 0.1 + (q % 9) / 9 * 1.3, rr = 0.05 + shash(q, k) * 0.07;   // 위쪽에 자잘한 분홍 이삭 알갱이가 안개처럼
      ball(K, 0.02 + shash(k, q) * 0.009, x + Math.cos(b) * Math.cos(e) * rr * 1.3, h * 0.55 + Math.sin(e) * rr, z + Math.sin(b) * Math.cos(e) * rr * 1.3, c, lt, 5); } }
  return K.done(); });
/* 억새: 가는 잎 포기 위로 고개 숙인 은빛 이삭 */
const buildSoftSilverGrass = softVar('silverGrass', 2, (v, p) => { const K = kit();
  [[0, 0], [0.16, 0.08], [-0.14, 0.1], [0.05, -0.15], [-0.08, -0.08]].slice(0, 4 + v).forEach(([x, z], k) => silverTuft(K, x, 0, z, 0.36 + shash(k, v) * 0.08, k * 3 + v, p.color || '#efe3c4'));
  return K.done(); });
/* 철쭉: 덤불이 안 보일 만큼 깔때기 모양 진분홍 꽃이 빽빽이 */
const buildSoftAzalea = softVar('azalea', 2, (v, p) => { const K = kit(), c = p.color === '#ff5fa2' || !p.color ? '#e0307e' : p.color, s = v * 7 + 4, P = [[0.17, 0, 0.13, 0]];
  for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2 + v * 0.5; P.push([0.11 + shash(k, s) * 0.03, Math.cos(a) * 0.17, 0.09 + shash(k, s + 1) * 0.04, Math.sin(a) * 0.15]); }
  P.push([0.11, 0.03, 0.25, 0.02]);
  puffs(K, P, '#1f5a34', '#6fae48', 0, 0.36, s);
  P.forEach(([r, x, y, z], k) => { for (let q = 0; q < 4; q++) { const a = shash(k, q + s) * 6.28, e = 0.25 + shash(q, k + s) * 0.9, dx = Math.cos(a) * Math.cos(e), dy = Math.sin(e), dz = Math.sin(a) * Math.cos(e); if (y + dy * r < 0.1) continue;
    cupBloom(K, x + dx * r * 0.95, y + dy * r * 0.95, z + dz * r * 0.95, c, 1.1, 5, 0.75, null, k * 4 + q); } });
  return K.done(); });
/* 원뿔 정원수: 작은 기둥 위에 아래 큰 덩이부터 점점 작은 덩이를 쌓은 둥근 원뿔 */
const buildSoftTopiary = softVar('p_topiary', 1, () => { const K = kit();
  taperTube(K, [[0, 0, 0], [0, 0.08, 0]], 0.03, 0.028, bark, 2, 8);
  const P = [[0.15, 0, 0.17, 0], [0.12, 0, 0.3, 0], [0.09, 0, 0.41, 0], [0.06, 0, 0.5, 0]];
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; P.push([0.08, Math.cos(a) * 0.09, 0.15, Math.sin(a) * 0.09]); }
  puffs(K, P, '#1f5e36', '#9fd65e', 0.05, 0.56, 9, 14); return K.done(); });
/* 풀 담장: 한 칸 길이(가로 1)에 둥근 덩이가 두 줄로 이어진 생울타리 (이어 놓으면 길게) */
const buildSoftHedge = softVar('hedge', 1, (v, p) => { const K = kit(), P = [];
  for (let k = 0; k < 6; k++) { const x = -0.42 + k * 0.168; P.push([0.11 + shash(k, 1) * 0.02, x, 0.12, 0.03 * (k % 2 ? 1 : -1)]); P.push([0.09, x + 0.084, 0.21, 0]); }
  P.pop(); puffs(K, P, '#25663a', '#b8e46a', 0, 0.32, 21, 12); return K.done(); });
/* 마을 가운데 큰 나무: 굵은 줄기가 사방으로 갈라지고, 그 위에 넓게 퍼진 둥근 잎 지붕 (줄기가 원점, 둥근 의자 가운데에 딱 맞게) */
const buildSoftBigTree = softOnce('bigTree', () => { const K = kit();
  taperTube(K, [[0, 0, 0], [0.04, 0.5, 0], [0.02, 0.95, -0.02]], 0.24, 0.17, bark, 10, 12);
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + 0.3; taperTube(K, [[0, 0.16, 0], [Math.cos(a) * 0.2, 0.05, Math.sin(a) * 0.2], [Math.cos(a) * 0.38, -0.01, Math.sin(a) * 0.38]], 0.1, 0.03, bark, 6, 8); }
  const tips = [];
  [[0.2, 1.0], [2.0, 0.95], [3.6, 0.9], [5.1, 0.92]].forEach(([a, l], k) => { const x1 = Math.cos(a) * 0.75 * l, z1 = Math.sin(a) * 0.75 * l, y1 = 1.55 + shash(k, 1) * 0.2;
    taperTube(K, [[0.02, 0.9, -0.02], [x1 * 0.55, (0.9 + y1) / 2 + 0.05, z1 * 0.55], [x1, y1, z1]], 0.14, 0.08, bark, 8, 9); tips.push([x1, y1, z1]); });
  const P = [];
  tips.forEach(([x, y, z], k) => { P.push([0.5, x * 1.05, y + 0.25, z * 1.05]); for (let q = 0; q < 3; q++) { const a = Math.atan2(z, x) + (q - 1) * 0.7; P.push([0.36, x + Math.cos(a) * 0.42, y + 0.05 + q * 0.06, z + Math.sin(a) * 0.42]); } });
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + 0.4; P.push([0.42, Math.cos(a) * 0.65, 2.35 + shash(k, 3) * 0.12, Math.sin(a) * 0.65]); }
  P.push([0.62, 0, 2.55, 0], [0.45, 0.2, 2.85, -0.1]);
  puffs(K, P, '#25663a', '#cdee78', 1.5, 3.05, 17, 16); return K.done(); });
/* 둥근 의자 안쪽 회양목 고리 */
const softBenchHedge = softOnce('benchHedge', () => { const K = kit(), P = [];
  for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; P.push([0.15 + shash(k, 2) * 0.03, Math.cos(a) * 0.56, 0.38 + shash(k, 3) * 0.03, Math.sin(a) * 0.56]); }
  puffs(K, P, '#25663a', '#a9dc63', 0.26, 0.55, 31, 12); return K.done(); });
/* 화단·텃밭·화분의 잎과 꽃: 둥근 몽글 덩이로 (색마다 하나 만들어 크기만 바꿔 써요) */
const SOFT_UNIT = {};
const softUnit = (col, kind) => { const k = kind + col; if (!SOFT_UNIT[k]) { const K = kit(); if (kind === 'leaf') puffs(K, [[1, 0, 0, 0]], new THREE.Color(col).multiplyScalar(0.55).getStyle(), new THREE.Color(col).lerp(scol('#e6f6a0'), 0.35).getStyle(), -1, 1, 3, 12); else ball(K, 1, 0, 0, 0, new THREE.Color(col).multiplyScalar(0.8).getStyle(), new THREE.Color(col).lerp(scol('#ffffff'), 0.35).getStyle(), 12); SOFT_UNIT[k] = K.done(); } return SOFT_UNIT[k].clone(); };

/* ---------- 나머지 꾸밈요소도 몽글 그림체로 ----------
   ① softenProps: 이미 있는 소품(우물·가로등·장독·표지판·우체통·빨래줄·벤치·화단·텃밭·연못·화분·울타리·등대·동물·내 캐릭터)을
      그 모양 그대로 두고, 각진 조각을 둥글고 매끈하게 다시 깎은 뒤 견본 나무와 같은 붓칠 재질·색 번짐을 입혀요.
      (상자 → 모서리 둥근 상자, 4~8각 기둥·원뿔 → 둥근 기둥·원뿔, 각진 돌 → 울퉁불퉁 둥근 돌 / 물·등불·투명한 것은 그대로)
   ② 오름·한라산·돌담·텐트·나무 울타리·언덕은 몽글 모양으로 새로 만들어요 */
const SOFT_SKIP = m => !m.isMesh || m.userData.bulb || m.material === softMat || !m.material || m.material.transparent || m.material.map ||
  (m.material.emissive && m.material.emissive.getHex() > 0) || m.material.roughness < 0.5;
function retess(geo) {
  const P = geo.parameters || {};
  let g;
  switch (geo.type) {
    case 'BoxGeometry': if (geo instanceof RoundedBoxGeometry) return geo.clone();   // 이미 둥근 상자(box())는 그대로
      return new RoundedBoxGeometry(P.width, P.height, P.depth, 2, Math.min(0.06, Math.min(P.width, P.height, P.depth) * 0.24));
    case 'CylinderGeometry': g = new THREE.CylinderGeometry(P.radiusTop, P.radiusBottom, P.height, Math.max(P.radialSegments, 16), 1, P.openEnded); break;
    case 'ConeGeometry': g = new THREE.ConeGeometry(P.radius, P.height, Math.max(P.radialSegments, 14)); break;
    case 'IcosahedronGeometry': case 'DodecahedronGeometry': case 'OctahedronGeometry': case 'TetrahedronGeometry': g = lumpy(new THREE.IcosahedronGeometry(P.radius, 3), 0.07, P.radius * 37); break;
    case 'SphereGeometry': g = new THREE.SphereGeometry(P.radius, Math.max(P.widthSegments, 18), Math.max(P.heightSegments, 12), P.phiStart, P.phiLength, P.thetaStart, P.thetaLength); break;
    case 'CapsuleGeometry': g = new THREE.CapsuleGeometry(P.radius, P.length, Math.max(P.capSegments, 6), Math.max(P.radialSegments, 14)); break;
    default: return geo.clone();
  }
  if (!g.index) { ['normal', 'uv'].forEach(a => g.deleteAttribute(a)); g = mergeVertices(g); }   // 각진 면 → 매끈한 면
  g.computeVertexNormals(); return g;
}
function softenProps(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), bb = new THREE.Box3().setFromObject(root), y0 = Math.max(0, bb.min.y), H = (bb.max.y - y0) || 1;
  const list = []; root.traverse(o => { if (!SOFT_SKIP(o)) list.push(o); });
  const v = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();
  list.forEach(m => {
    const g = retess(m.geometry), M = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), nm = new THREE.Matrix3().getNormalMatrix(M);
    const P = g.attributes.position, N = g.attributes.normal, C0 = g.attributes.color, base = m.material.color ? m.material.color.clone() : new THREE.Color('#ffffff'), col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(M); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      if (C0 && m.material.vertexColors) c.fromBufferAttribute(C0, i); else c.copy(base);
      c.multiplyScalar(0.82 + 0.22 * sease((v.y - y0) / H) + n.y * 0.06); groundAO(c, v.y - y0);   // 위는 햇살 받아 밝게, 아래·땅 닿는 곳은 살짝 어둡게
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); m.geometry = g; m.material = smat();
  });
  return root;
}
const SOFTP = new Map();                                              // 같은 소품은 한 번만 바꿔 두고 복사해 써요
const softP = (name, f) => p => { const { _v, ...q } = p || {}, k = name + '|' + JSON.stringify(q); if (!SOFTP.has(k)) SOFTP.set(k, softenProps(f(p))); return SOFTP.get(k).clone(); };
const softLive = f => p => softenProps(f(p));                         // 동물처럼 다리·꼬리가 움직이는 건 매번 새로 (복사하면 움직이는 조각을 못 찾아요)

/* 둥근 산 몸통: 옆모습(r,y) 점들을 부드럽게 이어 돌려 깎고, 색칠 함수로 칠해요 */
function softMount(K, prof, seg, fn, amp = 0.025, seed = 3, rmod = null, ymod = null) {
  const cv = new THREE.SplineCurve(prof.map(([r, y]) => new THREE.Vector2(r, y))), pts = cv.getPoints(48).map(q => new THREE.Vector2(Math.max(0.0001, q.x), q.y));
  pts[pts.length - 1].x = 0.0001;
  const geo = new THREE.LatheGeometry(pts, seg), Pp = geo.attributes.position;
  for (let i = 0; i < Pp.count; i++) { const x = Pp.getX(i), y = Pp.getY(i), z = Pp.getZ(i), r = Math.hypot(x, z); if (r < 0.01 || y < 0.001) continue; const k = (1 + amp * (Math.sin(x * 3.1 + seed) * Math.sin(z * 2.7 + seed * 2) + 0.5 * Math.sin(y * 5.3 + x * 1.7))) * (rmod ? rmod(Math.atan2(z, x), y) : 1); Pp.setXYZ(i, x * k, y + (ymod ? ymod(Math.atan2(z, x), r, y) : 0), z * k); }
  ['normal', 'uv'].forEach(a => geo.deleteAttribute(a));
  return K.add(mergeVertices(geo), fn);
}
const softCloud = (K, list) => puffs(K, list, '#dfe7f1', '#ffffff', list[0][2] - 0.4, list[0][2] + 0.5, 11, 14);
/* 억새 한 포기: 가는 잎 여러 장 + 끝에 고개 숙인 은빛 이삭 */
function silverTuft(K, x, y, z, h, seed, plume = '#f4ead0') {
  tuft(K, x, z, 7, h * 0.55, seed);
  for (let k = 0; k < 4; k++) { const a = shash(seed, k + 9) * Math.PI * 2, lean = 0.18 + shash(k, seed + 4) * 0.25, hh = h * (0.85 + shash(k + 2, seed) * 0.3), dx = Math.cos(a) * lean * hh * 0.5, dz = Math.sin(a) * lean * hh * 0.5;
    K.add(new THREE.CylinderGeometry(0.004, 0.007, hh, 4).translate(0, hh / 2, 0).rotateZ(-Math.cos(a) * lean).rotateX(Math.sin(a) * lean).translate(x, y - 0.01, z), (px, py, pz, nx, ny, nz, out) => grad('#7a8f4a', '#d9c98f', (py - y) / hh, out));
    for (let f = 0; f < 4; f++) { const fl = lean + 0.35 + f * 0.18, fa = a + (f - 1.5) * 0.35;   // 이삭은 가는 깃털 몇 가닥이 부채처럼 늘어져요
      K.add(new THREE.SphereGeometry(h * 0.045, 6, 4).scale(0.6, 3.2, 0.6).translate(0, h * 0.12, 0).rotateZ(-Math.cos(fa) * fl).rotateX(Math.sin(fa) * fl).translate(x + dx * 1.2, y + hh * 0.95, z + dz * 1.2), (px, py, pz, nx, ny, nz, out) => grad('#bfa982', plume, 0.35 + ny * 0.5 + (py - y) / (hh * 3), out)); } }
}
/* 오름: 동글동글한 초록 언덕. 꼭대기엔 얕은 굼부리와 작은 이름 표지판,
   나무 계단 오솔길이 빙글 감아 오르고, 비탈엔 억새, 기슭엔 덤불과 꽃이 피어 있어요.
   이름은 섬마다 달라도 모양은 같으니 이름을 빼고 한 번만 만들어요. */
const buildSoftOreumBody = softP('oreum', p => {
  const K = kit(), H = (p.height || 2.2) * 1.05, Rw = 1.75 * (p.wide || 1.3), g = new THREE.Group();
  const prof = [[Rw, 0], [Rw * 0.97, H * 0.1], [Rw * 0.88, H * 0.32], [Rw * 0.72, H * 0.58], [Rw * 0.53, H * 0.82], [Rw * 0.37, H * 0.96], [Rw * 0.29, H], [Rw * 0.21, H * 0.97], [Rw * 0.1, H * 0.9], [0, H * 0.89]];
  const rAt = y => { for (let i = 0; i < 6; i++) { const [r0, y0] = prof[i], [r1, y1] = prof[i + 1]; if (y <= y1) return r0 + (r1 - r0) * (y - y0) / (y1 - y0); } return prof[6][0]; };
  const pathA = t => Math.PI * 0.5 - t * 6.0;                                       // 앞(카메라 쪽)에서 시작해 감아 올라가요
  softMount(K, prof, 128, (x, y, z, nx, ny, nz, out) => {
    const r = Math.hypot(x, z), t = y / H, a = Math.atan2(z, x);
    grad('#3f8a45', '#d6f08e', t * 0.8 + ny * 0.3, out);
    out.multiplyScalar(0.95 + 0.06 * Math.sin(y * 9 + snoise(x, y, z) * 2));       // 부드러운 풀 결 줄무늬
    if (r < Rw * 0.27 && t > 0.84) out.lerp(scol('#8fcf63'), 0.5).multiplyScalar(0.86);   // 굼부리 안쪽
    const d = Math.abs(((a - pathA(t)) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
    if (d < 0.2 && t > 0.02 && t < 0.97) out.lerp(scol('#f1dfae'), 0.92 * sclamp((0.2 - d) / 0.07));
    out.multiplyScalar(0.95 + 0.1 * snoise(x * 1.3, y * 1.3, z * 1.3));
    return groundAO(out, y);
  }, 0.018);
  const wood = (px, py, pz, nx, ny, nz, out) => grad('#7a5536', '#c99a62', 0.4 + ny * 0.5, out);
  for (let q = 1; q < 24; q++) { const t = q / 24 * 0.95, y = t * H, a = pathA(t) - 0.13, r = rAt(y) * 1.0 + 0.02;   // 오솔길 바깥쪽 나무 말뚝
    K.add(new THREE.CylinderGeometry(0.028, 0.034, 0.2, 6).translate(Math.cos(a) * r, y + 0.07, Math.sin(a) * r), wood); }
  const ta = pathA(0.97) - 0.05, tr = Rw * 0.3, tx = Math.cos(ta) * tr, tz = Math.sin(ta) * tr;   // 꼭대기 이름 표지판
  K.add(new THREE.CylinderGeometry(0.035, 0.04, 0.5, 6).translate(tx, H + 0.22, tz), wood);
  K.add(new RoundedBoxGeometry(0.46, 0.22, 0.05, 2, 0.03).rotateY(-ta + Math.PI / 2).translate(tx, H + 0.42, tz), (px, py, pz, nx, ny, nz, out) => grad('#b9834e', '#f0cf96', 0.5 + ny * 0.4, out));
  for (let k = 0; k < 10; k++) { const t = 0.3 + shash(k, 7) * 0.5, a = k * 2.3 + 0.6, y = t * H, r = rAt(y) * 0.97;   // 비탈의 억새
    if (Math.abs(((a - pathA(t)) % 6.283 + 9.42) % 6.283 - 3.14) < 0.4) continue; silverTuft(K, Math.cos(a) * r, y, Math.sin(a) * r, 0.5, k + 3); }
  const FL = ['#ffd23f', '#ff8fb1', '#ffffff', '#ffb35c'];
  for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2 + 0.2, rr = Rw * (1.0 + shash(k, 2) * 0.05), x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (Math.abs(((a - pathA(0)) % 6.283 + 9.42) % 6.283 - 3.14) < 0.3) continue;   // 오솔길 입구는 비워 둬요
    if (k % 4 === 0) { taperTube(K, [[x, 0, z], [x, 0.3, z]], 0.05, 0.03, bark, 3, 8); puffs(K, [[0.22, x, 0.46, z], [0.15, x + 0.13, 0.37, z + 0.05], [0.14, x - 0.11, 0.39, z - 0.06]], '#25663a', '#cdee78', 0.2, 0.66, k + 5, 12); }
    else { puffs(K, [[0.16 + shash(k) * 0.05, x, 0.09, z], [0.12, x + 0.13, 0.07, z + 0.06]], '#25663a', '#b8e46a', 0, 0.27, k + 9, 12);
      for (let f = 0; f < 3; f++) softBloom(K, x + Math.cos(f * 2.1 + k) * 0.12, 0.25 + (f % 2) * 0.04, z + Math.sin(f * 2.1 + k) * 0.12, FL[(k + f) % 4], 2.6); } }
  if (p.cloud) softCloud(K, [[0.42, Rw * 0.55, H + 0.95, -0.3], [0.32, Rw * 0.55 + 0.4, H + 0.9, -0.2], [0.3, Rw * 0.55 - 0.32, H + 0.88, -0.3], [0.28, Rw * 0.55 + 0.1, H + 1.1, -0.45]]);
  g.add(K.done()); return g;
});
const buildSoftOreum = p => buildSoftOreumBody({ ...p, name: '' });
/* 한라산 (각진 로우폴리 그림 참고): 넓고 둥근 초록 산 → 올리브빛 중턱 → 회색 바위로 둘러싼 정상, 분화구엔 청록빛 백록담이 가득.
   한쪽으로 나무 계단이 정상까지 지그재그로 오르고, 각진 구름 두 덩이, 기슭엔 분홍 꽃 덤불과 풀잎.
   면마다 한 가지 색으로 칠해 각진 면이 또렷하게 보여요. */
function lowPoly(K, tris, fn) {                                        // 삼각형 목록 → 면마다 한 색인 각진 덩어리
  const pos = new Float32Array(tris.length * 9), nor = new Float32Array(tris.length * 9), col = new Float32Array(tris.length * 9);
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), c = new THREE.Color();
  tris.forEach(([a, b, cc], t) => {
    A.fromArray(a); B.fromArray(b); C.fromArray(cc); e1.subVectors(B, A); e2.subVectors(C, A); const n = e1.cross(e2).normalize();
    fn((A.x + B.x + C.x) / 3, (A.y + B.y + C.y) / 3, (A.z + B.z + C.z) / 3, n.x, n.y, n.z, t, c);
    [A, B, C].forEach((v, k) => { pos.set([v.x, v.y, v.z], t * 9 + k * 3); nor.set([n.x, n.y, n.z], t * 9 + k * 3); col.set([c.r, c.g, c.b], t * 9 + k * 3); });
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return K.raw(g);
}
function lowPolyGeo(K, geo, fn) {                                       // 보통 도형도 각진 면으로
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, tris = [];
  for (let i = 0; i < P.count; i += 3) tris.push([0, 1, 2].map(k => [P.getX(i + k), P.getY(i + k), P.getZ(i + k)]));
  return lowPoly(K, tris, fn);
}
const buildSoftHallasan = softP('hallasan', p => {
  const K = kit(), g = new THREE.Group(), green = p.color && new THREE.Color(p.color).getHSL({}).l < 0.85 ? p.color : '#62ad6e';   // 예전에 고른 흰색(눈 버전)은 기본 초록으로
  // 바깥 비탈 (r, y) → 테두리 → 분화구 안쪽 벽 → 물 아래 바닥
  const prof = [[2.3, 0], [2.22, 0.16], [2.0, 0.42], [1.72, 0.66], [1.45, 0.86], [1.22, 1.02], [1.1, 1.2], [1.02, 1.38], [0.9, 1.47], [0.74, 1.42], [0.66, 1.28], [0.6, 1.2], [0.3, 1.18], [0, 1.18]];
  const S = 18, RIM = 8;
  const ring = prof.map(([r, y], k) => [...Array(S)].map((_, s) => {
    if (r === 0) return [0, y, 0];
    const a = (s + (k % 2) * 0.5) / S * Math.PI * 2, j = k > 0 && k < prof.length - 1 ? 1 : 0;
    const rr = r * (1 + j * (shash(k, s, 1) - 0.5) * (k >= 6 && k <= RIM + 1 ? 0.16 : 0.08)), yy = y + j * (shash(k, s, 2) - 0.5) * (k >= 6 && k <= RIM ? 0.14 : 0.06);
    return [Math.cos(a) * rr, yy, Math.sin(a) * rr];
  }));
  const tris = [];
  for (let k = 0; k < prof.length - 1; k++) for (let s = 0; s < S; s++) {
    const a = ring[k][s], b = ring[k][(s + 1) % S], c = ring[k + 1][s], d = ring[k + 1][(s + 1) % S];
    if (k % 2 === 0) { tris.push([a, c, b]); tris.push([b, c, d]); } else { tris.push([a, d, b]); tris.push([a, c, d]); }
  }
  const rockC = ['#8f8a84', '#b8b2aa'];
  lowPoly(K, tris, (x, y, z, nx, ny, nz, t, out) => {
    const r = Math.hypot(x, z), v = shash(t, 7);
    if (y > 1.06 || (r < 1.0 && y > 0.9)) grad(rockC[0], rockC[1], 0.35 + 0.45 * v + nx * 0.1, out);      // 회색 바위 정상
    else if (y > 0.72) grad('#7d8f45', '#a6a85a', 0.3 + 0.5 * v, out);   // 올리브빛 중턱
    else grad(new THREE.Color(green).multiplyScalar(0.8).getStyle(), new THREE.Color(green).lerp(scol('#a8d46a'), 0.45).getStyle(), 0.25 + 0.55 * v + (0.72 - y) * 0.3, out);   // 초록 기슭
    return out;
  });
  // 정상까지 오르는 나무 계단 (지그재그)
  const hOut = r => { for (let k = 1; k <= RIM; k++) if (prof[k][0] <= r) { const [r0, y0] = prof[k - 1], [r1, y1] = prof[k]; return y1 + (y0 - y1) * (r - r1) / (r0 - r1); } return prof[RIM][1]; };
  const wood = (x, y, z, nx, ny, nz, t, out) => grad('#a87545', '#d9a66a', 0.4 + ny * 0.4 + shash(t, 3) * 0.2, out);
  const legs = [[1.95, 0.95], [1.45, 1.25], [1.12, 0.98], [0.93, 1.2]];   // (반지름, 방위) 꺾이는 점
  for (let L = 0; L < legs.length - 1; L++) {
    const [r0, a0] = legs[L], [r1, a1] = legs[L + 1], n = Math.round(Math.hypot(r1 - r0, (a1 - a0) * (r0 + r1) / 2) / 0.075);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, r = r0 + (r1 - r0) * u, a = a0 + (a1 - a0) * u, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const dx = Math.cos(a1) * r1 - Math.cos(a0) * r0, dz = Math.sin(a1) * r1 - Math.sin(a0) * r0;
      lowPolyGeo(K, new THREE.BoxGeometry(0.15, 0.035, 0.06).rotateY(-Math.atan2(dz, dx) + Math.PI / 2).translate(x, hOut(r) + 0.035, z), wood);
    }
  }
  [[1.95, 0.95], [0.93, 1.2]].forEach(([r, a]) => lowPolyGeo(K, new THREE.CylinderGeometry(0.018, 0.022, 0.16, 5).translate(Math.cos(a) * r + 0.08, hOut(r) + 0.1, Math.sin(a) * r), wood));   // 계단 끝 말뚝
  // 기슭의 분홍 꽃 덤불과 풀잎
  const leaf = (x, y, z, nx, ny, nz, t, out) => grad('#3f8a3e', '#7cc15a', 0.3 + ny * 0.5 + shash(t, 5) * 0.2, out);
  [[0.55, 2.08, 0.17], [0.85, 2.02, 0.15], [2.4, 2.05, 0.13]].forEach(([a, r, s], k) => {
    const x = Math.cos(a) * r, z = Math.sin(a) * r, y = hOut(r);
    lowPolyGeo(K, new THREE.IcosahedronGeometry(s, 1).scale(1, 0.85, 1).translate(x, y + s * 0.75, z), leaf);
    for (let f = 0; f < 6; f++) { const fa = f * 2.4 + k, fy = 0.15 + 0.6 * shash(k, f); lowPolyGeo(K, new THREE.OctahedronGeometry(0.035, 0).translate(x + Math.cos(fa) * s * 0.95 * Math.sqrt(1 - fy * fy), y + s * 0.75 + fy * s * 0.85, z + Math.sin(fa) * s * 0.95 * Math.sqrt(1 - fy * fy)), (px, py, pz, nx, ny, nz, t, out) => out.copy(scol(t % 2 ? '#ff8fb8' : '#f56d9c'))); }
  });
  [[0.2, 2.2], [1.2, 2.18], [2.6, 2.15], [-1.0, 2.2], [3.6, 2.12]].forEach(([a, r], k) => { const x = Math.cos(a) * r, z = Math.sin(a) * r, y = hOut(r);
    for (let q = 0; q < 3; q++) lowPolyGeo(K, new THREE.ConeGeometry(0.016, 0.12 + 0.04 * q, 3).rotateZ((q - 1) * 0.35).translate(x + (q - 1) * 0.03, y + 0.06, z), leaf); });
  // 각진 구름 두 덩이
  const cloud = (x, y, z, nx, ny, nz, t, out) => grad('#dfe6ee', '#ffffff', 0.5 + ny * 0.5, out);
  [[1.35, 1.78, -0.2, 0.16], [1.55, 1.74, -0.47, 0.12], [1.2, 1.72, 0.0, 0.1], [1.75, 1.2, 0.35, 0.18], [1.97, 1.17, 0.13, 0.13], [1.55, 1.15, 0.55, 0.12]].forEach(([x, y, z, r]) => lowPolyGeo(K, new THREE.IcosahedronGeometry(r * 1.3, 0).scale(1.2, 0.85, 1).translate(x, y, z), cloud));
  g.add(K.done());
  // 분화구 안을 가득 채운 백록담
  const lake = new THREE.CircleGeometry(1, 12); lake.rotateX(-Math.PI / 2); lake.scale(0.66, 1, 0.66); const LP = lake.attributes.position; for (let i = 1; i < LP.count; i++) { const k = 1 + (shash(i, 9) - 0.5) * 0.1; LP.setXYZ(i, LP.getX(i) * k, 0, LP.getZ(i) * k); }
  const lm = new THREE.Mesh(lake, new THREE.MeshStandardMaterial({ color: '#5fd0e0', roughness: 0.2, emissive: '#2aa6c4', emissiveIntensity: 0.18, flatShading: true }));
  lm.position.y = 1.3; g.add(lm);
  return g;
});
/* 제주 돌담: 크기가 제각각인 둥근 현무암을 엉성하게 쌓고, 윗면 군데군데 이끼 (한 칸 = 가로 2, 이어 놓으면 길게) */
const buildSoftWall = softP('wall', p => {
  const K = kit(), g = new THREE.Group(), base = new THREE.Color(p.color || '#4a4a52'), lo = base.clone().multiplyScalar(0.8).getStyle(), hi = base.clone().lerp(scol('#b9bec6'), 0.45).getStyle();
  const rows = [{ y: 0.11, n: 7, r: 0.17 }, { y: 0.3, n: 6, r: 0.15 }, { y: 0.47, n: 5, r: 0.13 }];
  rows.forEach((row, ri) => { const step = 2 / row.n;
    for (let k = 0; k < row.n; k++) {
      const r = row.r * (0.85 + shash(ri, k, 1) * 0.35), x = Math.max(-1 + r * 0.8, Math.min(1 - r * 0.8, -1 + step * (k + 0.5) + (shash(ri, k, 2) - 0.5) * step * 0.35));
      const geo = lumpy(new THREE.IcosahedronGeometry(r, 3), 0.1, ri * 7 + k).scale(1.15 + shash(ri, k, 6) * 0.3, 0.74 + shash(ri, k, 7) * 0.16, 0.78).rotateY((shash(ri, k, 3) - 0.5) * 0.6).translate(x, row.y + (shash(ri, k, 8) - 0.5) * 0.04, (shash(ri, k, 9) - 0.5) * 0.05);
      ['normal', 'uv'].forEach(a => geo.deleteAttribute(a));
      const tone = 0.92 + shash(ri, k, 10) * 0.16;
      K.add(mergeVertices(geo), (px, py, pz, nx, ny, nz, out) => {
        grad(lo, hi, 0.35 + ny * 0.45 + (py - row.y) * 1.5, out).multiplyScalar(tone * (0.92 + 0.1 * snoise(px * 9, py * 9, pz * 9)));
        const moss = ri === 2 ? sease((ny - 0.55 + 0.25 * snoise(px * 5, py * 5, pz * 5)) / 0.2) : 0; if (moss > 0) out.lerp(scol('#7fb552'), moss * 0.85);
        return groundAO(out, py);
      });
    } });
  g.add(K.done()); return g;
});
/* 텐트: 모서리가 둥근 세모 천막 + 어두운 입구 + 꼭대기 장대 */
function softTentGeo(col) {
  const K = kit(), sh = new THREE.Shape(); sh.moveTo(-0.42, 0); sh.lineTo(0.42, 0); sh.lineTo(0, 0.56); sh.closePath();
  const dark = new THREE.Color(col).multiplyScalar(0.62).getStyle(), light = new THREE.Color(col).lerp(scol('#fff3e6'), 0.3).getStyle();
  K.add(new THREE.ExtrudeGeometry(sh, { depth: 0.7, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 4, curveSegments: 4 }).translate(0, 0.035, -0.35), (x, y, z, nx, ny, nz, out) => groundAO(grad(dark, light, y / 0.6 + ny * 0.2, out), y));
  const door = new THREE.Shape(); door.moveTo(-0.17, 0); door.lineTo(0.17, 0); door.lineTo(0, 0.34); door.closePath();
  K.add(new THREE.ExtrudeGeometry(door, { depth: 0.02, bevelEnabled: false }).translate(0, 0.04, 0.39), (x, y, z, nx, ny, nz, out) => out.copy(scol('#3b2a24')));
  [-0.4, 0.4].forEach(z => K.add(new THREE.CylinderGeometry(0.012, 0.014, 0.16, 8).translate(0, 0.66, z), (x, y, z2, nx, ny, nz, out) => out.copy(scol('#7a5236'))));
  tuft(K, 0.42, 0.25, 5, 0.08, 2); tuft(K, -0.44, -0.2, 5, 0.07, 4);
  return K.done();
}
SOFT_NAT.n_tentRed = softVar('n_tentRed', 1, () => softTentGeo('#e2574c'));
SOFT_NAT.n_tentBlue = softVar('n_tentBlue', 1, () => softTentGeo('#4f8fd6'));
/* 나무 울타리 한 칸: 둥근 기둥 둘 + 가로대 둘 */
SOFT_NAT.n_fence = softVar('n_fence', 1, () => { const K = kit(), wood = (x, y, z, nx, ny, nz, out) => groundAO(grad('#7a4e2e', '#d9a56c', 0.35 + y * 1.2 + ny * 0.25, out), y);
  [-0.45, 0.45].forEach(x => K.add(new RoundedBoxGeometry(0.085, 0.44, 0.085, 2, 0.03).translate(x, 0.22, 0), wood));
  [0.15, 0.31].forEach(y => K.add(new RoundedBoxGeometry(1.0, 0.065, 0.045, 2, 0.02).translate(0, y, 0.035), wood));
  tuft(K, -0.45, 0.08, 5, 0.08, 3); return K.done(); });
/* 작은 언덕: 크고 작은 둥근 풀 둔덕 셋 + 풀 */
SOFT_NAT.n_hills = softVar('n_hills', 1, () => { const K = kit();
  [[0, 0, 0.5, 0.55], [0.55, 0.15, 0.32, 0.6], [-0.5, 0.2, 0.28, 0.65]].forEach(([x, z, r, sy], k) => K.add(lumpy(new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), 0.04, k + 2).scale(1.2, sy, 1).translate(x, 0, z), (px, py, pz, nx, ny, nz, out) => groundAO(grad('#3f8a45', '#c3e57e', py / (r * sy) + ny * 0.2, out).multiplyScalar(0.94 + 0.1 * snoise(px * 3, py * 3, pz * 3)), py)));
  tuft(K, 0.3, 0.45, 6, 0.1, 1); tuft(K, -0.2, -0.4, 6, 0.09, 5); return K.done(); });

/* ---------- 제주 명소 지형 (그곳을 기록하면 받아요) ----------
   성산일출봉 · 산방산 · 주상절리 · 폭포. 모두 몽글 붓칠 그림체로, 물은 따로 반짝이는 재질 */
const waterMat = () => new THREE.MeshStandardMaterial({ color: '#63c4dc', roughness: 0.22, metalness: 0, emissive: '#2a8fb0', emissiveIntensity: 0.12 });
const waterAt = (g, geo, y) => { const m = new THREE.Mesh(geo.rotateX(-Math.PI / 2).translate(0, y, 0), waterMat()); m.receiveShadow = true; g.add(m); return m; };
let foamMat = null;
const foam = (g, list, seed) => {                                       // 하얀 물보라: 햇빛에 누렇게 보이지 않게 살짝 스스로 밝은 흰색
  foamMat = foamMat || new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, emissive: '#e8f6ff', emissiveIntensity: 0.35 });
  const m = new THREE.Mesh(mergeGeometries(list.map(([r, x, y, z], i) => { const s = lumpy(new THREE.SphereGeometry(r, 14, 10), 0.08, seed + i).scale(1.15, 0.7, 1).translate(x, y, z); s.deleteAttribute('uv'); return s; })), foamMat);
  g.add(m); return m;
};
let flowTex = null;
function flowTexture() {                                              // 폭포 물줄기 결: 세로로 흐르는 흰 줄무늬 (tickFlow 가 아래로 흘려요)
  if (flowTex) return flowTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#dbeef6'; x.fillRect(0, 0, 64, 256); x.filter = 'blur(3px)';
  for (let i = 0; i < 46; i++) { const px = shash(i, 1) * 64, w = 2 + shash(i, 2) * 6, y0 = shash(i, 3) * 256, L = 50 + shash(i, 4) * 140; x.fillStyle = `rgba(255,255,255,${0.25 + shash(i, 5) * 0.35})`;
    [-64, 0, 64].forEach(dx => [-256, 0, 256].forEach(dy => x.fillRect(px + dx, y0 + dy, w, L))); }
  flowTex = new THREE.CanvasTexture(c); flowTex.wrapS = flowTex.wrapT = THREE.RepeatWrapping; flowTex.colorSpace = THREE.SRGBColorSpace; return flowTex;
}
const tickFlow = dt => { if (flowTex) flowTex.offset.y = (flowTex.offset.y + dt * 0.9) % 1; };
const baseTrees = (K, n, R, seed, sc = 1) => { for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + shash(k, seed) * 0.5, r = R * (0.96 + shash(k, seed + 1) * 0.1), x = Math.cos(a) * r, z = Math.sin(a) * r, s = sc * (0.8 + shash(k, seed + 2) * 0.5);
  if (k % 2) { taperTube(K, [[x, 0, z], [x, 0.22 * s, z]], 0.04 * s, 0.025 * s, bark, 3, 8); puffs(K, [[0.17 * s, x, 0.34 * s, z], [0.12 * s, x + 0.1 * s, 0.28 * s, z + 0.05], [0.11 * s, x - 0.09 * s, 0.3 * s, z - 0.05]], '#25663a', '#c3e874', 0.15 * s, 0.5 * s, k + seed, 12); }
  else puffs(K, [[0.13 * s, x, 0.06, z], [0.1 * s, x + 0.1 * s, 0.05, z + 0.05]], '#2a6b3c', '#b4e06a', 0, 0.22 * s, k + seed + 9, 12); } };

/* 성산일출봉: 바다에서 솟은 왕관 모양 분화구 — 깎아지른 갈색 절벽에 세로 주름, 위는 넓은 초록 분화구, 한쪽엔 오르는 풀밭 언덕과 지그재그 계단길 */
const buildSeongsan = softP('seongsan', p => {
  const K = kit(), g = new THREE.Group();
  const prof = [[2.1, 0], [2.0, 0.12], [1.8, 0.3], [1.6, 0.7], [1.45, 1.1], [1.32, 1.42], [1.22, 1.56], [1.08, 1.46], [0.9, 1.3], [0.5, 1.24], [0, 1.23]];
  const rib = (a, y) => Math.pow(Math.abs(Math.sin(a * 11 + y * 0.9)), 0.55);                              // 세로 바위 주름
  const crown = (a, r) => 0.16 * Math.pow(Math.abs(Math.sin(a * 6.5 + 0.4)), 3) * sease((r - 1.0) / 0.2);     // 왕관처럼 들쭉날쭉한 분화구 테두리
  softMount(K, prof, 130, (x, y, z, nx, ny, nz, out) => {
    const r = Math.hypot(x, z), a = Math.atan2(z, x);
    if (r < 1.12 && y > 1.15) grad('#5c9a46', '#b9df74', (y - 1.2) / 0.35 + ny * 0.2, out);                // 분화구 안 풀밭
    else {
      grad('#6c5a49', '#bda688', y / 1.6 + 0.18 * snoise(x * 4, y * 7, z * 4), out);
      const gully = (1 - rib(a, y)) * sease((y - 0.1) / 0.3) * 0.75, flat = sease((ny - 0.35) / 0.3);       // 주름 사이 골짜기는 초록 풀
      out.lerp(scol(y > 1.3 ? '#7fbf58' : '#5e9c48'), Math.max(gully, flat * 0.9));
    }
    out.multiplyScalar(0.93 + 0.1 * snoise(x * 2, y * 2, z * 2)); return groundAO(out, y);
  }, 0.012, 7, (a, y) => 1 + (y > 0.1 && y < 1.6 ? 0.075 * rib(a, y) * sease((y - 0.1) / 0.3) : 0), (a, r, y) => y > 1.2 ? crown(a, r) : 0);
  const apron = lumpy(new THREE.SphereGeometry(1.05, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2), 0.03, 4).scale(1.25, 0.62, 1.05).translate(-1.75, 0, 0.35);
  K.add(apron, (x, y, z, nx, ny, nz, out) => {
    grad('#4b8c40', '#bfe27a', y / 0.65 + ny * 0.2, out);
    const zz = Math.abs(((z - 0.35 + (x + 1.75) * 0.9) * 3.2 % 1 + 1) % 1 - 0.5);                         // 지그재그 계단길
    if (Math.abs(x + 1.4 - 0.25 * Math.sin(z * 6)) < 0.07 || (zz < 0.04 && x > -2.1 && x < -1.2)) out.lerp(scol('#e4d2a6'), 0.75);
    return groundAO(out, y);
  });
  baseTrees(K, 10, 2.05, 21, 0.9);
  g.add(K.done()); return g;
});
/* 산방산: 종처럼 둥글고 가파른 바위산 — 회색 바위 절벽에 세로 결, 꼭대기와 기슭은 짙은 숲 */
const buildSanbang = softP('sanbang', p => {
  const K = kit(), g = new THREE.Group();
  const prof = [[1.75, 0], [1.7, 0.2], [1.56, 0.5], [1.48, 1.0], [1.38, 1.5], [1.18, 1.95], [0.86, 2.25], [0.45, 2.4], [0, 2.44]];
  softMount(K, prof, 96, (x, y, z, nx, ny, nz, out) => {
    if (y < 0.42) grad('#2f6d3c', '#5c9a4a', y / 0.42, out);
    else { grad('#7a7266', '#c2b8a6', (y - 0.42) / 1.7 + 0.22 * snoise(x * 3, y * 6, z * 3), out); const top = Math.max(sease((ny - 0.5) / 0.22), sease((y - 1.95) / 0.25)); if (top > 0) out.lerp(scol(y > 2 ? '#5fa24c' : '#3f7f44'), top * 0.92); }
    out.multiplyScalar(0.93 + 0.1 * snoise(x * 2, y * 2, z * 2)); return groundAO(out, y);
  }, 0.018, 4, (a, y) => 1 + (y > 0.4 && y < 2.1 ? 0.045 * Math.pow(Math.abs(Math.sin(a * 9 + y * 0.7)), 0.7) : 0));
  baseTrees(K, 14, 1.72, 31, 1);
  [[0.3, 2.42, 0.1], [-0.25, 2.38, -0.2], [0.05, 2.43, 0.3]].forEach(([x, y, z], k) => puffs(K, [[0.16, x, y, z], [0.12, x + 0.1, y - 0.02, z + 0.06]], '#2c6e3c', '#a8d866', y - 0.1, y + 0.18, k + 40, 12));
  g.add(K.done()); return g;
});
/* 용머리해안 (지금은 받을 수 없어요 — 예전에 섬에 놓아둔 것이 그대로 보이도록 모양만 남겨 둬요): 얇은 지층이 수십 겹 켜켜이 쌓인 황토·갈색 응회암 절벽이 용처럼 길게 바다로 뻗어요.
   뒤(몸통)는 높고 앞(머리)으로 갈수록 계단처럼 낮아지며, 겹마다 조금씩 튀어나오고 들어가 줄무늬 절벽과 파도에 파인 움푹한 굴이 생겨요.
   위는 풀, 발밑은 파도가 깎은 넓고 평평한 바위 마당(산책길), 그 앞은 바닷물과 하얀 물거품 */
const buildYongmeori = softP('yongmeori', p => {
  const K = kit(), g = new THREE.Group(), X0 = -1.75, X1 = 2.05, T = 0.068, N = 19;
  const prof = [[-1.75, 0.5], [-1.3, 0.78], [-0.6, 0.8], [0.1, 0.64], [0.7, 0.44], [1.1, 0.36], [1.5, 0.44], [1.85, 0.38], [2.05, 0.18]];   // 몸통 → 가는 목 → 머리
  const halfW = x => { if (x <= prof[0][0] || x >= prof[prof.length - 1][0]) return 0; let k = 1; while (prof[k][0] < x) k++; const [xa, wa] = prof[k - 1], [xb, wb] = prof[k], t = sease((x - xa) / (xb - xa)); return wa + (wb - wa) * t; };
  const H = x => 0.34 + 0.98 * sease((1.6 - x) / 2.6);                    // 뒤는 높고 머리 쪽은 낮게
  const BAND = ['#e2c48e', '#c99a62', '#d8b27a', '#a98462', '#e8d2a2', '#bb8b58', '#cfa772', '#9e8572'];
  const rock = (x, y, z, nx, ny, nz, out) => {
    const k = Math.floor(y / T), f = y / T - k, w = 0.5 + 0.5 * Math.sin(x * 7 + z * 3 + y * 46 + 2 * snoise(x, y * 3, z));   // 겹 안의 비스듬한 가는 결 (사층리)
    out.copy(scol(BAND[(k * 3 + 1) % BAND.length])).lerp(scol(BAND[(k * 5 + 2) % BAND.length]), 0.35 * w);
    if (f < 0.16 || f > 0.9) out.multiplyScalar(0.8);                       // 겹 사이 그늘진 틈
    out.multiplyScalar(0.92 + 0.12 * snoise(x * 3, y * 5, z * 3));
    if (ny > 0.7) out.lerp(scol('#efdcb0'), 0.25);                         // 겹 윗면은 햇빛 받은 밝은 바위
    if (ny > 0.7 && y > 0.95 && y > H(x) - T * 1.6) out.lerp(grad('#6aa64a', '#b6dc74', 0.5 + 0.4 * snoise(x * 3, 0, z * 3), new THREE.Color()), 0.9);   // 꼭대기는 풀
    return groundAO(out, y - 0.05);
  };
  for (let k = 0; k < N; k++) {
    const y0 = 0.05 + k * T; let xe = X1; while (xe > X0 && H(xe) < y0 + T) xe -= 0.02; xe = Math.min(X1, xe + (shash(k, 7) - 0.45) * 0.34); if (xe - X0 < 0.3) break;   // 겹 끝이 고르지 않게
    const sc = 1.02 - 0.16 * k / N + 0.05 * Math.sin(k * 1.9) + (k % 4 === 2 ? -0.04 : 0);   // 겹마다 들쭉날쭉 (튀어나온 겹 · 들어간 겹)
    const pts = [], M = 44;
    for (const side of [1, -1]) for (let i = 0; i <= M; i++) {
      const u = side > 0 ? i / M : 1 - i / M, x = X0 + (xe - X0) * u;
      const end = Math.sqrt(sclamp((xe - x) / 0.32)) * Math.sqrt(sclamp((x - X0) / 0.2));
      const cave = k < 9 ? 1 - 0.26 * sease(1 - Math.abs(Math.sin(x * 2.2 + side * 1.3)) * 2.6) * Math.sin(Math.PI * (k + 1) / 10) : 1;   // 파도에 파인 움푹한 굴 (가운데 겹이 가장 깊게)   // 파도에 파인 움푹한 굴
      const w = halfW(Math.min(x, X1 - 0.01)) * sc * end * cave * (1 + 0.07 * snoise(x * 1.7, k * 0.37, side));
      pts.push(new THREE.Vector2(x, side * Math.max(0.02, w)));
    }
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: T - 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.012, bevelSegments: 1, curveSegments: 2 });
    geo.rotateX(Math.PI / 2); geo.translate(0, y0 + T - 0.006, 0);
    K.add(geo, rock);
  }
  [[-1.35, -0.2], [-0.9, 0.35], [-0.5, -0.3], [-1.1, -0.5]].forEach(([x, z], k) => { const y = H(x) + 0.04; puffs(K, [[0.11, x, y, z], [0.08, x + 0.09, y - 0.01, z + 0.06]], '#3f7a3a', '#a6d46a', y - 0.08, y + 0.12, k + 70, 10); });   // 꼭대기 풀숲
  // 파도가 깎은 넓고 평평한 바위 마당 (산책길)
  const pl = []; for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2, x = 0.12 + Math.cos(a) * 2.0, z = Math.sin(a) * (1.0 + 0.1 * Math.sin(a * 5)); pl.push(new THREE.Vector2(x, z * (1 + 0.06 * snoise(x, 0, z)))); }
  const plat = new THREE.ExtrudeGeometry(new THREE.Shape(pl), { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.04, bevelSegments: 2, curveSegments: 2 });
  plat.rotateX(Math.PI / 2); plat.translate(0, 0.06, 0);
  K.add(plat, (x, y, z, nx, ny, nz, out) => { grad('#6f6a66', '#9c948a', 0.5 + 0.5 * snoise(x * 2.5, 0, z * 2.5), out); if (Math.abs(Math.sin(x * 9 + z * 4)) < 0.12) out.multiplyScalar(0.85); return out; });
  [[1.85, 0.75, 0.11], [2.15, 0.25, 0.09], [-1.2, 0.98, 0.1], [0.4, 1.02, 0.08], [2.05, -0.45, 0.08], [-0.4, -1.02, 0.09]].forEach(([x, z, r], k) => softStone(K, r, 1.3, 0.6, 1, x, z, k + 60, 0.1));   // 현무암 몽돌
  g.add(K.done());
  [[-1.3, 1.1], [-0.3, 1.14], [0.8, 1.08], [1.7, 0.85], [2.15, 0.4], [2.2, -0.3]].forEach(([x, z], k) => foam(g, [[0.09, x, 0.06, z], [0.07, x + 0.12, 0.05, z - 0.04], [0.06, x - 0.1, 0.05, z + 0.03]], k + 50));
  waterAt(g, new THREE.CircleGeometry(1, 48).scale(2.35, 1.2, 1).translate(0.12, 0, 0), 0.035);      // 둘레 바다
  return g;
});
/* 주상절리: 육각 돌기둥이 계단처럼 바다로 내려가요 — 뒤는 높고 앞은 낮게, 앞에는 바닷물과 부서지는 물거품, 뒤는 풀 언덕 */
const buildJusang = softP('jusang', p => {
  const K = kit(), g = new THREE.Group(), rc = 0.17;
  for (let q = -9; q <= 9; q++) for (let r = -9; r <= 9; r++) {
    const x = rc * 1.5 * q, z = rc * Math.sqrt(3) * (r + q / 2);
    if ((x / 1.3) ** 2 + ((z + 0.05) / 0.85) ** 2 > 1) continue;
    const back = sease((0.6 - z) / 1.3), h = 0.1 + 0.95 * back * (0.75 + 0.45 * shash(q, r, 3)) + 0.04 * shash(q, r, 4);
    const tone = 0.9 + shash(q, r, 5) * 0.2, moss = back > 0.75 && shash(q, r, 6) > 0.55;
    K.add(new THREE.CylinderGeometry(rc * 0.96, rc * 0.98, h, 6).rotateY(Math.PI / 6).translate(x, h / 2, z), (px, py, pz, nx, ny, nz, out) => {
      if (ny > 0.9) grad('#6c6872', '#8d8893', shash(q, r, 7), out); else grad('#2f2d33', '#5b5761', py / 1.1 + nx * 0.05, out);
      if (ny > 0.9 && moss) out.lerp(scol('#6fa452'), 0.75);
      out.multiplyScalar(tone); return groundAO(out, py);
    });
  }
  K.add(lumpy(new THREE.SphereGeometry(1, 36, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0.04, 2).scale(1.6, 0.85, 0.5).translate(0, 0, -0.95), (x, y, z, nx, ny, nz, out) => groundAO(grad('#3f8040', '#b4dc72', y / 0.85 + ny * 0.2, out), y));
  [[-0.9, -1.1], [0.2, -1.25], [1.0, -1.05]].forEach(([x, z], k) => { taperTube(K, [[x, 0.55, z], [x, 0.78, z]], 0.035, 0.022, bark, 3, 8); puffs(K, [[0.16, x, 0.9, z], [0.12, x + 0.1, 0.85, z + 0.05]], '#25663a', '#c3e874', 0.75, 1.1, k + 70, 12); });
  for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI - Math.PI, x = Math.cos(a) * 1.15, z = 0.5 + Math.abs(Math.sin(a)) * 0.2; foam(g, [[0.08, x, 0.07, z], [0.06, x + 0.09, 0.06, z + 0.03]], k + 80); }
  g.add(K.done());
  waterAt(g, new THREE.CircleGeometry(1, 40).scale(1.6, 0.55, 1).translate(0, -0.65, 0), 0.06);
  return g;
});
/* 폭포: 풀 덮인 계단 절벽을 물길이 파고 내려가며, 단마다 매끈한 물줄기가 한 층씩 떨어져 아래 웅덩이로 모여요
   (따뜻한 흙빛 절벽 + 세로 결, 위는 둥글게 덮인 풀과 꽃. 물줄기는 위는 밝고 아래로 갈수록 깊은 물빛, 결은 아래로 흘러요 — tickFlow) */
const buildWaterfall = softP('waterfall', p => {
  const K = kit(), g = new THREE.Group(), W = 0.56, X0 = -1.6, X1 = 1.6, DROP = 0.07;
  const T = [{ H: 1.12, zb: -1.75, zf: -0.45 }, { H: 0.56, zb: -0.6, zf: 0.2 }, { H: 0.28, zb: 0.05, zf: 0.78 }];   // 단 높이 1 : 1/2 : 1/4 → 섬의 2단·1단 언덕 높이와 맞아요 (윗단은 뒤 언덕 속으로 길게)
  const cliffCol = (H) => (x, y, z, nx, ny, nz, out) => {
    const band = Math.floor((x + z) * 7), top = sease((y - (H - 0.09)) / 0.05);
    grad('#a86f4e', '#dba57a', y / 1.3 + 0.25 + 0.15 * snoise(x * 3, y * 6, z * 3), out).multiplyScalar(0.9 + 0.16 * shash(band, 3));
    if (y > H - 0.16 && y < H - 0.08) out.multiplyScalar(0.86);                                         // 풀 아래 그늘 띠
    const grass = Math.max(sease((ny - 0.55) / 0.2), top); if (grass > 0) out.lerp(grad('#78ad4e', '#c6e27e', 0.5 + ny * 0.4 + 0.2 * snoise(x * 4, 0, z * 4), new THREE.Color()), grass);
    return groundAO(out, y);
  };
  const slab = (x0, x1, z0, z1, H) => {                                  // 둥근 모서리 흙 절벽 한 덩이 (가장자리를 살짝 울퉁불퉁하게)
    const geo = new RoundedBoxGeometry(x1 - x0, H, z1 - z0, 3, Math.min(0.1, (x1 - x0) * 0.3)), P = geo.attributes.position;
    const hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
    for (let i = 0; i < P.count; i++) { const lx = P.getX(i), lz = P.getZ(i), x = lx + (x0 + x1) / 2, y = P.getY(i) + H / 2, z = lz + (z0 + z1) / 2;
      const w = 0.07 * Math.sin(x * 3.1 + z * 1.7 + H * 5) + 0.03 * Math.sin(x * 7.3 - z * 2.9), ex = Math.abs(lx) > hx - 0.12, ez = Math.abs(lz) > hz - 0.12;
      const round = ex && ez ? 0.035 : 0;                                 // 모서리는 살짝만 더 둥글게 (많이 깎으면 덩이 사이에 틈이 보여요)
      P.setXYZ(i, x + (ez ? 0 : 0) + (ex ? Math.sign(lx) * (w - round) : 0), y, z + (ez ? Math.sign(lz) * (w - round) : 0)); }
    return K.add(geo, cliffCol(H));
  };
  T.forEach((t, k) => {
    slab(X0 + k * 0.12 + 0.03, X1 - k * 0.1 - 0.03, t.zb + 0.03, t.zf - 0.05, t.H - 0.09);              // 속을 채우는 몸통: 덩이 사이 틈·물줄기 옆 구멍이 비어 보이지 않게
    if (k) slab(X0 + k * 0.12 + 0.03, X1 - k * 0.1 - 0.03, T[k - 1].zf - 0.3, t.zb + 0.2, Math.min(t.H, T[k - 1].H) - 0.09);   // 윗단과 아랫단 사이 이음새
    slab(X0 + k * 0.12, -W / 2, t.zb, t.zf, t.H); slab(W / 2, X1 - k * 0.1, t.zb, t.zf, t.H);           // 물길 양옆 절벽
    slab(-W / 2 - 0.06, W / 2 + 0.06, t.zb, t.zf - 0.02, t.H - DROP);                                     // 물길 바닥 (조금 낮게 파였어요)
  });
  /* 꽃·덤불: 단마다 풀 위에 */
  const deck = [[-1.05, -0.85, 0], [0.95, -0.95, 0], [-0.7, -0.15, 1], [1.05, -0.2, 1], [0.7, 0.05, 1], [-1.05, 0.45, 2], [0.9, 0.5, 2], [-0.55, 0.6, 2]];
  deck.forEach(([x, z, k], i) => { const y = T[k].H;
    if (i % 3 === 0) puffs(K, [[0.13, x, y + 0.08, z], [0.1, x + 0.1, y + 0.06, z + 0.05]], '#2a6b3c', '#b4e06a', y, y + 0.22, i + 130, 12);
    else for (let f = 0; f < 3; f++) softBloom(K, x + (shash(i, f) - 0.5) * 0.25, y + 0.07, z + (shash(i, f, 2) - 0.5) * 0.2, ['#ffffff', '#c9b6f0', '#fff6d6'][(i + f) % 3], 2.2, 0.07); });
  [[-1.3, -1.2], [1.25, -1.15]].forEach(([x, z], k) => { const y = T[0].H; taperTube(K, [[x, y - 0.02, z], [x, y + 0.24, z]], 0.045, 0.028, bark, 3, 8); puffs(K, [[0.21, x, y + 0.38, z], [0.15, x + 0.13, y + 0.31, z + 0.06], [0.15, x - 0.12, y + 0.33, z - 0.05]], '#25663a', '#c3e874', y + 0.2, y + 0.62, k + 140, 12); });
  /* 웅덩이 둘레 돌 + 떨어지는 자리마다 하얀 물보라 */
  for (let k = 0; k < 11; k++) { const t = 0.2 + k / 10 * (Math.PI - 0.4), x = Math.cos(t) * 0.95, z = 1.02 + Math.sin(t) * 0.36; softStone(K, 0.05 + shash(k, 3) * 0.035, 1.3, 0.7, 1, x, z, k + 150, 0.4); }
  T.forEach((t, k) => { const y = k < 2 ? T[k + 1].H - DROP : 0, z = t.zf + 0.14; foam(g, [[0.1, 0, y + 0.03, z], [0.08, 0.15, y + 0.03, z + 0.03], [0.08, -0.15, y + 0.03, z + 0.03]], 160 + k); });
  g.add(K.done());
  /* 물: 단마다 물길 바닥 위 얕은 물 + 앞 가장자리에서 떨어지는 물줄기 + 맨 아래 웅덩이 */
  const wm = new THREE.MeshStandardMaterial({ map: flowTexture(), vertexColors: true, roughness: 0.28, metalness: 0, emissive: '#2a7f9e', emissiveIntensity: 0.1, side: THREE.DoubleSide });
  const sheet = [], cols = [], idx = [], tmp = new THREE.Color();
  const strip = (rows, uv) => {                                          // rows: [[x0,x1,y,z,색], ...] 를 이어 붙인 띠
    const base = sheet.length / 3;
    rows.forEach(([x0, x1, y, z, col], i) => { sheet.push(x0, y, z, x1, y, z); tmp.set(col); cols.push(tmp.r, tmp.g, tmp.b, tmp.r, tmp.g, tmp.b); uv.push(0, i / (rows.length - 1) * 2, 1, i / (rows.length - 1) * 2);
      if (i) idx.push(base + i * 2 - 2, base + i * 2 - 1, base + i * 2, base + i * 2 - 1, base + i * 2 + 1, base + i * 2); });
  };
  const uvs = [], hw = W / 2 + 0.02;
  T.forEach((t, k) => {
    const yTop = t.H - DROP + 0.012, yBot = k < 2 ? T[k + 1].H - DROP + 0.012 : 0.035, rows = [];
    rows.push([-hw, hw, yTop, t.zb + 0.1, '#a9c9de'], [-hw, hw, yTop, t.zf - 0.08, '#cfe5f1']);           // 위 물길
    for (let i = 0; i <= 12; i++) { const s = i / 12, y = yTop - (yTop - yBot) * (s < 0.12 ? (s / 0.12) ** 2 * 0.06 : 0.06 + (s - 0.12) / 0.88 * 0.94), z = t.zf - 0.04 + 0.13 * Math.sqrt(s), w = hw * (1 + 0.12 * s);
      rows.push([-w, w, y, z, (s < 0.4 ? grad('#f2fafd', '#a9c3dc', s / 0.4, new THREE.Color()) : grad('#a9c3dc', '#7b93bd', (s - 0.4) / 0.6, new THREE.Color())).getStyle()]); }               // 둥글게 넘어가는 물마루 → 아래로 갈수록 깊은 물빛
    strip(rows, uvs);
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(sheet, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, wm));
  waterAt(g, new THREE.CircleGeometry(1, 40).scale(0.98, 0.42, 1).translate(0, -1.05, 0), 0.03);
  g.userData.tierTop = T[0].H;                                           // 섬에 놓을 때 뒤 언덕 높이에 윗단을 맞추는 기준
  return g;
});
/* ---------- 사진으로 만든 건물에 몽글몽글 그림체 입히기 ----------
   사진에서 만든 미니어처(모양·색·창·지붕은 그대로)를 받아서 몽글 나무와 같은 붓칠 결·가장자리 햇살 재질로 한 덩어리로 합치고,
   나무처럼 위는 밝게, 아래·처마 밑은 그늘지게 칠해요. 틈·뜬 조각을 다듬고, 집이면 벽 아래에 이끼 낀 둥근 돌 몇 개를 놓아요.
   유리창·조명처럼 빛나거나 움직이는 조각은 원래대로 둬요. 특징값이 같으면 한 번만 만들어요. */
const SOFT_B = new Map();
function softBuilding(p, make) {
  if (['oreum', 'hallasan', 'lighthouse', 'seongsan', 'sanbang', 'yongmeori', 'jusang', 'waterfall'].includes(p.type)) return make();   // 이미 몽글하게 만든 자연물·등대는 그대로
  const key = JSON.stringify(p);
  if (!SOFT_B.has(key)) { const g = make(); if (g.userData.needSandbox) return g; SOFT_B.set(key, softify(g, p)); }   // 모양 데이터를 기다리는 중이면 잠깐 비워 두고, 다 되면 다시 그려요
  return SOFT_B.get(key).clone();
}
/* 틈·뜬 조각 다듬기 (ms: 모형 크기 단위)
   ① 조각마다 둘레를 아주 조금(0.012ms) 부풀려서, 거의 맞닿은 조각 사이의 실금 같은 틈을 메워요.
   ② 땅이나 땅에 이어진 조각과 떨어져 있는 조각은, 바로 아래 받쳐 줄 조각 윗면(또는 땅)까지 내려 붙여요.
      (아래로 많이 떨어진 것, 예: 오름 위 구름은 일부러 띄운 것으로 보고 그대로 둬요.) */
function closeGaps(parts, ms, y0) {
  const e = 0.012 * ms, eps = 0.02 * ms, bx = [];
  parts.forEach(geo => {
    geo.computeBoundingBox(); const b = geo.boundingBox, cx = (b.min.x + b.max.x) / 2, cy = (b.min.y + b.max.y) / 2, cz = (b.min.z + b.max.z) / 2;
    const sx = b.max.x - b.min.x, sy = b.max.y - b.min.y, sz = b.max.z - b.min.z;
    const bottom = b.min.y <= y0 + 0.002 * ms;                                    // 땅에 닿은 조각은 바닥 아래로 내려가지 않게 위로만 부풀려요
    geo.translate(-cx, bottom ? -b.min.y : -cy, -cz).scale(sx > 1e-4 ? (sx + 2 * e) / sx : 1, sy > 1e-4 ? (sy + (bottom ? e : 2 * e)) / sy : 1, sz > 1e-4 ? (sz + 2 * e) / sz : 1).translate(cx, bottom ? b.min.y : cy, cz);
    geo.computeBoundingBox(); bx.push(geo.boundingBox.clone());
  });
  const on = bx.map(b => b.min.y <= y0 + eps), near = (a, b) => a.min.x <= b.max.x + eps && a.max.x >= b.min.x - eps && a.min.y <= b.max.y + eps && a.max.y >= b.min.y - eps && a.min.z <= b.max.z + eps && a.max.z >= b.min.z - eps;
  const spread = () => { let ch = true; while (ch) { ch = false; bx.forEach((b, i) => { if (!on[i] && bx.some((o, j) => on[j] && near(b, o))) { on[i] = true; ch = true; } }); } };
  spread();
  for (let pass = 0; pass < 6 && on.includes(false); pass++) {
    let moved = false;
    bx.map((b, i) => i).filter(i => !on[i]).sort((a, b) => bx[a].min.y - bx[b].min.y).forEach(i => {
      const b = bx[i]; let top = y0;
      bx.forEach((o, j) => { if (on[j] && o.max.y <= b.min.y + eps && o.min.x < b.max.x && o.max.x > b.min.x && o.min.z < b.max.z && o.max.z > b.min.z) top = Math.max(top, o.max.y); });
      const drop = b.min.y - top;
      if (drop > 0 && drop < 0.35 * ms) { parts[i].translate(0, -drop + e, 0); b.translate(new THREE.Vector3(0, -drop + e, 0)); on[i] = true; moved = true; }
    });
    if (!moved) break; spread();
  }
}
function softify(g, p) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), M = new THREE.Matrix4(), keep = [], parts = [], v = new THREE.Vector3();
  const bb = new THREE.Box3().setFromObject(g), y0 = Math.max(0, bb.min.y), y1 = bb.max.y;    // 땅은 y=0 (그 아래로 묻힌 부분은 땅속)
  const wallH = p.wallHeight || (p.floors ? p.floors * 1.15 : 0), ms = Math.max(bb.max.x - bb.min.x, y1 - y0, bb.max.z - bb.min.z) / 4;   // wallH 0: 벽 높이를 모르는 사진 코드 모형은 처마 그늘 생략
  let fx0 = Infinity, fx1 = -Infinity, fz0 = Infinity, fz1 = -Infinity;   // 땅에 닿는 둘레
  const special = o => { for (let q = o; q && q !== g; q = q.parent) if (Object.keys(q.userData || {}).length) return true; const m = Array.isArray(o.material) ? o.material[0] : o.material; return !m || m.map || m.transparent || (m.emissive && m.emissive.getHex() !== 0) || !m.color; };
  const tmp = new THREE.Color(); var CRM = new THREE.Color('#fff3df');
  /* 지붕 위 이끼 덩이는 빼요 (사용자 요청): 이끼색('#8cc95a' 근처) 구가 건물 높이의 40% 위에 있으면 지붕 이끼로 봐요 */
  const MOSS = new THREE.Color('#8cc95a'), cb = new THREE.Box3();
  const roofMoss = o => { const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m || !m.color || o.geometry.type !== 'SphereGeometry') return false;
    const dc = Math.abs(m.color.r - MOSS.r) + Math.abs(m.color.g - MOSS.g) + Math.abs(m.color.b - MOSS.b); if (dc > 0.12) return false;
    cb.setFromObject(o); return (cb.min.y + cb.max.y) / 2 > y0 + 0.4 * (y1 - y0); };
  g.traverse(o => {
    if (!o.isMesh) return;
    if (roofMoss(o)) return;
    if (special(o)) { keep.push(o); return; }
    let geo = o.geometry.clone().applyMatrix4(M.multiplyMatrices(inv, o.matrixWorld));
    if (!geo.hasAttribute('normal')) geo.computeVertexNormals();
    if (geo.index) geo = geo.toNonIndexed();
    Object.keys(geo.attributes).forEach(a => { if (a !== 'position' && a !== 'normal') geo.deleteAttribute(a); });
    const base = (Array.isArray(o.material) ? o.material[0] : o.material).color.clone().lerp(CRM, 0.06);
    const P = geo.attributes.position, N = geo.attributes.normal, col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i), ny = N.getY(i);
      if (y < y0 + 0.06) { fx0 = Math.min(fx0, P.getX(i)); fx1 = Math.max(fx1, P.getX(i)); fz0 = Math.min(fz0, P.getZ(i)); fz1 = Math.max(fz1, P.getZ(i)); }
      tmp.copy(base).multiplyScalar(0.84 + 0.2 * sease((y - y0) / Math.max(0.3, y1 - y0)) + ny * 0.04);   // 나무처럼 위는 밝게, 아래는 짙게
      if (wallH && Math.abs(ny) < 0.5 && y < wallH && y > wallH - 0.35) tmp.multiplyScalar(1 - sease((y - wallH + 0.35) / 0.35) * 0.18);   // 처마 밑 그늘
      tmp.multiplyScalar(0.78 + 0.22 * sease((y - y0) / (0.18 * ms)));                                                              // 땅에 닿는 곳
      col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(geo);
  });
  closeGaps(parts, ms, y0);
  const K = kit(); parts.forEach(x => K.raw(x));
  const isHouse = p.type === 'house' || (p.width && p.depth);
  if (isHouse && isFinite(fx0)) {
    /* 벽 아래 모서리와 문 옆에 이끼 낀 둥근 돌 몇 개, 모서리에 풀 한 줌 */
    const w = fx1 - fx0, d = fz1 - fz0, r0 = Math.min(0.22, Math.max(0.1, Math.min(w, d) * 0.06));
    [[fx0, fz1, 1.2], [fx0 + w * 0.28, fz1, 0.8], [fx1, fz1, 1.0], [fx1 - w * 0.12, fz1, 0.7], [fx1, fz0, 0.9], [fx0, fz0, 1.1]].forEach(([x, z, s], k) => {
      const r = r0 * s;
      K.add(lumpy(new THREE.SphereGeometry(r, 14, 10), 0.1, k).scale(1.3, 0.72, 1.1).translate(x, r * 0.3, z), (px, py, pz, nx, ny, nz, out) => {
        grad('#7c8085', '#c9cbc6', py / (r * 1.1) + shash(k, 3) * 0.3, out); const moss = sease((ny - 0.5 + 0.25 * snoise(px * 2, py * 2, pz * 2)) / 0.2);
        if (moss > 0) out.lerp(scol('#86c255'), moss * 0.85); return groundAO(out, py * 0.5);
      });
    });
    tuft(K, fx0 - r0 * 0.6, fz1 + r0 * 0.6, 7, r0 * 1.4, 91); tuft(K, fx1 + r0 * 0.6, fz0 - r0 * 0.6, 6, r0 * 1.2, 93);
  }
  const body = K.done();
  const out = new THREE.Group(); out.add(body); keep.forEach(o => { const c = o.clone(); o.updateMatrixWorld(true); c.matrix.copy(M.multiplyMatrices(inv, o.matrixWorld)); c.matrix.decompose(c.position, c.quaternion, c.scale); out.add(c); });
  return out;
}

const BUILDERS = { s_tree: buildSoftTree, s_bush: buildSoftBush, s_rock: buildSoftRock, p_picket: softP('p_picket', buildPicket), p_topiary: buildSoftTopiary, p_bed: softP('p_bed', buildBed), p_veggie: softP('p_veggie', buildVeggie), p_pond: softP('p_pond', buildPond), p_pots: softP('p_pots', buildPots), p_well: softP('p_well', buildWell), p_lamp: softP('p_lamp', buildLamp), p_jars: softP('p_jars', buildJars), p_sign: softP('p_sign', buildSign), p_mail: softP('p_mail', buildMailbox), p_laundry: softP('p_laundry', buildLaundry), p_bench: softP('p_bench', buildBench), bigTree: buildSoftBigTree, treeBench: softP('treeBench', buildTreeBench), hedge: buildSoftHedge, flower: buildSoftFlower, camellia: buildSoftCamellia, canola: buildSoftCanola, cherry: buildSoftCherry, hydrangea: buildSoftHydrangea, buckwheat: buildSoftBuckwheat, pinkMuhly: buildSoftPinkMuhly, silverGrass: buildSoftSilverGrass, azalea: buildSoftAzalea, wall: buildSoftWall, cat: softLive(buildCat), dog: softLive(buildDog), chicken: softLive(buildChicken), pony: softLive(buildPony), nat: buildNat, code: buildCode, house: buildHouse, lighthouse: softP('lighthouse', buildLighthouse), oreum: buildSoftOreum, seongsan: buildSeongsan, sanbang: buildSanbang, yongmeori: buildYongmeori, jusang: buildJusang, waterfall: buildWaterfall, hallasan: buildSoftHallasan };

// 섬 위 크기 규칙: span = 차지하는 칸 수(한 변), fit = 목표 너비(칸 단위), cat = 분류
const META = {
  photoCafe: { cat: 'build', span: 1, fit: 0.84 }, kiosk: { cat: 'build', span: 1, fit: 0.84 }, stoneHouse: { cat: 'build', span: 1, fit: 0.84 },   // 집은 한 칸 안에 쏙 (마당과 함께 이웃집과 가까이)
  lighthouse: { cat: 'build', span: 1, fit: 0.74 },
  oreum: { cat: 'build', span: 2, fit: 1.9 }, hallasan: { cat: 'build', span: 2, fit: 2.0 },   // 오름·한라산은 일반 집의 2배 크기
  seongsan: { cat: 'build', span: 2, fit: 2.0 }, sanbang: { cat: 'build', span: 2, fit: 1.75 }, yongmeori: { cat: 'build', span: 2, fit: 2.0 }, jusang: { cat: 'build', span: 2, fit: 1.9 }, waterfall: { cat: 'build', span: 2, fit: 1.9 },   // 제주 명소 지형 (그곳을 기록하면 받아요)
  // 장식은 hmax(최대 높이)로 건물보다 작게 맞춘다. 건물 높이는 약 0.55,
  flower: { cat: 'decor', span: 1, fit: 0.5, hmax: 0.17 }, camellia: { cat: 'decor', span: 1, fit: 0.5, hmax: 0.22 }, canola: { cat: 'decor', span: 1, fit: 0.85, hmax: 0.2 },
  cherry: { cat: 'decor', span: 1, fit: 0.9, hmax: 1.05 }, hydrangea: { cat: 'decor', span: 1, fit: 0.48, hmax: 0.24 }, buckwheat: { cat: 'decor', span: 1, fit: 0.85, hmax: 0.18 },
  pinkMuhly: { cat: 'decor', span: 1, fit: 0.7, hmax: 0.26 }, silverGrass: { cat: 'decor', span: 1, fit: 0.5, hmax: 0.36 }, azalea: { cat: 'decor', span: 1, fit: 0.5, hmax: 0.24 }, wall: { cat: 'decor', span: 1, fit: 1.02, hmax: 0.3 },
  hedge: { cat: 'decor', span: 1, fit: 1.04, hmax: 0.34 },
  bigTree: { cat: 'decor', span: 1, fit: 2.6, hmax: 2.1 },        // 마을 가운데 거대한 나무 (보통 나무의 2배 넘게)
  treeBench: { cat: 'decor', span: 1, fit: 1.55, hmax: 0.3 },     // 큰 나무를 둘러싼 둥근 의자
  /* 생활 소품: 집(높이 약 0.55)보다 작게, 사람 키에 맞는 비율로 */
  p_well: { cat: 'decor', span: 1, fit: 0.5, hmax: 0.42 }, p_lamp: { cat: 'decor', span: 1, fit: 0.3, hmax: 0.58 }, p_jars: { cat: 'decor', span: 1, fit: 0.42, hmax: 0.16 },
  p_sign: { cat: 'decor', span: 1, fit: 0.3, hmax: 0.36 }, p_mail: { cat: 'decor', span: 1, fit: 0.13, hmax: 0.24 }, p_laundry: { cat: 'decor', span: 1, fit: 0.6, hmax: 0.3 },
  p_bench: { cat: 'decor', span: 1, fit: 0.42, hmax: 0.15 },
  p_bed: { cat: 'decor', span: 1, fit: 0.55, hmax: 0.12 }, p_veggie: { cat: 'decor', span: 1, fit: 0.6, hmax: 0.1 }, p_pond: { cat: 'decor', span: 1, fit: 0.62, hmax: 0.1 }, p_pots: { cat: 'decor', span: 1, fit: 0.3, hmax: 0.16 },
  p_picket: { cat: 'decor', span: 1, fit: 0.5, hmax: 0.14 },
  s_tree: { cat: 'decor', span: 1, fit: 0.85, hmax: 1.0 }, s_bush: { cat: 'decor', span: 1, fit: 0.42, hmax: 0.3 }, s_rock: { cat: 'decor', span: 1, fit: 0.45, hmax: 0.17 }, p_topiary: { cat: 'decor', span: 1, fit: 0.2, hmax: 0.3 },
  pony: { cat: 'decor', span: 1, fit: 0.6, hmax: 0.45 },
  cat: { cat: 'decor', span: 1, fit: 0.3, hmax: 0.2 }, dog: { cat: 'decor', span: 1, fit: 0.4, hmax: 0.27 }, chicken: { cat: 'decor', span: 1, fit: 0.22, hmax: 0.2 }
};
for (const [k, v] of Object.entries(NATURE)) META[k] = { cat: 'decor', span: 1, fit: v[3], hmax: v[4] };
const ANIMALS = new Set(['pony', 'cat', 'dog', 'chicken']);          // 섬 위를 돌아다니는 동물들

export { PRESETS, sanitize, BUILDERS, META, mat, box, ANIMALS, NATURE, loadNature, softBuilding, softenProps, tickFlow };
