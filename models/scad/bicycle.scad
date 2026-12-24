include <lib.scad>

module tube(r, p1, p2, fn) {
  d = p2 - p1; l = norm(d);
  if (l > 0.001) translate(p1) rotate([0, acos(d[2] / l), atan2(d[1], d[0])]) cylinder(r = r, h = l, $fn = fn);
}
module torus(major_r, minor_r, fn_major, fn_minor) {
  rotate_extrude($fn = fn_major) translate([major_r, 0]) circle(r = minor_r, $fn = fn_minor);
}
module bicycle() {
  WR = 0.34; WB = 1.05; FWY = -WB / 2; RWY = WB / 2; WZ = WR;
  for (wy = [FWY, RWY]) {
    P("tyre") translate([0, wy, WZ]) rotate([0, 90, 0]) torus(WR - 0.03, 0.03, 12, 6);
    P("chrome") translate([0, wy, WZ]) rotate([0, 90, 0]) difference() {
        cylinder(r = WR - 0.04, h = 0.03, center = true, $fn = 16);
        cylinder(r = WR - 0.07, h = 0.04, center = true, $fn = 16);
      }
    P("metal") translate([0, wy, WZ]) rotate([0, 90, 0]) cylinder(r = 0.03, h = 0.10, center = true, $fn = 8);
    P("metal") for (i = [0 : 3]) translate([0, wy, WZ]) rotate([i * 45, 0, 0]) cylinder(r = 0.015, h = WR * 2 - 0.09, center = true, $fn = 6);  // spoke ends inside the rim
  }
  BB = [0, 0.10, 0.28]; SC = [0, 0.35, 0.90]; HT = [0, -0.45, 0.95]; HB = [0, -0.42, 0.78];
  RD = [0, RWY, WZ]; FD = [0, FWY, WZ];
  P("metal") { tube(0.018, BB, SC, 8); tube(0.018, SC, HT, 8); tube(0.020, HT, HB, 8); tube(0.020, HB, BB, 8); }
  P("metal") for (s = [-1, 1]) {
    tube(0.015, [s * 0.03, BB[1], BB[2]], [s * 0.04, RD[1], RD[2]], 6);
    tube(0.015, [s * 0.03, SC[1], SC[2]], [s * 0.04, RD[1], RD[2]], 6);
  }
  P("metal") for (s = [-1, 1]) tube(0.015, [s * 0.015, HB[1], HB[2]], [s * 0.04, FD[1], FD[2]], 6);  // fork now starts inside the head tube
  STEM_TOP = [0, HT[1] - 0.05, HT[2] + 0.10];
  P("metal") tube(0.015, HT, STEM_TOP, 6);
  P("metal") translate(STEM_TOP) rotate([0, 90, 0]) cylinder(r = 0.015, h = 0.56, center = true, $fn = 6);
  P("dark") for (s = [-1, 1]) translate([s * 0.22, STEM_TOP[1], STEM_TOP[2]]) rotate([0, 90, 0]) cylinder(r = 0.019, h = 0.14, center = true, $fn = 6);
  SEAT_TOP = [0, SC[1], SC[2] + 0.12];
  P("metal") tube(0.015, SC, SEAT_TOP, 6);
  P("dark") B(0.14, 0.28, 0.04, 0, SC[1] + 0.02, SEAT_TOP[2]);
  CR1 = [ 0.06, BB[1] + 0.11, BB[2] + 0.11]; CR2 = [-0.06, BB[1] - 0.11, BB[2] - 0.11];
  P("metal") { tube(0.015, BB, CR1, 6); tube(0.015, BB, CR2, 6); }
  P("dark") { B(0.10, 0.06, 0.03, CR1[0], CR1[1], CR1[2]); B(0.10, 0.06, 0.03, CR2[0], CR2[1], CR2[2]); }
  P("chrome") translate([0.06, BB[1], BB[2]]) rotate([0, 90, 0]) cylinder(r = 0.09, h = 0.03, center = true, $fn = 12);
}
if (model == "bicycle") bicycle();
