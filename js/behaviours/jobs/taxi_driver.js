// Taxi driver: waits at his taxi stand and drives the city's streets, some of them into the night. His day is
// the driver's in human_male.js (case 'driver'); this file names the job and his stand.
import { decide as maleDecide } from '../human_male.js';
export const SETTINGS = { CLOTHES: null };
export function workplace(sys, a) { return (a.home || [0, 0]).slice(); }
export function decide(a, E) { return maleDecide.call(this, a, E); }
