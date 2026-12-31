import * as THREE from 'three';
// Drawing only what can be seen, for things that stand still and are drawn many times from one
// model (the OpenSCAD props: barns, wells, carts...). Each frame the copies in view and within
// reach (inside the haze) are packed to the front of the mesh's list and only those are drawn.
// A margin round the view keeps the shadows of things just outside it.
export function makeCuller() {
  const sets = [], fr = new THREE.Frustum(), m4 = new THREE.Matrix4(), sph = new THREE.Sphere(), v = new THREE.Vector3();
  const stats = { shown: 0, total: 0 };
  return {
    stats,
    // maxDist: metres from the camera beyond which the copies are not drawn
    // bySize: small things go sooner than maxDist (props); trees pass false and keep maxDist
    add(im, maxDist = 450, bySize = true) {
      if (!im.isInstancedMesh || im.count < 2) return;
      im.geometry.computeBoundingSphere();
      const n = im.count, mats = im.instanceMatrix.array.slice(0, n * 16), cols = im.instanceColor ? im.instanceColor.array.slice(0, n * 3) : null;
      const pos = new Float32Array(n * 3), rad = new Float32Array(n), g = im.geometry.boundingSphere;
      for (let i = 0; i < n; i++) { m4.fromArray(mats, i * 16); v.copy(g.center).applyMatrix4(m4); pos.set([v.x, v.y, v.z], i * 3); rad[i] = g.radius * m4.getMaxScaleOnAxis(); }
      im.frustumCulled = false; // its own copies are culled here instead
      sets.push({ im, n, mats, cols, pos, rad, maxDist, bySize });
      im.userData.ownRehome = true;
    },
    rehome(Tof) { for (const S of sets) for (let i = 0; i < S.n; i++) { const T = Tof(S.pos[i * 3], S.pos[i * 3 + 2]), o = i * 16;
      if (T) { S.pos[i * 3] += T[0]; S.pos[i * 3 + 2] += T[1]; S.mats[o + 12] += T[0]; S.mats[o + 14] += T[1]; } else { S.pos[i * 3] = S.pos[i * 3 + 2] = 1e6; } } },
    update(cam) {
      cam.updateMatrixWorld(); fr.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const c = cam.position; stats.shown = 0; stats.total = 0;
      for (const S of sets) {
        const A = S.im.instanceMatrix.array, C = S.im.instanceColor?.array; let k = 0;
        for (let i = 0; i < S.n; i++) {
          const x = S.pos[i * 3], y = S.pos[i * 3 + 1], z = S.pos[i * 3 + 2], d2 = (x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2, md = (S.bySize ? Math.min(S.maxDist, 40 + S.rad[i] * 70) : S.maxDist + Math.max(0, c.y) * 1.2) + S.rad[i]; // from high up the haze is further off (as for the trees' own far copies) // small things go sooner: a 1.5 m cart is drawn to about 150 m, where it is a few pixels
          if (d2 > md * md) continue;
          sph.center.set(x, y, z); sph.radius = S.rad[i] + 20;
          if (!fr.intersectsSphere(sph)) continue;
          if (k !== i || S.im.count !== S.n) { A.set(S.mats.subarray(i * 16, i * 16 + 16), k * 16); if (C) C.set(S.cols.subarray(i * 3, i * 3 + 3), k * 3); }
          k++;
        }
        S.im.count = k; S.im.visible = k > 0; S.im.instanceMatrix.needsUpdate = true; if (C) S.im.instanceColor.needsUpdate = true;
        stats.shown += k; stats.total += S.n;
      }
    },
  };
}
