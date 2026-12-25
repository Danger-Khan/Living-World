// Student: a young man at school, college or the university by day. His day is the student's in
// human_male.js (case 'student'); this file names the job.
import { decide as maleDecide } from '../human_male.js';
export const SETTINGS = { CLOTHES: null };
export function workplace(sys, a) { return (a.home || [0, 0]).slice(); }
export function decide(a, E) { return maleDecide.call(this, a, E); }
