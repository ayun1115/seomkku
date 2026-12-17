/* 섬꾸 캐릭터: 각진 로우폴리 돌하르방 · 사람 캐릭터와 꾸미기 장식
   - 디자인: 사용자가 그린 "Jeju Miniature Island - Character Customization" 두 장 (돌하르방 / 사람)
   - 모든 모양은 기본 도형을 살짝 비틀어 면마다 한 가지 색을 칠한 로우폴리예요 (외부 모델 파일 없음)
   - 캐릭터는 +x 쪽을 바라봐요. 키는 약 1.3 (섬에서는 0.25배로 줄여 문 높이쯤)
   - 팔·다리는 어깨·엉덩이에 붙은 묶음(Group)이라 섬 화면에서 걷기·인사 동작을 그대로 써요 */
import * as THREE from 'three';

/* ---------- 고를 수 있는 것들 ---------- */
export const CHAR = {
  base: [['dol', '🗿', '돌하르방'], ['human', '🧒', '사람']],
  tone: [['basalt', '#62676c', '현무암 회색'], ['mossy', '#5d6a5c', '이끼 낀 화산석'], ['sandy', '#b99a74', '모래빛 화산석']],
  skin: [['sun', '#dba07a', '햇볕에 그을린'], ['sand', '#efc29c', '모래빛'], ['fair', '#f8dccb', '밝은']],
  hair: [['short', '덥수룩 짧은 머리'], ['pony', '포니테일과 앞머리'], ['curly', '곱슬 단발']],
  face: {
    dol: [['cheerful', '😄', '방긋'], ['curious', '🤔', '궁금'], ['excited', '🤩', '신남'], ['proud', '😌', '뿌듯']],
    human: [['cheerful', '😄', '방긋'], ['curious', '🤔', '궁금'], ['excited', '🤩', '신남'], ['determined', '😉', '다짐']],
  },
  head: {
    dol: [['none', '·', '없음'], ['hallabong', '🍊', '한라봉 털모자'], ['goggles', '🥽', '해녀 물안경'], ['galmoja', '👒', '갈모자'], ['camellia', '🌺', '동백꽃'], ['safari', '🧢', '탐험가 모자'], ['sprout', '🌱', '새싹과 클로버']],
    human: [['none', '·', '없음'], ['hallabong', '🍊', '한라봉 털모자'], ['galmoja', '👒', '갈모자'], ['safari', '🧢', '탐험가 모자'], ['camellia', '🌺', '동백꽃'], ['goggles', '🥽', '해녀 물안경과 두건']],
  },
  body: {
    dol: [['none', '·', '없음'], ['scarf', '🧣', '귤빛 털목도리'], ['vest', '🦺', '탐험가 조끼'], ['bandana', '💠', '해녀 두건 스카프'], ['backpack', '🎒', '여행 배낭'], ['toolbelt', '🧰', '공구 벨트'], ['camstrap', '📷', '제주 카메라 끈']],
    human: [['tee', '👕', '귤 티셔츠'], ['vest', '🦺', '탐험가 조끼'], ['overalls', '👖', '멜빵 작업복'], ['galot', '🧥', '제주 갈옷'], ['windbreaker', '🧥', '청록 바람막이'], ['haenyeo', '🧥', '해녀 작업 재킷']],
  },
  hand: {
    dol: [['none', '·', '없음'], ['house', '🏠', '제주 초가'], ['basket', '🧺', '귤 바구니'], ['lighthouse', '🗼', '빨간 등대'], ['map', '🗺️', '설계도와 지도'], ['mallet', '🔨', '나무 망치'], ['flag', '🚩', '작은 깃발']],
    human: [['none', '·', '없음'], ['house', '🏠', '제주 초가'], ['dol', '🗿', '돌하르방 인형'], ['basket', '🧺', '귤 바구니'], ['map', '📜', '설계도 두루마리'], ['camera', '📷', '여행 카메라'], ['lighthouse', '🗼', '빨간 등대']],
  },
};
export const CHAR_DEFAULT = { base: 'dol', tone: 'basalt', skin: 'sand', hair: 'short', face: 'cheerful', head: 'none', body: 'none', hand: 'none' };
/* 고르기를 열지: 지금은 사용자가 고른 한 모습(현무암 돌하르방 + 새싹 + 귤빛 목도리)만 쓰고 표정만 바꿔요.
   true로 바꾸면 사람·돌 색·장식을 다시 고를 수 있어요 (만드는 코드는 그대로 남겨 뒀어요) */
export const DECOR = false;
const has = (list, id) => list.some(o => o[0] === id);
/* 저장된 값(예전 모자 설정 포함)을 지금 고를 수 있는 값으로 맞춰요 */
export function charOf(pd = {}) {
  const c = { ...CHAR_DEFAULT };
  if (pd.base === 'dol' || pd.base === 'human') c.base = pd.base;
  if (has(CHAR.tone, pd.tone)) c.tone = pd.tone;
  if (has(CHAR.skin, pd.skin)) c.skin = pd.skin;
  if (has(CHAR.hair, pd.hair)) c.hair = pd.hair;
  const b = c.base, oldHat = { straw: 'galmoja', tangerine: 'hallabong', none: 'none' }[pd.hat];
  c.face = has(CHAR.face[b], pd.face) ? pd.face : 'cheerful';
  c.head = has(CHAR.head[b], pd.head) ? pd.head : (pd.head === undefined && oldHat) ? oldHat : (pd.head === undefined && has(CHAR.head[b], CHAR_DEFAULT.head)) ? CHAR_DEFAULT.head : 'none';
  c.body = has(CHAR.body[b], pd.body) ? pd.body : b === 'human' ? 'tee' : pd.body === undefined ? CHAR_DEFAULT.body : 'none';
  c.hand = has(CHAR.hand[b], pd.hand) ? pd.hand : 'none';
  if (!DECOR) { c.base = 'dol'; c.tone = 'basalt'; c.head = 'sprout'; c.body = 'scarf'; c.hand = 'none'; if (!has(CHAR.face.dol, c.face)) c.face = 'cheerful'; }
  return c;
}

/* ---------- 로우폴리 도구 ---------- */
const hash = (x, y, z, s = 0) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 19.31) * 43758.5453; return v - Math.floor(v); };
const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 });
const MAT2 = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
const tmp = new THREE.Color();
/* 도형 하나를 로우폴리 덩어리로: 꼭짓점을 살짝 비틀고(같은 자리는 같이 움직여 틈이 안 생겨요), 면마다 한 색 */
function lp(geo, col, { amp = 0, seed = 0, var: vv = 0.05, dbl = false } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position;
  if (amp) for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), kx = Math.round(x * 500), ky = Math.round(y * 500), kz = Math.round(z * 500);
    P.setXYZ(i, x + (hash(kx, ky, kz, seed) - 0.5) * amp, y + (hash(ky, kz, kx, seed + 1) - 0.5) * amp, z + (hash(kz, kx, ky, seed + 2) - 0.5) * amp);
  }
  const C = new Float32Array(P.count * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < P.count; i += 3) {
    a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2);
    m.copy(a).add(b).add(c).multiplyScalar(1 / 3); n.copy(b).sub(a).cross(c.clone().sub(a)).normalize();
    tmp.set(typeof col === 'function' ? col(m, n, i / 3) : col); if (vv) tmp.offsetHSL(0, 0, (hash(i, seed, 7) - 0.5) * vv);
    for (let k = 0; k < 3; k++) { C[(i + k) * 3] = tmp.r; C[(i + k) * 3 + 1] = tmp.g; C[(i + k) * 3 + 2] = tmp.b; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, dbl ? MAT2 : MAT); mesh.castShadow = true; mesh.receiveShadow = true; return mesh;
}
const at = (o, x, y, z, rx = 0, ry = 0, rz = 0, s) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); if (s) Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); return o; };
const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
const cyl = (rt, rb, h, s = 8, open = false, t0 = 0, tl = Math.PI * 2) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open, t0, tl);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const tor = (r, t, rs = 6, ts = 12, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, rs, ts, arc);
const cone = (r, h, s = 6) => new THREE.ConeGeometry(r, h, s);
const hemi = (r, ws = 10, hs = 5) => new THREE.SphereGeometry(r, ws, hs, 0, Math.PI * 2, 0, Math.PI / 2);
/* 꽈배기 뜨개 고리: 고리를 따라 비스듬한 골이 번갈아 솟아 땋은 무늬처럼 보여요 */
function knitRing(R, t) {
  const geo = new THREE.TorusGeometry(R, t, 8, 72), P = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); const u = Math.atan2(v.y, v.x), cx = Math.cos(u) * R, cy = Math.sin(u) * R;
    const dx = v.x - cx, dy = v.y - cy, dz = v.z, rad = dx * Math.cos(u) + dy * Math.sin(u), w = Math.atan2(dz, rad);
    const k = 1 + 0.16 * Math.abs(Math.sin(u * 18 + (w > 0 ? w : -w) * 1.4));
    P.setXYZ(i, cx + dx * k, cy + dy * k, dz * k);
  }
  return geo;
}
/* 돌 색: 면마다 밝기가 조금씩 다르고, 이끼 낀 돌은 위를 향한 면에 초록 이끼가 앉아요 */
const STONE = { basalt: ['#6b6f74', '#63676c', '#72767b'], mossy: ['#64696a', '#5c6162', '#6c7172'], sandy: ['#b99a74', '#ae8f6b', '#c3a57f'] };
function stoneCol(tone, seed) {
  const pal = STONE[tone] || STONE.basalt, moss = tone === 'mossy' ? 0.36 : tone === 'basalt' ? 0.05 : 0;
  return (m, n, i) => {
    const h = hash(Math.round(m.x * 9), Math.round(m.y * 9), Math.round(m.z * 9), seed);
    if (moss && n.y > -0.1 && hash(Math.round(m.x * 6), Math.round(m.y * 6), Math.round(m.z * 6), seed + 5) < moss * (0.6 + n.y * 0.6)) return h < 0.5 ? '#6f8f4e' : '#7fa05a';
    return pal[Math.floor(h * 3) % 3];
  };
}

/* ---------- 얼굴: 표정마다 캔버스에 그려 머리 앞에 붙여요 ---------- */
const faceCache = new Map();
function faceTex(expr, kind) {
  const key = expr + '|' + kind; if (faceCache.has(key)) return faceCache.get(key);
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d');
  const D = kind === 'dol', ink = D ? '#1e1613' : '#2b1a12', iris = D ? '#4a3022' : '#5a3826', E = D ? [[56, 116], [200, 116]] : [[86, 118], [170, 118]], ER = D ? 1.55 : 1, MY = D ? 186 : 170;   // 돌하르방은 눈이 크고 넓게 (눈썹은 돌을 돋워 따로 만들어요)
  x.lineCap = 'round'; x.lineJoin = 'round';
  const blush = () => { x.fillStyle = D ? 'rgba(232,128,120,0.5)' : 'rgba(240,120,110,0.42)'; (D ? [[34, 172], [222, 172]] : [[58, 158], [198, 158]]).forEach(([cx, cy]) => { x.beginPath(); x.ellipse(cx, cy, 22, 12, 0, 0, 6.29); x.fill(); }); };
  const eye = (cx, cy, r = 25, star = false) => { r *= ER;
    x.fillStyle = ink; x.beginPath(); x.ellipse(cx, cy, r * 0.86, r, 0, 0, 6.29); x.fill();
    x.fillStyle = iris; x.beginPath(); x.ellipse(cx, cy + 5, r * 0.6, r * 0.66, 0, 0, 6.29); x.fill();
    x.fillStyle = '#fff';
    if (star) { const st = (sx, sy, R) => { x.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 - Math.PI / 2, rr = k % 2 ? R * 0.38 : R; x.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr); } x.closePath(); x.fill(); }; x.fillStyle = '#fff6c8'; st(cx, cy - 2, r * 0.62); x.fillStyle = '#fff'; x.beginPath(); x.arc(cx + 9, cy + 11, 4, 0, 6.29); x.fill(); }
    else { x.beginPath(); x.arc(cx - 7, cy - 9, r * 0.3, 0, 6.29); x.fill(); x.beginPath(); x.arc(cx + 8, cy + 8, r * 0.14, 0, 6.29); x.fill(); }
  };
  const happyEye = (cx, cy) => { x.strokeStyle = ink; x.lineWidth = 9 * ER; x.beginPath(); x.arc(cx, cy + 10, 18 * ER, Math.PI * 1.15, Math.PI * 1.85); x.stroke(); };
  const brow = (cx, cy, tilt = 0, lift = 0) => { if (D) return; cx = cx < 128 ? E[0][0] : E[1][0]; x.strokeStyle = ink; x.lineWidth = 7; x.beginPath(); x.moveTo(cx - 16, cy - lift + tilt); x.quadraticCurveTo(cx, cy - 6 - lift, cx + 16, cy - lift - tilt); x.stroke(); };
  const openMouth = (w = 30, h = 26) => { x.fillStyle = '#7a2626'; x.beginPath(); x.moveTo(128 - w, MY); x.quadraticCurveTo(128, MY + h * 2, 128 + w, MY); x.closePath(); x.fill(); x.fillStyle = '#e87a7a'; x.beginPath(); x.ellipse(128, MY + h * 0.75, w * 0.5, h * 0.35, 0, 0, 6.29); x.fill(); };
  if (expr === 'cheerful') { happyEye(...E[0]); happyEye(...E[1]); openMouth(28, 24); }
  else if (expr === 'curious') { eye(...E[0], 25); eye(...E[1], 25); brow(86, 82, 0, 8); brow(170, 86, 3, 0); x.fillStyle = '#7a2626'; x.beginPath(); x.ellipse(132, MY + 6, 10 * ER, 12 * ER, 0, 0, 6.29); x.fill(); }
  else if (expr === 'excited') { eye(...E[0], 27, true); eye(...E[1], 27, true); brow(86, 80, 0, 6); brow(170, 80, 0, 6); openMouth(34, 30); }
  else if (expr === 'proud') { eye(...E[0], 24); eye(...E[1], 24); x.fillStyle = kind === 'dol' ? 'rgba(98,103,108,0)' : 'transparent';
    x.strokeStyle = ink; x.lineWidth = 7; E.forEach(([cx, cy]) => { cy -= 12 * ER; x.beginPath(); x.moveTo(cx - 22 * ER, cy); x.lineTo(cx + 22 * ER, cy); x.stroke(); });   // 살짝 내리깐 눈꺼풀
    brow(86, 84, -4, 0); brow(170, 84, 4, 0); x.lineWidth = 8; x.beginPath(); x.moveTo(104, MY); x.quadraticCurveTo(132, MY + 20, 156, MY - 4); x.stroke(); }
  else { happyEye(E[0][0], E[0][1]); eye(...E[1], 25); brow(86, 84, 0, 0); brow(170, 80, 6, 4); x.fillStyle = '#fff'; x.strokeStyle = ink; x.lineWidth = 6;   // 다짐: 한쪽 눈 찡긋 + 이 보이게 씩
    x.beginPath(); x.moveTo(100, 168); x.quadraticCurveTo(128, 196, 158, 166); x.closePath(); x.fill(); x.stroke(); }
  blush();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; faceCache.set(key, t); return t;
}
/* 머리 앞쪽에 얼굴을 붙이는 곡면 (머리보다 조금 크게, +x 쪽) */
function faceDecal(r, expr, kind, yOff = 0) {
  const w = 1.7, g = new THREE.SphereGeometry(r, 18, 12, Math.PI - w / 2, w, kind === 'dol' ? 0.85 : Math.PI / 2 - 0.62, 1.32);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: faceTex(expr, kind), transparent: true, alphaTest: 0.35, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.y = yOff; m.renderOrder = 2; return m;
}

/* ---------- 머리 장식 (머리 가운데 기준. r = 장식이 앉는 둘레, y = 앉는 높이) ---------- */
function headwear(id, kind, r, y, hr) {
  const g = new THREE.Group();
  if (id === 'hallabong') {                                            // 한라봉 털모자: 귤색 니트 + 꼭지 + 잎
    const hy = kind === 'dol' ? 0.88 : 0.95;                           // 돌하르방은 돌 벙거지를 덮는 납작한 니트
    g.add(at(lp(hemi(r * 1.04, 12, 5), '#f08a2c', { amp: 0.02, seed: 3, var: 0.08 }), 0, y - r * 0.08, 0, 0, 0, 0, [1, hy, 1]));
    g.add(at(lp(tor(r * 1.0, 0.06, 5, 18), '#e27a1d', { var: 0.05 }), 0, y - r * 0.08, 0, Math.PI / 2));
    g.add(at(lp(cyl(0.03, 0.04, 0.08, 5), '#6b4a2a'), 0, y - r * 0.08 + r * 1.04 * hy, 0));
    g.add(at(lp(cone(0.07, 0.2, 4), '#4f9a3e'), 0.06, y - r * 0.05 + r * 1.04 * hy, 0.04, 0.3, 0, -1.1, [1, 1, 0.35]));
  } else if (id === 'goggles') {                                       // 해녀 물안경 (사람은 남색 두건도)
    const gy = kind === 'dol' ? y + 0.04 : y - hr * 0.42;
    if (kind === 'human') {
      g.add(at(lp(hemi(hr * 1.07, 10, 5), '#2e4a86', { amp: 0.02, seed: 8 }), 0, y - hr * 0.5, 0, 0, 0, 0, [1, 0.9, 1]));
      [[-0.06, 0.4], [0.06, -0.4]].forEach(([dz, rz]) => g.add(at(lp(cone(0.06, 0.18, 4), '#2e4a86'), -hr * 1.02, y - hr * 0.55, dz, 0, 0, Math.PI / 2 + rz, [1, 1, 0.5])));
    }
    g.add(at(lp(tor(kind === 'dol' ? r * 0.98 : hr * 1.06, 0.03, 4, 16), '#6b4a34'), 0, gy, 0, Math.PI / 2));
    [-1, 1].forEach(s => {
      const rr = kind === 'dol' ? r : hr * 1.04, ex = Math.sqrt(Math.max(0.01, rr * rr - 0.016)), lens = new THREE.Group();
      lens.add(lp(cyl(0.1, 0.1, 0.06, 10), '#8a6a4e')); const gl = new THREE.Mesh(cyl(0.078, 0.078, 0.07, 10), new THREE.MeshStandardMaterial({ color: '#bfe6f2', roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.85 })); lens.add(gl);
      g.add(at(lens, ex * 0.98, gy, s * 0.12, 0, 0, Math.PI / 2));
    });
  } else if (id === 'galmoja') {                                       // 갈모자(밀짚모자): 넓은 챙 + 둥근 꼭대기 + 갈색 띠
    const straw = (m, n, i) => (i % 3 === 0 ? '#e2c37e' : i % 3 === 1 ? '#d6b46c' : '#ecd08f');
    g.add(at(lp(cyl(r * 1.75, r * 1.8, 0.035, 18), straw, { amp: 0.012, seed: 4 }), 0, y, 0));
    g.add(at(lp(cyl(r * 0.78, r * 0.92, r * 0.5, 12), straw, { amp: 0.01, seed: 5 }), 0, y + r * 0.25, 0));
    g.add(at(lp(hemi(r * 0.78, 12, 4), straw), 0, y + r * 0.5, 0, 0, 0, 0, [1, 0.45, 1]));
    g.add(at(lp(cyl(r * 0.93, r * 0.93, 0.06, 12, true), '#8a5a36', { dbl: true }), 0, y + 0.05, 0));
  } else if (id === 'camellia') {                                      // 동백꽃 (오른쪽 머리 옆)
    const f = new THREE.Group();
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; f.add(at(lp(ball(0.07, 0), '#d8323c', { var: 0.08 }), Math.cos(a) * 0.065, 0, Math.sin(a) * 0.065, 0, 0, 0, [1, 0.45, 1])); }
    f.add(at(lp(ball(0.04, 0), '#f6d24a'), 0, 0.03, 0));
    [[-0.12, 0.6], [0.11, -0.4]].forEach(([dx, ry]) => f.add(at(lp(cone(0.05, 0.16, 4), '#3f8a3a'), dx, -0.01, 0.02, 0, ry, Math.PI / 2 * Math.sign(dx), [1, 1, 0.3])));
    const zz = kind === 'dol' ? r * 0.82 : hr * 0.86; g.add(at(f, 0.06, y - (kind === 'dol' ? -0.04 : hr * 0.35), zz, Math.PI / 2 - 0.5, 0, 0.2));
  } else if (id === 'safari') {                                        // 탐험가 모자(사파리 헬멧)
    g.add(at(lp(hemi(r * 1.08, 10, 5), '#d9c08a', { amp: 0.015, seed: 6 }), 0, y - 0.02, 0, 0, 0, 0, [1, 0.85, 1]));
    g.add(at(lp(cyl(r * 1.42, r * 1.5, 0.035, 16), '#cdb27a', { amp: 0.01, seed: 7 }), 0, y - 0.02, 0, 0, 0, 0.06));
    g.add(at(lp(cyl(r * 1.09, r * 1.09, 0.05, 12, true), '#8f7448', { dbl: true }), 0, y + 0.02, 0));
    g.add(at(lp(cyl(0.035, 0.035, 0.03, 6), '#5f8a9a'), r * 0.45, y + r * 0.72, -r * 0.3, 0, 0, -0.5));
  } else if (id === 'sprout') {                                        // 새싹: 살짝 휜 줄기 + 위로 벌어진 마름모 잎 두 장 (+ 옆에 주황 클로버 꽃)
    const top = kind === 'dol' ? y + 0.175 : y + 0.02, sp = new THREE.Group(); sp.position.y = top; g.add(sp);
    sp.add(at(lp(cyl(0.011, 0.015, 0.09, 5), '#5aa548'), 0, 0.04, 0, 0, 0, 0.12));
    [-1, 1].forEach(s => { const lf = new THREE.Group(); lf.position.set(-0.005, 0.085, 0); lf.rotation.x = -s * 0.75; sp.add(lf);
      lf.add(at(lp(new THREE.OctahedronGeometry(1, 0), (m, n) => (n.y > 0 ? '#73c457' : '#5aa548')), 0, 0.012, s * 0.055, 0, 0, 0, [0.04, 0.012, 0.058])); });
    const fl = new THREE.Group(); for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2; fl.add(at(lp(ball(0.028, 0), '#f39a3a'), Math.cos(a) * 0.026, 0, Math.sin(a) * 0.026, 0, 0, 0, [1, 0.5, 1])); }
    fl.add(at(lp(ball(0.015, 0), '#ffd25a'), 0, 0.01, 0)); g.add(at(fl, r * 0.3, kind === 'dol' ? y + 0.12 : y + 0.02, r * 0.5, 0.5, 0, -0.3));
  }
  return g;
}

/* ---------- 손 소품 (오른손 아래 기준) ---------- */
function prop(id) {
  const g = new THREE.Group();
  if (id === 'house') {                                                // 제주 초가 미니어처: 돌벽 + 둥근 초가지붕 + 새끼줄
    g.add(at(lp(box(0.22, 0.12, 0.16), (m, n, i) => (i % 4 ? '#6f7478' : '#5c6064'), { amp: 0.01, seed: 2 }), 0, 0.06, 0));
    g.add(at(lp(box(0.05, 0.07, 0.005), '#6b4a2e'), 0.111, 0.045, 0, 0, Math.PI / 2));
    g.add(at(lp(new THREE.SphereGeometry(0.15, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), '#d9b36a', { amp: 0.012, seed: 9 }), 0, 0.12, 0, 0, 0, 0, [1, 0.6, 0.8]));
    g.add(at(lp(tor(0.12, 0.006, 3, 10, Math.PI), '#8a6a3e'), 0, 0.12, 0, 0, Math.PI / 2, 0, [1, 0.7, 1]));
  } else if (id === 'basket') {                                        // 귤 바구니
    g.add(at(lp(cyl(0.13, 0.1, 0.1, 9, false), (m, n, i) => (i % 2 ? '#a8743f' : '#93622f')), 0, 0.05, 0));
    g.add(at(lp(tor(0.11, 0.012, 3, 10, Math.PI), '#8a5a2a'), 0, 0.1, 0));
    [[0.04, 0.02], [-0.04, 0.03], [0, -0.05], [0.01, 0.0]].forEach(([dx, dz], k) => g.add(at(lp(ball(0.045, 1), '#f58a1f', { var: 0.08, seed: k }), dx, 0.12 + (k === 3 ? 0.04 : 0), dz)));
  } else if (id === 'lighthouse') {                                    // 빨간 등대
    [['#d93a36', 0.0], ['#f3efe6', 0.08], ['#d93a36', 0.16]].forEach(([c, y], k) => g.add(at(lp(cyl(0.055 - k * 0.006, 0.062 - k * 0.006, 0.08, 8), c), 0, y + 0.04, 0)));
    g.add(at(lp(cyl(0.07, 0.07, 0.02, 8), '#3a3f46'), 0, 0.25, 0));
    g.add(at(new THREE.Mesh(cyl(0.04, 0.04, 0.05, 8), new THREE.MeshStandardMaterial({ color: '#fff4b8', emissive: '#ffd36a', emissiveIntensity: 0.6 })), 0, 0.285, 0));
    g.add(at(lp(cone(0.055, 0.06, 8), '#d93a36'), 0, 0.34, 0));
  } else if (id === 'map') {                                           // 설계도·지도 두루마리
    g.add(at(lp(cyl(0.035, 0.035, 0.3, 8), '#efe2c0'), 0, 0.12, 0, 0, 0, 0.25));
    [-0.1, 0.1].forEach(dy => g.add(at(lp(cyl(0.037, 0.037, 0.02, 8), '#4a7ab8'), -dy * 0.25, 0.12 + dy, 0, 0, 0, 0.25)));
  } else if (id === 'mallet') {                                        // 나무 망치
    g.add(at(lp(cyl(0.016, 0.018, 0.26, 6), '#b07a44'), 0, 0.1, 0));
    g.add(at(lp(box(0.16, 0.08, 0.08), (m, n, i) => (i % 3 ? '#8a5a30' : '#7a4c26'), { amp: 0.01 }), 0, 0.24, 0));
  } else if (id === 'flag') {                                          // 작은 깃발 (흰 바탕에 파란 산)
    g.add(at(lp(cyl(0.01, 0.012, 0.4, 5), '#8a6a4a'), 0, 0.15, 0));
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 96; const x = cv.getContext('2d');
    x.fillStyle = '#fbf8f0'; x.fillRect(0, 0, 128, 96); x.fillStyle = '#3f7cc0'; x.beginPath(); x.moveTo(14, 80); x.lineTo(56, 26); x.lineTo(80, 54); x.lineTo(94, 40); x.lineTo(120, 80); x.fill(); x.fillStyle = '#ff9a3c'; x.beginPath(); x.arc(98, 24, 10, 0, 6.29); x.fill();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const pg = new THREE.PlaneGeometry(0.2, 0.15, 4, 1), P = pg.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin((P.getX(i) + 0.1) * 18) * 0.012);
    g.add(at(new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.9 })), 0, 0.28, 0.1, 0, Math.PI / 2));
  } else if (id === 'dol') {                                           // 돌하르방 인형
    const sc = stoneCol('basalt', 3);
    g.add(at(lp(ball(0.06, 1), sc, { amp: 0.01, seed: 3 }), 0, 0.07, 0, 0, 0, 0, [1, 1.3, 1]));
    g.add(at(lp(ball(0.05, 1), sc, { amp: 0.008, seed: 4 }), 0, 0.17, 0));
    g.add(at(lp(cyl(0.06, 0.06, 0.02, 8), sc), 0, 0.205, 0)); g.add(at(lp(hemi(0.045, 8, 3), sc), 0, 0.21, 0));
    g.add(at(lp(ball(0.012, 0), '#4a4e52'), 0.05, 0.16, 0));
  } else if (id === 'camera') {                                        // 여행 카메라
    g.add(at(lp(box(0.12, 0.08, 0.16), '#3c3f45', { var: 0.03 }), 0, 0.06, 0));
    g.add(at(lp(box(0.122, 0.03, 0.162), '#b58a5a'), 0, 0.035, 0));
    g.add(at(lp(cyl(0.04, 0.045, 0.05, 10), '#2a2c30'), 0.08, 0.065, 0, 0, 0, Math.PI / 2));
    g.add(at(new THREE.Mesh(cyl(0.028, 0.028, 0.052, 10), new THREE.MeshStandardMaterial({ color: '#7fb6d8', roughness: 0.1, metalness: 0.3 })), 0.082, 0.065, 0, 0, 0, Math.PI / 2));
  }
  return g;
}

/* ---------- 목·몸 장식 (돌하르방) / 옷 (사람) ---------- */
function bodywear(id, kind, R, yMid, yNeck, yWaist) {
  const g = new THREE.Group();
  if (id === 'scarf') {                                                // 귤빛 털목도리: 꽈배기 무늬로 두 번 감고, 오른쪽 앞에 술 달린 끝자락
    const knit = (m, n, i) => (i % 4 < 2 ? '#f08a2c' : '#e2771c');
    g.add(at(lp(knitRing(R * 0.8, 0.042), knit), 0, yNeck + 0.03, 0, Math.PI / 2));
    g.add(at(lp(knitRing(R * 0.84, 0.042), knit), 0, yNeck - 0.035, 0, Math.PI / 2, 0, 0.3));
    const tail = new THREE.Group(); tail.position.set(R * 0.86, yNeck - 0.05, R * 0.4); tail.rotation.set(0.05, -0.3, -0.2); g.add(tail);
    tail.add(at(lp(new THREE.BoxGeometry(0.03, 0.22, 0.1, 1, 8, 6), (m, n, i) => (Math.floor((m.z + 0.05) * 60) % 2 ? '#f08a2c' : '#e2771c')), 0, -0.11, 0));
    for (let k = 0; k < 5; k++) tail.add(at(lp(cyl(0.007, 0.006, 0.05, 3), '#e2771c'), 0, -0.245, (k - 2) * 0.021));
  } else if (id === 'vest') {                                          // 탐험가 조끼: 앞이 트인 베이지 조끼 + 주머니
    g.add(at(lp(cyl(R * 1.04, R * 1.1, (yNeck - yWaist) * 0.9, 12, true, 0.75, Math.PI * 2 - 1.5), '#cdb489', { amp: 0.012, seed: 5, dbl: true }), 0, (yNeck + yWaist) / 2, 0, 0, -Math.PI / 2 + Math.PI / 2, 0));
    [-1, 1].forEach(s => { g.add(at(lp(box(0.02, 0.09, 0.1), '#b89c6e'), R * 0.97, yMid - 0.04, s * R * 0.48, 0, s * 0.45, 0)); g.add(at(lp(box(0.022, 0.025, 0.105), '#a88c5e'), R * 0.98, yMid + 0.01, s * R * 0.48, 0, s * 0.45, 0)); });
  } else if (id === 'bandana') {                                       // 해녀 두건 스카프: 남색 삼각 스카프 + 매듭
    g.add(at(lp(tor(R * 0.72, 0.04, 4, 14), '#2f4c8a'), 0, yNeck, 0, Math.PI / 2));
    g.add(at(lp(cone(0.15, 0.22, 3), (m, n, i) => (i % 2 ? '#2f4c8a' : '#3a5c9e')), R * 0.66, yNeck - 0.1, 0, 0, 0, Math.PI, [0.5, 1, 1.3]));
    [[-0.05, 0.5], [0.05, -0.5]].forEach(([dz, rx]) => g.add(at(lp(cone(0.04, 0.12, 4), '#2f4c8a'), -R * 0.72, yNeck - 0.04, dz, rx, 0, Math.PI / 2 + 0.6, [1, 1, 0.5])));
  } else if (id === 'backpack') {                                      // 여행 배낭 + 위에 둘둘 만 돗자리
    g.add(at(lp(box(0.16, 0.3, 0.32), (m, n, i) => (i % 5 ? '#cdb489' : '#bda278'), { amp: 0.015, seed: 6 }), -R * 1.02, yMid + 0.02, 0));
    g.add(at(lp(box(0.05, 0.12, 0.2), '#b89c6e'), -R * 1.12, yMid - 0.04, 0));
    g.add(at(lp(cyl(0.06, 0.06, 0.36, 8), '#e3d4b0'), -R * 0.98, yMid + 0.22, 0, Math.PI / 2));
    [-1, 1].forEach(s => g.add(at(lp(tor(R * 0.62, 0.02, 3, 10, Math.PI * 1.1), '#8a6a44'), -R * 0.05, yNeck - 0.12, s * R * 0.42, 0, 0, Math.PI * 0.95)));
  } else if (id === 'toolbelt') {                                      // 공구 벨트: 가죽 띠 + 주머니(연필) + 망치 자루
    g.add(at(lp(tor(R * 1.0, 0.035, 4, 16), '#8a5a30'), 0, yWaist + 0.06, 0, Math.PI / 2));
    g.add(at(lp(box(0.12, 0.13, 0.12), (m, n, i) => (i % 3 ? '#b07a44' : '#9a6838'), { amp: 0.01 }), R * 0.62, yWaist - 0.01, R * 0.72, 0, -0.8, 0));
    g.add(at(lp(cyl(0.01, 0.01, 0.12, 5), '#f2c04a'), R * 0.6, yWaist + 0.08, R * 0.72, 0.2));
    g.add(at(lp(box(0.03, 0.05, 0.03), '#c8c8c0'), R * 0.6, yWaist + 0.14, R * 0.72));
  } else if (id === 'camstrap') {                                      // 제주 카메라 끈 (어깨에서 대각선) + 가슴 앞 카메라
    g.add(at(lp(tor(R * 1.05, 0.02, 3, 16), '#7a5034'), 0, yMid + 0.02, 0, Math.PI / 2, 0.55, 0));
    const cam = prop('camera'); g.add(at(cam, R * 0.92, yMid - 0.12, -R * 0.2, 0, 0, 0, 0.9));
  }
  return g;
}
/* 사람 옷 색: [윗옷, 소매, 바지, 신발] */
const OUTFIT = {
  tee: ['#f4ecd8', '#f4ecd8', '#a8916a', '#f2efe8'], vest: ['#f4ecd8', '#f4ecd8', '#8a7a5a', '#a87a4a'], overalls: ['#f4ecd8', '#f4ecd8', '#4f78b0', '#f2efe8'],
  galot: ['#c8714e', '#c8714e', '#b5643f', '#7a5a3e'], windbreaker: ['#2b9d96', '#2b9d96', '#a8916a', '#f2efe8'], haenyeo: ['#2f4378', '#2f4378', '#2a3550', '#3a3f4a'],
};

/* ---------- 캐릭터 만들기 ---------- */
export function makeCharacter(opts = {}) {
  const c = charOf(opts), g = new THREE.Group(), legs = [], arms = [], dol = c.base === 'dol';
  const skin = (CHAR.skin.find(s => s[0] === c.skin) || CHAR.skin[1])[1];
  const sc = s => stoneCol(c.tone, s), main = dol ? sc(1) : skin;
  let headY, hr, hatR, hatY, R, yMid, yNeck, yWaist;
  if (dol) {
    /* 돌하르방 (사용자 조각 시안 1~5번): 콩 모양 몸통 + 큰 달걀 머리 + 말린 챙 돌 벙거지 + 납작한 귀 + 손가락 손 + 발가락 발 */
    R = 0.25; yMid = 0.45; yNeck = 0.66; yWaist = 0.28; headY = 0.9; hr = 0.26;
    const prof = [[0, 0.19], [0.12, 0.2], [0.21, 0.24], [0.258, 0.31], [0.272, 0.4], [0.262, 0.48], [0.235, 0.55], [0.2, 0.61], [0.15, 0.66], [0.06, 0.7], [0, 0.705]].map(([r, y]) => new THREE.Vector2(r, y));
    g.add(at(lp(new THREE.LatheGeometry(prof, 18), sc(2), { amp: 0.014, seed: 2 }), 0, 0, 0, 0, 0, 0, [0.94, 1, 1]));
    const head = new THREE.Group(); head.position.y = headY; g.add(head);
    const skull = new THREE.Group(); skull.scale.set(0.26, 0.3, 0.26); head.add(skull);   // 머리: 위아래로 긴 달걀 (얼굴도 같이 늘어나요)
    skull.add(lp(ball(1, 3), sc(3), { amp: 0.035, seed: 3 }));
    skull.add(faceDecal(1.03, c.face, 'dol', 0));
    const cap = new THREE.Group(); cap.position.y = 0.18; cap.rotation.z = 0.07; head.add(cap);   // 돌 벙거지: 둥근 꼭대기 + 도톰하게 말린 챙 (앞이 살짝 들려요)
    cap.add(at(lp(hemi(1, 14, 6), sc(4), { amp: 0.05, seed: 4 }), 0, 0, 0, 0, 0, 0, [0.245, 0.185, 0.245]));
    cap.add(at(lp(tor(0.236, 0.052, 6, 22), sc(5), { amp: 0.014, seed: 5 }), 0, 0.005, 0, Math.PI / 2, 0, 0, [1, 1, 0.95]));
    [-1, 1].forEach(s => {                                               // 귀: 옆으로 납작한 반달
      head.add(at(lp(ball(1, 1), sc(6 + s), { amp: 0.06, seed: 6 + s }), -0.015, -0.01, s * 0.252, 0, 0, 0, [0.055, 0.085, 0.03]));
      head.add(at(lp(ball(1, 1), sc(8), { amp: 0.05 }), -0.008, -0.012, s * 0.272, 0, 0, 0, [0.03, 0.055, 0.014]));
    });
    head.add(at(lp(ball(1, 1), sc(9), { amp: 0.08, seed: 9 }), 0.252, -0.012, 0, 0, 0, 0.25, [0.04, 0.042, 0.055]));   // 코: 넓적한 세모 코
    const BR = { cheerful: [[0.012, 0], [0.012, 0]], curious: [[0.0, 0], [0.028, 0.1]], excited: [[0.025, 0], [0.025, 0]], proud: [[0, -0.22], [0, -0.22]] }[c.face] || [[0, 0], [0, 0]];
    [-1, 1].forEach((s, k) => { const [lift, tilt] = BR[k];              // 눈썹: 돌을 도톰하게 돋운 결 (표정마다 높이·기울기가 달라요)
      head.add(at(lp(ball(1, 1), sc(10 + k), { amp: 0.05 }), 0.212, 0.1 + lift, s * 0.12, s * tilt, -s * 0.52, 0, [0.02, 0.016, 0.058])); });
    hatR = 0.285; hatY = 0.18;
    if (c.head !== 'none') head.add(headwear(c.head, 'dol', hatR, hatY, hr));
    g.userData.head = head;
    [[0.105, 0], [-0.105, 1]].forEach(([z, ph]) => { const p = new THREE.Group(); p.position.set(0, 0.25, z); p.userData.leg = ph;   // 다리 + 발가락 홈이 있는 발
      p.add(at(lp(cyl(0.08, 0.085, 0.2, 9), sc(12 + ph), { amp: 0.014, seed: 12 + ph }), 0, -0.1, 0));
      p.add(at(lp(ball(1, 1), sc(14 + ph), { amp: 0.06, seed: 14 + ph }), 0.03, -0.205, 0, 0, 0, 0, [0.12, 0.05, 0.088]));
      for (let t = 0; t < 4; t++) p.add(at(lp(ball(0.024, 0), sc(16 + t)), 0.13, -0.225, (t - 1.5) * 0.04, 0, 0, 0, [1.1, 0.8, 0.9]));   // 발가락
      g.add(p); legs.push(p); });
    [[0.24, 1, 1], [-0.24, 0, -1]].forEach(([z, ph, s]) => { const p = new THREE.Group(); p.position.set(0, 0.585, z); p.userData.leg = ph;
      const a = new THREE.Group(); a.rotation.x = -s * 0.3; p.add(a);   // 팔은 몸에서 살짝 벌어져 내려와요
      a.add(at(lp(ball(0.072, 1), sc(18 + ph), { amp: 0.012 }), 0, -0.01, 0));
      a.add(at(lp(cyl(0.066, 0.06, 0.22, 8), sc(20 + ph), { amp: 0.012, seed: 20 + ph }), 0, -0.12, 0));
      a.add(at(lp(ball(1, 1), sc(22 + ph), { amp: 0.05 }), 0, -0.255, -s * 0.004, 0, 0, 0, [0.062, 0.055, 0.036]));   // 손바닥 (몸 쪽을 봐요)
      [-0.03, -0.01, 0.01, 0.03].forEach((dx, f) => a.add(at(lp(cyl(0.013, 0.012, 0.05 - Math.abs(f - 1.5) * 0.006, 5), sc(24 + f)), dx - 0.003, -0.305, -s * 0.004, 0, 0, -dx * 1.2)));
      a.add(at(lp(cyl(0.014, 0.013, 0.045, 5), sc(28)), 0.052, -0.26, -s * 0.012, 0, 0, -0.7));   // 엄지 (앞쪽)
      g.add(p); arms.push(p); });
  } else {
    /* 사람: 큰 머리 + 반팔 티 + 반바지 + 운동화 (옷에 따라 색·모양이 바뀌어요) */
    const [top, sleeve, pants, shoe] = OUTFIT[c.body] || OUTFIT.tee;
    R = 0.24; yMid = 0.5; yNeck = 0.7; yWaist = 0.32; headY = 0.98; hr = 0.3;
    const long = c.body === 'galot' || c.body === 'windbreaker' || c.body === 'haenyeo';
    g.add(at(lp(cyl(R * 0.92, R * 1.05, 0.38 + (long ? 0.06 : 0), 8), top, { amp: 0.02, seed: 2 }), 0, 0.52 - (long ? 0.03 : 0), 0));
    g.add(at(lp(cyl(R * 1.02, R * 1.0, 0.14, 8), pants, { amp: 0.015, seed: 3 }), 0, 0.3, 0));
    if (c.body === 'tee') { g.add(at(lp(ball(0.05, 1), '#f58a1f'), R * 0.95, 0.56, 0.02, 0, 0, 0, [0.4, 1, 1])); g.add(at(lp(cone(0.025, 0.06, 4), '#4f9a3e'), R * 0.97, 0.62, 0.04, 0, 0, -0.6, [0.4, 1, 1])); }
    if (c.body === 'vest') g.add(bodywear('vest', 'human', R, 0.5, 0.7, 0.34));
    if (c.body === 'overalls') { g.add(at(lp(box(0.04, 0.2, 0.26), pants, { amp: 0.01 }), R * 0.93, 0.45, 0)); [-1, 1].forEach(s => g.add(at(lp(box(0.03, 0.34, 0.05), pants), 0, 0.56, s * R * 0.55, 0, 0, 0, [R * 70, 1, 1]))); g.add(at(lp(box(0.03, 0.06, 0.08), '#3f6496'), R * 0.97, 0.46, 0)); }
    if (c.body === 'galot') { g.add(at(lp(box(0.03, 0.04, 0.14), '#a85a3a'), R * 0.95, 0.6, 0.04, 0, 0.3, 0)); g.add(at(lp(cyl(0.012, 0.012, 0.12, 4), '#a85a3a'), R * 0.97, 0.54, 0.08, 0, 0, 0.3)); }
    if (c.body === 'windbreaker') { g.add(at(lp(box(0.04, 0.12, R * 2.06), '#f08a2c'), 0, 0.6, 0, 0, 0, 0, [R * 8.6, 1, 1])); g.add(at(lp(tor(0.15, 0.05, 4, 10), top), -0.1, 0.72, 0, Math.PI / 2 + 0.6, 0, 0)); g.add(at(lp(box(0.01, 0.3, 0.012), '#d8d8d0'), R * 0.99, 0.5, 0)); }
    if (c.body === 'haenyeo') { g.add(at(lp(box(0.03, 0.36, 0.03), '#f08a2c'), R * 0.97, 0.5, 0)); [-1, 1].forEach(s => g.add(at(lp(box(0.02, 0.025, 0.08), '#f08a2c'), R * 0.97, 0.42, s * 0.1))); }
    const head = new THREE.Group(); head.position.y = headY; g.add(head);
    head.add(at(lp(ball(hr, 2), skin, { amp: 0.025, seed: 3, var: 0.03 }), 0, 0, 0, 0, 0, 0, [0.95, 0.95, 1]));
    [-1, 1].forEach(s => head.add(at(lp(ball(0.06, 0), skin, { var: 0.03 }), -0.02, -0.03, s * hr * 0.95, 0, 0, 0, [0.6, 1, 0.5])));
    head.add(at(lp(ball(0.03, 0), skin), hr * 0.93, -0.05, 0));         // 코
    const hair = (m, n, i) => (i % 3 === 0 ? '#5d3923' : i % 3 === 1 ? '#6e4429' : '#7a4c2e');
    if (c.hair === 'short' || c.head === 'none' || c.head === 'camellia' || c.head === 'goggles') {
      if (c.hair === 'curly') { for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, yy = k % 2 ? 0.1 : 0.02; if (Math.cos(a) > 0.6 && yy < 0.06) continue; head.add(at(lp(ball(0.11, 0), hair, { amp: 0.02, seed: k }), Math.cos(a) * hr * 0.88, yy, Math.sin(a) * hr * 0.9)); } }
      head.add(at(lp(new THREE.SphereGeometry(hr * 1.08, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, { amp: 0.04, seed: 7 }), -0.02, 0.0, 0, 0, 0, -0.32));   // 머리 덮개 (앞은 이마가 보이게 뒤로 젖혀요)
      if (c.hair === 'short') for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; head.add(at(lp(cone(0.07, 0.16, 4), hair), Math.cos(a) * hr * 0.6, hr * 0.92, Math.sin(a) * hr * 0.6, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9)); }
      if (c.hair !== 'curly') head.add(at(lp(box(0.08, 0.1, 0.36), hair, { amp: 0.03, seed: 9 }), hr * 0.78, hr * 0.52, 0.02, 0, 0, -0.5));   // 앞머리
    }
    if (c.hair === 'pony') { head.add(at(lp(ball(0.13, 1), hair, { amp: 0.03, seed: 11 }), -hr * 1.0, hr * 0.45, 0, 0, 0, 0.5, [1.4, 0.8, 0.8])); head.add(at(lp(tor(0.05, 0.02, 4, 8), '#f08a2c'), -hr * 0.88, hr * 0.62, 0, 0, Math.PI / 2, 0)); }
    if (c.hair === 'curly' && !(c.head === 'none' || c.head === 'camellia' || c.head === 'goggles')) for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; if (Math.cos(a) > 0.6) continue; head.add(at(lp(ball(0.1, 0), hair, { amp: 0.02, seed: k }), Math.cos(a) * hr * 0.9, -0.02, Math.sin(a) * hr * 0.92)); }
    head.add(faceDecal(hr * 1.035, c.face, 'human', -0.03));
    hatR = hr * 0.98; hatY = hr * 0.42;
    if (c.head !== 'none') head.add(headwear(c.head, 'human', hatR, hatY, hr));
    g.userData.head = head;
    [[0.09, 0], [-0.09, 1]].forEach(([z, ph]) => { const p = new THREE.Group(); p.position.set(0, 0.26, z); p.userData.leg = ph;
      p.add(at(lp(cyl(0.055, 0.05, 0.16, 6), skin, { var: 0.03 }), 0, -0.08, 0));
      p.add(at(lp(box(0.17, 0.08, 0.1), (m, n, i) => (n.y < -0.5 ? '#c9c2b4' : shoe), { amp: 0.01 }), 0.03, -0.2, 0)); g.add(p); legs.push(p); });
    [[R * 1.12, 1], [-R * 1.12, 0]].forEach(([z, ph]) => { const p = new THREE.Group(); p.position.set(0, 0.66, z); p.userData.leg = ph;
      p.add(at(lp(cyl(0.065, 0.06, 0.1 + (long ? 0.08 : 0), 6), sleeve, { amp: 0.01 }), 0, -0.05 - (long ? 0.04 : 0), 0));
      p.add(at(lp(cyl(0.045, 0.042, 0.16 - (long ? 0.06 : 0), 6), skin, { var: 0.03 }), 0, -0.17, 0));
      p.add(at(lp(ball(0.055, 0), skin, { var: 0.03 }), 0, -0.26, 0)); g.add(p); arms.push(p); });
  }
  if (dol && c.body !== 'none') g.add(bodywear(c.body, 'dol', R, yMid, yNeck, yWaist));
  if (c.hand !== 'none') { const pr = prop(c.hand); at(pr, 0.06, dol ? -0.32 : -0.3, dol ? 0.09 : 0.02, 0, 0, 0); arms[0].add(pr); g.userData.waveArm = 1; } else g.userData.waveArm = 0;   // 오른손에 들어요 (인사는 왼손으로)
  g.userData.legs = legs; g.userData.arms = arms; g.userData.char = c;
  return g;
}
