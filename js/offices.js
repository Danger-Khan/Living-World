// Small offices: two-storey office blocks beside the new land's north road, where the office workers
// go each morning (js/behaviours/jobs/office_worker.js). Each is one mesh of plain boxes: plaster
// walls, two bands of dark windows, a glass door under a canopy, a parapet round the flat roof and
// a blank sign board over the door.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const OFFICES = [ // centre x, z, width (x), depth (z), the side its door faces (+1: east)
  { x: 410, z: -132, w: 18, d: 11, door: -1, wall: 0xd8cdb8 },
  { x: 410, z: -186, w: 16, d: 12, door: -1, wall: 0xc9d2d6 },
];

export function buildOffices(W) {
  const group = new THREE.Group(); group.name = 'offices';
  const colliders = [], footprints = [], doors = [], parts = [];
  const box = (w, h, d, x, y, z, hex) => { const g = new THREE.BoxGeometry(w, h, d); g.deleteAttribute('uv'); g.translate(x, y, z); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  for (const o of OFFICES) {
    const y0 = W.h(o.x, o.z), H = 7.2, fx = o.x + o.door * (o.w / 2); // the door's face
    parts.push(box(o.w, H, o.d, o.x, y0 + H / 2, o.z, o.wall));                                  // the block
    parts.push(box(o.w + 0.3, 0.6, o.d + 0.3, o.x, y0 + H + 0.3, o.z, 0x8a8478));                 // parapet
    for (const fy of [1.9, 5.2]) {                                                                // windows, both floors, all four sides
      parts.push(box(o.w + 0.06, 1.4, o.d * 0.8, o.x, y0 + fy, o.z, 0x243038));
      parts.push(box(o.w * 0.86, 1.4, o.d + 0.06, o.x, y0 + fy, o.z, 0x243038));
    }
    parts.push(box(0.1, 2.5, 2.4, fx + o.door * 0.06, y0 + 1.25, o.z, 0x5a7080));                // glass door
    parts.push(box(1.6, 0.15, 3.4, fx + o.door * 0.8, y0 + 2.9, o.z, 0x6a6a6a));                  // canopy
    parts.push(box(0.12, 0.9, 5, fx + o.door * 0.08, y0 + 3.6, o.z, 0x2a4a6a));                   // sign board, left blank
    parts.push(box(3, 0.15, 5, fx + o.door * 1.5, y0 + 0.08, o.z, 0x9a9a9a));                     // the step and forecourt
    colliders.push([o.x, o.z, o.w / 2, o.d / 2, H]);
    footprints.push([o.x, o.z, o.w / 2 + 2, o.d / 2 + 2]);
    doors.push([fx + o.door * 2.2, o.z]);
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
  mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  return { group, colliders, footprints, doors };
}
