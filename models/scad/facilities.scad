include <lib.scad>
// Town and village facilities. Each is picked for a spot from the OpenStreetMap tags there.

module walls(w, d, h, c = "wall") { P(c) difference() { B(w, d, h); B(w - 0.5, d - 0.5, h + 1, 0, 0, 0.2); } P("stone") B(w + 0.3, d + 0.3, 0.3, 0, 0, -0.05); }
module flatroof(w, d, z, c = "concrete") { P(c) B(w + 0.2, d + 0.2, 0.25, 0, 0, z); P("trim") difference() { B(w + 0.3, d + 0.3, 0.6, 0, 0, z); B(w - 0.1, d - 0.1, 1, 0, 0, z + 0.1); } }
module row_windows(w, y, z, n, ww = 1.0, wh = 1.2) { for (k = [0 : n - 1]) window(-w / 2 + w * (k + 0.5) / n, y, z, ww, wh); }
module sign(w, z, y, c = "blue") { P(c) B(w, 0.12, 0.8, 0, y - 0.1, z); P("white") B(w * 0.8, 0.13, 0.12, 0, y - 0.11, z + 0.34); }

module mosque() { // prayer hall with arched doors, a main dome, two minarets with balconies
  w = 14; d = 12; h = 6;
  walls(w, d, h, "white"); flatroof(w, d, h, "white");
  P("green_dome") { translate([0, 0, h + 0.3]) scale([1, 1, 1.15]) sphere(4.2, $fn = 32); }
  P("white") Cy(4.3, 0.8, 0, 0, h + 0.2, fn = 32);
  P("gold") { Cy(0.12, 1.2, 0, 0, h + 5.0); Sp(0.25, 0, 0, h + 6.1); }
  for (s = [-1, 1]) translate([s * (w / 2 + 1.2), -d / 2 + 1.2, 0]) {
    P("white") { Cy(0.9, 15, fn = 16); Cy(1.2, 0.4, 0, 0, 10, fn = 16); Cy(0.75, 3, 0, 0, 15, fn = 16); }
    P("trim") for (z = [4, 7, 10.4]) Cy(1.0, 0.2, 0, 0, z, fn = 16);
    P("green_dome") translate([0, 0, 18]) cylinder(r1 = 0.85, r2 = 0, h = 2.4, $fn = 16);
    P("gold") Sp(0.15, 0, 0, 20.5);
  }
  // three arched doors on the front with a veranda
  for (x = [-4, 0, 4]) {
    P("wood") B(1.8, 0.1, 2.4, x, -d / 2 - 0.02, 0.25);
    P("wood") translate([x, -d / 2 - 0.02, 2.65]) rotate([90, 0, 0]) cylinder(r = 0.9, h = 0.1, center = true, $fn = 16);
    P("trim") translate([x, -d / 2 - 0.08, 2.65]) rotate([90, 0, 0]) difference() { cylinder(r = 1.1, h = 0.12, center = true, $fn = 16); cylinder(r = 0.9, h = 1, center = true, $fn = 16); translate([-2, -4, -1]) cube([4, 4, 2]); }
  }
  for (k = [-1, 1]) windowX(k * w / 2, 0, 2, 1.0, 1.6, k);
  P("stone") B(w + 4, 4, 0.2, 0, -d / 2 - 2, -0.05); // courtyard paving
}
module school() { // two storeys, verandas, flag on the roof, boundary gate
  w = 20; d = 9; h = 7;
  walls(w, d, h, "cream"); flatroof(w, d, h);
  P("trim") B(w + 0.1, d + 0.1, 0.2, 0, 0, 3.4);
  row_windows(w, -d / 2, 1.1, 6); row_windows(w, -d / 2, 4.5, 6); row_windows(w, d / 2 + 0.05, 1.1, 6);
  door(0, -d / 2, 1.6, 2.4);
  P("red") B(w + 0.1, 0.1, 0.5, 0, -d / 2 - 0.05, 6.4);
  P("dark") { Cy(0.05, 5, -w / 2 + 1, -d / 2 + 1, h + 0.3); } P("green") B(1.5, 0.03, 1.0, -w / 2 + 1.8, -d / 2 + 1, h + 4.0); P("white") B(0.4, 0.035, 1.0, -w / 2 + 1.25, -d / 2 + 1, h + 4.0);
  sign(8, 7.4, -d / 2, "blue");
}
module shop() { // shopfront: roller shutter, display window, awning, sign board, flat roof with parapet
  w = 6; d = 8; h = 3.6;
  walls(w, d, h, "cream"); flatroof(w, d, h);
  P("metal") B(2.6, 0.08, 2.6, -1.2, -d / 2 - 0.02, 0.3);
  P("dark") for (z = [0.4 : 0.12 : 2.8]) B(2.6, 0.1, 0.02, -1.2, -d / 2 - 0.03, z);
  P("glass") B(1.8, 0.06, 1.7, 1.6, -d / 2 - 0.02, 0.9); P("trim") B(2.0, 0.1, 0.12, 1.6, -d / 2 - 0.04, 0.8);
  P("orange") for (k = [0 : 4]) Sp(0.14, 1.0 + k * 0.3, -d / 2 + 0.3, 1.0);
  translate([0, -d / 2, 0]) awning(w + 0.2, 1.6, 3.0, 8, "green", "white");
  sign(w - 0.6, 3.15, -d / 2 - 0.05, "red");
}
module bank() { w = 12; d = 10; h = 7;
  walls(w, d, h, "concrete"); flatroof(w, d, h);
  for (x = [-4.5 : 1.8 : 4.6]) P("white") Cy(0.3, 4.6, x, -d / 2 - 1, 0.3, fn = 12);
  P("white") B(w, 2.2, 0.5, 0, -d / 2 - 0.8, 4.9); P("stone") for (k = [0 : 2]) B(w - k * 0.6, 2.6 - k * 0.6, 0.2, 0, -d / 2 - 1.1 + k * 0.3, k * 0.2 - 0.05);
  P("glass") B(2.4, 0.06, 2.6, 0, -d / 2 - 0.02, 0.5); row_windows(w, -d / 2, 4.0, 4, 1.4, 1.2);
  sign(5, 5.5, -d / 2 - 1.9, "green");
}
module restaurant() { w = 9; d = 8; h = 3.8;
  walls(w, d, h, "brick"); flatroof(w, d, h);
  P("glass") B(5, 0.06, 2.0, 0.5, -d / 2 - 0.02, 0.7); door(-3.3, -d / 2, 1.1, 2.2);
  translate([0, -d / 2, 0]) awning(w + 0.2, 2.2, 3.2, 10, "red", "white");
  for (x = [-2.5, 1, 3.5]) { P("wood") { Cy(0.45, 0.05, x, -d / 2 - 2.6, 0.75); Cy(0.05, 0.75, x, -d / 2 - 2.6); } P("red") for (s = [-1, 1]) B(0.4, 0.4, 0.45, x + s * 0.75, -d / 2 - 2.6, 0); }
  sign(5, 4.0, -d / 2, "red");
}
module fuel_station() { // canopy on pillars, two pump islands, shop kiosk, price sign
  P("white") B(12, 8, 0.8, 0, 0, 5.0); P("red") B(12.1, 8.1, 0.3, 0, 0, 5.3);
  P("concrete") for (x = [-4, 4], y = [-2.5, 2.5]) Cy(0.25, 5.0, x, y);
  for (x = [-3, 3]) { P("concrete") B(1.2, 3, 0.25, x, 0, 0); for (y = [-0.8, 0.8]) { P("white") B(0.6, 0.45, 1.6, x, y, 0.25); P("red") B(0.62, 0.47, 0.25, x, y, 1.6); P("glass") B(0.4, 0.48, 0.3, x, y, 1.15); P("dark") B(0.05, 0.05, 0.9, x + 0.35, y, 0.6); } }
  translate([0, 9, 0]) { walls(7, 5, 3.4, "white"); flatroof(7, 5, 3.4); P("glass") B(4, 0.06, 1.8, 0, -2.52, 0.6); door(2.4, -2.5, 1.0, 2.1); }
  P("dark") Cy(0.12, 6, -7.5, -3); P("red") B(1.6, 0.25, 2.4, -7.5, -3, 4.2); P("yellow") for (k = [0 : 2]) B(1.2, 0.27, 0.35, -7.5, -3, 4.4 + k * 0.7);
}
module police_station() { w = 14; d = 10; h = 7;
  walls(w, d, h, "cream"); flatroof(w, d, h);
  P("blue") B(w + 0.1, 0.1, 0.6, 0, -d / 2 - 0.05, 6.3);
  row_windows(w, -d / 2, 1.2, 5); row_windows(w, -d / 2, 4.3, 5); door(0, -d / 2, 1.6, 2.4);
  P("blue") B(3, 2, 0.2, 0, -d / 2 - 1, 2.8); for (x = [-1.3, 1.3]) P("white") Cy(0.12, 2.8, x, -d / 2 - 1.8);
  P("dark") Cy(0.05, 4, w / 2 - 1, -d / 2 + 1, h + 0.3); P("green") B(1.4, 0.03, 0.9, w / 2 - 0.2, -d / 2 + 1, h + 3.2);
  sign(6, 7.4, -d / 2, "blue");
}
module fire_station() { w = 16; d = 12; h = 7;
  walls(w, d, h, "brick"); flatroof(w, d, h);
  for (x = [-4.5, 0, 4.5]) { P("red") B(3.6, 0.1, 4.2, x, -d / 2 - 0.02, 0.3); P("trim") for (z = [0.6 : 0.6 : 4.4]) B(3.6, 0.12, 0.05, x, -d / 2 - 0.04, z); P("white") B(4.0, 0.14, 0.2, x, -d / 2 - 0.05, 4.5); }
  row_windows(w, -d / 2, 5.2, 6, 0.9, 1.0);
  translate([w / 2 - 1.5, d / 2 - 1.5, 0]) { P("brick") B(3, 3, 13); P("trim") B(3.3, 3.3, 0.4, 0, 0, 13); for (s = [-1, 1]) windowX(s * 1.5, 0, 10, 0.6, 1.2, s); }
  sign(7, 7.4, -d / 2, "red");
}
module hospital() { w = 22; d = 12; h = 10.5;
  walls(w, d, h, "white"); flatroof(w, d, h);
  for (z = [1.2, 4.6, 8.0]) row_windows(w, -d / 2, z, 8, 1.2, 1.3);
  P("trim") for (z = [3.6, 7.0]) B(w + 0.1, d + 0.1, 0.2, 0, 0, z);
  P("glass") B(4, 0.06, 2.6, 0, -d / 2 - 0.02, 0.3); P("white") B(6, 3, 0.25, 0, -d / 2 - 1.5, 3.0); for (x = [-2.8, 2.8]) P("white") Cy(0.15, 3.0, x, -d / 2 - 2.8);
  P("red") { B(1.8, 0.12, 0.5, 0, -d / 2 - 0.08, h - 1.0); B(0.5, 0.12, 1.8, 0, -d / 2 - 0.08, h - 1.65); }
}
module cinema() { w = 14; d = 18; h = 9;
  walls(w, d, h, "purple"); flatroof(w, d, h);
  P("dark") B(w - 2, 0.1, 3, 0, -d / 2 - 0.02, 5); P("light") for (x = [-5.5 : 1 : 5.6]) Sp(0.12, x, -d / 2 - 0.1, 8.2);
  P("glass") B(6, 0.06, 2.6, 0, -d / 2 - 0.02, 0.3); P("red") B(w + 1, 2.5, 0.3, 0, -d / 2 - 1.2, 3.2);
}
module tube_well() { walls(3.5, 3, 2.6, "white"); flatroof(3.5, 3, 2.6); door(0, -1.5, 0.9, 1.9); P("metal") { translate([1.75, 0, 0.7]) rotate([0, 90, 0]) cylinder(r = 0.15, h = 1.2, $fn = 12); } P("concrete") B(1.8, 2.4, 0.4, 3.3, 0, 0); P("water") B(1.6, 2.2, 0.05, 3.3, 0, 0.32); }
module water_tank() { P("concrete") for (x = [-1.8, 1.8], y = [-1.8, 1.8]) B(0.3, 0.3, 8, x, y); P("concrete") for (z = [3, 6]) difference() { B(4, 4, 0.2, 0, 0, z); B(3.4, 3.4, 1, 0, 0, z - 0.2); } P("white") Cy(2.6, 3.2, 0, 0, 8, fn = 24); P("blue") Cy(2.7, 0.4, 0, 0, 11.2, r2 = 0.5, fn = 24); }

if (model == "mosque") mosque();
if (model == "school") school();
if (model == "shop") shop();
if (model == "bank") bank();
if (model == "restaurant") restaurant();
if (model == "fuel_station") fuel_station();
if (model == "police_station") police_station();
if (model == "fire_station") fire_station();
if (model == "hospital") hospital();
if (model == "cinema") cinema();
if (model == "tube_well") tube_well();
if (model == "water_tank") water_tank();
