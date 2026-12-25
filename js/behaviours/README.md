# Behaviours

Each kind of creature has its own file here. The top of each file is a `SETTINGS` block in plain
words: times of day, shares of time, how long each bout lasts, how far it goes, what it runs from.
Under it is one `decide` function (for birds, `fly`) that uses those numbers.

## Files

| File | Creature | Decides |
|---|---|---|
| `human_male.js` | men | daily routine by role: sleep, prayer, work, school, market, beach |
| `human_female.js` | women | the same routine, in its own file so the two can differ |
| `child.js` | boys and girls | school on weekdays, home for lunch, play outside in the afternoon and on Friday, early to bed |
| `elder_male.js` | old men | retired: up early, prayers, the morning sat in a circle with other old men, a rest after lunch, home early |
| `elder_female.js` | old women | retired: a quiet day at home, sitting out at her door with the neighbours, visits next door, home early |
| `campus_bus.js` | school campus bus | two rounds each morning and afternoon between the city stop and the campus gate, parked otherwise, none on Friday |
| `jobs/common.js` | grown men | the working day: asleep, the walk to work, work, lunch, home; who gets which job and where |
| `jobs/*.js` | each kind of work | its hours, its clothes and its workplace: office worker, police officer, cleaner, airport worker, stall worker, shop worker, farm worker, army, boat worker, construction, factory, truck driver, loader, teacher, doctor or nurse, student, professor, taxi driver |
| `human_common.js` | everyone | homes, pavements, where people go for each state, the sleep check |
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
| `car.js`, `taxi.js`, `rickshaw.js`, `bus.js`, `truck.js` | road vehicles | size and speed |
| `train.js` | the train | top speed and how fast it speeds up and slows (stop length is in caps.js) |
| `helicopter.js` | helicopter | speed, height, its loop, how it tilts and banks |
| `fishing_boat.js` | small ships | speed, how far off shore, how much they rock |
| `cargo_ship.js` | the large ship | its loop between the port and the city island by the world clock: hours of crane work at each end (none 20:00 to 06:00), speed at sea, the 30 containers lifted off and on |
| `dolphin.js` | dolphins | speed, depth, how often and how high they leap |
| `crane.js` | tower crane | how far and fast the jib swings, the trolley and the hook |
| `index.js` | | the list that links each creature to its file |

Shared movement, used by many creatures, is in `shared/`:

- `shared/walking.js`: walking, turning, steering round obstacles, poses
- `shared/flying.js`: flying toward a target, perching, gliding, the starlings' flocking rule
- `shared/hopping.js`: the frogs' and toads' hop, hiding and calling
- `shared/herd.js`: where a herd animal goes (water, its mother, its leader, its own country)
- `shared/util.js`: small helpers

Creatures not in the world yet (dogs, cats, donkeys, chickens, crows, fish) get a file when they
arrive. The tractor, bicycles and motorbikes stand parked for now, so they get files when they
start to move. The machines' routes and models stay in `js/traffic.js`, `js/fleet.js`,
`js/railway.js` and `js/city.js`; their files here hold the numbers and the motion.

## Reading the settings

- Times are hours of the day on a 24 hour clock: `20` is 8 PM, `17.5` is 5:30 PM.
- `..._S` values are seconds, `..._MIN` are minutes, `..._M` are metres, `..._C` are °C.
- A pair like `[20, 60]` means "somewhere between 20 and 60", picked at random each time.
- A `SHARE` is a chance from 0 to 1: `0.6` means about 6 times in 10.
- Every animal also has its own small timing shift (up to about half an hour) and its own bout
  length factor, so no two act exactly alike.

## What the creature files can read

Each decide function gets `E`, the world's clock and weather this moment:

- `E.h`: hour of the day (0 to 24). `E.rise`, `E.set`: sunrise and sunset hours today.
- `E.sinceRise`: hours since sunrise (negative before it). `E.toSet`: hours until sunset
  (negative after it). `E.sinceSet`: hours since sunset. `E.day`: true while the sun is up.
- `E.month`: 1 = January ... 12 = December. `E.monsoon`: June to September. `E.winter`:
  November to March. `E.friday`: true on Fridays.
- `E.temp`: °C. `E.rain`: 0 (dry) to 1 (heavy).

## People's moods and energy

Every person has energy (0 to 1), a mood (calm, lively, tired, irritable, focused), how much they
like company (`sociability`), how easily heat, rain and crowds upset them (`temper`), and women a
liking for staying in (`homebody`). In `updateMood()` in the two human files, the energy changes
are for `ENERGY_HOURS` hours of an activity (1 hour as set): work drains it, sitting, praying and
time at home restore it, and a night at home fills it up. Below 0.28 to 0.3 a person is tired.
`STREAK_CAP` breaks up long runs of the same activity.

When someone goes `home`, they walk to the door of the nearest building to where they spend the
day (a village house's own door, or a city building's wall) and fade out there.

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
