# Behaviours

Each kind of creature has its own file here. The top of each file is a `SETTINGS` block in plain
words: times of day, shares of time, how long each bout lasts, how far it goes, what it runs from.
Under it is one `decide` function (for birds, `fly`) that uses those numbers.

## Files

| File | Creature | Decides |
|---|---|---|
| `human_male.js` | men | daily routine by role: sleep, prayer, work, school, market, beach |
| `human_female.js` | women | the same routine, in its own file so the two can differ |
| `human_common.js` | both | homes, pavements, where people go for each state, the sleep check |
| `cattle.js` | cattle | graze, lie, stand; calves suckle at set hours |
| `buffalo.js` | water buffalo | graze morning and evening, wallow in the river in the heat |
| `sheep.js` | sheep | graze, lie, run from people who come close |
| `goat.js` | goats | browse, rear up for leaves, climb; shelter in rain and heat |
| `markhor.js` | markhor | feed at dawn and dusk, rest at midday, winter rut |
| `deer.js` | chital (spotted deer) | sleep before dawn, drink twice a day, midday rest |
| `starling.js` | starlings | feed near cattle, murmuration before sunset, roost at night |
| `gull.js` | gulls | follow the ferry, walk the beach, soar and plunge |
| `kite.js` | black kites | soar on thermals over the city, swoop on the market |
| `bat.js` | flying foxes | hang by day, leave after sunset, feed in orchards at night |
| `bullfrog.js` | Indian bullfrogs | hide by day, hop at night, call in the monsoon |
| `toad.js` | Asian common toads | shelter by day, catch insects under lamps, call in May and June |
| `vehicles.js` | road traffic | car following, queuing and giving way |
| `index.js` | | the list that links each creature to its file |

Shared movement, used by many creatures, is in `shared/`:

- `shared/walking.js`: walking, turning, steering round obstacles, poses
- `shared/flying.js`: flying toward a target, perching, gliding, the starlings' flocking rule
- `shared/hopping.js`: the frogs' and toads' hop, hiding and calling
- `shared/herd.js`: where a herd animal goes (water, its mother, its leader, its own country)
- `shared/util.js`: small helpers

Creatures not in the world yet (dogs, cats, donkeys, chickens, crows, fish) get a file when they
arrive. The dolphins and the machines (cars, buses, trucks, rickshaws, motorbikes, bicycles, the
tractor, the train, the helicopter, cranes, ships) still live in `js/traffic.js`, `js/fleet.js`
and `js/railway.js`.

## Reading the settings

- Times are hours of the day on a 24 hour clock: `20` is 8 PM, `17.5` is 5:30 PM.
- `..._S` values are seconds, `..._MIN` are minutes, `..._M` are metres, `..._C` are °C.
- A pair like `[20, 60]` means "somewhere between 20 and 60", picked at random each time.
- A `SHARE` is a chance from 0 to 1: `0.6` means about 6 times in 10.
- Every animal also has its own small timing shift (up to about half an hour) and its own bout
  length factor, so no two act exactly alike.

## How many there are

The numbers of each creature and machine are in `js/caps.js`, not here.

## Trying a change

1. Change a number in a file's `SETTINGS`, for example `BED_TO: 23` to `BED_TO: 22` in
   `human_male.js`.
2. Open the site and set **Time** to a custom hour, or to play speed, to watch that time of day.
   Press **I** to show the speed line.
3. Run the smoke tests (`tests/smoke.mjs`, see the main README) to check nothing broke.

On GitHub you can edit a file in the browser (the pencil button) and commit to `main`; the site
updates a minute or two later.
