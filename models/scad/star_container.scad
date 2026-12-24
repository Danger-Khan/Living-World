include <lib.scad>
// Shipping container with a raised 4-point star emblem on the front (-Y), ~6.0 x 2.45 x 2.6 m
// Fixes: plaque moved back 3 cm onto the container face, star moved back 5 cm onto the plaque
module star_container() {
  len_y = 6.00; wid_x = 2.45; h_z = 2.60;
  P("dark") B(wid_x + 0.04, len_y + 0.04, 0.24, 0, 0, -0.10);
  for (sx = [-1, 1]) for (sy = [-1, 1]) P("dark") B(0.16, 0.16, h_z + 0.08, sx * (wid_x/2 - 0.06), sy * (len_y/2 - 0.06), 0.04);
  P("dark") B(wid_x + 0.02, len_y + 0.02, 0.16, 0, 0, h_z - 0.12);
  P("metal") B(wid_x - 0.12, len_y - 0.12, h_z - 0.28, 0, 0, 0.14);
  for (y = [-2.65 : 0.38 : 2.65]) for (sx = [-1, 1]) P("metal") B(0.08, 0.14, h_z - 0.44, sx * (wid_x/2 - 0.02), y, 0.22);
  P("dark")  B(wid_x - 0.26, 0.12, h_z - 0.40, 0, len_y/2 - 0.04, 0.20);
  for (x = [-0.72, -0.18, 0.18, 0.72]) P("chrome") Cy(0.035, h_z - 0.56, x, len_y/2 + 0.04, 0.28, fn=8);
  y_front = -len_y/2; z_mid = h_z / 2 + 0.06;
  P("dark")  B(1.68, 0.08, 1.68, 0, y_front + 0.00, z_mid - 0.84);
  P("trim")  B(1.74, 0.04, 1.74, 0, y_front + 0.05, z_mid - 0.87);
  translate([0, y_front - 0.03, z_mid]) rotate([90, 0, 0]) {
    for (a = [0, 90]) rotate([0, 0, a]) { P("blue") B(0.30, 1.24, 0.08, 0, 0, 0); P("teal") B(0.18, 0.86, 0.10, 0, 0, 0); }
    for (a = [45, 135]) rotate([0, 0, a]) P("blue") B(0.16, 0.62, 0.09, 0, 0, 0);
    P("light") Cy(0.16, 0.13, 0, 0, -0.02, fn=16);
  }
}
if (model == "star_container") star_container();
