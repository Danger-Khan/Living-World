// The second sea port, at Karachi in Sindh (country layout, js/worldmap.js), and the cargo ship's run
// between it and the port at Gwadar: 3 to 4 hours at each port (half unloading, half loading, its
// containers coming off and going on), then out to sea along the coast to the other one.
// Everything here is in world metres; the ship is a copy of the fleet's cargo ship.
import * as THREE from 'three';
import { SETTINGS as CARGO } from './behaviours/cargo_ship.js';

const rand = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function buildKarachi(WW, fleet, gwadarT) {
  const group = new THREE.Group(); group.name = 'karachi-port';
  const [kx0, kz0] = WW.pakXZ(66.985, 24.84);
  // find the shore straight south of the town: the quay stands on it, half over the water
  let zc = kz0 - 200; while (zc < kz0 + 400 && WW.h(kx0, zc) > 0.3) zc += 2;
  const Q = { x: kx0, z: zc, y: 2.6 }, L = 170, D = 70;
  const mat = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const box = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; group.add(b); return b; };
  // the quay and the yard behind it (a slab down to the sea bed), a road out to the town
  box(L, 10, D, Q.x, Q.y - 5, Q.z - D / 2 + 14, mat(0x9b978d));
  box(L, 0.15, 3, Q.x, Q.y + 0.08, Q.z + 12.5, mat(0xd8c13a)); // the yellow edge line
  box(10, 6, 140, Q.x - 40, Q.y - 3.2, Q.z - D - 50, mat(0x6f6d68)); // the road up from the yard
  // two blue gantry cranes on the quay edge
  const blue = mat(0x2d55a8, 0.6);
  const cranes = [-35, 25].map((dx) => { const g = new THREE.Group(); g.position.set(Q.x + dx, Q.y, Q.z + 8);
    for (const sx of [-6, 6]) for (const sz of [-5, 5]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 26, 0.9), blue); leg.position.set(sx, 13, sz); g.add(leg); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 46), blue); beam.position.set(0, 27, 12); g.add(beam);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(3, 2.6, 3.4), mat(0xe8c74a)); cab.position.set(0, 24.6, 6); g.add(cab);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); group.add(g); return g; });
  // a long shed and the stacks of containers in the yard
  box(60, 9, 22, Q.x + 45, Q.y + 4.5, Q.z - 48, mat(0xb9b2a4)); box(62, 1, 24, Q.x + 45, Q.y + 9.3, Q.z - 48, mat(0x7a2e28));
  const cg = new THREE.BoxGeometry(6, 2.5, 2.4), cm = new THREE.MeshStandardMaterial({ roughness: 0.7 });
  const yard = new THREE.InstancedMesh(cg, cm, 96); const m4 = new THREE.Matrix4(), col = new THREE.Color(); let k = 0;
  const COLS = [0xb03a2e, 0x2e6fb0, 0x3f8f4a, 0xd28a2c, 0x8c8c8c, 0x7a3f9a];
  for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) { const tiers = 1 + Math.floor(rand(r * 8 + i) * 3); for (let t = 0; t < tiers && k < 96; t++) {
    m4.makeTranslation(Q.x - 70 + i * 6.6, Q.y + 1.25 + t * 2.52, Q.z - 22 - r * 3); yard.setMatrixAt(k, m4); yard.setColorAt(k, col.setHex(COLS[Math.floor(rand(k + 7) * 6)])); k++; } }
  yard.count = k; yard.castShadow = yard.receiveShadow = true; group.add(yard);
  // the port's board, plain "Port" as at Gwadar (no names in the view)
  { const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#1f4a7a'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#fff'; g.font = 'bold 60px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Port', 128, 50);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.25), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })); s.position.set(Q.x - 40, Q.y + 4.2, Q.z - D - 2); group.add(s);
    for (const sx of [-2.6, 2.6]) box(0.2, 4, 0.2, Q.x - 40 + sx, Q.y + 2, Q.z - D - 2.1, mat(0x555555)); }

  // ---- the ship's run between the two ports ----
  const src = fleet?.cargo?.ship; if (!src) return { group, update: () => {}, quay: Q };
  src.layers.set(31); src.traverse((o) => o.layers.set(31)); // the fleet's own ship (its old run to the city island) is not drawn in the country layout
  const ship = src.clone(); ship.layers.set(0); ship.traverse((o) => o.layers.set(0)); ship.name = 'cargoShip-country'; group.add(ship);
  const deckN = CARGO.CONTAINERS, deck = new THREE.InstancedMesh(cg, cm, deckN); deck.castShadow = true; ship.add(deck);
  src.geometry.computeBoundingBox(); const bb = src.geometry.boundingBox, len = bb.max.z - bb.min.z, deckY = bb.max.y * 0.55;
  for (let i = 0; i < deckN; i++) { const bay = i % 5, row = Math.floor(i / 5) % 3, tier = Math.floor(i / 15); m4.makeTranslation((row - 1) * 2.6, deckY + tier * 2.52, bb.min.z + len * (0.25 + bay * 0.11)); m4.multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)); deck.setMatrixAt(i, m4); deck.setColorAt(i, col.setHex(COLS[i % 6])); }
  // Gwadar's berth (the fleet's, in its design layout, set down at Gwadar) and Karachi's, and the way between
  const GA = fleet.cargo.A ? [fleet.cargo.A[0] + gwadarT[0], fleet.cargo.A[1] + gwadarT[1]] : [-7100, 4500];
  const KB = [Q.x, Q.z + 26];
  const way = [GA, [GA[0] + 60, GA[1] + 220], [-6800, 4720], [-6000, 4700], [-5200, 4760], [-4700, 4860], [KB[0] - 150, KB[1] + 260], KB];
  const seg = []; let tot = 0; for (let i = 0; i < way.length - 1; i++) { const l = Math.hypot(way[i + 1][0] - way[i][0], way[i + 1][1] - way[i][1]); seg.push([tot, l]); tot += l; }
  const at = (s) => { s = Math.max(0, Math.min(tot, s)); let i = 0; while (i < seg.length - 1 && s > seg[i][0] + seg[i][1]) i++; const [s0, l] = seg[i], u = (s - s0) / l, a = way[i], b = way[i + 1]; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, Math.atan2(b[0] - a[0], b[1] - a[1])]; };
  const sail = tot / CARGO.CRUISE_MS / 3600 + 0.15; // hours at sea (with slowing into port)
  const stayH = (c) => CARGO.WORK_H[0] + rand(c) * (CARGO.WORK_H[1] - CARGO.WORK_H[0]);
  const cycleH = (c) => stayH(c * 2) + sail + stayH(c * 2 + 1) + sail;
  const where = (utc) => { // the ship's state at a world time
    let h = (utc - CARGO.START_UTC) / 3600000, c = 0; const avg = cycleH(0); c = Math.max(0, Math.floor(h / avg) - 1); let t0 = c * avg; while (t0 + cycleH(c) <= h) { t0 += cycleH(c); c++; } let t = h - t0;
    const s1 = stayH(c * 2), s2 = stayH(c * 2 + 1);
    if (t < s1) return { port: 'G', f: t / s1 }; t -= s1;
    if (t < sail) return { sea: true, s: t / sail * tot }; t -= sail;
    if (t < s2) return { port: 'K', f: t / s2 }; t -= s2;
    return { sea: true, s: tot - t / sail * tot };
  };
  let last = null;
  const update = (utc, time) => {
    const w = where(utc); last = w; let x, z, yaw;
    if (w.sea) [x, z, yaw] = at(w.s); else { [x, z] = w.port === 'G' ? GA : KB; yaw = w.port === 'G' ? Math.atan2(way[1][0] - way[0][0], way[1][1] - way[0][1]) + Math.PI : Math.atan2(KB[0] - way[6][0], KB[1] - way[6][1]); }
    // full at sea; in port the first half takes the containers off, the second puts the next load on
    const n = w.sea ? deckN : Math.round(deckN * Math.abs(1 - 2 * w.f));
    deck.count = n; deck.visible = n > 0;
    ship.position.set(x, CARGO.SINK_M * (1 - n / deckN) * 0.3 + Math.sin(time * 0.7) * CARGO.BOB_M, z); ship.rotation.y = yaw;
    for (const c of cranes) c.children.forEach(() => {}); // (the cranes stand; the work shows in the containers)
  };
  return { group, update, quay: Q, ship, status: () => last, route: way };
}
