// Setting the places down in the country (js/worldmap.js). Everything is built where it was designed,
// then moved here: each piece goes by the cluster its design point lies in (world = design + T), and
// what lies in no cluster's region is left out.
//  - placeGroup: a whole module that lies in one cluster moves as a group (its own animation stays local)
//  - rehomeStatic: still meshes and instanced meshes, once: their points (or copies) move in place, so
//    they stay one draw call; a triangle whose corners fall in different clusters is dropped
//  - Dyn: things the places move every frame (people, animals, vehicles, ships) move over just for the
//    drawing and back after it, so every module keeps working in its own design layout
import * as THREE from 'three';
import { clusterOfDesign as cod0 } from './worldmap.js';
const clusterOfDesign = (x, z) => { const c = cod0(x, z); return c && c.id === 'bal' ? null : c; }; // (the base's group moves whole; farm things and trees round it in the design layout stay out)
const clusterAny = cod0;

const v = new THREE.Vector3(), m4 = new THREE.Matrix4(), m3 = new THREE.Matrix3();
export const Tof = (x, z) => { const c = clusterOfDesign(x, z); return c ? c.T : null; };
export const TofAll = (x, z) => { const c = clusterAny(x, z); return c ? c.T : null; }; // (people and animals: the soldiers at the base too)
const FAR = 1e6; // where left-out copies go (never near the camera)

export function placeGroup(g, T) { g.position.x += T[0]; g.position.z += T[1]; g.updateMatrixWorld(true); }

// shift an array of 4x4 matrices (n of them) in place; left-out ones go far away
export function rehomeMats(mats, n, also) {
  for (let i = 0; i < n; i++) {
    const o = i * 16, T = Tof(mats[o + 12], mats[o + 14]);
    if (T) { mats[o + 12] += T[0]; mats[o + 14] += T[1]; } else { mats[o + 12] = FAR; mats[o + 14] = FAR; }
    if (also) also(i, T);
  }
}

export function shiftObject(o, T) {
  const d = o.parent ? localT(o.parent, T) : new THREE.Vector3(T[0], 0, T[1]);
  if (o.matrixAutoUpdate) o.position.add(d); else { o.position.add(d); o.matrix.elements[12] += d.x; o.matrix.elements[13] += d.y; o.matrix.elements[14] += d.z; o.matrixWorldNeedsUpdate = true; }
}
// a direction in world (T) as the object's local axes see it
function localT(o, T) {
  m3.setFromMatrix4(o.matrixWorld).invert();
  return v.set(T[0], 0, T[1]).applyMatrix3(m3).clone();
}

export function rehomeStatic(root, skip) {
  root.updateMatrixWorld(true);
  const seen = new Set(), stats = { meshes: 0, dropped: 0, hidden: 0 }, shifts = [];
  const list = [];
  root.traverse((o) => { if (skip && skip(o)) return; if (o.isMesh || o.isPoints || o.isLine || o.isLight || o.isSprite) list.push(o); });
  const skipTree = new Set(); root.traverse((o) => { if (skip && skip(o)) o.traverse((d) => skipTree.add(d)); });
  for (const o of list) {
    if (skipTree.has(o) || o.userData.rehomed) continue;
    o.userData.rehomed = true;
    if (o.isLight || o.isSprite) { o.getWorldPosition(v); const T = Tof(v.x, v.z); if (!T) { o.visible = false; stats.hidden++; continue; } o.position.add(o.parent ? localT(o.parent, T) : new THREE.Vector3(T[0], 0, T[1])); continue; }
    if (o.isSkinnedMesh) { o.getWorldPosition(v); const T = Tof(v.x, v.z); if (T) o.position.add(localT(o.parent, T)); else o.visible = false; continue; }
    if (o.isInstancedMesh) {
      const A = o.instanceMatrix.array, n = o.count, W = o.matrixWorld;
      const Wi = new THREE.Matrix4().copy(W).invert();
      for (let i = 0; i < n; i++) {
        m4.fromArray(A, i * 16); v.setFromMatrixPosition(m4).applyMatrix4(W);
        const T = Tof(v.x, v.z);
        if (T) { v.x += T[0]; v.z += T[1]; } else { v.set(FAR, 0, FAR); }
        v.applyMatrix4(Wi); A[i * 16 + 12] = v.x; A[i * 16 + 13] = v.y; A[i * 16 + 14] = v.z;
      }
      o.instanceMatrix.needsUpdate = true; o.boundingSphere = null; o.frustumCulled = false; stats.meshes++; continue;
    }
    let g = o.geometry; if (!g || !g.attributes.position) continue;
    const P0 = g.attributes.position, n0 = P0.count, W0 = o.matrixWorld, cl0 = new Array(n0); let one = true;
    for (let i = 0; i < n0; i++) { v.fromBufferAttribute(P0, i).applyMatrix4(W0); cl0[i] = clusterOfDesign(v.x, v.z); if (cl0[i] !== cl0[0]) one = false; }
    if (one) { // all in one cluster (or none): the object moves as a whole, so anything that turns it keeps its pivot
      const c = cl0[0]; if (!c) { o.visible = false; stats.hidden++; continue; }
      if (c.T[0] || c.T[1]) { shifts.push([o, c.T]); }
      stats.meshes++; continue;
    }
    if (seen.has(g)) { g = o.geometry = g.clone(); } seen.add(g);
    const P = g.attributes.position, n = P.count, W = o.matrixWorld, Wi = new THREE.Matrix4().copy(W).invert();
    const cl = cl0;
    for (let i = 0; i < n; i++) { const c = cl[i]; if (!c) continue; v.fromBufferAttribute(P, i).applyMatrix4(W); v.x += c.T[0]; v.z += c.T[1]; v.applyMatrix4(Wi); P.setXYZ(i, v.x, v.y, v.z); }
    // drop triangles (or line pieces) whose corners lie in different clusters or in none
    const per = o.isPoints ? 1 : o.isLine ? (o.isLineSegments ? 2 : 0) : 3;
    if (per === 3 || per === 2) {
      if (g.index) {
        const I = g.index.array, keep = [];
        for (let i = 0; i + per <= I.length; i += per) { const c0 = cl[I[i]]; let ok = !!c0; for (let k = 1; k < per; k++) if (cl[I[i + k]] !== c0) ok = false; if (ok) for (let k = 0; k < per; k++) keep.push(I[i + k]); else stats.dropped++; }
        g.setIndex(keep);
      } else {
        for (let i = 0; i + per <= n; i += per) { const c0 = cl[i]; let ok = !!c0; for (let k = 1; k < per; k++) if (cl[i + k] !== c0) ok = false;
          if (!ok) { stats.dropped++; for (let k = 0; k < per; k++) P.setXYZ(i + k, 0, -1e4, 0); } }
      }
    } else if (per === 1) { for (let i = 0; i < n; i++) if (!cl[i]) P.setXYZ(i, 0, -1e4, 0); }
    else if (cl.some((c) => c !== cl[0])) o.visible = false; // a line strip across clusters: left out
    P.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox(); stats.meshes++;
  }
  // whole objects: moved last, and not twice (a mesh inside one that moved went with it)
  const moved = new Set();
  for (const [o, T] of shifts) {
    let p = o.parent, carried = false; while (p) { if (moved.has(p)) { carried = true; break; } p = p.parent; } if (carried) continue;
    shiftObject(o, T); moved.add(o); o.traverse((d) => { d.userData.rehomed = true; });
  }
  root.updateMatrixWorld(true);
  return stats;
}

// things moved every frame: shifted over for the drawing, back after it
export function makeDyn() {
  const objs = [], ims = [];
  return {
    add(o) { if (!o) return; if (o.isInstancedMesh) ims.push({ im: o, save: null }); else objs.push({ o, save: new THREE.Vector3(), vis: true }); },
    addTree(root) { if (!root) return; const kids = []; root.traverse((o) => { if (o.isInstancedMesh) kids.push(o); }); kids.forEach((k) => this.add(k));
      for (const c of root.children) if (!c.isInstancedMesh) this.add(c); },
    shift() {
      for (const r of objs) { const o = r.o; r.save.copy(o.position); r.vis = o.visible; r.m = null; if (!o.visible) continue;
        if (!o.matrixAutoUpdate) { o.updateMatrixWorld(); r.m = o.matrix.elements.slice(12, 15); }
        o.getWorldPosition(v); const T = TofAll(v.x, v.z);
        if (!T) { o.visible = false; continue; } if (T[0] || T[1]) shiftObject(o, T); }
      for (const r of ims) { const im = r.im, n = im.count, A = im.instanceMatrix.array; if (!im.visible || !n) continue;
        if (!r.save || r.save.length < A.length) r.save = new Float32Array(A.length);
        r.save.set(A.subarray(0, n * 16)); r.n = n;
        im.updateWorldMatrix(true, false); const id = isIdentityLinear(im.matrixWorld);
        for (let i = 0; i < n; i++) { const o = i * 16; let x = A[o + 12], z = A[o + 14];
          if (!id) { v.set(x, A[o + 13], z).applyMatrix4(im.matrixWorld); x = v.x; z = v.z; }
          const T = TofAll(x, z);
          if (!T) { for (let k = 0; k < 12; k++) A[o + k] = 0; continue; }
          if (T[0] || T[1]) { if (id) { A[o + 12] += T[0]; A[o + 14] += T[1]; } else { const d = localT(im, T); A[o + 12] += d.x; A[o + 13] += d.y; A[o + 14] += d.z; } } }
        im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; }
    },
    unshift() {
      for (const r of objs) { r.o.position.copy(r.save); r.o.visible = r.vis; if (r.m) { const e = r.o.matrix.elements; e[12] = r.m[0]; e[13] = r.m[1]; e[14] = r.m[2]; r.o.matrixWorldNeedsUpdate = true; } }
      for (const r of ims) if (r.n) { r.im.instanceMatrix.array.set(r.save.subarray(0, r.n * 16)); r.im.instanceMatrix.needsUpdate = true; r.n = 0; }
    },
  };
}
function isIdentityLinear(M) { const e = M.elements; return Math.abs(e[0] - 1) < 1e-6 && Math.abs(e[5] - 1) < 1e-6 && Math.abs(e[10] - 1) < 1e-6 && Math.abs(e[1]) + Math.abs(e[2]) + Math.abs(e[4]) + Math.abs(e[6]) + Math.abs(e[8]) + Math.abs(e[9]) < 1e-6; }
