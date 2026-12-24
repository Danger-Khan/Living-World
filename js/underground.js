// Underground spaces: a ramp cut into the ground and a lit deck below it.
// Used for the city's basement car parks, and built so the desert base can share it later.
// The ground is not drawn over the ramp (see setGroundHoles in world.js); the deck lies under
// the ground beside it and is only seen through the ramp, so it is drawn only when the camera is near.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { setGroundHoles } from './world.js';

const RAMP_W = 6, RAMP_L = 17, DROP = 3.4, CLEAR = 2.6;

// a quad from four corners (local space), facing the side the corners wind towards
function quad(a, b, c, d) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  g.computeVertexNormals();
  return g;
}
function shade(g0, hex, k = 1) {
  const g = clean(g0); // baked light for the deck: it is lit by its own lamps, not the sun
  const n = g.attributes.position.count, a = new Float32Array(n * 3), C = new THREE.Color(hex).multiplyScalar(k);
  for (let i = 0; i < n; i++) { a[i * 3] = C.r; a[i * 3 + 1] = C.g; a[i * 3 + 2] = C.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
// one layout for every piece so they merge: no index, no uv, normals kept
const clean = (g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); if (!n.attributes.normal) n.computeVertexNormals(); return n; };
const merge = (list) => mergeGeometries(list.map(clean));
function box(w, h, d, x, y, z) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; }

function signTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#1f5fb8'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#fff'; x.lineWidth = 4; x.strokeRect(4, 4, 56, 56);
  x.fillStyle = '#fff'; x.font = 'bold 46px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('P', 32, 35);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/**
 * spots: [{ x, z, ry }] ramp centres, ry pointing down the ramp (away from the street).
 * opts: { deckW, deckL, cars, r } sizes of the deck beyond the ramp, parked cars, random source.
 */
export function buildUnderground(spots, G0, opts = {}) {
  const r = opts.r || Math.random, deckW = opts.deckW || 24, deckL = opts.deckL || 26;
  const group = new THREE.Group(); group.name = 'underground';
  const holes = [], colliders = [], decks = [];
  const concrete = new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 0.92, side: THREE.DoubleSide });
  const inside = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); // the deck's own even lamp light
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff6dc });
  const signMat = new THREE.MeshBasicMaterial({ map: signTexture() });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe8b923, roughness: 0.7 });
  const carMat = new THREE.MeshBasicMaterial({ vertexColors: true });

  for (const sp of spots) {
    const L = RAMP_L, hw = RAMP_W / 2, z0 = -L / 2, z1 = L / 2, yb = -DROP;
    const yAt = (z) => (z < z0 + 1 ? -0.04 : -DROP * Math.min(1, (z - z0 - 1) / (L - 1)));
    const ramp = [], walls = [], deck = [], lamps = [], stripes = [], cars = [];
    // ramp floor in strips so it follows the slope, and its side walls from the floor up to a low parapet
    for (let i = 0; i < 8; i++) {
      const za = z0 + (L * i) / 8, zb = z0 + (L * (i + 1)) / 8, ya = yAt(za), yb2 = yAt(zb);
      ramp.push(quad([-hw, ya, za], [-hw, yb2, zb], [hw, yb2, zb], [hw, ya, za]));
      walls.push(quad([-hw, ya, za], [-hw, 0.9, za], [-hw, 0.9, zb], [-hw, yb2, zb])); // left wall, facing in
      walls.push(quad([hw, ya, za], [hw, yb2, zb], [hw, 0.9, zb], [hw, 0.9, za]));
    }
    walls.push(box(0.25, 0.9, L, -hw - 0.12, 0.45, 0), box(0.25, 0.9, L, hw + 0.12, 0.45, 0)); // parapet tops
    // head wall over the way into the deck, with yellow and black hazard bands
    walls.push(quad([-hw, yb + CLEAR, z1], [hw, yb + CLEAR, z1], [hw, 0.9, z1], [-hw, 0.9, z1]));
    for (let k = 0; k < 6; k++) stripes.push(box(0.5, 0.35, 0.06, -hw + 0.5 + k * 1.0, yb + CLEAR + 0.2, z1 - 0.04));
    // the P sign on a post at the street edge
    const signPost = box(0.12, 2.6, 0.12, hw + 0.6, 1.3, z0 + 0.3);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9).rotateY(Math.PI).translate(hw + 0.6, 2.7, z0 + 0.22), signMat);

    // the deck: floor, ceiling and walls seen from inside, with an opening where the ramp comes in
    const dz0 = z1, dz1 = z1 + deckL, dw = deckW / 2, top = yb + 3.0;
    deck.push(shade(quad([-dw, yb, dz0], [-dw, yb, dz1], [dw, yb, dz1], [dw, yb, dz0]), 0x8e8a84)); // floor
    deck.push(shade(quad([-dw, top, dz0], [dw, top, dz0], [dw, top, dz1], [-dw, top, dz1]), 0xb9b4aa)); // ceiling
    deck.push(shade(quad([-dw, yb, dz1], [-dw, top, dz1], [dw, top, dz1], [dw, yb, dz1]), 0xc8c2b6)); // far wall
    deck.push(shade(quad([-dw, yb, dz0], [-dw, top, dz0], [-dw, top, dz1], [-dw, yb, dz1]), 0xbdb7ab)); // left
    deck.push(shade(quad([dw, yb, dz0], [dw, yb, dz1], [dw, top, dz1], [dw, top, dz0]), 0xbdb7ab)); // right
    deck.push(shade(quad([-dw, yb, dz0], [-hw, yb, dz0], [-hw, top, dz0], [-dw, top, dz0]), 0xb0aa9e)); // front, left of the way in
    deck.push(shade(quad([hw, yb, dz0], [dw, yb, dz0], [dw, top, dz0], [hw, top, dz0]), 0xb0aa9e));
    deck.push(shade(quad([-hw, yb + CLEAR, dz0], [hw, yb + CLEAR, dz0], [hw, top, dz0], [-hw, top, dz0]), 0xb0aa9e));
    // columns, painted bays and a driving lane down the middle
    for (const cx of [-dw + 6, dw - 6]) for (let z = dz0 + 4; z < dz1 - 2; z += 7.5) deck.push(shade(box(0.6, 3.0, 0.6, cx, yb + 1.5, z), 0xd2ccc0));
    const bays = [];
    for (const side of [-1, 1]) for (let z = dz0 + 2.5; z < dz1 - 2.5; z += 2.6) {
      deck.push(shade(box(5.0, 0.02, 0.1, side * (dw - 2.6), yb + 0.01, z), 0xf2efe6));
      bays.push([side * (dw - 2.6), z + 1.3, side]);
    }
    // the lamps: strips along the ceiling, always on
    for (let z = dz0 + 3; z < dz1 - 1; z += 5) for (const x of [-dw + 3, 0, dw - 3]) lamps.push(box(1.2, 0.06, 0.18, x, top - 0.05, z));
    // parked cars in some of the bays: a body and a cabin, with their own colours
    const COL = [0xd9d6cf, 0x2b2d31, 0x8a1f1f, 0x2c4b78, 0x9aa1a6, 0xf2f0ea, 0x5a5f3a];
    for (const [bx, bz, side] of bays) {
      if (r() < 0.4) continue;
      const col = COL[Math.floor(r() * COL.length)];
      cars.push(shade(box(4.2, 0.75, 1.75, bx, yb + 0.55, bz), col), shade(box(2.3, 0.6, 1.6, bx - side * 0.2, yb + 1.2, bz), col, 0.75));
    }

    const g = new THREE.Group(); g.position.set(sp.x, G0, sp.z); g.rotation.y = sp.ry;
    const near = new THREE.Group(); near.name = 'deck'; // only drawn when someone is close enough to see down the ramp
    g.add(new THREE.Mesh(merge(ramp), concrete), new THREE.Mesh(merge([...walls, signPost]), concrete), new THREE.Mesh(merge(stripes), stripeMat), sign);
    near.add(new THREE.Mesh(merge(deck), inside), new THREE.Mesh(merge(lamps), glow));
    if (cars.length) near.add(new THREE.Mesh(merge(cars), carMat));
    g.add(near); group.add(g); decks.push({ near, x: sp.x, z: sp.z });
    g.traverse((o) => { if (o.isMesh) { o.receiveShadow = !o.material.isMeshBasicMaterial; o.castShadow = false; } });

    holes.push({ x: sp.x, z: sp.z, ry: sp.ry, hw: hw, hl: L / 2 });
    // nobody walks into the opening: the parapets and the ramp itself block people on foot
    colliders.push([sp.x, sp.z, hw + 0.3, L / 2 - 0.4, sp.ry, 1.0]);
  }
  setGroundHoles(holes);
  const update = (cam) => { for (const d of decks) d.near.visible = Math.hypot(cam.x - d.x, cam.z - d.z) < 140; };
  return { group, holes, colliders, decks, update, count: spots.length };
}
