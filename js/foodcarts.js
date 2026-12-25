// Food carts: Imaad's food cart model (a light copy, models/glb/food_cart.glb, about 3,000 triangles),
// one copy at each street corner the city found (city.places.carts) and in front of shops in the village
// bazaar (village.bazaar.cartSpots). Each group of carts is two instanced meshes (the cart, and its
// lantern, which glows from dusk until the carts close), drawn only when the camera is near.
// The sellers and the buyers are people (js/behaviours/human_common.js, role 'vendor').
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const SETTINGS = {
  DRAW_M: 260,              // a group of carts is drawn when the camera is closer than this to any of them
  LIT_FROM: 17.5, LIT_TO: 23, // the lantern is lit in the evening, while the sellers are still out
};

export function buildFoodCarts(W, city, village, opts = {}) {
  const K = SETTINGS, group = new THREE.Group(); group.name = 'foodCarts';
  const sets = [city?.places?.carts || [], village?.bazaar?.cartSpots || []].filter((s) => s.length);
  const all = sets.flat(), groups = [];
  const body = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0, side: THREE.DoubleSide });
  const glow = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: 0xffa040, emissiveIntensity: 0 });
  const ready = new GLTFLoader().loadAsync((opts.root || './') + 'models/glb/food_cart.glb').then((gl) => {
    const parts = [], lamp = [];
    gl.scene.updateMatrixWorld(true);
    gl.scene.traverse((o) => { if (!o.isMesh) return; const g = o.geometry.clone().applyMatrix4(o.matrixWorld); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
      (o.name === 'Lantern' ? lamp : parts).push(g); });
    const gBody = mergeGeometries(parts), gLamp = lamp.length ? mergeGeometries(lamp) : null;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    for (const set of sets) {
      const a = new THREE.InstancedMesh(gBody, body, set.length), b = gLamp ? new THREE.InstancedMesh(gLamp, glow, set.length) : null;
      set.forEach((c, i) => { q.setFromAxisAngle(up, c.ry); m.compose(new THREE.Vector3(c.x, c.y ?? W.h(c.x, c.z), c.z), q, one); a.setMatrixAt(i, m); b?.setMatrixAt(i, m); });
      a.castShadow = true; a.receiveShadow = true; a.name = 'foodCartBodies'; group.add(a); a.computeBoundingSphere();
      if (b) { b.name = 'foodCartLanterns'; group.add(b); b.computeBoundingSphere(); }
      groups.push({ set, meshes: [a, b].filter(Boolean) });
    }
  });
  function update(hour, cam) {
    const lit = hour >= K.LIT_FROM && hour < K.LIT_TO;
    glow.emissiveIntensity = lit ? 2.2 : 0;
    for (const G of groups) {
      const near = !cam || G.set.some((c) => (c.x - cam.x) ** 2 + (c.z - cam.z) ** 2 < K.DRAW_M * K.DRAW_M);
      for (const M of G.meshes) M.visible = near;
    }
  }
  return { group, ready, update, carts: all, lit: () => glow.emissiveIntensity > 0 };
}
