include <lib.scad>
// Vehicles of a Peshawar street and farm. Front faces -Y.
module wheel(x, y, r = 0.32, w = 0.22) { translate([x, y, r]) rotate([0, 90, 0]) { P("tyre") cylinder(r = r, h = w, center = true, $fn = 16); P("chrome") cylinder(r = r * 0.55, h = w + 0.02, center = true, $fn = 12); } }
module car(c = "blue") { L = 4.2; W = 1.75;
  P(c) { B(W, L, 0.65, 0, 0, 0.3); translate([0, 0.15, 0.95]) hull() { B(W - 0.1, 2.0, 0.05); B(W - 0.3, 1.5, 0.05, 0, 0.2, 0.55); } }
  P("glass") translate([0, 0.15, 0.97]) hull() { B(W - 0.06, 1.85, 0.05); B(W - 0.26, 1.4, 0.05, 0, 0.2, 0.5); }
  P(c) for (x = [-1, 1]) B(0.04, 0.08, 0.6, x * (W / 2 - 0.12), 0.15, 0.97);
  for (x = [-0.78, 0.78], y = [-1.35, 1.35]) wheel(x, y);
  P("light") for (x = [-0.6, 0.6]) B(0.3, 0.05, 0.12, x, -L / 2, 0.7); P("red") for (x = [-0.6, 0.6]) B(0.3, 0.05, 0.12, x, L / 2, 0.75);
  P("chrome") { B(W, 0.12, 0.15, 0, -L / 2, 0.35); B(W, 0.12, 0.15, 0, L / 2, 0.35); B(0.9, 0.04, 0.2, 0, -L / 2 - 0.02, 0.5); }
}
module rickshaw() { // three-wheeled auto rickshaw: green body, yellow canvas hood, open sides
  P("green") { translate([0, -0.9, 0.3]) hull() { B(0.7, 0.3, 0.9); B(1.2, 0.05, 1.0, 0, 0.6); } B(1.25, 1.6, 0.5, 0, 0.5, 0.3); }
  P("yellow") { translate([0, 0.3, 1.25]) hull() { B(1.3, 2.2, 0.05, 0, 0, 0.6); B(1.3, 2.0, 0.05, 0, 0.1, 0.0); } }
  P("dark") for (x = [-0.6, 0.6]) B(0.05, 0.05, 1.0, x, -0.6, 0.8);
  P("glass") translate([0, -0.75, 1.2]) rotate([-12, 0, 0]) B(1.1, 0.03, 0.55);
  P("dark") B(1.1, 0.6, 0.12, 0, 0.6, 0.75); P("chrome") B(0.6, 0.05, 0.05, 0, -1.05, 1.1);
  wheel(0, -1.0, 0.25, 0.14); for (x = [-0.6, 0.6]) wheel(x, 0.9, 0.25, 0.16);
  P("light") B(0.18, 0.05, 0.12, 0, -1.07, 0.8);
}
module bus() { L = 10.5; W = 2.5; c = "orange";
  P(c) { B(W, L, 2.3, 0, 0, 0.45); } P("white") B(W + 0.02, L + 0.02, 0.35, 0, 0, 2.75);
  P("glass") { for (k = [0 : 5]) B(W + 0.03, 1.2, 0.9, 0, -3.8 + k * 1.45, 1.5); B(W - 0.3, 0.04, 1.1, 0, -L / 2 - 0.01, 1.3); }
  P("blue") for (s = [-1, 1]) B(W + 0.04, L - 0.3, 0.12, 0, 0, 1.2);
  for (x = [-1.05, 1.05], y = [-3.3, 3.5]) wheel(x, y, 0.48, 0.3);
  P("light") for (x = [-0.9, 0.9]) B(0.3, 0.05, 0.15, x, -L / 2, 0.75); P("dark") B(0.9, 0.05, 1.9, W / 2 - 0.4, -L / 2 + 1.2, 0.45);
  P("yellow") B(1.6, 0.06, 0.3, 0, -L / 2 - 0.02, 2.4);
}
module truck() { // Pakistani truck: painted cab, tall decorated crown, wooden body
  P("blue") { B(2.3, 2.0, 1.7, 0, -3.0, 0.7); }
  P("yellow") translate([0, -3.95, 2.4]) rotate([-8, 0, 0]) B(2.3, 0.2, 1.3);
  P("red") for (k = [0 : 4]) B(0.35, 0.22, 0.35, -0.9 + k * 0.45, -4.0, 3.4); P("green") for (k = [0 : 3]) Sp(0.12, -0.7 + k * 0.45, -4.05, 2.9);
  P("glass") B(2.0, 0.05, 0.7, 0, -4.01, 1.5);
  P("wood") difference() { B(2.4, 5.2, 1.6, 0, 0.9, 0.9); B(2.1, 4.9, 2, 0, 0.9, 1.1); }
  P("orange") for (s = [-1, 1]) B(0.04, 5.2, 0.25, s * 1.22, 0.9, 2.2); P("dark") B(2.3, 7.0, 0.25, 0, 0, 0.65);
  for (x = [-1.0, 1.0], y = [-3.0, 1.0, 2.4]) wheel(x, y, 0.5, 0.32);
  P("chrome") B(2.3, 0.15, 0.25, 0, -4.05, 0.6); P("light") for (x = [-0.8, 0.8]) B(0.3, 0.05, 0.2, x, -4.04, 1.0);
}
module tractor() { P("red") { B(1.1, 2.2, 0.8, 0, -0.4, 0.8); translate([0, 0.6, 1.0]) B(1.2, 1.0, 0.3); } P("dark") B(0.9, 0.8, 0.2, 0, 0.6, 1.3);
  P("dark") Cy(0.06, 0.9, 0.3, -1.1, 1.6); P("red") for (x = [-0.5, 0.5], y = [0.2, 1.0]) B(0.05, 0.05, 1.3, x, y, 1.3); P("red") B(1.2, 1.0, 0.06, 0, 0.6, 2.6);
  translate([0, 0.7, 0]) for (x = [-0.85, 0.85]) wheel(x, 0, 0.75, 0.45); for (x = [-0.65, 0.65]) wheel(x, -1.2, 0.42, 0.25); P("light") for (x = [-0.4, 0.4]) B(0.2, 0.05, 0.12, x, -1.52, 1.2); }
module motorbike() { wheel(0, -0.65, 0.3, 0.1); wheel(0, 0.65, 0.3, 0.1); P("red") translate([0, -0.1, 0.55]) hull() { B(0.3, 0.5, 0.25); B(0.2, 0.2, 0.2, 0, -0.35, 0.15); } P("dark") { B(0.26, 0.6, 0.12, 0, 0.3, 0.75); translate([0, -0.6, 0.35]) rotate([-25, 0, 0]) B(0.05, 0.05, 0.75); B(0.7, 0.04, 0.04, 0, -0.75, 1.0); } P("chrome") translate([0.12, 0.3, 0.38]) rotate([-80, 0, 0]) cylinder(r = 0.05, h = 0.7, $fn = 8); }
module cart() { // bullock cart with spoked wheels
  P("wood") { B(1.6, 2.6, 0.12, 0, 0.3, 0.8); for (s = [-1, 1]) B(0.08, 2.6, 0.35, s * 0.8, 0.3, 0.9); translate([0, -1.0, 0.85]) rotate([-4, 0, 0]) B(0.15, 2.5, 0.12, 0, -1.2); B(1.2, 0.1, 0.1, 0, -2.2, 0.95); }
  for (s = [-1, 1]) translate([s * 0.95, 0.4, 0.75]) rotate([0, 90, 0]) { P("wood") difference() { cylinder(r = 0.75, h = 0.08, center = true, $fn = 24); cylinder(r = 0.65, h = 1, center = true, $fn = 24); } P("wood") for (a = [0 : 30 : 150]) rotate([0, 0, a]) cube([1.35, 0.05, 0.05], center = true); P("dark") cylinder(r = 0.1, h = 0.12, center = true, $fn = 10); }
  P("straw") B(1.4, 1.6, 0.4, 0, 0.6, 0.92);
}
module bicycle() { for (y = [-0.52, 0.52]) translate([0, y, 0.33]) rotate([0, 90, 0]) P("dark") difference() { cylinder(r = 0.33, h = 0.03, center = true, $fn = 20); cylinder(r = 0.3, h = 1, center = true, $fn = 20); }
  P("blue") { translate([0, -0.1, 0.35]) rotate([40, 0, 0]) B(0.03, 0.03, 0.55); translate([0, 0.25, 0.33]) rotate([-30, 0, 0]) B(0.03, 0.03, 0.45); B(0.03, 0.75, 0.03, 0, -0.05, 0.7); } P("dark") { B(0.2, 0.25, 0.05, 0, 0.2, 0.82); B(0.5, 0.03, 0.03, 0, -0.45, 0.95); } }

if (model == "car") car("blue");
if (model == "car_red") car("red");
if (model == "taxi") car("yellow");
if (model == "rickshaw") rickshaw();
if (model == "bus") bus();
if (model == "truck") truck();
if (model == "tractor") tractor();
if (model == "motorbike") motorbike();
if (model == "cart") cart();
if (model == "bicycle") bicycle();
