include <lib.scad>
// Imaad's toy train set, kept as he wrote it, scaled from toy millimetres to the world (x 0.2,
// so a car is 12 m long). Couplers are off for the world models. The train runs along +X in his
// drawing; the build turns every model so its front faces -Y, like the rest of the library.
use_couplers = false;
S = 0.2;

// shared dimensions (do not change individually)
W = 28; L = 60; WHEEL_R = 5; WHEEL_T = 3; CHASSIS_H = 5;
CHASSIS_Z = WHEEL_R; BODY_Z = CHASSIS_Z + CHASSIS_H; COUPLER_Z = CHASSIS_Z + CHASSIS_H / 2;
CPEG_R = 2.5; CPEG_L = 6; CHOLE_R = 2.8; RAIL_TOP = 5;

if (model == "train_loco")      scale(S) rotate([0, 0, 90]) locomotive();
if (model == "train_passenger") scale(S) rotate([0, 0, 90]) passenger_car();
if (model == "train_cargo")     scale(S) rotate([0, 0, 90]) cargo_car();
if (model == "track_straight")  scale(S) rotate([0, 0, 90]) track_straight();

module chassis() { translate([-L / 2, -W / 2, CHASSIS_Z]) cube([L, W, CHASSIS_H]); }
module wheels() {
  axle = L * 0.3;
  for (x = [-axle, axle]) for (s = [-1, 1])
    translate([x, s * W / 2, WHEEL_R]) rotate([90, 0, 0]) cylinder(r = WHEEL_R, h = WHEEL_T, center = true, $fn = 16);
}
module coupler_male() { if (use_couplers) translate([L / 2, 0, COUPLER_Z]) rotate([0, 90, 0]) cylinder(r = CPEG_R, h = CPEG_L); }
module coupler_female_hole() { if (use_couplers) translate([-L / 2, 0, COUPLER_Z]) rotate([0, 90, 0]) cylinder(r = CHOLE_R, h = CPEG_L + 2); }

module passenger_car() {
  body_h = 16; roof_h = 3;
  P("dark") chassis();
  P("metal") wheels();
  difference() {
    union() {
      P("green") translate([-L / 2 + 2, -W / 2, BODY_Z]) cube([L - 4, W, body_h]);
      P("cream") translate([-L / 2 + 2, -W / 2, BODY_Z + body_h]) cube([L - 4, W, roof_h]);
    }
    for (i = [-1, 0, 1]) translate([i * 16, 0, BODY_Z + body_h / 2]) cube([10, W + 1, 8], center = true); // 3 through-windows
  }
}

module cargo_car() {
  wall_h = 10; wall_t = 3;
  P("dark") chassis();
  P("metal") wheels();
  P("wood") {
    translate([-L / 2 + 2, -W / 2, BODY_Z]) cube([L - 4, W, 2]);
    translate([-L / 2 + 2, -W / 2, BODY_Z]) cube([L - 4, wall_t, wall_h]);
    translate([-L / 2 + 2, W / 2 - wall_t, BODY_Z]) cube([L - 4, wall_t, wall_h]);
    translate([-L / 2 + 2, -W / 2, BODY_Z]) cube([wall_t, W, wall_h]);
    translate([L / 2 - 2 - wall_t, -W / 2, BODY_Z]) cube([wall_t, W, wall_h]);
  }
}

module locomotive() {
  cab_h = 20; cab_len = 18; boiler_r = 8; boiler_len = 40;
  P("dark") chassis();
  P("metal") wheels();
  P("red") difference() {
    translate([-L / 2 + 2, -W / 2, BODY_Z]) cube([cab_len, W, cab_h]);
    translate([-L / 2 + 2 + cab_len / 2, 0, BODY_Z + cab_h - 6]) cube([8, W + 1, 6], center = true); // cab side windows
  }
  P("dark") difference() {
    translate([-L / 2 + cab_len - 2, 0, BODY_Z + boiler_r]) rotate([0, 90, 0]) cylinder(r = boiler_r, h = boiler_len, $fn = 20);
    for (x = [-8, 0, 8, 16]) translate([x, 0, BODY_Z + boiler_r]) rotate([0, 90, 0]) difference() { // boiler bands
      cylinder(r = boiler_r + 0.5, h = 1.5, center = true, $fn = 20); cylinder(r = boiler_r - 0.4, h = 2, center = true, $fn = 20); }
  }
  P("red") translate([L / 2 - 10, 0, BODY_Z + 2 * boiler_r - 3]) cylinder(r1 = 3, r2 = 4, h = 12, $fn = 14); // smokestack
}

module track_straight() {
  track_len = 80; sleeper_w = 6; sleeper_t = 2; sleeper_len = W + 8; rail_w = 2; rail_h = 3; num_sleepers = 10;
  P("wood") for (i = [0 : num_sleepers - 1]) {
    x = -track_len / 2 + i * (track_len / num_sleepers) + sleeper_w / 2;
    translate([x, -sleeper_len / 2, 0]) cube([sleeper_w, sleeper_len, sleeper_t]);
  }
  P("metal") for (s = [-1, 1]) translate([-track_len / 2, s * W / 2 - rail_w / 2, sleeper_t]) cube([track_len, rail_w, rail_h]);
}
