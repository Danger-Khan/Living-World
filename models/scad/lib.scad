// Living World model library (OpenSCAD). Units are metres; z is up; the model's front faces -Y;
// the origin is the middle of the footprint on the ground.
// Each model is drawn in named colour parts. Render one part with -D 'part="roof"', or the whole
// model with part="all"; tools/build_models.py renders every part to STL and joins them,
// coloured, into assets/scad_models.glb for the site.
part = "all";
model = "";
$fn = 16;
module P(n) { if (part == "all" || part == n) children(); }

// box standing on the ground at (x, y, z0)
module B(sx, sy, sz, x = 0, y = 0, z = 0) { translate([x - sx / 2, y - sy / 2, z]) cube([sx, sy, sz]); }
// cylinder standing at (x, y, z0)
module Cy(r, h, x = 0, y = 0, z = 0, r2 = -1, fn = 16) { translate([x, y, z]) cylinder(r1 = r, r2 = r2 < 0 ? r : r2, h = h, $fn = fn); }
module Sp(r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, fn = 12) { translate([x, y, z]) scale([sx, sy, sz]) sphere(r, $fn = fn); }

// gable roof, ridge along X: width w (along X), depth d, rise h, overhang o, slab thickness t,
// bottom of the eaves at z0; with tile courses as small steps on the top surface
module gable(w, d, h, o = 0.4, t = 0.15, z0 = 0, courses = 6) {
  dd = d / 2 + o; drop = o * h / (d / 2);
  translate([0, 0, z0])
  rotate([90, 0, 90]) translate([0, 0, -w / 2 - o])
    linear_extrude(w + 2 * o) difference() {
      polygon([[-dd, -drop], [dd, -drop], [0, h]]);
      translate([0, -t]) polygon([[-dd - 0.01, -drop - 0.01], [dd + 0.01, -drop - 0.01], [0, h - 0.01]]);
    }
}
module tilecourses(w, d, h, o = 0.4, z0 = 0, courses = 6) {
  dd = d / 2 + o; drop = o * h / (d / 2); s = (h + drop) / dd;
  for (side = [-1, 1]) for (k = [0 : courses - 1]) {
    y = side * dd * (1 - (k + 0.5) / courses); zz = z0 - drop + (h + drop) * ((k + 0.5) / courses);
    translate([0, y, zz]) rotate([side * atan(s), 0, 0]) B(w + 2 * o, dd / courses * 0.9, 0.06, 0, 0, 0.0);
  }
}
// framed window in the XZ plane, facing -Y at y = y0
module window(x, y0, z, w = 0.9, h = 1.0, face = -1) {
  P("trim") { B(w + 0.18, 0.08, 0.1, x, y0 + face * 0.04, z - 0.1); B(w + 0.18, 0.08, 0.09, x, y0 + face * 0.04, z + h);
              B(0.09, 0.08, h, x - w / 2 - 0.045, y0 + face * 0.04, z); B(0.09, 0.08, h, x + w / 2 + 0.045, y0 + face * 0.04, z);
              B(0.05, 0.06, h, x, y0 + face * 0.03, z); B(w + 0.3, 0.22, 0.07, x, y0 + face * 0.11, z - 0.17); }
  P("glass") B(w, 0.04, h, x, y0 + face * 0.01, z);
}
// window in the YZ plane, facing ±X at x = x0
module windowX(x0, y, z, w = 0.9, h = 1.0, face = 1) { translate([x0, y, 0]) rotate([0, 0, face * 90]) window(0, 0, z, w, h, -1); }
module door(x, y0, w = 1.1, h = 2.1, panels = 2) {
  P("wood") B(w, 0.08, h, x, y0, 0.02);
  P("trim") { B(w + 0.2, 0.1, 0.12, x, y0 - 0.04, h); B(0.1, 0.1, h, x - w / 2 - 0.05, y0 - 0.04, 0); B(0.1, 0.1, h, x + w / 2 + 0.05, y0 - 0.04, 0);
              for (k = [0 : panels - 1]) B(w * 0.7, 0.03, h / panels * 0.6, x, y0 - 0.05, 0.25 + k * h / panels); }
  P("dark") Sp(0.04, x + w * 0.35, y0 - 0.08, h * 0.48);
}
// a run of fence along X from x0 to x1 at y
module fence(x0, x1, y, h = 1.0, post = 0.1) {
  n = max(1, round((x1 - x0) / 2));
  P("wood") { for (k = [0 : n]) B(post, post, h + 0.1, x0 + (x1 - x0) * k / n, y, 0);
              for (zz = [h * 0.45, h * 0.85]) B(x1 - x0, 0.04, 0.1, (x0 + x1) / 2, y, zz); }
}
// striped awning, along X, sloping down to the front (-Y)
module awning(w, d, z, stripes = 8, c1 = "red", c2 = "white") {
  for (k = [0 : stripes - 1]) P(k % 2 ? c2 : c1) mirror([0, 1, 0]) translate([-w / 2 + w * k / stripes, 0, z]) rotate([-18, 0, 0]) cube([w / stripes, d, 0.05]);
  for (k = [0 : stripes - 1]) P(k % 2 ? c2 : c1) translate([-w / 2 + w * k / stripes, -d * 0.95 - 0.03, z - d * 0.31 - 0.25]) cube([w / stripes, 0.03, 0.25]);
}
