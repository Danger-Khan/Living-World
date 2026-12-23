import * as THREE from 'three';
// Free movement on top of the orbit camera.
// Keyboard: W A S D move, Q E turn, Space up, Ctrl down, Shift faster, + and - zoom (the mouse wheel and a two-finger pinch zoom too).
// Touch: a joystick to move, buttons to turn and to go up and down; drag with one finger to look around.
export function setupMovement(app) {
  const keys = new Set();
  const typing = () => ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
  addEventListener('keydown', (e) => {
    if (typing()) return;
    const k = e.code;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'Space', 'ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) {
      keys.add(k); if (k === 'Space' || k.startsWith('Arrow') || ['Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract'].includes(k)) e.preventDefault();
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  // ----- touch controls -----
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

  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), delta = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  return function update(dt) {
    const k = (c) => keys.has(c);
    let mx = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0) + touch.x;
    let mz = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0) + touch.y;
    const turn = (k('KeyE') ? 1 : 0) - (k('KeyQ') ? 1 : 0) + touch.turn;
    const lift = (k('Space') ? 1 : 0) - (k('ControlLeft') || k('ControlRight') ? 1 : 0) + touch.lift;
    const zoom = (k('Equal') || k('NumpadAdd') ? 1 : 0) - (k('Minus') || k('NumpadSubtract') ? 1 : 0);
    if (!mx && !mz && !turn && !lift && !zoom) return;
    const cam = app.camera, tgt = app.controls.target;
    if (zoom) { // + moves towards what you look at, - backs away; never closer than 2 m or further than 1.5 km
      const off = new THREE.Vector3().subVectors(cam.position, tgt), d = off.length();
      off.setLength(Math.min(1500, Math.max(2, d * Math.pow(0.35, zoom * dt)))); cam.position.copy(tgt).add(off);
      if (!mx && !mz && !turn && !lift) return;
    }
    app.controls.autoRotate = false; const orb = document.querySelector('#orbit'); if (orb) orb.checked = false;
    if (app.follow) { app.follow = null; app.followAgent = null; const fc = document.querySelector('#followCard'); if (fc) fc.hidden = true; }
    // speed grows with height so long flights stay quick and walking near the ground stays gentle
    const ground = app.W.h(cam.position.x, cam.position.z);
    const speed = (6 + Math.max(0, cam.position.y - ground) * 0.9) * (k('ShiftLeft') || k('ShiftRight') ? 3 : 1);
    fwd.subVectors(tgt, cam.position).setY(0).normalize(); right.crossVectors(fwd, up).normalize();
    delta.set(0, 0, 0).addScaledVector(fwd, mz * speed * dt).addScaledVector(right, mx * speed * dt).addScaledVector(up, lift * speed * 0.7 * dt);
    cam.position.add(delta); tgt.add(delta);
    // keep the camera above the ground and inside the world
    const gy = app.W.h(cam.position.x, cam.position.z) + 1.7;
    if (cam.position.y < gy) { const d = gy - cam.position.y; cam.position.y += d; tgt.y += d; }
    if (turn) { // Q and E turn the view around the camera
      const off = new THREE.Vector3().subVectors(tgt, cam.position).applyAxisAngle(up, -turn * 1.4 * dt); tgt.copy(cam.position).add(off);
    }
  };
}
