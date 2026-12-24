include <lib.scad>
// People, animals, birds and amphibians of the Living World, in the same rounded toy style.
// Animals stand on four legs; front faces -Y.
module leg4(lx, ly0, ly1, h, r, c) { P(c) for (x = [-lx, lx], y = [ly0, ly1]) Cy(r, h, x, y, 0, r2 = r * 0.8, fn = 10); P("hoof") for (x = [-lx, lx], y = [ly0, ly1]) Cy(r * 1.05, 0.08, x, y, 0, fn = 10); }
module quad(L, W, H, legH, c, headR, neck, tail = 0.5) { // generic four-legged body
  leg4(W * 0.32, -L * 0.32, L * 0.32, legH + H * 0.45, W * 0.12, c); // legs reach well up into the body
  P(c) Sp(1, 0, 0, legH + H * 0.5, W / 2, L / 2, H / 2, fn = 18);
  P(c) translate([0, -L * 0.45, legH + H * 0.6]) rotate([35, 0, 0]) Cy(headR * 0.6, neck, 0, 0, 0, fn = 10);
  P(c) Sp(headR, 0, -L * 0.45 - neck * 0.55, legH + H * 0.6 + neck * 0.85, 0.85, 1.25, 0.9, fn = 14);
  P(c) translate([0, L * 0.5, legH + H * 0.75]) rotate([30, 0, 0]) Cy(0.03 + W * 0.02, tail, 0, 0, -tail, fn = 6);
  P("eye") for (s = [-1, 1]) Sp(headR * 0.12, s * headR * 0.6, -L * 0.45 - neck * 0.55 - headR * 0.6, legH + H * 0.6 + neck * 0.95, fn = 8);
}
module cow(c = "fur_white", spots = "fur_black") { L = 2.0; W = 0.8; H = 0.85; lh = 0.75;
  quad(L, W, H, lh, c, 0.28, 0.45);
  P(spots) for (p = [[0.25, -0.3, 0.3], [-0.3, 0.25, 0.25], [0.2, 0.55, 0.2]]) Sp(p[2], p[0] * 1.35, p[1], lh + H * 0.65, 0.5, 1, 0.8);
  P("nose") Sp(0.16, 0, -L * 0.45 - 0.45 * 0.55 - 0.3, lh + H * 0.6 + 0.45 * 0.8, 1, 0.8, 0.7);
  P("horn") for (s = [-1, 1]) translate([s * 0.18, -1.2, lh + H * 0.6 + 0.62]) rotate([0, s * 60, 0]) cylinder(r1 = 0.05, r2 = 0.01, h = 0.25, $fn = 8);
  P("pink") Sp(0.12, 0, 0.35, lh + 0.05, 1, 1, 0.6);
}
module buffalo() { L = 2.3; W = 0.95; H = 0.95; lh = 0.7; quad(L, W, H, lh, "fur_black", 0.32, 0.35);
  P("horn") for (s = [-1, 1]) translate([s * 0.25, -1.3, lh + H * 0.6 + 0.5]) rotate([20, s * 100, 0]) rotate_extrude(angle = 120, $fn = 12) translate([0.25, 0]) circle(0.05, $fn = 8); }
module sheep() { L = 1.1; W = 0.6; H = 0.6; lh = 0.45; leg4(0.18, -0.3, 0.3, lh + 0.1, 0.05, "fur_black");
  P("fur_white") for (p = [[0, 0], [0.15, 0.25], [-0.15, 0.25], [0.15, -0.25], [-0.15, -0.25], [0, 0.4], [0, -0.35]]) Sp(0.3, p[0], p[1], lh + 0.33, 1, 1, 0.9, fn = 12);
  P("fur_black") Sp(0.17, 0, -0.62, lh + 0.5, 0.8, 1.2, 0.9); P("fur_black") for (s = [-1, 1]) translate([s * 0.14, -0.6, lh + 0.55]) rotate([0, s * 70, 0]) scale([1, 0.4, 1]) cylinder(r = 0.06, h = 0.16, $fn = 8); }
module goat() { quad(1.1, 0.42, 0.45, 0.6, "fur_tan", 0.16, 0.35, 0.15); P("horn") for (s = [-1, 1]) translate([s * 0.06, -0.78, 1.17]) rotate([30, s * 10, 0]) cylinder(r1 = 0.03, r2 = 0.005, h = 0.25, $fn = 6); P("fur_white") translate([0, -0.86, 0.98]) cylinder(r1 = 0.01, r2 = 0.04, h = 0.12, $fn = 6); }
module markhor() { quad(1.4, 0.5, 0.55, 0.75, "fur_tan", 0.18, 0.45, 0.15);
  P("horn") for (s = [-1, 1]) translate([s * 0.07, -1.0, 1.4]) for (k = [0 : 7]) translate([s * 0.05 * sin(k * 90), 0.02 * k, k * 0.09]) Sp(0.045 - k * 0.004, 0, 0, 0, fn = 8);
  P("fur_white") Sp(0.25, 0, -0.55, 0.9, 0.6, 0.6, 1.1); }
module chital() { quad(1.4, 0.45, 0.55, 0.8, "fur_tan", 0.16, 0.5, 0.2); P("fur_white") for (k = [0 : 9]) Sp(0.04, (k % 3 - 1) * 0.15, -0.4 + k * 0.08, 1.33 - (k % 2) * 0.08, fn = 6);
  P("horn") for (s = [-1, 1]) translate([s * 0.07, -1.1, 1.65]) { rotate([10, s * 20, 0]) cylinder(r = 0.02, h = 0.5, $fn = 6); translate([0, 0, 0.25]) rotate([-30, s * 50, 0]) cylinder(r = 0.015, h = 0.2, $fn = 6); } }
module donkey() { quad(1.5, 0.5, 0.6, 0.7, "concrete", 0.2, 0.5, 0.4); P("concrete") for (s = [-1, 1]) translate([s * 0.08, -1.0, 1.55]) rotate([0, s * 15, 0]) scale([0.4, 0.25, 1]) cylinder(r = 0.12, h = 0.4, $fn = 8); }
module dog() { quad(0.8, 0.28, 0.3, 0.35, "fur_tan", 0.13, 0.2, 0.3); P("fur_brown") for (s = [-1, 1]) Sp(0.06, s * 0.08, -0.62, 0.85, 0.5, 0.3, 1.2); }
module chicken() { P("feather_white") { Sp(0.15, 0, 0, 0.3, 1, 1.3, 1); Sp(0.08, 0, -0.17, 0.48); translate([0, 0.18, 0.35]) rotate([-40, 0, 0]) scale([0.4, 1, 1]) cylinder(r1 = 0.09, r2 = 0, h = 0.18, $fn = 8); }
  P("red") Sp(0.04, 0, -0.17, 0.58, 0.4, 1, 1); P("beak") translate([0, -0.25, 0.48]) rotate([90, 0, 0]) cylinder(r1 = 0.025, r2 = 0, h = 0.06, $fn = 6); P("beak") for (s = [-1, 1]) Cy(0.012, 0.18, s * 0.05, 0, 0); }
module bird(c = "feather_black", span = 0.45, L = 0.3) { P(c) { Sp(L / 3, 0, 0, 0.12, 0.8, 1.4, 0.8); Sp(L / 5, 0, -L * 0.45, 0.2); for (s = [-1, 1]) translate([s * span / 4, 0.02, 0.15]) rotate([0, s * 10, 0]) scale([1, 0.5, 0.06]) sphere(span / 4, $fn = 10); translate([0, L * 0.4, 0.13]) scale([0.5, 1, 0.12]) sphere(L / 3, $fn = 8); }
  P("beak") translate([0, -L * 0.62, 0.2]) rotate([90, 0, 0]) cylinder(r1 = 0.02, r2 = 0, h = 0.06, $fn = 6); P("eye") for (s = [-1, 1]) Sp(0.012, s * 0.035, -L * 0.5, 0.23, fn = 6); }
module gull() { bird("feather_white", 1.1, 0.45); P("concrete") for (s = [-1, 1]) translate([s * 0.25, 0.02, 0.165]) scale([1, 0.45, 0.05]) sphere(0.25, $fn = 10); }
module kite() { bird("fur_brown", 1.5, 0.55); }
module flying_fox() { P("fur_black") { Sp(0.09, 0, 0, 0.1, 1, 1.5, 1); for (s = [-1, 1]) translate([s * 0.35, 0, 0.1]) scale([1, 0.55, 0.04]) sphere(0.38, $fn = 12); } P("fur_brown") Sp(0.06, 0, -0.16, 0.12); }
module frog(c = "frog") { P(c) { Sp(0.12, 0, 0, 0.08, 1, 1.2, 0.6); Sp(0.08, 0, -0.1, 0.11, 1.2, 1, 0.7); for (s = [-1, 1]) { translate([s * 0.12, 0.08, 0.03]) rotate([0, 0, s * -30]) scale([0.5, 1.2, 0.35]) sphere(0.08, $fn = 8); Sp(0.03, s * 0.08, -0.08, 0.02, 1, 1.2, 0.5); } }
  P("frog_belly") Sp(0.1, 0, -0.03, 0.05, 1, 1.1, 0.4); P("eye") for (s = [-1, 1]) Sp(0.03, s * 0.05, -0.12, 0.16, fn = 8); }
module person(c = "kameez", child = false, woman = false) { s = child ? 0.65 : 1.0; scale([s, s, s]) {
  P("dark") for (x = [-0.1, 0.1]) B(0.12, 0.22, 0.08, x, -0.03, 0);
  P("cloth") for (x = [-0.1, 0.1]) Cy(0.07, 0.8, x, 0, 0.05, r2 = 0.075, fn = 8);   // shalwar
  P(c) translate([0, 0, 0.6]) cylinder(r1 = woman ? 0.3 : 0.24, r2 = 0.19, h = 0.85, $fn = 14); // kameez
  P(c) for (sx = [-1, 1]) { Sp(0.075, sx * 0.24, 0, 1.38, fn = 10); Cy(0.065, 0.58, sx * 0.27, 0, 0.82, r2 = 0.072, fn = 10); }
  P("skin") for (sx = [-1, 1]) Sp(0.055, sx * 0.27, 0, 0.8, fn = 10);
  P("skin") Cy(0.06, 0.1, 0, 0, 1.43, fn = 8); P("skin") Sp(0.13, 0, 0, 1.64, 0.95, 1, 1.1);
  if (woman) P("pink") { translate([0, 0.02, 1.58]) scale([1.15, 1.15, 1.2]) difference() { sphere(0.15, $fn = 14); translate([0, -0.12, -0.05]) sphere(0.11, $fn = 10); } translate([0, 0.05, 1.1]) cylinder(r1 = 0.3, r2 = 0.18, h = 0.45, $fn = 14); }
  else { P("hair") Sp(0.135, 0, 0.01, 1.68, 1, 1, 0.8); P("hat") Cy(0.13, 0.1, 0, 0, 1.74, r2 = 0.12, fn = 14); }
  P("eye") for (sx = [-1, 1]) Sp(0.015, sx * 0.045, -0.12, 1.66, fn = 6);
} }

if (model == "man") person("kameez");
if (model == "man_blue") person("blue");
if (model == "woman") person("purple", false, true);
if (model == "child") person("yellow", true);
if (model == "cow") cow();
if (model == "cow_brown") cow("fur_brown", "fur_white");
if (model == "buffalo") buffalo();
if (model == "sheep") sheep();
if (model == "goat") goat();
if (model == "markhor") markhor();
if (model == "chital") chital();
if (model == "donkey") donkey();
if (model == "dog") dog();
if (model == "chicken") chicken();
if (model == "starling") bird("feather_black", 0.38, 0.22);
if (model == "crow") bird("feather_black", 0.9, 0.42);
if (model == "gull") gull();
if (model == "black_kite") kite();
if (model == "flying_fox") flying_fox();
if (model == "bullfrog") frog("frog");
if (model == "toad") frog("fur_brown");
