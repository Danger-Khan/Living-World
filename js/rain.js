import * as THREE from 'three';
// Rain streaks that follow the camera and slant with the wind.
export class Rain {
  constructor(n = 4000) {
    const g = new THREE.BufferGeometry(); const p = new Float32Array(n * 6);
    this.n = n; this.seed = Array.from({ length: n }, () => [Math.random() * 120 - 60, Math.random() * 60, Math.random() * 120 - 60, 0.7 + Math.random() * 0.6]);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xaab4c4, transparent: true, opacity: 0.0, depthWrite: false }));
    this.mesh.frustumCulled = false; this.mesh.layers.set(1); this.t = 0;
  }
  update(dt, cam, wx, wind) {
    const amt = wx.rain; this.mesh.visible = amt > 0.02; if (!this.mesh.visible) return;
    this.t += dt; const p = this.mesh.geometry.attributes.position.array, fall = 9;
    const count = Math.floor(this.n * Math.min(1, amt));
    const wx2 = wind.x * wind.z * 3, wz2 = wind.y * wind.z * 3;
    for (let i = 0; i < this.n; i++) {
      const s = this.seed[i], o = i * 6;
      if (i >= count) { p[o] = p[o + 3] = 1e5; continue; }
      const y = 60 - ((this.t * fall * s[3] * 2 + s[1]) % 60);
      const x = cam.position.x + s[0] + wx2 * (60 - y) * 0.1, z = cam.position.z + s[2] + wz2 * (60 - y) * 0.1;
      const yy = cam.position.y - 25 + y;
      p[o] = x; p[o + 1] = yy; p[o + 2] = z; p[o + 3] = x - wx2 * 0.25; p[o + 4] = yy + 1.4; p[o + 5] = z - wz2 * 0.25;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.material.opacity = 0.35 + 0.3 * amt;
  }
}
