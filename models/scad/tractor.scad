include <lib.scad>

// Detailed farm tractor (cab version)
// Front faces -Y, stands on z = 0, ~3.6m long x 2.1m wide x 2.68m tall
module tractor() {
  rear_y  =  0.86;  rear_r  =  0.74;  rear_w  =  0.44;  rear_x  =  0.89;
  front_y = -1.06;  front_r =  0.41;  front_w =  0.26;  front_x =  0.78;

  for (s = [-1, 1]) {
    translate([s * rear_x, rear_y, rear_r]) {
      rotate([0, 90, 0]) {
        P("tyre")   Cy(rear_r, rear_w, 0, 0, -rear_w/2, fn=24);
        P("yellow") Cy(rear_r * 0.58, rear_w + 0.04, 0, 0, -(rear_w + 0.04)/2, fn=18);
        P("chrome") Cy(rear_r * 0.42, rear_w + 0.06, 0, 0, -(rear_w + 0.06)/2, fn=16);
        P("dark")   Cy(rear_r * 0.18, rear_w + 0.10, 0, 0, -(rear_w + 0.10)/2, fn=12);
        for (a = [0 : 60 : 300]) rotate([0, 0, a])
          P("dark") Cy(0.035, rear_w + 0.11, rear_r * 0.30, 0, -(rear_w + 0.11)/2, fn=6);
      }
      for (a = [0 : 22.5 : 337.5]) rotate([a, 0, 0]) translate([0, 0, rear_r - 0.02])
        P("tyre") B(rear_w * 0.92, 0.10, 0.06, 0, 0, 0);
    }
  }
  for (s = [-1, 1]) {
    translate([s * front_x, front_y, front_r]) {
      rotate([0, 90, 0]) {
        P("tyre")   Cy(front_r, front_w, 0, 0, -front_w/2, fn=20);
        P("yellow") Cy(front_r * 0.54, front_w + 0.04, 0, 0, -(front_w + 0.04)/2, fn=14);
        P("dark")   Cy(front_r * 0.19, front_w + 0.08, 0, 0, -(front_w + 0.08)/2, fn=10);
      }
      for (a = [0 : 30 : 330]) rotate([a, 0, 0]) translate([0, 0, front_r - 0.015])
        P("tyre") B(front_w * 0.90, 0.07, 0.045, 0, 0, 0);
    }
  }
  translate([0, rear_y, rear_r]) rotate([0, 90, 0]) {
    P("dark") Cy(0.11, rear_x * 2, 0, 0, -rear_x, fn=12);
    P("dark") Cy(0.18, 0.52, 0, 0, -0.26, fn=12);
  }
  translate([0, front_y, front_r]) rotate([0, 90, 0]) P("dark") Cy(0.07, front_x * 2, 0, 0, -front_x, fn=10);
  translate([0, front_y + 0.14, front_r + 0.06]) rotate([0, 90, 0]) P("metal") Cy(0.03, front_x * 1.75, 0, 0, -front_x * 0.875, fn=8);

  P("dark")  B(0.68, 2.55, 0.34, 0, -0.06, 0.58);
  P("dark")  B(0.56, 0.38, 0.36, 0, -1.06, 0.42);
  P("metal") B(0.82, 0.92, 0.42, 0, -0.58, 0.66);
  P("metal") B(0.76, 0.34, 0.14, 0, -1.47, 0.56);  // bracket now reaches the chassis
  for (i = [-2, -1, 0, 1, 2]) P("dark") B(0.11, 0.24, 0.36, i * 0.14, -1.62, 0.48);

  P("red")    B(0.86, 1.56, 0.68, 0, -0.58, 0.90);
  P("red")    B(0.78, 1.52, 0.12, 0, -0.56, 1.54);
  P("yellow") B(0.90, 1.48, 0.07, 0, -0.56, 1.24);
  P("dark")   B(0.66, 0.08, 0.50, 0, -1.36, 0.96);
  for (z = [1.02 : 0.09 : 1.38]) P("metal") B(0.60, 0.06, 0.035, 0, -1.38, z);
  for (s = [-1, 1]) for (y = [-0.95 : 0.16 : -0.35]) P("dark") B(0.04, 0.09, 0.24, s * 0.43, y, 0.96);

  for (s = [-1, 1]) translate([s * 0.48, -1.32, 1.26]) rotate([90, 0, 0]) {
    P("dark")  Cy(0.105, 0.14, 0, 0, 0, fn=12);
    P("chrome") Cy(0.095, 0.05, 0, 0, 0.11, fn=12);
    P("light") Cy(0.08, 0.04, 0, 0, 0.13, fn=12);
  }
  P("dark")   Cy(0.045, 0.36, -0.38, -0.78, 1.46, fn=10);
  P("dark")   Cy(0.095, 0.48, -0.38, -0.78, 1.72, fn=12);
  P("chrome") Cy(0.045, 0.38, -0.38, -0.78, 2.16, fn=10);
  P("dark")   Cy(0.065, 0.05, -0.38, -0.78, 2.50, fn=10);
  P("dark")  Cy(0.04, 0.26, 0.30, -0.82, 1.54, fn=8);
  P("black" == "dark" ? "dark" : "dark") Cy(0.09, 0.09, 0.30, -0.82, 1.76, fn=10);

  for (s = [-1, 1]) {
    P("red")  B(0.48, 1.24, 0.10, s * 0.89, rear_y, 1.50);
    P("red")  B(0.10, 1.24, 0.64, s * 0.65, rear_y, 0.92);
    P("red")  B(0.48, 0.10, 0.44, s * 0.89, rear_y + 0.58, 1.12);
    P("red")  B(0.48, 0.10, 0.38, s * 0.89, rear_y - 0.58, 1.18);
    P("dark") B(0.44, 0.05, 0.24, s * 0.89, rear_y + 0.61, 0.90);
    P("orange") B(0.12, 0.05, 0.07, s * 0.82, rear_y + 0.64, 1.42);
    P("red")    B(0.12, 0.05, 0.07, s * 0.96, rear_y + 0.64, 1.42);
  }
  for (s = [-1, 1]) {
    P("dark")  B(0.05, 0.38, 0.48, s * 0.48, 0.16, 0.48);
    P("metal") B(0.24, 0.34, 0.04, s * 0.56, 0.16, 0.48);
    P("metal") B(0.24, 0.34, 0.04, s * 0.56, 0.16, 0.72);
  }
  P("dark")  B(1.24, 1.22, 0.12, 0, 0.68, 0.92);
  P("dark")  B(0.92, 0.42, 0.58, 0, 0.24, 1.00);
  P("dark")  B(0.56, 0.52, 0.11, 0, 0.92, 1.22);
  P("dark")  B(0.56, 0.10, 0.48, 0, 1.14, 1.28);
  P("metal") B(0.12, 0.12, 0.28, 0, 0.92, 0.98);
  translate([0, 0.32, 1.48]) rotate([-32, 0, 0]) {
    P("dark") Cy(0.045, 0.44, 0, 0, -0.22, fn=8);
    P("dark") Cy(0.22, 0.045, 0, 0,  0.18, fn=12);
  }
  for (s = [-1, 1]) {
    P("dark") B(0.07, 0.07, 1.44, s * 0.60, 0.12, 1.00);
    P("dark") B(0.07, 0.07, 1.44, s * 0.60, 1.24, 1.00);
    P("dark") B(0.05, 0.05, 0.96, s * 0.60, 0.68, 1.48);
    P("glass") B(0.035, 1.08, 0.88, s * 0.59, 0.68, 1.52);
    P("dark")  B(0.26, 0.06, 0.04, s * 0.70, 0.15, 1.98);  // arm now meets the A-pillar
    P("dark")  B(0.06, 0.14, 0.24, s * 0.84, 0.18, 1.88);
    P("chrome") B(0.03, 0.11, 0.20, s * 0.82, 0.20, 1.90);
  }
  P("glass") B(1.14, 0.04, 0.88, 0, 0.14, 1.52);
  P("glass") B(1.14, 0.04, 0.84, 0, 1.22, 1.56);
  P("red")    B(1.38, 1.38, 0.12, 0, 0.68, 2.40);
  P("white")  B(1.24, 1.24, 0.06, 0, 0.68, 2.50);
  P("dark")   Cy(0.065, 0.05, 0.42, 0.68, 2.54, fn=10);
  P("orange") Cy(0.055, 0.12, 0.42, 0.68, 2.58, fn=10);
  for (s = [-1, 1]) {
    P("light") B(0.14, 0.05, 0.07, s * 0.42, 0.00, 2.43);
    P("light") B(0.14, 0.05, 0.07, s * 0.42, 1.36, 2.43);
  }
  P("metal") B(0.56, 0.36, 0.14, 0, 1.36, 0.52);  // plate now meets the chassis
  P("dark")  Cy(0.04, 0.20, 0, 1.46, 0.46, fn=8);
  for (s = [-1, 1]) translate([s * 0.34, 1.19, 0.66]) rotate([14, 0, 0]) P("metal") B(0.07, 0.52, 0.09, 0, 0.24, 0);
  translate([0, 1.28, 1.02]) rotate([-18, 0, 0]) P("dark") Cy(0.045, 0.48, 0, 0, 0, fn=8);
}
if (model == "tractor") tractor();
