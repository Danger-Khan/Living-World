// How many moving things the world holds. Change the numbers here; every system reads them.
// Trees, buildings, crops and other things that stand still are not capped.
export const CAPS = {
  people: 300,                    // the first 200 as before; the next 100 spread over the new land, the village and the city
  // land animals other than people: 100 in all
  animals: { cattle: 16, sheep: 22, goat: 14, water_buffalo: 8, markhor: 10, chital: 14, indian_bullfrog: 10, asian_common_toad: 6 },
  // birds (the flying fox counts here): 60 in all
  birds: { starling: 13, gull: 40, black_kite: 3, flying_fox: 4 }, // 60 in all (Imaad, 25 Dec); 40 gulls so the flocks over the sea read as flocks
  // fish and dolphins in the sea: 25 at most
  fish: 25, dolphins: 5,
  // road traffic (taxis count as cars)
  vehicles: { car: 5, bus: 3, truck: 2, rickshaw: 5 },
  // on farms and in the village
  tractor: 1, bicycle: 10, motorbike: 10,
  // sea: small boats (Imaad's fishing boats) and one large ship under way
  smallShips: 5, largeShips: 1,
  helicopters: 1,
  planes: 2,                      // at the airport: one at a time on the runway
  propPlanes: 1,                  // Imaad's propeller plane, at its own stand (31 Dec: "Yes, add it")
  trainCars: 3,                   // behind the locomotive
  trainStopMinutes: 15,           // how long the train stands at each station, on the world's clock
};
export const creatureCounts = () => ({ human: CAPS.people, ...CAPS.animals, ...CAPS.birds });
