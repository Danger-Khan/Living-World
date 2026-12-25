// The list of creatures and the file that holds each one's behaviour. creatures.js calls these four
// methods; each passes the work on to the creature's own file. To add a creature, give it a file
// like the others and a line in BEHAVIOUR below.
import * as humanMale from './human_male.js';
import * as humanFemale from './human_female.js';
import * as child from './child.js';
import * as elderMale from './elder_male.js';
import * as elderFemale from './elder_female.js';
import * as jobs from './jobs/common.js';
import * as cattle from './cattle.js';
import * as buffalo from './buffalo.js';
import * as sheep from './sheep.js';
import * as goat from './goat.js';
import * as markhor from './markhor.js';
import * as deer from './deer.js';
import * as starling from './starling.js';
import * as gull from './gull.js';
import * as kite from './kite.js';
import * as bat from './bat.js';
import * as bullfrog from './bullfrog.js';
import * as toad from './toad.js';
import { humanTarget, nearHuman, homeFor, sidewalk } from './human_common.js';
import { updateGround } from './shared/walking.js';
import { integrateBird, flock } from './shared/flying.js';
import { hop } from './shared/hopping.js';

// species id (as in caps.js and data/behaviour.json) -> its file
export const BEHAVIOUR = {
  cattle, water_buffalo: buffalo, sheep, goat, markhor, chital: deer,
  starling, gull, black_kite: kite, flying_fox: bat,
  indian_bullfrog: bullfrog, asian_common_toad: toad,
};
// children and old people have their own files; everyone else goes by man or woman
const humanFile = (a) => (a.job ? jobs : a.child ? child : a.elder ? (a.female ? elderFemale : elderMale) : a.female ? humanFemale : humanMale);
export const settingsFor = (S, a) => (S.id === 'human' ? humanFile(a) : BEHAVIOUR[S.id])?.SETTINGS || {};
export const sleepTimes = (a, r) => humanFile(a).sleepTimes(a, r);

// what to do next: [state, seconds]
function decide(S, a, E) {
  if (S.id === 'human') return humanFile(a).decide.call(this, a, E);
  const B = BEHAVIOUR[S.id]; return B ? B.decide.call(this, S, a, E) : ['stand', 30];
}
// where to go for that state: [x, z]
function targetFor(S, a, st) {
  if (S.id === 'human') return humanTarget.call(this, S, a, st);
  return BEHAVIOUR[S.id].target.call(this, S, a, st);
}
function updateBird(S, a, dt, bdt, E) { BEHAVIOUR[S.id].fly.call(this, S, a, dt, bdt, E); }
function updateFrog(S, a, dt, bdt, E) { hop.call(this, S, a, dt, bdt, E, BEHAVIOUR[S.id]); }

// the methods added to the Creatures class
export const methods = { decide, targetFor, updateGround, updateBird, updateFrog, integrateBird, flock, nearHuman, homeFor, sidewalk };
