/* 섬꾸 폰 화면 조작 (지도 앱과 같은 손동작)
   - 한 손가락 끌기: 섬 옮기기 (OrbitControls 그대로)
   - 두 손가락 벌리기·오므리기: 손가락 사이를 향해 확대·축소
   - 두 손가락 비틀기: 섬 돌리기 (10° 넘게 비틀어야 시작 → 확대하다 실수로 돌아가지 않아요)
   - 두 손가락 같이 끌기: 옮기기 (손가락 아래 땅이 손가락을 따라와요)
   - 기울기는 손으로 바꾸지 않아요. 멀리 보면 위에서, 가까이 보면 옆에서 보도록 자동으로 맞춰져요
   - resetView(): 처음 시점으로 부드럽게 돌아가요 ("전체 보기" 버튼용)
   - active(): false 를 돌려주면(예: 1인칭) 두 손가락 조작을 하지 않아요
   - 마우스로 만지면 기울기 고정을 풀어서 PC 조작은 예전 그대로예요 */
import * as THREE from 'three';

export function setupTouchCamera({ camera, controls, dom, home, active = () => true, tilt = { far: 38, near: 66 }, twistStart = 10 }) {
  const D = Math.PI / 180, up = new THREE.Vector3(0, 1, 0);
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: -1 };              // 두 손가락은 OrbitControls가 아니라 아래 코드가 맡아요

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

  /* 화면의 한 점 아래 땅 위치 */
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(), ndc = new THREE.Vector2();
  const ground = (x, y) => {
    const r = dom.getBoundingClientRect(); ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    plane.set(up, -controls.target.y); ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(plane, new THREE.Vector3());
  };
  const shift = v => { controls.target.add(v); camera.position.add(v); };

  const pts = new Map(); let g = null;
  const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
  dom.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || !active()) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { g = { ...two(), twist: 0, rotating: false }; controls.dispatchEvent({ type: 'start' }); }
  });
  dom.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; pts.get(e.pointerId).x = e.clientX; pts.get(e.pointerId).y = e.clientY;
    if (pts.size !== 2 || !g) return;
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
    g = { ...n, twist: g.twist, rotating: g.rotating };
    controls.update();
  });
  const lift = e => { if (!pts.delete(e.pointerId)) return; if (g && pts.size < 2) { g = null; controls.dispatchEvent({ type: 'end' }); } };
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
