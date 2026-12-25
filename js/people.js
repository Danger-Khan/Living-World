// Imaad's six people (man, woman, boy, girl, old man, old woman), made light and cut at the joints.
//
// tools/people_build.py takes his models from my-models/, keeps about 1,100 to 1,800 triangles of
// each, and cuts every body into the pieces the walking code moves: torso, upper and lower legs,
// upper and lower arms, hands and head, plus a pakol cap, a beard and a dupatta that can be shown or
// hidden. Each piece's corners are stored relative to its joint, with the joint positions
// (hip, knee, shoulder, elbow, wrist, neck) of that body in models/people/people.json.
//
// Each kind of person is ONE instanced mesh: the shader looks up where every piece of every person
// is from a small texture (three rows of a matrix per piece), and the colour of each kind of cloth
// (skin, shirt, trousers, hair, shoes, cap, dupatta, waistcoat) per person, so 300 people take six
// draw calls and every one is dressed differently.
import * as THREE from 'three';
import { anatomyMaterial } from './anatomy.js';

export const VARIANTS = ['man', 'woman', 'boy', 'girl', 'old_man', 'old_woman'];

export async function loadPeople(base = 'models/people/') {
  const [meta, bin] = await Promise.all([fetch(base + 'people.json').then((r) => r.json()), fetch(base + 'people.bin').then((r) => r.arrayBuffer())]);
  return { meta, bin };
}

// a mesh per kind of person, each able to draw up to n of them
export function buildPeople(data, n, group) {
  const { meta, bin } = data, NSEG = Object.keys(meta.segments).length, NCLS = Object.keys(meta.classes).length;
  const W = NSEG * 3 + NCLS;                                   // texels per person: 3 per piece, 1 per colour
  const out = { NSEG, NCLS, W, seg: meta.segments, cls: meta.classes, v: {} };
  for (const name of VARIANTS) {
    const e = meta.variants[name];
    const f = (k, c) => new Float32Array(bin, e[k], e.verts * c);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(f('pos', 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(f('nrm', 3), 3));
    const sh = f('shade', 1), col = new Float32Array(e.verts * 3);
    for (let i = 0; i < e.verts; i++) col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = sh[i];
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSeg', new THREE.BufferAttribute(f('seg', 1), 1));
    g.setAttribute('aCls', new THREE.BufferAttribute(f('cls', 1), 1));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, e.index, e.tris * 3), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const data = new Float32Array(W * n * 4);
    const tex = new THREE.DataTexture(data, W, n, THREE.RGBAFormat, THREE.FloatType);
    tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
    const mat = skinned(anatomyMaterial({ sss: 0.25 }), tex, NSEG);
    const mesh = new THREE.InstancedMesh(g, mat, n);
    mesh.customDepthMaterial = skinned(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), tex, NSEG);
    mesh.frustumCulled = false; mesh.castShadow = true; mesh.count = 0; mesh.layers.set(1); mesh.name = 'people_' + name;
    group.add(mesh);
    out.v[name] = { name, mesh, tex, data, dims: e.dims, tris: e.tris, W, NSEG, list: [], slots: [] };
  }
  return out;
}

// the vertex shader moves each corner by its piece's matrix and colours it by its kind of cloth
function skinned(mat, tex, nseg) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    sh.uniforms.uBones = { value: tex };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
uniform highp sampler2D uBones; attribute float aSeg; attribute float aCls;`)
      .replace('void main() {', `void main() {
  int pid = gl_InstanceID, ps = int(aSeg + 0.5) * 3;
  vec4 r0 = texelFetch(uBones, ivec2(ps, pid), 0), r1 = texelFetch(uBones, ivec2(ps + 1, pid), 0), r2 = texelFetch(uBones, ivec2(ps + 2, pid), 0);
  mat4 pBone = mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
  vec3 pCol = texelFetch(uBones, ivec2(${nseg * 3} + int(aCls + 0.5), pid), 0).rgb;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  transformed = (pBone * vec4(transformed, 1.0)).xyz;`);
    if (sh.vertexShader.includes('#include <beginnormal_vertex>')) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  objectNormal = mat3(pBone) * objectNormal;`);
    if (sh.vertexShader.includes('#include <color_vertex>')) sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
  vColor.rgb *= pCol;`);
    else sh.vertexShader = sh.vertexShader.replace('vec3 pCol =', 'vec3 pColUnused =');
  };
  const key = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (key ? key() : '') + '|people';
  return mat;
}

// write one piece's matrix (a THREE.Matrix4) for person slot i
export function setBone(V, i, seg, m) {
  const d = V.data, o = (i * V.W + seg * 3) * 4, e = m.elements;
  d[o] = e[0]; d[o + 1] = e[4]; d[o + 2] = e[8]; d[o + 3] = e[12];
  d[o + 4] = e[1]; d[o + 5] = e[5]; d[o + 6] = e[9]; d[o + 7] = e[13];
  d[o + 8] = e[2]; d[o + 9] = e[6]; d[o + 10] = e[10]; d[o + 11] = e[14];
}
export function hideBone(V, i, seg) { const d = V.data, o = (i * V.W + seg * 3) * 4; d.fill(0, o, o + 12); }
export function setColour(V, i, cls, c) { const o = (i * V.W + V.NSEG * 3 + cls) * 4, d = V.data; d[o] = c.r; d[o + 1] = c.g; d[o + 2] = c.b; d[o + 3] = 1; }
