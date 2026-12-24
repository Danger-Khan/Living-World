import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Level crossings where the roads cross the railway: a red and white barrier arm at each road edge
// on both sides of the line, with a red lamp on each post. The arms come down when the train is
// within 90 m and coming, stay down while it passes, and go up again once it has cleared the road.
// Traffic stops before a closed crossing (see stopsAt, used by js/traffic.js).
export function buildCrossings(rail, railway) {
  const group = new THREE.Group(); group.name = 'crossings';
  const postMat = new THREE.MeshStandardMaterial({ color: 0x2e3238, roughness: 0.6, metalness: 0.4 });
  const armMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, vertexColors: true });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2010, emissiveIntensity: 0 });
  // one arm 4.4 m long with red and white stripes, pivoting at its inner end
  const armGeo = (() => {
    const parts = []; const pos = [], col = [];
    for (let k = 0; k < 8; k++) {
      const g = new THREE.BoxGeometry(0.55, 0.12, 0.12).toNonIndexed(); g.translate(0.275 + k * 0.55, 0, 0);
      const c = new THREE.Color(k % 2 ? 0xffffff : 0xd0201a), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); col.push(c.r, c.g, c.b); }
      parts.push(g);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
  })();
  const list = [], postGeos = [], lampGeos = [];
  for (const c of rail.crossings) {
    // the road runs along x here; the barriers stand 7 m either side of the track, one at each edge
    const arms = [], lamps = [];
    for (const side of [-1, 1]) for (const edge of [-1, 1]) {
      const x = c.x + side * 7, z = c.z + edge * 4.6, y = c.y;
      postGeos.push(new THREE.CylinderGeometry(0.12, 0.14, 1.5, 8).translate(x, y + 0.75, z)); // posts and lamps are drawn as one mesh each, for all crossings
      lampGeos.push(new THREE.SphereGeometry(0.16, 8, 6).translate(x, y + 1.65, z)); lamps.push([x, y + 1.65, z]);
      const pivot = new THREE.Group(); pivot.position.set(x, y + 1.1, z); pivot.rotation.y = edge > 0 ? Math.PI / 2 : -Math.PI / 2; // arm reaches across its lane toward the road's middle
      const arm = new THREE.Mesh(armGeo, armMat); pivot.add(arm); group.add(pivot); arms.push(pivot);
    }
    list.push({ ...c, arms, lamps, down: 0, closed: false });
  }
  if (postGeos.length) { group.add(new THREE.Mesh(mergeGeometries(postGeos), postMat)); group.add(new THREE.Mesh(mergeGeometries(lampGeos), lampMat)); }
  const total = rail.total;
  function update(dt, t) {
    const head = railway && railway.headS ? railway.headS() : null, moving = railway && railway.state ? railway.state.moving : false;
    for (const X of list) {
      let closed = false;
      if (head != null) { let d = X.s - head; d = ((d % total) + total) % total; if (d > total / 2) d -= total; closed = moving && d > -60 && d < 90; } // only for a train coming or leaving; a train standing at a station never holds the road
      X.closed = closed;
      X.down += ((closed ? 1 : 0) - X.down) * Math.min(1, dt * 1.2);
      for (const a of X.arms) a.children[0].rotation.z = (1 - X.down) * Math.PI / 2; // up when open, flat across the road when closed
      lampMat.emissiveIntensity = list.some((q) => q.closed) ? (Math.sin(t * 6) > 0 ? 3 : 0.2) : 0;
    }
  }
  // true when a vehicle at (x, z) heading along (fx, fz) should wait: a closed crossing 4 to 18 m ahead
  function stopsAt(x, z, fx, fz) {
    for (const X of list) { if (!X.closed) continue; const dx = X.x - x, dz = X.z - z, d = Math.hypot(dx, dz); if (d < 18 && d > 4 && dx * fx + dz * fz > 0) return true; }
    return false;
  }
  return { group, update, stopsAt, list };
}
