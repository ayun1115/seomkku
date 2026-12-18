/* 섬꾸 폰 화면 조작 (지도 앱과 같은 손동작)
   - 한 손가락 끌기: 섬 옮기기 (손가락 아래 땅이 손가락을 따라와요)
   - 두 손가락 벌리기·오므리기: 손가락 사이를 향해 확대·축소
   - 두 손가락 비틀기: 섬 돌리기 (10° 넘게 비틀어야 시작 → 확대하다 실수로 돌아가지 않아요)
   - 두 손가락 같이 끌기: 옮기기 (손가락 아래 땅이 손가락을 따라와요)
   - 기울기는 손으로 바꾸지 않아요. 멀리 보면 위에서, 가까이 보면 옆에서 보도록 자동으로 맞춰져요
   - resetView(): 처음 시점으로 부드럽게 돌아가요 ("전체 보기" 버튼용)
   - active(): false 를 돌려주면(예: 1인칭) 두 손가락 조작을 하지 않아요
   - 마우스로 만지면 기울기 고정을 풀어서 PC 조작은 예전 그대로예요 */
import * as THREE from 'three';

export function setupTouchCamera({ camera, controls, dom, home, active = () => true, heightAt = null, tilt = { far: 38, near: 66 }, twistStart = 10 }) {
  const D = Math.PI / 180, up = new THREE.Vector3(0, 1, 0);
  controls.touches = { ONE: -1, TWO: -1 };                         // 손가락 조작은 OrbitControls가 아니라 아래 코드가 맡아요 (마우스는 그대로)

  /* 거리에 따라 기울기를 정해요 (멀리 = 위에서 내려다보기, 가까이 = 옆에서 보기) */
  const tiltFor = d => {
    const lo = Math.max(controls.minDistance, 0.5), hi = Number.isFinite(controls.maxDistance) ? controls.maxDistance : 40;   // 섬을 만들기 전(거리 한계가 아직 없을 때)도 안전하게
    const k = THREE.MathUtils.clamp(Math.log(Math.max(d, lo) / lo) / Math.log(hi / lo), 0, 1);
    return THREE.MathUtils.lerp(tilt.near, tilt.far, k) * D;
  };
  const free = { min: controls.minPolarAngle, max: controls.maxPolarAngle };   // 마우스용 원래 범위
  let touchMode = matchMedia('(pointer: coarse)').matches;
  const applyTilt = () => {
    if (!touchMode) { controls.minPolarAngle = free.min; controls.maxPolarAngle = free.max; return; }
    const p = tiltFor(controls.getDistance()); controls.minPolarAngle = controls.maxPolarAngle = p;
  };
  controls.addEventListener('change', applyTilt); applyTilt();
  dom.addEventListener('pointerdown', e => { const t = e.pointerType === 'touch'; if (t !== touchMode) { touchMode = t; applyTilt(); } }, true);

  const pts = new Map(); let g = null, busy = false;
  /* 화면의 한 점 아래 땅 위치 (카메라를 옮긴 직후에도 맞도록 카메라 행렬을 먼저 새로 고쳐요).
     만지는 동안에는 손가락 아래 실제 땅 높이(언덕·오름 위)의 평면을 써서, 높은 곳도 손가락을 정확히 따라와요 */
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(), ndc = new THREE.Vector2();
  const ground = (x, y) => {
    camera.updateMatrixWorld();
    const r = dom.getBoundingClientRect(); ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    plane.set(up, -(g && g.y != null ? g.y : controls.target.y)); ray.setFromCamera(ndc, camera);
    const p = ray.ray.intersectPlane(plane, new THREE.Vector3());
    return p && p.distanceTo(controls.target) < controls.getDistance() * 6 ? p : null;   // 지평선 가까이(너무 먼 곳)는 쓰지 않아요
  };
  const shift = v => { controls.target.add(v); camera.position.add(v); };
  const follow = (x0, y0, x1, y1) => { const a = ground(x0, y0), b = ground(x1, y1); if (a && b) shift(a.sub(b)); };   // (x0,y0) 아래 땅이 (x1,y1)로 오게

  /* 손가락 관리: 한 손가락 = 옮기기, 두 손가락 = 확대·돌리기·옮기기, 세 손가락 이상 = 멈춤.
     손가락 수가 바뀔 때마다 기준을 새로 잡아서 화면이 튀지 않아요 (두 손가락 → 한 손가락이 되면 남은 손가락으로 계속 옮겨요) */
  const two = () => { const [a, b] = [...pts.values()]; return { d: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), a: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
  const regrip = () => {
    if (pts.size === 1) { const [p] = pts.values(); g = { one: true, x: p.x, y0: p.y }; }
    else if (pts.size === 2) g = { ...two(), twist: 0, rotating: false };
    else { g = null; return; }
    g.y = null; if (!heightAt) return;
    const sx = g.one ? g.x : g.mx, sy = g.one ? g.y0 : g.my;      // 손가락 아래 땅 높이를 두 번 고쳐 찾아요
    for (let k = 0; k < 3; k++) { const p = ground(sx, sy); if (!p) { g.y = null; break; } const h = heightAt(p.x, p.z); if (!Number.isFinite(h)) break; g.y = h; }
  };
  const stop = () => { pts.clear(); g = null; if (busy) { busy = false; controls.dispatchEvent({ type: 'end' }); } };
  dom.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || !active() || !controls.enabled) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { dom.setPointerCapture(e.pointerId); } catch (_) {}
    if (!busy) { busy = true; controls.dispatchEvent({ type: 'start' }); }
    regrip();
  });
  dom.addEventListener('pointermove', e => {
    const q = pts.get(e.pointerId); if (!q) return;
    if (!controls.enabled || !active()) { stop(); return; }          // 건물 끌기·길 그리기·1인칭이 시작되면 화면 조작을 멈춰요
    q.x = e.clientX; q.y = e.clientY; if (!g) return;
    if (g.one) { follow(g.x, g.y0, q.x, q.y); g.x = q.x; g.y0 = q.y; controls.update(); return; }
    const n = two(), before = ground(g.mx, g.my);
    // 확대·축소
    const off = camera.position.clone().sub(controls.target);
    const len = THREE.MathUtils.clamp(off.length() * (g.d / n.d), controls.minDistance, controls.maxDistance);
    off.setLength(len);
    // 비틀기 → 돌리기 (문턱을 넘은 뒤부터)
    let da = n.a - g.a; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
    g.twist += da; if (!g.rotating && Math.abs(g.twist) > twistStart * D) g.rotating = true;
    if (g.rotating) off.applyAxisAngle(up, da);
    // 기울기는 거리로 정해요
    const sph = new THREE.Spherical().setFromVector3(off); sph.phi = tiltFor(len); off.setFromSpherical(sph);
    camera.position.copy(controls.target).add(off); camera.lookAt(controls.target);
    // 손가락 사이 땅이 손가락을 따라오게 옮기기
    const after = ground(n.mx, n.my);
    if (before && after) shift(before.sub(after));
    g = { ...n, twist: g.twist, rotating: g.rotating, y: g.y };
    applyTilt(); controls.update();                                 // 기울기 한계를 새 거리에 먼저 맞춰야 controls.update()가 기울기를 되돌리지 않아요
  });
  const lift = e => {
    if (!pts.delete(e.pointerId)) return;
    if (!pts.size) { stop(); return; }
    regrip(); queueMicrotask(() => { if (busy) controls.dispatchEvent({ type: 'start' }); });   // OrbitControls가 손가락 하나 뗄 때마다 'end'를 보내서, 아직 만지는 중이라고 다시 알려요
  };
  dom.addEventListener('pointerup', lift); dom.addEventListener('pointercancel', lift);

  /* 처음 시점으로 (0.5초 동안 부드럽게) */
  function resetView() {
    const t0 = controls.target.clone(), p0 = camera.position.clone(), [t1, p1] = home(), s = performance.now();
    const step = now => {
      const k = Math.min(1, (now - s) / 500), e = 1 - Math.pow(1 - k, 3);
      controls.target.lerpVectors(t0, t1, e); camera.position.lerpVectors(p0, p1, e); controls.update();
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  return { resetView };
}
