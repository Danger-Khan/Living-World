// The school campus bus (timetable: js/behaviours/campus_bus.js): a yellow bus on the city's coastal
// road and the new land's north road, between a stop in the city and the school campus gate.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as CB from './behaviours/campus_bus.js';
import { NEWSITES } from './world.js';

export function buildCampusBus(W) {
  const camp = NEWSITES.campus, gateZ = camp.z + camp.hd;
  // campus gate -> new land road -> north gate of the city -> down the coastal road to the stop
  const P = [[318, gateZ + 5.5], [318, -116], [310, -116], [310, -50], [310, 150]]; // it stands with its nose at the gate
  const seg = []; let L = 0; for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); seg.push([L, l]); L += l; }
  const along = (s) => { s = Math.max(0, Math.min(L, s)); let i = 0; while (i < seg.length - 1 && s > seg[i][0] + seg[i][1]) i++; const [s0, l] = seg[i], u = (s - s0) / l, a = P[i], b = P[i + 1]; return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l }; };
  // the bus: 10 m long, school-bus yellow, a dark band of windows, black wheels, lamps
  const part = (w, h, d, x, y, z, hex) => { const g = new THREE.BoxGeometry(w, h, d); g.deleteAttribute('uv'); g.translate(x, y, z); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const wheel = (x, z) => { const g = new THREE.CylinderGeometry(0.5, 0.5, 0.3, 10); g.deleteAttribute('uv'); g.rotateZ(Math.PI / 2); g.translate(x, 0.5, z); const n = g.attributes.position.count, a = new Float32Array(n * 3).fill(0.04); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const geo = mergeGeometries([
    part(2.5, 2.2, 10, 0, 1.55, 0, 0xf2b705), part(2.54, 0.75, 8.2, 0, 2.0, -0.6, 0x1c2228), part(2.3, 0.9, 0.06, 0, 2.05, 5.0, 0x1c2228),
    part(2.5, 0.12, 10.02, 0, 1.2, 0, 0x202020), part(0.5, 0.2, 0.05, -0.85, 1.0, 5.02, 0xfff4d6), part(0.5, 0.2, 0.05, 0.85, 1.0, 5.02, 0xfff4d6),
    part(2.3, 0.3, 0.1, 0, 2.85, 5.0, 0x202020), wheel(-1.2, 3.3), wheel(1.2, 3.3), wheel(-1.2, -3.0), wheel(1.2, -3.0)]);
  const bus = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.2 }));
  bus.castShadow = true; bus.name = 'campusBus';
  const K = CB.SETTINGS;
  function update(hour, friday) {
    const st = CB.at(hour, L, friday), p = along(st.s);
    const fx = st.dir > 0 ? p.dx : -p.dx, fz = st.dir > 0 ? p.dz : -p.dz;   // the way it faces
    const lx = fz, lz = -fx;                                               // its left
    const off = st.parked ? 0 : K.LANE_M;
    const x = p.x + lx * off, z = p.z + lz * off;
    bus.position.set(x, W.h(x, z) + 0.25, z); bus.rotation.set(0, Math.atan2(fx, fz), 0);
    return st;
  }
  update(3, false);
  return { mesh: bus, update, L, route: P };
}
