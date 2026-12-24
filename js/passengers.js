// Passengers on the station platforms. People gather on each platform between trains (more by day,
// few late at night, none while everyone sleeps); when the train stops they board it one after
// another, and a few get off and walk to the platform's back before they leave it. They are drawn
// from the same parts as everyone else in the world (kameez and shalwar, waistcoat, pakol or topi,
// dupatta), in a standing pose, a few draw calls for every platform together.
import * as THREE from 'three';
import { humanParts, anatomyMaterial } from './anatomy.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const SETTINGS = {
  PER_PLATFORM: 7,           // the most waiting on one platform
  BOARD_S: 3,                // seconds between one passenger boarding and the next
  ALIGHT: [1, 3],            // how many get off at each stop
  ALIGHT_WALK_S: 25,         // how long those getting off stay on the platform
  ARRIVE_MIN: 2.5,           // a new passenger arrives every few minutes of world time by day
};
const K = SETTINGS;

const CLOTH = [0xe9e4d6, 0x8a7a66, 0x5a6b7a, 0x2f3e4f, 0x7a2e2e, 0x3f5a3a, 0xc9b89a, 0x6a5a8a, 0x1f1f24];
const SKIN = [0x8d5a3c, 0xa8704a, 0xc08a62, 0x7a4b30];

// one standing figure: the parts hung from their joints, coloured, merged
function figure(P, cloth, skin, kind) {
  const out = [], put = (g0, x, y, z, col, rx = 0) => { const g = g0.index ? g0.toNonIndexed() : g0.clone(); if (g.attributes.uv) g.deleteAttribute('uv'); if (rx) g.rotateX(rx); g.translate(x, y, z);
    const c = g.attributes.color.array, C = new THREE.Color(col); for (let i = 0; i < c.length; i += 3) { c[i] *= C.r; c[i + 1] *= C.g; c[i + 2] *= C.b; } out.push(g); };
  for (const s of [-1, 1]) { put(P.legU, s * 0.09, 0.92, 0, cloth); put(P.legL, s * 0.09, 0.48, 0, cloth); }
  put(P.torso, 0, 1.0, 0, cloth);
  if (kind !== 'woman') put(P.vest, 0, 1.0, 0, 0x2a2a30);
  for (const s of [-1, 1]) { put(P.armU, s * 0.21, 1.53, 0, cloth, 0.08); put(P.armL, s * 0.215, 1.24, 0.02, cloth, 0.18); put(P.hand, s * 0.22, 0.98, 0.06, skin); }
  put(P.head, 0, 1.56, 0, skin);
  if (kind === 'woman') put(P.veil, 0, 1.56, 0, [0xd8c8e8, 0xe8d8b8, 0x9ab8c8, 0xc87a7a][Math.floor(Math.random() * 4)]);
  else { put(P.hair, 0, 1.56, 0, 0x1a1512); if (kind === 'elder') put(P.beard, 0, 1.56, 0, 0xd8d4cc); else put(P.beard, 0, 1.56, 0, 0x1a1512); put(P.cap, 0, 1.56, 0, kind === 'elder' ? 0xf2efe6 : 0x8a6a4a); }
  const g = mergeGeometries(out); g.scale(0.92, 0.92, 0.92); return g;
}

export function buildPassengers(rail, railway, opts = {}) {
  const group = new THREE.Group(); group.name = 'passengers';
  const R = railway.curve, P = humanParts(), mat = anatomyMaterial();
  // a handful of different people; each slot on a platform shows one of them
  const kinds = [];
  for (let i = 0; i < 6; i++) kinds.push(figure(P, CLOTH[i % CLOTH.length], SKIN[i % SKIN.length], i % 3 === 2 ? 'woman' : i === 4 ? 'elder' : 'man'));
  const per = K.PER_PLATFORM + K.ALIGHT[1];
  const stations = R.stations.map((st, k) => {
    const tp = R.pts[st.i], pf = st.platform;
    let nx = pf.x - tp.x, nz = pf.z - tp.z; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl; // from the track out across the platform
    const ux = Math.sin(pf.yaw), uz = Math.cos(pf.yaw);                                            // along the platform
    const slots = [];
    for (let j = 0; j < per; j++) {
      const along = -13 + (j * 26) / (per - 1) + (Math.random() - 0.5) * 1.6, out = -1.4 + Math.random() * 2.2;
      slots.push({ x: pf.x + ux * along + nx * out, z: pf.z + uz * along + nz * out, face: Math.atan2(-nx, -nz) + (Math.random() - 0.5) * 0.9, kind: (j + k * 3) % kinds.length });
    }
    return { k, slots, nx, nz, x: pf.x, z: pf.z, y: pf.y, waiting: 3 + Math.floor(Math.random() * 2), boarded: 0, alight: [], wasHere: false, arriveT: 0 };
  });
  // one instanced mesh per kind of person, over all platforms
  const total = stations.length * per;
  const meshes = kinds.map((g) => { const m = new THREE.InstancedMesh(g, mat, total); m.count = 0; m.castShadow = true; m.frustumCulled = false; group.add(m); return m; });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);

  let stopKey = '';
  // people 1.7 m tall are under a pixel from high up, so they are drawn only when the camera is low or near a station
  function shownFrom(cam) { if (!cam) return true; let best = 1e9; for (const st of stations) best = Math.min(best, Math.hypot(cam.x - st.x, cam.z - st.z, cam.y - (st.y ?? 0))); return best < 260; }
  function update(dt, hour, cam) { group.visible = shownFrom(cam);
    const st = railway.state, day = hour >= 6 && hour < 22, night = hour >= 23 || hour < 5;
    const cap = night ? 1 : day ? K.PER_PLATFORM : 3;
    for (const S of stations) {
      const here = !st.moving && st.station === S.k;
      if (here) {
        if (!S.wasHere) { /* the train has just stopped here */ S.boarded = 0; S.alight = []; const n = night ? 0 : K.ALIGHT[0] + Math.floor(Math.random() * (K.ALIGHT[1] - K.ALIGHT[0] + 1)); for (let i = 0; i < n; i++) S.alight.push({ t: 0, slot: K.PER_PLATFORM + i }); S.boardT = 0; }
        S.boardT = (S.boardT || 0) + dt;
        if (S.waiting > 0 && S.boardT > K.BOARD_S) { S.waiting--; S.boardT = 0; } // the next one steps on
      } else {
        // between trains new passengers come, slowly
        S.arriveT += dt / 60; if (S.waiting < cap && S.arriveT > K.ARRIVE_MIN * (0.6 + Math.random() * 0.8)) { S.waiting++; S.arriveT = 0; }
        if (S.waiting > cap && Math.random() < dt * 0.01) S.waiting--;
      }
      S.wasHere = here;
      for (const a of S.alight) a.t += dt;
      S.alight = S.alight.filter((a) => a.t < K.ALIGHT_WALK_S);
    }
    // draw: the waiting ones in their slots, those getting off walking back from the edge
    const counts = meshes.map(() => 0);
    for (const S of stations) {
      const show = [];
      for (let j = 0; j < S.waiting; j++) show.push([S.slots[j], 0]);
      for (const a of S.alight) show.push([S.slots[a.slot], Math.min(1, a.t / K.ALIGHT_WALK_S)]);
      for (const [sl, walk] of show) {
        const off = walk ? (1 - walk) * -2.5 + walk * 1.5 : 0; // from the train's side to the back of the platform
        V.set(sl.x + S.nx * off, S.y, sl.z + S.nz * off); E.set(0, walk ? Math.atan2(S.nx, S.nz) : sl.face, 0); Q.setFromEuler(E);
        const m = meshes[sl.kind]; m.setMatrixAt(counts[sl.kind]++, M.compose(V, Q, ONE));
      }
    }
    meshes.forEach((m, i) => { m.count = counts[i]; m.instanceMatrix.needsUpdate = true; });
    group.userData.shown = counts.reduce((s, n) => s + n, 0);
  }
  return { group, update, stations };
}
