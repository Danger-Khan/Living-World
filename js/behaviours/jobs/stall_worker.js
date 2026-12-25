// Stall worker: keeps one of the food carts (js/foodcarts.js), out from mid-morning until late with short
// breaks. His day is the cart seller's in human_male.js (case 'vendor'); this file names the job and his cart.
import { decide as maleDecide } from '../human_male.js';
export const SETTINGS = { CLOTHES: null };
export function workplace(sys, a) { return a.cart ? a.cart.stand.slice() : sys.sidewalk(); }
export function decide(a, E) { return maleDecide.call(this, a, E); }
