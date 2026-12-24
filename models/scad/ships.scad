include <lib.scad>
// Ships and boats. Origin at the waterline in the middle of the hull; the bow points to -Y.
// Hulls narrow below the waterline; the part under water is anti-fouling red or dark.

function outline(L, w, bow = 0.35, stern = 0.85) = concat(
  [for (i = [10 : -1 : 0]) let(t = i / 10) [w / 2 * sqrt(1 - pow(t, 2)), -L / 2 + L * bow * (1 - t)]],   // starboard bow curve, tip to shoulder
  [[w / 2, L / 2 * stern + L / 2 * (1 - stern) * 0.3], [w / 2 * 0.9, L / 2], [-w / 2 * 0.9, L / 2], [-w / 2, L / 2 * stern + L / 2 * (1 - stern) * 0.3]],
  [for (i = [0 : 9]) let(t = i / 10) [-w / 2 * sqrt(1 - pow(t, 2)), -L / 2 + L * bow * (1 - t)]]   // port side back to the tip
);
// hull from keel to deck: below water in one colour, the topsides in another, a rail on top
module hullshape(L, w, draft, free, top = "white", bottom = "red", rail = "white", bow = 0.35) {
  P(bottom) mirror([0, 0, 1]) linear_extrude(draft, scale = 0.55) polygon(outline(L, w, bow));
  P(top) linear_extrude(free, scale = 1.04) polygon(outline(L, w, bow));
  P(rail) translate([0, 0, free * 1.0]) linear_extrude(0.12) difference() { offset(0.02) polygon(outline(L * 1.04, w * 1.04, bow)); offset(-0.12) polygon(outline(L * 1.04, w * 1.04, bow)); }
  P("deck") translate([0, 0, free - 0.08]) linear_extrude(0.1) offset(-0.1) polygon(outline(L * 1.03, w * 1.03, bow));
}
module portholes(L, z, side, n, r = 0.12) { P("dark") for (k = [0 : n - 1]) translate([side, -L / 2 + L * (k + 0.5) / n, z]) rotate([0, 90, 0]) cylinder(r = r, h = 0.1, center = true, $fn = 10); }

module open_boat() { // open wooden boat with an engine box, ribs and nets (now only pulled up on the beach; the sea boat is fishing_boat.scad)
  L = 8; w = 2.4;
  hullshape(L, w, 0.6, 0.9, "blue", "red", "white", 0.4);
  P("wood") for (y = [-2 : 1.2 : 2.5]) B(w * 0.85, 0.15, 0.1, 0, y, 0.75);
  P("white") B(1.4, 1.6, 0.9, 0, 1.6, 0.8); P("dark") B(1.42, 0.5, 0.35, 0, 1.2, 1.25); P("roof") B(1.6, 1.8, 0.1, 0, 1.6, 1.72);
  P("wood") { Cy(0.07, 4.5, 0, -1.2, 0.8, fn = 8); translate([0, -1.2, 3.8]) rotate([0, 90, 0]) cylinder(r = 0.05, h = 2.0, center = true, $fn = 6); }
  P("green") translate([0.5, -2.6, 0.85]) scale([1, 1, 0.4]) sphere(0.55, $fn = 10);
  P("dark") translate([0, L / 2 + 0.15, 0.2]) B(0.3, 0.3, 1.0); P("orange") Sp(0.18, 0.9, 0, 1.0);
}
module dhow() { // Gwadar wooden dhow: raised stern deck, cabin, a raked mast with a lateen sail
  L = 16; w = 4.6;
  hullshape(L, w, 1.2, 1.8, "wood", "dark", "wood", 0.42);
  P("wood") B(w * 0.9, 4.2, 1.0, 0, L / 2 - 2.4, 1.8);                      // raised stern deck
  P("white") B(w * 0.8, 0.15, 0.5, 0, L / 2 - 0.4, 2.8);
  P("cream") B(2.6, 3.2, 1.9, 0, 3.8, 2.8); P("dark") for (x = [-0.8, 0.8]) B(0.6, 0.06, 0.5, x, 2.18, 3.8); P("roof") B(3.0, 3.6, 0.15, 0, 3.8, 4.7);
  P("blue") for (s = [-1, 1]) translate([s * w * 0.51, 0, 1.2]) B(0.04, L * 0.7, 0.18);
  P("wood") translate([0, -2.5, 1.8]) rotate([-12, 0, 0]) Cy(0.16, 11, fn = 10);
  P("wood") translate([0, -3.2, 9.0]) rotate([-28, 0, 0]) rotate([0, 90, 0]) cylinder(r = 0.1, h = 0.3, center = true);
  P("cloth") translate([0.15, -2.2, 3.0]) rotate([0, 90, 0]) linear_extrude(0.05) polygon([[0, -5.5], [-9.5, 3.5], [0, 4.5]]);
  P("wood") translate([0, -L / 2 - 0.6, 2.2]) rotate([-35, 0, 0]) Cy(0.08, 2.5, fn = 6);
}
module ferry() { // two-deck passenger ferry with windows, lifeboats and a funnel
  L = 32; w = 8;
  hullshape(L, w, 1.6, 2.4, "white", "blue", "blue", 0.3);
  P("white") B(w * 0.86, L * 0.62, 2.4, 0, 1.0, 2.4); P("white") B(w * 0.7, L * 0.42, 2.2, 0, 2.5, 4.8);
  P("glass") { for (s = [-1, 1]) { B(0.1, L * 0.58, 0.9, s * w * 0.43, 1.0, 3.3); B(0.1, L * 0.38, 0.8, s * w * 0.35, 2.5, 5.6); } B(w * 0.68, 0.1, 0.9, 0, 2.5 - L * 0.21, 5.6); }
  P("blue") B(w * 0.88, L * 0.64, 0.12, 0, 1.0, 4.8); P("blue") B(w * 0.72, L * 0.44, 0.12, 0, 2.5, 7.0);
  P("orange") for (s = [-1, 1], y = [-2, 4]) translate([s * w * 0.4, y, 5.4]) scale([0.5, 1.8, 0.5]) sphere(1, $fn = 10);
  P("yellow") Cy(0.9, 2.4, 0, 7, 7.0, r2 = 0.8); P("dark") Cy(0.92, 0.5, 0, 7, 9.0);
  P("red") for (s = [-1, 1]) translate([s * w * 0.48, -2, 3.4]) rotate([0, 90, 0]) difference() { cylinder(r = 0.35, h = 0.1, center = true, $fn = 14); cylinder(r = 0.2, h = 1, center = true, $fn = 10); }
}
module sailboat() { L = 7; w = 2.4;
  hullshape(L, w, 0.5, 0.8, "white", "blue", "chrome", 0.45);
  P("wood") B(1.6, 2.4, 0.5, 0, 0.8, 0.8); P("dark") for (s = [-1, 1]) B(0.04, 0.5, 0.25, s * 0.8, 0.5, 1.0);
  P("chrome") Cy(0.07, 9, 0, -0.6, 0.8, fn = 8); P("chrome") translate([0, -0.6, 2.0]) rotate([90, 0, 0]) cylinder(r = 0.05, h = 3.2, $fn = 6);
  P("cloth") translate([0, -0.6, 2.0]) rotate([0, 90, 0]) linear_extrude(0.04, center = true) polygon([[0, 0], [-7.2, 0], [0, 3.0]]);
  P("cloth") translate([0, -0.7, 1.1]) rotate([0, 90, 0]) linear_extrude(0.04, center = true) polygon([[0, 0], [-7.8, 0], [0, -2.6]]);
  P("dark") B(0.08, 0.4, 1.4, 0, 0, -1.6);
}
module tug() { L = 14; w = 5.5;
  hullshape(L, w, 1.8, 1.8, "red", "dark", "white", 0.4);
  P("white") B(3.6, 4.5, 2.0, 0, -0.5, 1.8); P("white") B(3.0, 2.6, 1.6, 0, -1.2, 3.8); P("glass") B(3.02, 2.62, 0.7, 0, -1.2, 4.5); P("roof") B(3.4, 3.0, 0.15, 0, -1.2, 5.4);
  P("dark") Cy(0.45, 2.5, 0, 1.5, 3.8, fn = 10); P("orange") Cy(0.15, 3, 0, -1.6, 5.5, fn = 6);
  P("tyre") for (s = [-1, 1], y = [-3, 0, 3]) translate([s * w * 0.52, y, 0.9]) rotate([0, 90, 0]) rotate_extrude($fn = 12) translate([0.35, 0]) circle(0.15, $fn = 8);
  P("tyre") translate([0, -L / 2 - 0.25, 0.9]) rotate([90, 0, 0]) rotate_extrude($fn = 12) translate([0.4, 0]) circle(0.2, $fn = 8);
}
module beached_boat() { rotate([0, 8, 0]) translate([0, 0, 0.45]) open_boat(); }

if (model == "dhow") dhow();
if (model == "ferry") ferry();
if (model == "sailboat") sailboat();
if (model == "tug") tug();
if (model == "beached_boat") beached_boat();
