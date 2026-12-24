include <lib.scad>
// Wild and park trees for Living World, our own designs (no copied models or textures).
// Low-poly style: a branching trunk you can see under the crown, faceted leaf clumps made as
// hulls of a few coarse spheres, and few triangles. Every tree has a far version ("_far") with
// fewer facets for when it is more than about 90 m from the camera.
// Parts: bark (brown trunk), bark_birch (white trunk), leaf / leaflight (broadleaf clumps),
// leaf_dark (conifer needles), cream (the cut face of stumps and logs).
// Units are metres, z up, origin at the foot of the trunk.

if (model == "tree_oak")          oak(0);
if (model == "tree_oak_far")      oak(1);
if (model == "tree_tall")         tall(0);
if (model == "tree_tall_far")     tall(1);
if (model == "tree_spread")       spread(0);
if (model == "tree_spread_far")   spread(1);
if (model == "tree_layered")      layered(0);
if (model == "tree_layered_far")  layered(1);
if (model == "tree_birch")        birch(0);
if (model == "tree_birch_far")    birch(1);
if (model == "tree_weeping")      weeping(0);
if (model == "tree_weeping_far")  weeping(1);
if (model == "tree_bare")         bare(0);
if (model == "tree_bare_far")     bare(1);
if (model == "tree_stump")        stump();
if (model == "tree_log")          fallen_log();

// a tapering limb from p1 to p2: the hull of two coarse balls
module limb(p1, p2, r1, r2, fn = 6) { hull() { translate(p1) sphere(r1, $fn = fn); translate(p2) sphere(r2, $fn = fn); } }
// a faceted clump of leaves: the hull of three coarse balls round c, each a little off-centre
module clump(c, r, seed, lod = 0) {
  o = rands(-0.45, 0.45, 9, seed);
  if (lod) translate(c) scale([1, 1, 0.8]) sphere(r * 1.1, $fn = 5);
  else hull() for (k = [0 : 2]) translate(c + [o[k * 3] * r, o[k * 3 + 1] * r, o[k * 3 + 2] * r * 0.6]) sphere(r * 0.78, $fn = 6);
}

// 1) oak-like broadleaf: a short trunk that forks into three limbs, a clump on each and one on top
module oak(lod) {
  top = [0, 0, 3.0];
  ends = [[2.1, 0.4, 5.0], [-1.6, 1.5, 5.4], [-0.3, -2.0, 4.8]];
  P("bark") {
    limb([0, 0, 0], top, 0.42, 0.3, lod ? 4 : 6);
    for (e = ends) limb(top, e, 0.24, 0.1, lod ? 4 : 5);
    limb(top, [0.2, 0.1, 6.0], 0.22, 0.1, lod ? 4 : 5);
  }
  P("leaf") { clump(ends[0] + [0.3, 0, 0.5], 1.9, 11, lod); clump(ends[1] + [-0.3, 0.2, 0.5], 1.8, 12, lod); clump([0.2, 0.1, 6.7], 2.2, 14, lod); }
  P("leaflight") clump(ends[2] + [0, -0.3, 0.4], 1.7, 13, lod);
}

// 2) tall, slender broadleaf: a straight trunk with two storeys of small clumps
module tall(lod) {
  P("bark") {
    limb([0, 0, 0], [0.2, 0, 7.5], 0.3, 0.12, lod ? 4 : 6);
    limb([0.1, 0, 3.6], [1.4, 0.3, 4.8], 0.12, 0.06, lod ? 4 : 5);
    limb([0.15, 0, 5.0], [-1.2, -0.6, 6.1], 0.11, 0.05, lod ? 4 : 5);
  }
  P("leaf") { clump([1.6, 0.3, 5.1], 1.2, 21, lod); clump([0.25, 0, 8.3], 1.4, 23, lod); }
  P("leaflight") { clump([-1.3, -0.6, 6.4], 1.2, 22, lod); if (!lod) clump([0.4, 0.8, 7.0], 0.9, 24, 0); }
}

// 3) spreading shade tree with a crooked trunk and a wide flat crown, like a village shade tree
module spread(lod) {
  bend = [0.8, 0.2, 2.4];
  ends = [[3.2, 0.6, 4.2], [-2.6, 1.4, 4.4], [0.4, -2.9, 4.0], [0.6, 2.8, 4.6]];
  P("bark") {
    limb([0, 0, 0], bend, 0.5, 0.36, lod ? 4 : 6);
    for (e = ends) limb(bend, e, 0.24, 0.09, lod ? 4 : 5);
  }
  P("leaf") for (i = [0 : 3]) translate([0, 0, 0.3]) scale([1.25, 1.25, 0.62]) clump(ends[i] * 0.8 + [0, 0, 0.4], 1.9, 31 + i, lod);
  P("leaflight") translate([0, 0, 0.3]) scale([1.3, 1.3, 0.6]) clump([0.6, 0.2, 4.4 * 1.55], 1.8, 36, lod);
}

// 4) layered pine: a visible trunk under flattened tiers that shrink towards the top
module layered(lod) {
  n = lod ? 4 : 6;
  P("bark") cylinder(h = 3.2, r1 = 0.32, r2 = 0.2, $fn = lod ? 4 : 6);
  P("leaf_dark") for (i = [0 : n - 1]) {
    t = i / n;
    translate([0, 0, 1.6 + t * 6.6]) rotate([0, 0, i * 23]) cylinder(h = 2.0 - t * 0.6, r1 = 2.8 * (1 - t * 0.78), r2 = 0.25, $fn = lod ? 5 : 7);
  }
}

// 5) birch: a slender white trunk, a few thin limbs and small light clumps
module birch(lod) {
  P("bark_birch") {
    limb([0, 0, 0], [0.3, 0.1, 8.0], 0.18, 0.06, lod ? 4 : 6);
    limb([0.15, 0.05, 4.2], [1.3, 0.4, 5.9], 0.07, 0.03, 4);
    limb([0.2, 0.06, 5.4], [-1.0, -0.3, 6.9], 0.06, 0.03, 4);
  }
  P("leaflight") { clump([1.4, 0.4, 6.2], 1.1, 51, lod); clump([-1.0, -0.3, 7.2], 1.0, 52, lod); clump([0.3, 0.1, 8.4], 1.2, 53, lod); if (!lod) clump([0.7, -0.6, 7.0], 0.8, 54, 0); }
}

// 6) weeping tree: arching limbs with long clumps hanging from their tips
module weeping(lod) {
  top = [0, 0, 3.4];
  ends = [[2.4, 0, 4.6], [-1.2, 2.1, 4.8], [-1.2, -2.1, 4.5]];
  P("bark") {
    limb([0, 0, 0], top, 0.4, 0.26, lod ? 4 : 6);
    for (e = ends) limb(top, e, 0.18, 0.08, lod ? 4 : 5);
  }
  P("leaf") for (i = [0 : 2]) translate(ends[i] * 1.05 + [0, 0, -1.3]) scale([0.75, 0.75, 1.9]) clump([0, 0, 0], 1.3, 61 + i, lod);
  P("leaflight") translate([0, 0, 4.9]) scale([1, 1, 1.3]) clump([0, 0, 0], 1.6, 64, lod);
}

// 7) bare tree: branches only, for dry ground and winter
module bare(lod) {
  P("bark") {
    limb([0, 0, 0], [0.2, 0, 3.0], 0.34, 0.2, lod ? 4 : 6);
    twig([0.2, 0, 3.0], 0, 0.2, 2.2, lod ? 1 : 2, 71);
  }
}
module twig(p, a, r, len, depth, seed) {
  q = rands(-1, 1, 6, seed);
  for (k = [0 : 2]) let(az = a + k * 120 + q[k] * 30, el = 38 + q[k + 3] * 14, e = p + len * [cos(el) * cos(az), cos(el) * sin(az), sin(el)]) {
    limb(p, e, r, r * 0.55, 4);
    if (depth > 0) twig(e, az, r * 0.55, len * 0.62, depth - 1, seed + k * 7 + 1);
  }
}

// 8) stump: a sawn stump with a pale cut face and roots spreading into the ground
module stump() {
  P("bark") {
    cylinder(h = 0.55, r1 = 0.48, r2 = 0.4, $fn = 7);
    for (a = [0 : 72 : 288]) rotate([0, 0, a + 20]) limb([0.25, 0, 0.18], [0.85, 0, -0.05], 0.14, 0.05, 4);
  }
  P("cream") translate([0, 0, 0.55]) cylinder(h = 0.02, r = 0.38, $fn = 7);
}

// 9) fallen log: a trunk lying on the ground with a broken branch and a sawn end
module fallen_log() {
  P("bark") {
    rotate([0, 90, 0]) translate([-0.32, 0, -2.2]) cylinder(h = 4.4, r1 = 0.34, r2 = 0.27, $fn = 7);
    limb([0.6, 0.1, 0.5], [1.2, 0.5, 1.1], 0.1, 0.05, 4);
    limb([-1.0, -0.1, 0.45], [-1.5, -0.6, 0.62], 0.08, 0.04, 4);
  }
  P("cream") translate([2.2, 0, 0.32]) rotate([0, 90, 0]) cylinder(h = 0.02, r = 0.25, $fn = 7);
}
