include <lib.scad>
// Imaad's parametric tree collection, kept as he wrote it, in metres (his units x 0.1).
// Trunks are wood, canopies and fronds leaf / leaflight. One model per tree.
S = 0.1;

if (model == "tree_pine")    scale(S) pine_tree();
if (model == "tree_round")   scale(S) round_tree();
if (model == "tree_palm")    scale(S) palm_tree();
if (model == "tree_lowpoly") scale(S) lowpoly_tree();

// 1) pine / conifer: tapered trunk and overlapping cone tiers
module pine_tree(trunk_h = 18, tiers = 4, tier_h = 22, base_r = 26) {
  P("wood") cylinder(h = trunk_h, r1 = 4.5, r2 = 3.2, $fn = 8);
  P("leaf") for (i = [0 : tiers - 1]) {
    z = trunk_h - 4 + i * (tier_h * 0.62);
    r = base_r * (1 - i * 0.22);
    translate([0, 0, z]) cylinder(h = tier_h, r1 = r, r2 = 0, $fn = 14);
  }
}

// 2) round / deciduous: trunk and a cluster of overlapping spheres
module round_tree() {
  P("wood") cylinder(h = 38, r1 = 6, r2 = 3.5, $fn = 8);
  P("leaf") {
    translate([  0,   0, 62]) sphere(r = 26, $fn = 14);
    translate([-16,   8, 55]) sphere(r = 17, $fn = 12);
    translate([-10, -14, 48]) sphere(r = 14, $fn = 10);
  }
  P("leaflight") {
    translate([ 18,   6, 52]) sphere(r = 18, $fn = 12);
    translate([  4, -18, 54]) sphere(r = 16, $fn = 12);
    translate([ 14, -12, 46]) sphere(r = 13, $fn = 10);
  }
}

// 3) palm: curved trunk as a hull of stacked spheres along a sine curve, fronds from the top
module palm_tree() {
  segs = 14;
  P("wood") for (i = [0 : segs - 1]) {
    t0 = i / segs; t1 = (i + 1) / segs;
    x0 = 7 * sin(t0 * 3.2 * 180 / PI); x1 = 7 * sin(t1 * 3.2 * 180 / PI);
    hull() {
      translate([x0, 0, t0 * 95]) sphere(r = 5.0 - t0 * 1.6, $fn = 6);
      translate([x1, 0, t1 * 95]) sphere(r = 5.0 - t1 * 1.6, $fn = 6);
    }
  }
  P("leaf") translate([7 * sin(3.2 * 180 / PI), 0, 95])
    for (a = [0 : 45 : 315]) rotate([0, 0, a]) rotate([0, 20, 0]) palm_frond();
}
module palm_frond() {
  for (i = [0 : 9]) {
    t = i / 9;
    translate([t * 34, 0, -12 * t * t]) scale([1, 1, 0.35]) sphere(r = 4.2 - t * 3.2, $fn = 6);
  }
}

// 4) low-poly: faceted hexagonal trunk and faceted canopy
module lowpoly_tree() {
  P("wood") rotate([0, 0, 30]) cylinder(h = 32, r1 = 6, r2 = 4, $fn = 6);
  P("leaf") {
    translate([  0,   0, 62]) sphere(r = 26, $fn = 8);
    translate([ 16,   6, 52]) sphere(r = 16, $fn = 8);
    translate([-14,  -4, 50]) sphere(r = 15, $fn = 8);
  }
}
