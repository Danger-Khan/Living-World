export const TAU = Math.PI * 2;
export const rnd = (r, a, b) => a + (b - a) * r();
export const pick = (r, a) => a[Math.floor(r() * a.length)];
