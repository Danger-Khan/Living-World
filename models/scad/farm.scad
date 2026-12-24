include <lib.scad>
// Farm buildings and props, in the spirit of a storybook farm.

module barn() { // red barn with a gambrel roof, white trim, big X-braced doors and a hay loft
  w = 9; d = 12; h = 4.2;
  P("stone") B(w + 0.3, d + 0.3, 0.35, 0, 0, -0.1);
  P("red") B(w, d, h, 0, 0, 0.25);
  // gambrel ends (front and back) and the roof shell over them, ridge along Y
  for (s = [-1, 1]) P("red") translate([0, s * (d / 2 - 0.15), h + 0.25]) rotate([90, 0, 0]) linear_extrude(0.3, center = true)
    polygon([[-w / 2, 0], [w / 2, 0], [w / 2 - 0.9, 1.6], [0, 3.0], [-w / 2 + 0.9, 1.6]]);
  P("roof") translate([0, 0, h + 0.25]) rotate([90, 0, 0]) linear_extrude(d + 0.8, center = true) difference() {
    polygon([[-w / 2 - 0.4, -0.25], [-w / 2 + 0.72, 1.78], [0, 3.25], [w / 2 - 0.72, 1.78], [w / 2 + 0.4, -0.25]]);
    polygon([[-w / 2 - 0.1, -0.26], [-w / 2 + 0.92, 1.58], [0, 3.0], [w / 2 - 0.92, 1.58], [w / 2 + 0.1, -0.26]]);
  }
  P("roof") B(0.3, d + 0.9, 0.2, 0, 0, h + 3.2);
  // white trim on corners and eaves
  P("white") { for (x = [-1, 1], y = [-1, 1]) B(0.22, 0.22, h, x * w / 2, y * d / 2, 0.25);
               for (y = [-1, 1]) B(w + 0.1, 0.2, 0.2, 0, y * (d / 2 + 0.06), h + 0.15); }
  // big doors with X braces
  for (s = [-1, 1]) {
    P("red") B(1.9, 0.12, 3.0, s * 1.0, -d / 2 - 0.08, 0.25);
    P("white") { B(1.9, 0.14, 0.14, s * 1.0, -d / 2 - 0.12, 0.25); B(1.9, 0.14, 0.14, s * 1.0, -d / 2 - 0.12, 3.1);
                 B(0.14, 0.14, 3.0, s * 1.0 + s * 0.88, -d / 2 - 0.12, 0.25); B(0.14, 0.14, 3.0, s * 0.06, -d / 2 - 0.12, 0.25);
                 for (a = [56, -56]) translate([s * 1.0, -d / 2 - 0.14, 1.75]) rotate([0, a, 0]) B(0.12, 0.08, 3.4, 0, 0, -1.7); }
  }
  // hay loft door and hay peeking out
  P("white") B(1.5, 0.12, 1.3, 0, -d / 2 - 0.1, h + 0.9);
  P("dark") B(1.2, 0.1, 1.0, 0, -d / 2 - 0.12, h + 1.05);
  P("straw") B(1.0, 0.3, 0.35, 0, -d / 2 - 0.15, h + 1.05);
  for (y = [-3, 0, 3]) for (s = [-1, 1]) windowX(s * w / 2, y, 1.6, 0.8, 0.8, s);
}
module silo() { // grain silo: ribbed steel tube, domed cap, ladder with hoops
  P("metal") Cy(2.0, 8, 0, 0, 0, fn = 28);
  P("trim") for (z = [0.9 : 1.2 : 7.5]) Cy(2.04, 0.12, 0, 0, z, fn = 28);
  P("red") translate([0, 0, 8]) scale([1, 1, 0.6]) sphere(2.05, $fn = 28);
  P("metal") Cy(0.35, 0.5, 0, 0, 9.1, r2 = 0.2);
  P("dark") { for (x = [-0.25, 0.25]) B(0.06, 0.06, 8.4, x, -2.12, 0.2); for (z = [0.5 : 0.35 : 8.3]) B(0.5, 0.05, 0.05, 0, -2.12, z); }
  P("dark") for (z = [2.5 : 0.8 : 8]) translate([0, -2.35, z]) rotate([90, 0, 0]) difference() { cylinder(r = 0.42, h = 0.04, center = true, $fn = 16); cylinder(r = 0.37, h = 0.1, center = true, $fn = 16); }
  P("stone") Cy(2.3, 0.3, 0, 0, -0.1, fn = 28);
}
module greenhouse() { // glass house: white frame, pitched glass roof, door, plant tables inside
  w = 4; d = 7; h = 2.2; r = 1.2;
  P("glass") { B(w, d, h, 0, 0, 0.2); for (s = [-1, 1]) translate([s * w / 4, 0, h + 0.2 + r / 2]) rotate([0, s * -31, 0]) B(w / 2 / cos(31), d, 0.03); }
  for (s = [-1, 1]) P("glass") translate([0, s * d / 2, h + 0.2]) rotate([90, 0, 0]) linear_extrude(0.03, center = true) polygon([[-w / 2, 0], [w / 2, 0], [0, r]]);
  P("white") {
    for (x = [-w / 2, w / 2], y = [-d / 2 : d / 5 : d / 2 + 0.01]) B(0.08, 0.08, h, x, y, 0.2);
    for (y = [-d / 2 : d / 5 : d / 2 + 0.01]) for (s = [-1, 1]) translate([s * w / 4, y, h + 0.2 + r / 2]) rotate([0, s * -31, 0]) B(w / 2 / cos(31) + 0.05, 0.07, 0.07);
    for (x = [-w / 2, w / 2]) for (z = [0.2, h * 0.55, h + 0.2]) B(0.08, d, 0.08, x, 0, z);
    B(0.1, d + 0.1, 0.1, 0, 0, h + 0.2 + r - 0.05);
  }
  P("stone") B(w + 0.2, d + 0.2, 0.25, 0, 0, -0.05);
  door(0, -d / 2 - 0.02, 0.9, 1.9);
  P("wood") for (s = [-1, 1]) { B(0.8, d - 1.4, 0.06, s * 1.3, 0.3, 0.8); for (y = [-2.6, 3.0]) B(0.06, 0.06, 0.8, s * 1.3, y, 0.0); }
  P("leaf") for (s = [-1, 1], y = [-2.2 : 0.55 : 3.2]) Sp(0.2, s * 1.3, y, 1.0, 1, 1, 0.8);
  P("red") for (s = [-1, 1], y = [-2.0 : 1.1 : 3.2]) Sp(0.07, s * 1.3 + 0.1, y, 1.15);
}
module windmill() { // stone tower, wooden cap and four lattice sails
  P("white") Cy(2.0, 7.5, 0, 0, 0, r2 = 1.4, fn = 20);
  P("stone") Cy(2.15, 0.6, 0, 0, 0, fn = 20);
  P("roof") translate([0, 0, 7.5]) cylinder(r1 = 1.65, r2 = 0.2, h = 1.8, $fn = 20);
  door(0, -1.95, 0.9, 1.8, 1);
  for (z = [3.2, 5.4]) window(0, -1.75 + 0.05 * (z - 3), z, 0.5, 0.7);
  P("wood") translate([0, -1.6, 7.6]) rotate([90, 0, 0]) cylinder(r = 0.25, h = 0.8, $fn = 12);
  P("wood") for (a = [0 : 90 : 270]) translate([0, -2.35, 7.6]) rotate([0, a + 15, 0]) {
    B(0.18, 0.12, 6.0, 0, 0, 0.0);
    for (k = [1 : 6]) B(1.3, 0.06, 0.06, 0.65, 0, k * 0.85 + 0.6);
    B(0.06, 0.06, 5.1, 1.3, 0, 0.9);
  }
  P("cloth") for (a = [0 : 90 : 270]) translate([0, -2.3, 7.6]) rotate([0, a + 15, 0]) B(1.2, 0.02, 4.8, 0.65, 0, 1.0);
}
module market_stall() { // striped awning, table of goods, crates
  w = 3.2; d = 2.0;
  P("wood") { for (x = [-w / 2, w / 2], y = [-d / 2, d / 2]) B(0.1, 0.1, y < 0 ? 2.1 : 2.5, x, y, 0); B(w, d * 0.6, 0.08, 0, -0.2, 0.85);
              for (x = [-w / 2 + 0.1, w / 2 - 0.1]) B(0.08, d * 0.6, 0.85, x, -0.2, 0); B(w, 0.06, 0.6, 0, -d * 0.5 + 0.02, 0.25); }
  translate([0, d / 2, 0]) awning(w + 0.3, d + 0.5, 2.5, 8, "red", "white");
  P("orange") for (x = [-1.2 : 0.3 : -0.1], y = [-0.45, -0.1]) Sp(0.12, x, y, 1.03);
  P("leaf") for (x = [0.2 : 0.32 : 1.3], y = [-0.45, -0.1]) Sp(0.14, x, y, 1.03, 1, 1, 0.75);
  P("wood") for (x = [-0.9, 0.9]) B(0.55, 0.4, 0.35, x, 0.55, 0);
  P("straw") for (x = [-0.9, 0.9]) B(0.5, 0.35, 0.05, x, 0.55, 0.35);
  P("white") B(1.2, 0.05, 0.35, 0, -d * 0.5 - 0.6, 2.2);
}
module fence4() { fence(-2, 2, 0, 1.0); }
module gate() { P("wood") { for (x = [-1.4, 1.4]) B(0.16, 0.16, 1.4, x, 0, 0); for (z = [0.3, 0.7, 1.1]) B(2.6, 0.05, 0.1, 0, 0, z); translate([0, 0, 0.7]) rotate([0, 21, 0]) B(2.8, 0.05, 0.1); } }
module bench() { P("wood") { for (k = [0 : 2]) B(1.8, 0.12, 0.05, 0, -0.18 + k * 0.14, 0.45); for (k = [0 : 1]) translate([0, 0.2, 0.62 + k * 0.16]) rotate([-12, 0, 0]) B(1.8, 0.04, 0.1); }
  P("dark") for (x = [-0.75, 0.75]) { B(0.06, 0.45, 0.06, x, 0, 0.42); for (y = [-0.18, 0.18]) B(0.06, 0.06, 0.45, x, y, 0); B(0.06, 0.06, 0.5, x, 0.22, 0.45); } }
module haybale() { P("straw") translate([0, 0, 0.6]) rotate([90, 0, 0]) cylinder(r = 0.6, h = 1.2, center = true, $fn = 18); P("strawdark") for (y = [-0.35, 0.35]) translate([0, y, 0.6]) rotate([90, 0, 0]) cylinder(r = 0.61, h = 0.05, center = true, $fn = 18); }
module haystack() { for (i = [0 : 2]) translate([-1.25 + i * 1.25, 0, 0]) haybale(); for (i = [0 : 1]) translate([-0.62 + i * 1.25, 0, 1.05]) haybale(); }
module crop_bed(kind = "cabbage") { // a raised bed of soil with two rows of single plants
  P("wood") difference() { B(4.0, 1.3, 0.3); B(3.8, 1.1, 0.4, 0, 0, 0.05); }
  P("soil") B(3.8, 1.1, 0.24, 0, 0, 0.02);
  for (x = [-1.6 : 0.4 : 1.61], y = [-0.28, 0.28]) {
    if (kind == "cabbage") { P("leaf") Sp(0.17, x, y, 0.32, 1, 1, 0.8); P("leaflight") Sp(0.11, x, y, 0.38, 1, 1, 0.8); }
    if (kind == "carrot") { P("leaf") for (a = [0 : 72 : 288]) translate([x, y, 0.26]) rotate([18, 0, a]) B(0.03, 0.03, 0.25); P("orange") Cy(0.035, 0.05, x, y, 0.24, r2 = 0.03); }
    if (kind == "pumpkin") if ((x * 10 + y * 7) % 2 < 1) { P("orange") Sp(0.2, x, y, 0.36, 1.1, 1.1, 0.75, fn = 14); P("leaf") Cy(0.025, 0.08, x, y, 0.5); }
    if (kind == "pumpkin") P("leaf") Sp(0.12, x + 0.15, y, 0.3, 1.3, 1, 0.35);
    if (kind == "corn") { P("leaf") Cy(0.025, 1.3, x, y, 0.26); P("leaf") for (z = [0.6, 0.9, 1.2]) translate([x, y, 0.26 + z]) rotate([50, 0, z * 200]) B(0.04, 0.02, 0.4); P("yellow") translate([x + 0.04, y, 0.26 + 0.75]) rotate([0, 20, 0]) Cy(0.035, 0.2, 0, 0, 0, r2 = 0.02); }
  }
}
module scarecrow() { P("wood") { B(0.08, 0.08, 1.9); B(1.4, 0.06, 0.06, 0, 0, 1.45); } P("cloth") { B(0.5, 0.25, 0.55, 0, 0, 1.15); B(1.2, 0.2, 0.18, 0, 0, 1.38); }
  P("straw") { Sp(0.17, 0, 0, 1.85); for (s = [-1, 1]) Sp(0.08, s * 0.65, 0, 1.45); } P("hat") { Cy(0.32, 0.03, 0, 0, 1.97); Cy(0.16, 0.2, 0, 0, 1.97); } }
module well() { P("stone") difference() { Cy(0.9, 0.85, fn = 20); Cy(0.7, 1, 0, 0, 0.1, fn = 20); } P("water") Cy(0.7, 0.05, 0, 0, 0.5, fn = 20);
  P("wood") { for (s = [-1, 1]) B(0.12, 0.12, 2.0, s * 0.85, 0, 0.2); translate([0, 0, 1.6]) rotate([0, 90, 0]) cylinder(r = 0.07, h = 1.8, center = true); }
  P("roof") for (s = [-1, 1]) translate([0, s * 0.42, 2.35]) rotate([s * 40, 0, 0]) B(2.1, 1.1, 0.07);
  P("metal") Cy(0.15, 0.25, 0.0, 0, 0.95, r2 = 0.17); P("dark") B(0.01, 0.01, 0.6, 0, 0, 1.0); }
module trough() { P("wood") difference() { B(1.8, 0.6, 0.5, 0, 0, 0.1); B(1.7, 0.5, 0.5, 0, 0, 0.18); } P("water") B(1.68, 0.48, 0.05, 0, 0, 0.45); P("wood") for (x = [-0.7, 0.7]) B(0.1, 0.6, 0.12, x, 0, 0); }
module beehive() { P("wood") B(0.5, 0.5, 0.25); P("white") for (k = [0 : 2]) B(0.46, 0.46, 0.2, 0, 0, 0.25 + k * 0.21); P("roof") B(0.56, 0.56, 0.06, 0, 0, 0.9); }
module coop() { P("red") B(1.6, 1.2, 1.0, 0, 0, 0.5); P("wood") for (x = [-0.7, 0.7], y = [-0.5, 0.5]) B(0.08, 0.08, 0.5, x, y, 0); P("roof") gable(1.6, 1.2, 0.5, 0.15, 0.06, 1.5); P("dark") B(0.3, 0.05, 0.35, 0, -0.6, 0.6); P("wood") translate([0, -0.9, 0.25]) rotate([-35, 0, 0]) B(0.3, 0.8, 0.03); }
module lamp() { P("dark") { Cy(0.07, 3.4, fn = 8); Cy(0.16, 0.25, fn = 8); B(0.5, 0.05, 0.05, 0.2, 0, 3.3); } P("glass") B(0.22, 0.22, 0.3, 0.42, 0, 3.0); P("dark") Cy(0.17, 0.1, 0.42, 0, 3.3, r2 = 0.02, fn = 4); }

if (model == "barn") barn();
if (model == "silo") silo();
if (model == "greenhouse") greenhouse();
if (model == "windmill") windmill();
if (model == "market_stall") market_stall();
if (model == "fence") fence4();
if (model == "gate") gate();
if (model == "bench") bench();
if (model == "haystack") haystack();
if (model == "bed_cabbage") crop_bed("cabbage");
if (model == "bed_carrot") crop_bed("carrot");
if (model == "bed_pumpkin") crop_bed("pumpkin");
if (model == "bed_corn") crop_bed("corn");
if (model == "scarecrow") scarecrow();
if (model == "well") well();
if (model == "trough") trough();
if (model == "beehive") beehive();
if (model == "coop") coop();
if (model == "lamp") lamp();
