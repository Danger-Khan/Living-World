// Jobs: every grown man (not the old men, the boys or the women, who keep their own routines) has one
// fixed job and one workplace. He walks there each morning, is seen working there, has lunch nearby and
// walks home after; on his days off, and after work, he keeps the routine of his part of town
// (human_male.js). Each job is a file of its own in this folder, with its hours, its clothes and its place.
import { rnd } from '../shared/util.js';
import { isAsleep, reachable } from '../human_common.js';
import * as male from '../human_male.js';
import * as office_worker from './office_worker.js';
import * as police_officer from './police_officer.js';
import * as cleaner from './cleaner.js';
import * as airport_worker from './airport_worker.js';
import * as stall_worker from './stall_worker.js';
import * as shop_worker from './shop_worker.js';
import * as farm_worker from './farm_worker.js';
import * as army from './army.js';
import * as boat_worker from './boat_worker.js';
import * as construction from './construction.js';
import * as factory from './factory.js';
import * as truck_driver from './truck_driver.js';
import * as loader from './loader.js';
import * as teacher from './teacher.js';
import * as doctor_nurse from './doctor_nurse.js';
import * as student from './student.js';
import * as professor from './professor.js';
import * as taxi_driver from './taxi_driver.js';

export const JOBS = { office_worker, police_officer, cleaner, airport_worker, stall_worker, shop_worker, farm_worker, army, boat_worker, construction, factory, truck_driver, loader, teacher, doctor_nurse, student, professor, taxi_driver };

// which jobs each part of town's men take (one is picked for each man, from his seed)
export const BY_ROLE = {
  commuter: ['office_worker', 'office_worker', 'police_officer', 'cleaner', 'airport_worker', 'shop_worker', 'construction', 'teacher'],
  shopper: ['shop_worker', 'office_worker', 'cleaner'],
  villager: ['shop_worker', 'farm_worker', 'shop_worker'],
  farmer: ['farm_worker'], portworker: ['loader', 'boat_worker'], beachgoer: ['boat_worker'],
  newlander: ['factory', 'doctor_nurse', 'truck_driver', 'loader', 'factory', 'professor', 'doctor_nurse', 'office_worker'],
  vendor: ['stall_worker'], student: ['student'], driver: ['taxi_driver'],
};
export { SETTINGS } from '../human_male.js'; // read when used, not when this file loads (the files import each other)
// a working man keeps the men's bedtimes, but is up in time to walk to work
export function sleepTimes(a, r) { male.sleepTimes(a, r); } // (creatures.js then has him up in time to walk to work: goAt below)
// when he sets off for work (hours): the walk from home at his own pace and ten minutes to spare, and never
// less than COMMUTE_H before work starts
export function goAt(a) {
  const J = JOBS[a.job]; if (!J || J.decide || J.SETTINGS.FROM == null) return null;
  if (a.goAt == null) { const w = a.work, h = a.home || [a.x, a.z]; const walkH = w ? Math.hypot(w[0] - h[0], w[1] - h[1]) * 1.3 / ((a.walk || 1.3) * (a.pace || 1)) / 3600 : 0; a.goAt = J.SETTINGS.FROM - Math.max(COMMUTE_H, walkH + 0.17); }
  return a.goAt;
}
export const COMMUTE_H = 0.5; // he sets off this long before work starts
const pickOf = (list, x) => list[Math.floor((x % 1) * list.length) % list.length];

// give a man his job, its workplace and its clothes (when the people are made; `this` is the creature
// system): the first job on his part of town's list, starting from his seed, whose workplace he can walk to
// from home without crossing the sea or a river
export function assignJob(a) {
  if (a.female || a.child || a.elder) return false;
  const L = BY_ROLE[a.role]; if (!L) return false;
  // about one in eight men of the village and the city is a soldier, who lives in the desert base's
  // barracks (the base is over the river from every home); returns true when his home has moved
  if ((a.role === 'villager' || a.role === 'commuter') && (a.seed * 31.7) % 1 < 0.12) {
    a.job = 'army'; a.home = army.barracks(this, a); a.work = army.workplace(this, a, this.r); dressFor(a); return true;
  }
  const i0 = Math.floor(((a.seed * 97.31 + 0.137) % 1) * L.length), home = a.home || [a.x ?? 0, a.z ?? 0];
  for (let k = 0; k < L.length; k++) {
    const job = L[(i0 + k) % L.length], J = JOBS[job]; a.job = job; a.work = null;
    if (J.decide) break; // the cart sellers, students and taxi drivers keep their own day
    const w = J.workplace(this, a, this.r);
    if (w && reachable.call(this, home, w)) { a.work = w; break; }
    a.job = null;
  }
  if (!a.job) { a.job = a.role === 'villager' || a.role === 'farmer' ? 'farm_worker' : 'shop_worker'; a.work = null; } // nothing reachable: work near home
  dressFor(a); return false;
}
function dressFor(a) {
  const C = JOBS[a.job].SETTINGS.CLOTHES; if (!C) return;
  const one = (v) => (Array.isArray(v) ? pickOf(v, a.seed * 13.1) : v);
  if (C.shirt != null) a.color = one(C.shirt);
  if (C.trousers != null) a.trouserCol = one(C.trousers); else if (C.shirt != null) a.trouserCol = 0x2a2f3a;
  if (C.vest != null) { a.vest = true; a.vestCol = one(C.vest); }
  if (C.hat) { a.hat = true; a.hatKind = C.hat; if (C.hatCol != null) a.hatCol = C.hatCol; }
  if (C.noHat) a.hat = false;
}
// his workplace, chosen once
export function workplaceOf(sys, a) { if (!a.work) a.work = JOBS[a.job].workplace(sys, a, sys.r); return a.work; }

export function decide(a, E) {
  const J = JOBS[a.job], K = J.SETTINGS, h = E.h, r = this.r;
  a.onDuty = false;
  if (J.decide) return J.decide.call(this, a, E);
  if (isAsleep(a, h)) return ['home', Math.round(rnd(r, 600, 1800))];
  const off = E.friday && K.FRIDAY_OFF !== false;
  if (!off && h >= (goAt(a) ?? K.FROM - COMMUTE_H) && h < K.TO) {
    a.onDuty = true; workplaceOf(this, a);
    if (h < K.FROM) return ['commute', Math.round(rnd(r, 240, 480))];
    if (K.LUNCH && h >= K.LUNCH[0] && h < K.LUNCH[1]) return ['sit', Math.round(rnd(r, 600, 1200))];
    return [K.WORK || 'work', Math.round(rnd(r, 600, 1800))];
  }
  return male.decide.call(this, a, E); // off duty: the routine of his part of town
}
// where he goes while on duty: the workplace itself to get there, then about it as he works
export function jobTarget(sys, a, st) {
  const w = workplaceOf(sys, a), K = JOBS[a.job].SETTINGS, s = st === 'commute' ? 1 : (K.SPREAD ?? 6), r = sys.r;
  return [w[0] + (r() - 0.5) * s, w[1] + (r() - 0.5) * s];
}
