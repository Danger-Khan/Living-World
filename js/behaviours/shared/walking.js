// Walking on the ground for people and animals: turning, pace, steering round obstacles, poses.
// These functions run as methods of the Creatures class (js/creatures.js), so `this` is the creature system.
import * as THREE from 'three';
import { clamp, smoothstep } from '../../noise.js';
import { CITY, VILLAGE } from '../../world.js';
import { sunTimes } from '../../astro.js';
import { TAU, rnd, pick } from './util.js';
import { settingsFor } from '../index.js';
import { prayerLead } from '../human_common.js';

export function updateGround(S, a, dt, bdt, E) {
  const r = this.r, W = this.W, id = S.id, isH = id === 'human';
  // the call to prayer: a grown man stops what he is doing and decides again, early enough to walk to his mosque in time
  if (isH && !a.child && !a.female && (a.prayChk = (a.prayChk || 0) - bdt) <= 0) {
    a.prayChk = 20;
    const lead = prayerLead.call(this, a), ss = E.sinceSet ?? 9, h = E.h ?? 12;
    const soon = (ss > (a.elder ? -0.1 : -0.05) - lead && ss < 0.05) || (E.friday && h > (a.elder ? 12.75 : 13) - lead && h < 13.1);
    if (!soon) a.prayCalled = false; else if (!a.prayCalled) { a.prayCalled = true; if (a.state !== 'pray') a.timer = 0; }
  }
  // time to go to work: a working man stops what he is doing and decides again (js/behaviours/jobs/common.js, goAt)
  if (isH && a.job && a.goAt != null && !a.onDuty) {
    const due = E.h >= a.goAt && E.h < a.goAt + 0.5;
    if (!due) a.goCalled = false; else if (!a.goCalled) { a.goCalled = true; a.timer = 0; }
  }
  a.timer -= bdt;
  if (a.timer <= 0) {
    const [st, dur] = this.decide(S, a, E);
    a.state = st; a.timer = dur; a.micro = 0;
    const t = this.freeTarget(a, this.targetFor(S, a, st)); a.tx = t[0]; a.tz = t[1];
  }
  // small actions within a bout: step on while grazing, turn, look up
  a.micro -= dt;
  const st = a.state;
  if (a.micro <= 0) {
    a.micro = rnd(r, 3, 20) * a.bout;
    if (['graze', 'browse', 'shop', 'work'].includes(st)) { const ang = a.yaw + (r() - 0.5) * 1.6; a.tx = a.x + Math.sin(ang) * rnd(r, 1, 5); a.tz = a.z + Math.cos(ang) * rnd(r, 1, 5); if (st === 'shop' && r() < 0.5) { const t = this.targetFor(S, a, st); a.tx = t[0]; a.tz = t[1]; } }
    if (a.leader && ['graze', 'walk'].includes(st)) { const L = a.leader; const d = Math.hypot(L.x - a.x, L.z - a.z); if (d > (settingsFor(S, a).KEEP_NEAR_LEADER_M ?? 14)) { a.tx = L.x + (r() - 0.5) * 6; a.tz = L.z + (r() - 0.5) * 6; } }
    if (id === 'human' && st === 'commute' && !a.onDuty && a.tx != null && Math.hypot(a.tx - a.x, a.tz - a.z) < 2) { const t = this.freeTarget(a, this.sidewalk()); a.tx = t[0]; a.tz = t[1]; }
  }
  // movement speed per state, from the walking/running speeds in behaviour.json
  const sp = S.data?.speeds || {};
  const walk = (isH ? a.walk : (sp.walk_ms || 1)) * a.pace;
  let v = 0;
  if (['walk', 'commute', 'drink', 'climb', 'pray', 'home', 'school', 'suckle', 'wade', 'sit', 'vend', 'visit'].includes(st)) /* 'sit': walk to the seat first */ v = walk * (isH && this.E.rain > 0.3 ? 1.25 : 1);
  else if (st === 'play') v = walk * 1.7; // children run about
  else if (['graze', 'browse', 'shop', 'work'].includes(st)) v = walk * 0.25;
  else if (st === 'flee') v = (sp.run_ms || 4) * 0.8;
  else if (st === 'wallow') v = walk * 0.4;
  if (st === 'rut') v = 0;
  let dx = (a.tx ?? a.x) - a.x, dz = (a.tz ?? a.z) - a.z, d = Math.hypot(dx, dz);
  if (isH && a.onDuty && d > 6) v = walk; // on his way to work he walks, whatever he will do when he gets there
  const arrive = d < 0.6;
  if (arrive) v = 0;
  if (v > 0) {
    const want = Math.atan2(dx, dz);
    let dy = ((want - a.yaw + Math.PI) % TAU + TAU) % TAU - Math.PI;
    a.yaw += clamp(dy, -2.5 * dt, 2.5 * dt);
    const C = this.col, rad = a.rad || 0.3;
    const ground = (px, pz) => { const y = W.h(px, pz); return y > (isH ? 0.3 : 0.6) || st === 'wallow' || (st === 'wade' && y > -0.6); };
    const nx = a.x + Math.sin(a.yaw) * v * dt, nz = a.z + Math.cos(a.yaw) * v * dt;
    // people look a step ahead and keep half a metre off walls, so they never walk with their face to one
    const ahead = isH ? 0.9 : rad, keep = isH ? Math.max(rad, 0.45) : rad;
    if (ground(nx, nz) && (!C || C.free(nx + Math.sin(a.yaw) * ahead, nz + Math.cos(a.yaw) * ahead, keep))) { a.x = nx; a.z = nz; a.blocked = 0; }
    else if (C && ground(nx, nz)) {
      // something is in the way: if the goal is just behind it, stop here; otherwise steer round it,
      // keeping to one side so the walker follows the wall instead of dithering
      if (d < 3) { if (isH) { const t = this.freeTarget(a, this.targetFor(S, a, st)); a.tx = t[0]; a.tz = t[1]; a.yaw += Math.PI * 0.5 * a.side; } else { a.tx = a.x; a.tz = a.z; } } // a person turns away to a new spot rather than stand facing the wall
      else {
        let ok = false;
        for (const off of [0.45, 0.9, 1.35, 1.8, 2.4]) {
          for (const sgn of [a.side, -a.side]) {
            const yy = a.yaw + off * sgn, px = a.x + Math.sin(yy) * v * dt, pz = a.z + Math.cos(yy) * v * dt;
            if (ground(px, pz) && C.free(px + Math.sin(yy) * ahead, pz + Math.cos(yy) * ahead, keep)) { a.x = px; a.z = pz; a.yaw += clamp(off * sgn, -5 * dt, 5 * dt); a.side = sgn; ok = true; break; }
          }
          if (ok) break;
        }
        a.blocked = (a.blocked || 0) + (ok ? 0 : dt);
        if (a.blocked > 1.5) { a.blocked = 0; a.side = -a.side; const t = this.freeTarget(a, [a.x - dx, a.z - dz]); a.tx = t[0]; a.tz = t[1]; }
      }
    } else { a.tx = a.x - dx; a.tz = a.z - dz; }
    // a walker who grazed a corner and ended up touching a wall steps back out into the open
    if (isH && C && !C.free(a.x, a.z, 0.05)) { const f = C.nearestFree(a.x, a.z, 0.3, 3); a.x = f[0]; a.z = f[1]; }
  }
  // a person standing still with a wall right in front turns round, so nobody stands with their face to a wall
  // a cart seller at his place turns to face over the counter
  if (st === 'sit' && a.seat && Math.hypot(a.seat[0] - a.x, a.seat[1] - a.z) < 1.2) { // onto the stool, facing the way it is set (the old men's circle faces in)
    const k = Math.min(1, dt * 2); a.x += (a.seat[0] - a.x) * k; a.z += (a.seat[1] - a.z) * k;
    const dy = ((a.seat[2] - a.yaw + Math.PI) % TAU + TAU) % TAU - Math.PI; a.yaw += clamp(dy, -2 * dt, 2 * dt);
  }
  if (st === 'vend' && arrive && a.cart) { const dy = ((a.cart.ry - a.yaw + Math.PI) % TAU + TAU) % TAU - Math.PI; a.yaw += clamp(dy, -2 * dt, 2 * dt); }
  else if (isH && v === 0 && this.col && !this.col.free(a.x + Math.sin(a.yaw) * 0.7, a.z + Math.cos(a.yaw) * 0.7, 0.15)) a.yaw += Math.PI * Math.min(1, dt * 1.5);
  a.speed += (v - a.speed) * Math.min(1, dt * 4);
  a.phase += a.speed * dt * (isH ? 4.4 : 4.2 / (S.def.leg || 0.7)); // people: about 1.8 steps a second of 0.7 m at 1.3 m/s, as measured for adults
  // pose targets
  const k = Math.min(1, dt * 2);
  a.head += ((['graze', 'browse', 'drink', 'suckle', 'work'].includes(st) && a.speed < walk * 0.5 ? 1 : 0) - a.head) * k;
  a.lie += ((['lie', 'rest', 'sleep', 'sit'].includes(st) && arrive ? 1 : st === 'lie' || st === 'rest' || st === 'sleep' ? 1 : 0) - a.lie) * k * 0.6;
  a.rear += ((st === 'rear' ? 1 : 0) - a.rear) * k;
  const ground = W.h(a.x, a.z);
  if (st === 'wallow' && a.waterY != null && ground < a.waterY - 0.3) { a.wallow += (1 - a.wallow) * k * 0.5; } else a.wallow += (0 - a.wallow) * k;
  if (!isH) { const fwd = 0.6 * (S.def.L || 1) * a.size; const hf = W.h(a.x + Math.sin(a.yaw) * fwd, a.z + Math.cos(a.yaw) * fwd), hb = W.h(a.x - Math.sin(a.yaw) * fwd, a.z - Math.cos(a.yaw) * fwd);
    a.pitch += (-Math.atan2(hf - hb, 2 * fwd) * (1 - a.wallow) - a.pitch) * Math.min(1, dt * 3); }
  a.y = st === 'wallow' && a.wallow > 0.01 ? Math.max(ground, (a.waterY ?? ground) - (S.def.H + S.def.leg) * a.size * 0.82 * a.wallow) : ground;
  // a man on his way to work who has made no headway for two minutes (a wall, the river between) takes a
  // rickshaw: he is out of sight for the ride, which goes straight to his workplace, and gets down there.
  // A cart seller who cannot get round to his cart is helped the same way.
  const goal = isH ? (a.onDuty && a.work ? a.work : st === 'vend' && a.cart ? a.cart.stand : null) : null, far = st === 'vend' ? 6 : 35;
  if (goal) {
    const wx = goal[0] - a.x, wz = goal[1] - a.z, dw = Math.hypot(wx, wz);
    if (a.ride) {
      if (a.hidden > 0.9) { const step = Math.min(dw, 7 * dt); a.x += wx / (dw || 1) * step; a.z += wz / (dw || 1) * step; a.y = W.h(a.x, a.z); }
      if (dw < (st === 'vend' ? 0.5 : 3)) { const q = st === 'vend' ? goal : this.freeTarget(a, goal); a.x = q[0]; a.z = q[1]; a.y = W.h(a.x, a.z); a.ride = false; a.tx = a.x; a.tz = a.z; }
    } else if (dw > far) { if (a.bestW == null || dw < a.bestW - 5) { a.bestW = dw; a.stuckT = 0; } else if ((a.stuckT = (a.stuckT || 0) + dt) > 120) { a.ride = true; a.bestW = null; a.stuckT = 0; } }
    else { a.bestW = null; a.stuckT = 0; }
  } else if (a.ride) a.ride = false;
  // people go indoors at night and come out again
  const hideTarget = isH && ((st === 'home' && d < 1.5) || a.ride) ? 1 : 0;
  a.hidden += (hideTarget - a.hidden) * Math.min(1, dt * 1.5);
  a.rut = st === 'rut' ? Math.sin(this.app.G.uTime.value * 2.2 + a.seed * 10) : 0;
}
