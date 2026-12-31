import { confine as confineUnder } from './underground.js';
import * as THREE from 'three';
// Ways of seeing the world.
//  drone  (the default): free flight with momentum and gentle banking, from street level up to a soft
//          ceiling a little above the highest mountain. W A S D or arrows move, Q E turn, Space up,
//          Ctrl down, Shift faster, + and - change the speed, the wheel pushes forward or back, and
//          dragging looks around. On phones the left stick moves, dragging looks, buttons go up and down.
//  follow: the camera circles a creature or a vehicle from outside (drag to circle, wheel to zoom).
//  eyes:   see through a creature's eyes, or from the driver's seat, while it carries on with its day.
//          Drag to look around. Its own head is hidden, and the motion is smoothed so that head bob,
//          hops and wing beats don't shake the view.

// eye height and how far forward of the body the eyes are, per kind (metres, times the creature's size)
export const EYE = {
  human: [1.6, 0.14], cattle: [1.35, 1.05], water_buffalo: [1.3, 1.15], sheep: [0.75, 0.55], goat: [0.8, 0.5], markhor: [0.95, 0.55],
  chital: [1.05, 0.65], starling: [0.04, 0.12], gull: [0.06, 0.22], black_kite: [0.08, 0.32], flying_fox: [0.04, 0.14],
  indian_bullfrog: [0.06, 0.1], asian_common_toad: [0.045, 0.07],
  car: [1.2, 0.2], taxi: [1.2, 0.2], rickshaw: [1.35, 0.6], bus: [2.4, 4.2], truck: [2.3, 2.9], train: [3.3, 4], boat: [2.6, 1], ship: [13, -6], helicopter: [1.6, 1.6],
};
// how far the outside camera stays from each kind (m)
export const FOLLOW_DIST = { human: 6, cattle: 9, sheep: 6, goat: 6, water_buffalo: 10, markhor: 8, chital: 8, starling: 14, gull: 8, black_kite: 14, flying_fox: 6,
  indian_bullfrog: 1.4, asian_common_toad: 1, car: 11, taxi: 11, rickshaw: 9, bus: 18, truck: 16, train: 30, boat: 18, ship: 70, helicopter: 26 };
const SPEEDS = [4, 9, 18, 36, 72];           // drone speed levels, m/s (Shift: three times as fast)
const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

export function setupView(app) {
  const cam = app.camera, controls = app.controls, W = app.Wv || app.W, canvas = app.renderer.domElement;
  const up = new THREE.Vector3(0, 1, 0), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  // the drone's ceiling: a little above the highest ground in the world
  let top = 0; { const B = app.WW ? [app.WW.PAK.x0, app.WW.PAK.x1, app.WW.PAK.z0, app.WW.PAK.z1, 40] : [-1300, 1300, -1500, 1300, 25]; for (let x = B[0]; x <= B[1]; x += B[4]) for (let z = B[2]; z <= B[3]; z += B[4]) top = Math.max(top, W.h(x, z)); } // all of Pakistan
  const S = { mode: 'drone', level: 2, vel: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, turnV: 0, ceiling: top + 70,
    subject: null, list: null, idx: 0, kind: null, look: { yaw: 0, pitch: 0 }, eye: new THREE.Vector3(), eyeYaw: 0, fly: null, lastT: new THREE.Vector3(), push: 0 };
  app.view = S;
  const aim = (pos, tgt) => { v1.subVectors(tgt, pos); S.yaw = Math.atan2(-v1.x, -v1.z); S.pitch = Math.atan2(v1.y, Math.hypot(v1.x, v1.z)); };
  aim(cam.position, controls.target); S.lastT.copy(controls.target);
  controls.enabled = false;

  // ---------- input ----------
  const keys = new Set();
  const typing = () => ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
  const KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'Space', 'ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  addEventListener('keydown', (e) => {
    if (typing() || !KEYS.includes(e.code)) return;
    if (!keys.has(e.code) && S.mode === 'drone' && ['Equal', 'NumpadAdd', 'Minus', 'NumpadSubtract'].includes(e.code)) setLevel(S.level + (e.code === 'Equal' || e.code === 'NumpadAdd' ? 1 : -1));
    keys.add(e.code); if (e.code === 'Space' || e.code.startsWith('Arrow') || ['Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  const setLevel = (l) => { S.level = Math.max(0, Math.min(SPEEDS.length - 1, l)); const r = document.getElementById('droneSpeed'); if (r) r.value = S.level + 1; };
  S.setLevel = setLevel;
  // drag to look (the outside follow view uses the orbit controls instead)
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { if (S.mode === 'follow' || (e.pointerType === 'mouse' && e.button !== 0)) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = (e.clientX - drag.x) / innerHeight * 2.2, dy = (e.clientY - drag.y) / innerHeight * 2.2; drag.x = e.clientX; drag.y = e.clientY;
    // as in a first-person game: drag right to look right, drag down to look down
    if (S.mode === 'drone') { S.yaw -= dx; S.pitch = Math.max(-1.45, Math.min(1.2, S.pitch - dy)); stopOrbit(); }
    else if (S.mode === 'eyes') { S.look.yaw -= dx; S.look.pitch = Math.max(-1.3, Math.min(1.2, S.look.pitch - dy)); }
  });
  const endDrag = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
  addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', (e) => { if (S.mode === 'drone') { S.push += -Math.sign(e.deltaY) * 0.6; e.preventDefault(); } }, { passive: false });
  const stopOrbit = () => { if (controls.autoRotate) { controls.autoRotate = false; const o = document.querySelector('#orbit'); if (o) o.checked = false; } };

  // touch: a stick to move, buttons to turn and to go up and down; drag anywhere else to look
  const touch = { x: 0, y: 0, turn: 0, lift: 0 };
  if (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) {
    const ui = document.createElement('div'); ui.id = 'touchUI';
    ui.innerHTML = `<div id="joy"><div id="knob"></div></div>
      <div id="tbtns"><button data-t="-1">⟲</button><button data-l="1">▲</button><button data-t="1">⟳</button><button data-l="-1" class="wide">▼</button></div>`;
    document.body.appendChild(ui);
    const joy = ui.querySelector('#joy'), knob = ui.querySelector('#knob');
    let id = null;
    const move = (e) => {
      for (const t of e.changedTouches) if (t.identifier === id) {
        const r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        let dx = (t.clientX - cx) / (r.width / 2), dy = (t.clientY - cy) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
        touch.x = dx; touch.y = -dy; knob.style.transform = `translate(${dx * 32}px,${dy * 32}px)`; e.preventDefault();
      }
    };
    joy.addEventListener('touchstart', (e) => { id = e.changedTouches[0].identifier; move(e); e.stopPropagation(); }, { passive: false });
    joy.addEventListener('touchmove', move, { passive: false });
    const end = (e) => { for (const t of e.changedTouches) if (t.identifier === id) { id = null; touch.x = touch.y = 0; knob.style.transform = ''; } };
    joy.addEventListener('touchend', end); joy.addEventListener('touchcancel', end);
    for (const b of ui.querySelectorAll('#tbtns button')) {
      const on = (v) => (e) => { e.preventDefault(); e.stopPropagation(); if (b.dataset.t) touch.turn = v * +b.dataset.t; if (b.dataset.l) touch.lift = v * +b.dataset.l; };
      b.addEventListener('touchstart', on(1), { passive: false }); b.addEventListener('touchend', on(0)); b.addEventListener('touchcancel', on(0));
    }
  }
  S.touch = touch;

  // ---------- subjects: creatures and vehicles to follow or see through ----------
  // each subject gives where it is and which way it faces (yaw 0 = facing +z)
  const fromAgent = (kind, a) => ({ kind, agent: a, pose: () => [a.x, a.y, a.z, a.yaw, a.pitch || 0], gone: () => a.hidden > 0.5, size: a.size || 1 });
  const moving = (kind, get) => { // vehicles: heading from how they move
    let last = null, yaw = 0, spd = 0;
    return { kind, size: 1, gone: () => false, speed: () => spd, pose: () => {
      const p = get(); if (!p) return null;
      if (p[3] != null) yaw = p[3];
      else if (last) { const dx = p[0] - last[0], dz = p[2] - last[2], d = Math.hypot(dx, dz); if (d > 0.02) yaw = Math.atan2(dx, dz); spd = d; }
      last = p.slice(); return [p[0], p[1], p[2], yaw, 0];
    } };
  };
  // in the country layout (js/rehome.js) things move in their design layout: their poses are moved to where they are drawn
  const inWorld = (list) => { if (!app.RH) return list; for (const e of list) { const p0 = e.pose; e.pose = () => { const p = p0(); if (!p) return p; const T = app.RH.TofAll(p[0], p[2]); return T ? [p[0] + T[0], p[1], p[2] + T[1], p[3], p[4]] : p; }; } return list; };
  S.subjects = (kind) => inWorld(subjects0(kind));
  const subjects0 = (kind) => {
    const cr = app.creatures?.species?.[kind];
    if (cr) return cr.agents.map((a) => fromAgent(kind, a));
    if (['car', 'taxi', 'rickshaw', 'bus', 'truck'].includes(kind)) return (app.traffic?.cars || []).filter((c) => c.type === kind).map((c) => ({ ...moving(kind, () => c.pos.lengthSq() ? [c.pos.x, c.pos.y, c.pos.z, c.yaw] : null), gone: () => !c.pos.lengthSq() }));
    if (kind === 'train' && app.railway) { const c = app.railway.cars[0]; return [moving('train', () => { c.updateMatrixWorld?.(); const e = c.matrixWorld.elements; return [e[12], e[13], e[14]]; })]; }
    if (kind === 'boat' || kind === 'ship') return (app.fleet?.movers || []).filter((v) => (kind === 'ship') === !!v.dock).map((v) => moving(kind, () => [v.m.position.x, v.m.position.y, v.m.position.z, v.m.rotation.y]));
    if (kind === 'plane') return (app.airport?.planes || []).map((p) => ({ ...moving('plane', () => (p.g.visible ? [p.x, p.y, p.z, p.yaw] : null)), gone: () => !p.g.visible }));
    if (kind === 'helicopter') return (app.fleet?.heli || []).filter((h) => !h.parked).map((h) => moving('helicopter', () => [h.g.position.x, h.g.position.y, h.g.position.z, h.g.rotation.y]));
    return [];
  };
  const pick = (list, start, dir) => { // the next one that is out and about
    const n = list.length, d = dir < 0 ? -1 : 1;
    for (let k = 0; k < n; k++) { const i = ((start + d * k) % n + n) % n; if (!list[i].gone()) return i; }
    return ((start % n) + n) % n;
  };
  // start seeing a subject: mode 'follow' (outside) or 'eyes'
  S.watch = (kind, mode, step = 0) => {
    const list = S.subjects(kind); if (!list.length) return false;
    S.idx = kind === S.kind && S.list ? pick(list, S.idx + step, step) : pick(list, 0, 1);
    S.kind = kind; S.list = list; S.subject = list[S.idx]; S.fly = null; S.look.yaw = 0; S.look.pitch = mode === 'eyes' && ['starling', 'gull', 'black_kite', 'flying_fox', 'helicopter', 'plane'].includes(kind) ? -0.25 : 0;
    setMode(mode, true);
    app.followAgent = S.subject.agent || null; app.followSubject = S.subject;
    return true;
  };
  const setMode = (mode, snap) => {
    S.mode = mode; controls.enabled = mode === 'follow';
    if (app.creatures) app.creatures.hideAgent = mode === 'eyes' && S.subject?.agent ? S.subject.agent : null;
    if (mode === 'drone') { aim(cam.position, controls.target); S.vel.set(0, 0, 0); S.roll = 0; app.followAgent = null; app.followSubject = null; }
    const p = S.subject?.pose();
    if (mode === 'follow' && p) { const d = FOLLOW_DIST[S.kind] || 8; controls.target.set(p[0], p[1] + 0.5, p[2]); cam.position.set(p[0] - Math.sin(p[3]) * d, p[1] + d * 0.6, p[2] - Math.cos(p[3]) * d); }
    if (mode === 'eyes' && p && snap) { eyePoint(p, S.eye); S.eyeYaw = p[3]; }
    document.body.dataset.view = mode;
  };
  S.setMode = (m) => setMode(m, true);
  S.drone = () => { S.subject = null; setMode('drone'); };
  const eyePoint = (p, out) => {
    const [h, f] = EYE[S.kind] || [1.5, 0.2], s = S.subject?.size || 1;
    return out.set(p[0] + Math.sin(p[3]) * f * s, p[1] + h * s, p[2] + Math.cos(p[3]) * f * s);
  };
  // fly the drone to a place, looking at a point (place buttons, the minimap)
  S.flyTo = (pos, tgt) => { if (S.mode !== 'drone') S.drone(); S.fly = { t: 0, p0: cam.position.clone(), t0: v2.copy(cam.position).add(v1.set(-Math.sin(S.yaw), Math.tan(S.pitch), -Math.cos(S.yaw)).multiplyScalar(40)).clone(), p1: new THREE.Vector3(...pos), t1: new THREE.Vector3(...tgt) }; };
  // tests and scripts: put the camera somewhere, looking at a point
  S.set = (pos, tgt) => { S.drone(); cam.position.set(...pos); controls.target.set(...tgt); aim(cam.position, controls.target); S.lastT.copy(controls.target); S.vel.set(0, 0, 0); };

  // ---------- each frame ----------
  const prev = new THREE.Vector3();
  return function update(dt) {
    const k = (c) => keys.has(c);
    const mx = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0) + touch.x;
    const mz = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0) + touch.y;
    const turn = (k('KeyE') ? 1 : 0) - (k('KeyQ') ? 1 : 0) + touch.turn;
    const lift = (k('Space') ? 1 : 0) - (k('ControlLeft') || k('ControlRight') ? 1 : 0) + touch.lift;
    const fast = k('ShiftLeft') || k('ShiftRight');
    // moving while following or looking through eyes hands control back to the drone
    if (S.mode !== 'drone' && (mx || mz || lift)) { S.drone(); hideCard(); }

    if (S.mode === 'drone') {
      // someone (a test, the old place code) aimed the camera with the orbit target: look there
      if (controls.target.distanceToSquared(S.lastT) > 1e-4) aim(cam.position, controls.target);
      if (S.fly) {
        const f = S.fly; f.t = Math.min(1, f.t + dt / 2.2); const e = f.t < 0.5 ? 2 * f.t * f.t : 1 - Math.pow(-2 * f.t + 2, 2) / 2;
        cam.position.lerpVectors(f.p0, f.p1, e); v2.lerpVectors(f.t0, f.t1, e); aim(cam.position, v2);
        if (f.t >= 1) S.fly = null;
      } else {
        const sp = SPEEDS[S.level] * (fast ? 3 : 1) * (1 + Math.max(0, cam.position.y - W.h(cam.position.x, cam.position.z) - 40) / 160);
        const fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw), rx = -fz, rz = fx;
        const push = S.push; S.push *= Math.exp(-dt * 4);
        v1.set(fx * (mz + push) * sp + rx * mx * sp, lift * sp * 0.7, fz * (mz + push) * sp + rz * mx * sp);
        S.vel.lerp(v1, 1 - Math.exp(-dt * 2.5)); // momentum: speeds up and slows down smoothly
        S.turnV += (turn * 1.3 - S.turnV) * (1 - Math.exp(-dt * 4)); S.yaw -= S.turnV * dt;
        if (controls.autoRotate) { // orbit: circle slowly round the point ahead
          const piv = v2.set(cam.position.x + fx * 80, 0, cam.position.z + fz * 80), a = controls.autoRotateSpeed * 0.06 * dt;
          const ox = cam.position.x - piv.x, oz = cam.position.z - piv.z; cam.position.x = piv.x + ox * Math.cos(a) - oz * Math.sin(a); cam.position.z = piv.z + ox * Math.sin(a) + oz * Math.cos(a); S.yaw -= a;
        }
        prev.copy(cam.position);
        cam.position.addScaledVector(S.vel, dt);
        // the ground, the sea and the ceiling
        const P = cam.position, under = confineUnder(P, prev), g = Math.max(W.h(P.x, P.z), 0, app.islands?.heightAt?.(P.x, P.z) ?? 0) + 1.5; // the far islands and icebergs too // under: in a car park or the base
        if (!under && P.y < g) { P.y = g; S.vel.y = Math.max(0, S.vel.y); }
        app.camUnder = under && P.y < W.h(P.x, P.z) - 0.3; // below ground: the sea's surface runs under the land and must not show
        if (P.y > S.ceiling) { S.vel.y -= (P.y - S.ceiling) * 3 * dt; if (P.y > S.ceiling + 25) P.y = S.ceiling + 25; }
        // buildings, walls and trees: slide along what it hits
        const C = app.collision, inside = (x, z) => { const t = app.colAt ? app.colAt(x, z) : C?.at(x, z); return t && P.y < W.h(x, z) + t + 0.8; };
        if (!under && C && inside(P.x, P.z)) { if (!inside(P.x, prev.z)) P.z = prev.z; else if (!inside(prev.x, P.z)) P.x = prev.x; else { P.x = prev.x; P.z = prev.z; } S.vel.multiplyScalar(0.3); }
        // bank gently into sideways motion and turns
        const side = (S.vel.x * rx + S.vel.z * rz) / Math.max(4, sp);
        S.roll += (-side * 0.18 - S.turnV * 0.08 - S.roll) * (1 - Math.exp(-dt * 3));
      }
      cam.rotation.set(S.pitch, S.yaw, S.roll, 'YXZ');
      v1.set(-Math.sin(S.yaw) * Math.cos(S.pitch), Math.sin(S.pitch), -Math.cos(S.yaw) * Math.cos(S.pitch));
      controls.target.copy(cam.position).addScaledVector(v1, 40); S.lastT.copy(controls.target);
    } else if (S.subject) {
      const p = S.subject.pose();
      if (!p) { S.drone(); hideCard(); }
      else if (S.mode === 'follow') { // outside: the orbit target moves with the subject
        v1.set(p[0], p[1] + Math.min(1, (FOLLOW_DIST[S.kind] || 8) * 0.08), p[2]).sub(controls.target); controls.target.add(v1); cam.position.add(v1);
      } else { // through its eyes, smoothed
        const e = eyePoint(p, v2);
        { const C = app.collision; if (C && !C.free(e.x, e.z, 0.12)) { e.x = p[0]; e.z = p[2]; } } // eyes never poke into a wall: back to the body's middle
        if (S.subject.gone()) { // gone indoors: step back from the door and up a little, rather than stare at it
          const bx = e.x - Math.sin(p[3]) * 3.5, bz = e.z - Math.cos(p[3]) * 3.5, C = app.collision;
          if (!C || C.free(bx, bz, 0.3)) { e.x = bx; e.z = bz; } e.y += 1.2; }
        const kx = 1 - Math.exp(-dt * 10), ky = 1 - Math.exp(-dt * 5);
        if (S.eye.distanceToSquared(e) > 400) S.eye.copy(e); // jumped (a new subject, the world wrapped): no long glide
        S.eye.x += (e.x - S.eye.x) * kx; S.eye.z += (e.z - S.eye.z) * kx; S.eye.y += (e.y - S.eye.y) * ky;
        S.eyeYaw += angDiff(p[3] + (S.subject.gone() ? Math.PI : 0), S.eyeYaw) * (1 - Math.exp(-dt * 3)); // gone indoors: look out at the street from the door
        cam.position.copy(S.eye);
        const yaw = S.eyeYaw + Math.PI + S.look.yaw, pitch = S.look.pitch - (p[4] || 0) * 0.4;
        cam.rotation.set(pitch, yaw, 0, 'YXZ');
        v1.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
        controls.target.copy(cam.position).addScaledVector(v1, 30); S.lastT.copy(controls.target);
      }
      S.gone = S.subject.gone();
    }
    cam.near = S.mode === 'eyes' ? 0.03 : 0.5; cam.updateProjectionMatrix();
  };
  function hideCard() { const fc = document.getElementById('followCard'); if (fc) fc.hidden = true; }
}
