# Living World · Peshawar

A real-time 3D world that runs in the browser. One procedural landscape holds a city, a KP village, farmland, forest, mountains, a river, the sea and red badlands. People, animals, birds and frogs go about their day, and the sun, moon, seasons and weather follow **real Peshawar time and weather**. Twelve shader effects can be switched on and off one by one to show what each one does.

**Live site:** https://danger-khan.github.io/Living-World/

![Overview on an autumn afternoon](screenshots/01-overview-autumn-afternoon.png)

**CV line:** *Living World (2026): real-time procedural 3D world in Three.js/WebGL with 11 hand-written shader effects (volumetric fog, planar reflections, caustics, subsurface scattering, PBR, ACES), live Peshawar weather and sun position, and 13 animal species whose behaviour is modelled on published field data.*

## Run it

It is a static site with no build step. Serve the folder with any web server:

```bash
cd experiments/2026-12-23-shader-world
python -m http.server 8000
# open http://localhost:8000/
```

Opening `index.html` straight from the file system will not work, because browsers block ES modules from `file://`.

URL options: `?q=auto|low|medium|high` (default `auto`: render resolution adjusts itself to keep the frame rate up; phones get lighter world density), `?seed=1234` (a different world), `?clean` (hide the panels for screenshots), `?dpr=1` (fix the render scale).

## Views and controls

There are three views. The page opens in the **drone** view.

- **Drone:** fly freely like a camera drone. It keeps some momentum, leans into turns, slides along walls instead of entering them, stays above the ground and never goes much higher than the mountain tops (about 70 m above the highest peak).
- **Follow:** pick a creature or a vehicle in the list and press **Follow** to watch it from behind. **Previous** and **Next** jump to another of the same kind; any key or **Back to drone** returns to the drone.
- **Through their eyes:** press **Eyes** to see from a person's, an animal's or a bird's eyes, or from a driver's seat, the train's cab or the helicopter. Drag to look around while it moves.

Drone keys:

- **Keyboard:** W A S D move, Q and E turn, Space up, Ctrl down, + and - change the speed (five steps, 4 to 72 m/s, also on the slider), Shift for a burst. Drag with the mouse to look around; the wheel pushes the drone forward or back.
- **Touch:** a stick (bottom left) moves the drone, the buttons (bottom right) turn and go up or down, and dragging with one finger looks around.
- The camera never moves by itself, except in Follow and Eyes. Tick **Orbit** if you want a slow automatic turn.
- The world wraps around: fly far enough past one edge and you come back in from the other side, over an endless sea.
- The minimap (top left) is a real picture of the world taken from straight above at midday when the page starts, softened a little. Click it to fly there.

### Drawing only what is in view

The views also keep the drawing cost down. People and animals, small props (stalls, posts, crates and the like) and far trees are only drawn when they are in front of the camera and within reach (props 420 m, people 380 m, animals 520 m, birds 700 m, frogs 70 m). Creatures far from the camera are moved every fourth frame instead of every frame. The ground and the buildings are still all built when the page starts; what changes is what is drawn each frame. Measured at fixed spots (medium quality): a village lane went from 158 draw calls and 1.28 M triangles to 123 calls and 0.52 M; a station platform from 93 calls and 0.81 M to 59 calls and 0.36 M. The smoke test checks these limits at fixed spots, so a change that makes the drawing heavier shows up as a failure.

If the page sees the computer's built-in graphics chip in use (Intel HD, UHD or Iris), it shows a short hint on choosing the separate graphics card for the browser, once.

## The 11 shader effects

Every effect has its own switch in the left panel. Compare the first two screenshots: same view, all effects on, then all off.

| # | Effect | Where you see it | How it works |
|---|---|---|---|
| 01 | Procedural noise | Terrain detail, field patterns, cracked earth, clouds, fog, unique tree shapes | Simplex and fBm noise in GLSL and JS; no image textures for nature |
| 02 | Normal mapping | Rock grain, badland cracks, asphalt, building windows, water ripples | Normals bent from a procedural height field (finite differences); canvas-made normal maps for facades |
| 03 | Roughness map | Wet roads in rain, glass vs concrete, rice paddies, calm vs windy water | Per-pixel roughness from biome, wetness and noise; canvas roughness maps |
| 04 | Ambient occlusion | Valleys, gullies, river banks | Baked per terrain vertex by sampling the horizon in 8 directions |
| 05 | Soft shadows | Everything under the sun or moon | PCF soft shadow map; the shadow box follows the camera |
| 06 | Subsurface scattering | Leaves, animal ears and skin lit from behind | Wrap lighting plus a back-light transmission term in a patched PBR shader |
| 07 | Planar reflection | Sea and river | A mirrored camera renders the world into a texture, distorted by the water normals; kept faint, so cranes and hills show only as a soft hint |
| 08 | Water caustics | River bed and shallow sea floor | Animated caustic pattern added under the water line, fading with depth |
| 09 | Volumetric fog | Winter haze, dust storms, rain mist, sun shafts | Full-screen ray march through 3D noise fog with a Henyey-Greenstein phase, using the depth buffer |
| 10 | Emissive bloom | Windows, street lamps, lanterns, headlights, lighthouse | HDR render target plus Unreal bloom |
| 11 | ACES tone mapping | Whole frame | ACES filmic curve on the HDR image |

## The world

Place names stand on signboards in the world (lit from inside at night), not as floating labels. The **Signboards** switch hides them.

- **City:** residential area, offices, a mosque, a school, a university (red brick with white domes), fire station, police station, gas station, a bazaar, food stalls, a taxi stand, a port with gantry cranes and a container ship, a huge tower under construction with a turning crane, a flyover with an underpass beneath, two bridges over the river, street lamps and a lighthouse.
- **City wall:** a brick wall with round towers and battlements marks the boundary between the countryside and the city, with arched gates where the two roads leave for the village and farms, in the spirit of Peshawar's old walled city.
- **Beach:** a wide sandy beach between the land and the sea, with wind ripples in the sand, palms, umbrellas and loungers, beach huts, a lifeguard tower, fishing boats pulled up on the sand, a tea stall and promenade lamps. Beach-goers sit, stroll and wade in by day and leave at night, and fewer come on cold days.
- **Traffic:** cars, yellow taxis, auto-rickshaws and painted buses. Pakistan drives on the left, so every vehicle keeps left. Fewer vehicles late at night, slower in rain.
- **Village:** flat-roofed mud and brick houses with courtyard walls, a mosque with a minaret, a hujra with a veranda, lanterns, haystacks and a tube-well.
- **Nature:** farmland with a Peshawar-valley crop calendar, a forest, snowy mountains, a river from the mountains to the sea, red badlands with mesas, beaches and the sea. (Peshawar has no coast; the sea is part of the made-up world.)
- **Nothing repeats:** the terrain, every building's size, paint, window pattern and rooftop clutter, and every tree's shape, tilt, size and colour come from the seed. Trees are also reshaped per instance in the vertex shader.

## Real Peshawar streets (OpenStreetMap)

The inner city is a real piece of Peshawar near Qissa Khwani Bazaar, taken from OpenStreetMap: every street, lane and footpath at its real place, with widths by road class (primary 11 m, secondary 9 m, tertiary 7.5 m, residential 6 m, service lanes 3.6 m, footpaths 2 m), land use (residential, commercial, parks, graveyards) as ground colour, and 65 mapped buildings on their real footprints, raised to a height that fits their type (houses 2 to 3 storeys, shops 3 to 5, hospitals 4 to 6). The script picks the 190 x 230 m part of the downloaded chunk with the most mapped streets and buildings. Plots OpenStreetMap has no buildings on are filled with the Blender buildings, each turned to face its nearest street. Cars, taxis and rickshaws drive the real streets (keeping left), and people walk along them. The fire station, police station, fuel station, school, university, taxi stand and the tower under construction keep their own blocks.

The data comes from the **Fetch map data** action (Actions tab > Fetch map data > Run workflow), which runs `tools/fetch_map_data.py` on GitHub's servers and saves the results in `data/real/`: OpenStreetMap extracts for Peshawar, Jhagra and Gwadar Port, and Copernicus GLO-30 elevation for Kalam, Kumrat and the Cholistan desert near Derawar Fort. Add `?procedural` to the address to see the made-up street grid instead.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database License (ODbL). Pakistan's outline: [Natural Earth](https://www.naturalearthdata.com/) (public domain). Elevation: Copernicus DEM GLO-30, © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA.

## The island

The land is an island in an endless sea: every edge of the map falls away into the water along a wandering shoreline, so from far off it reads as one landscape. The desert's edge wanders too, and its dunes run in crests across the wind.

## Vehicle models (Polyfork)

The cars, taxis and buses use free low-poly models from the [Polyfork catalogue](https://github.com/lucas-martinic/polyfork-catalog) (boxy 70s sedan, city taxi, city bus), loaded from polyfork.dev in the visitor's browser rather than copied into this repository, as Polyfork's licence allows for its free models. Each model is merged into one instanced mesh, so a whole fleet is one draw call. The files are kept in the browser's Cache API after the first visit (cookies hold only a few kilobytes, far too little for 3D models), so later visits load them from disk. If polyfork.dev can't be reached, the simple built-in vehicles stay. Add `?nomodels` to the address to use the simple ones. Thanks to Polyfork for the models.

## Jhagra village and Gwadar Port

- **Jhagra (Tehsil Chamkani, Peshawar):** OpenStreetMap has Jhagra's lanes but no buildings mapped yet, so the village takes the densest 220 m of its real lane network at half scale, draws the lanes as dirt tracks and builds the mud-brick houses along them, each facing its lane.
- **Gwadar Port:** the waterfront row takes Gwadar Port's mapped sheds, yards and port roads from OpenStreetMap at about one third scale (its sheds are too long to fit at full size), beside the container quay.

## Real mountains, desert and forest

- **Mountains:** the northern range is shaped by the real Kalam valley (Swat) and the western range by the Kumrat valley (Upper Dir), from Copernicus GLO-30 elevation: an 8 km square of each is fitted onto the map (1 m here is about 10 m there) with heights scaled the same way, then snow, rock and grass follow height and slope.
- **Desert:** the barren land is the Cholistan desert near Derawar Fort: dune shapes from its elevation data, pale ochre sand with wind ripples, and its native plants: phog (*Calligonum polygonoides*) and lana (*Haloxylon*) shrubs, with a few karir (*Capparis decidua*) and jand (*Prosopis cineraria*) trees.
- **Forest:** the trees follow a 2017 forest inventory of Gilgit-Baltistan: holm oak low down, deodar and chilgoza pine above it, then blue pine (the commonest, about 30%), spruce (about 20%) and fir, Himalayan birch at the tree line, and juniper scattered through all bands. Willows and poplars line the streams. Each species has its own shape: blue pine open and drooping, spruce tall and narrow, fir narrow and darkest, deodar a broad flat-tiered pyramid.

## Traffic

Vehicles keep to the left on the real streets, the outer roads and the city's ring road. Each one looks ahead in its own lane and brakes to keep a safe gap (about 1.5 m when standing, opening up with speed), so traffic queues behind slower vehicles and at junctions. At a junction a fixed order decides who gives way, so two vehicles never wait for each other for ever. Far from the camera the Polyfork models give way to simple boxes to save frame time.

## Behaviour modules

Each kind of creature has its own file in `js/behaviours/`, with its settings (times, shares,
speeds, distances) in plain words at the top. See [js/behaviours/README.md](js/behaviours/README.md)
for what each setting means and how to try a change.

```
js/behaviours/human_male.js     men's daily routine: sleep, prayer, work, school, market, beach
js/behaviours/human_female.js   women's daily routine (its own file, so the two can differ)
js/behaviours/human_common.js   homes, pavements, where people go, the sleep check
js/behaviours/cattle.js, buffalo.js, sheep.js, goat.js, markhor.js, deer.js   herd animals
js/behaviours/starling.js, gull.js, kite.js, bat.js                            birds and fruit bats
js/behaviours/bullfrog.js, toad.js                                             frogs and toads
js/behaviours/vehicles.js       car following, queuing and giving way
js/behaviours/car.js, taxi.js, rickshaw.js, bus.js, truck.js, train.js     vehicles: size, speed
js/behaviours/helicopter.js, fishing_boat.js, cargo_ship.js, dolphin.js, crane.js
js/behaviours/shared/           walking, flying, hopping, herding, helpers
js/behaviours/index.js          links each creature to its file
```
data/behaviour.json        researched speeds, group sizes and daily patterns for each species
js/physics.js              the collision grid and crowd separation they all share
```

## Collisions

People, animals, frogs, birds and the camera don't pass through buildings, walls, trees, posts or props. Instead of a full physics engine (which would cost frame time for little gain here), everything solid is drawn once into a 0.5 m grid over the map that stores how tall the obstacle is (about 8 ms at load). Walkers test the ground just ahead, steer round what they meet by trying headings to one side and keep to that side so they follow a wall instead of dithering, and pick a new goal if they are stuck. A spatial hash in 2 m cells keeps walkers from walking through one another. Birds rise over roofs, frogs turn back at walls, and the camera slides along a wall instead of entering it and stays above the ground. Real buildings from the map use their real outline; buildings turned to face a street use a turned box. All this costs about 1 to 2 ms a frame on a laptop.

## Packed city, roof tanks, lights per flat, car parks

- **Packed blocks:** every street is lined with shop-houses of two to five storeys standing wall to
  wall, with an open lit shop or a shutter on the ground floor, a coloured awning, and an alley every
  four to six houses. Behind them, small two and three storey houses fill the plots (a 3 m pass, then a
  2 m pass into the gaps). Each is only its outer walls and a roof, merged with the mapped buildings,
  so the old city costs less than before: 0.62 to 0.68 M triangles and 172 draw calls from above,
  against 0.85 M with the modelled fillers. Filler houses may cover a mapped footpath, never a street.
  The port, the market, the school ground and the hospital roof keep their open space.
- **Roofs:** each mapped roof has its own weathered concrete colour, and 1 to 3 round water tanks
  stand on the homes and flats (one instanced mesh).
- **One light per flat and floor:** each flat on each floor is lit or dark as one cell, on all its
  sides, with warm or cool light and some curtains. The share that is on follows the hour: most in
  the evening, fewer after 22:00, very few from 01:00 to 05:00 (`kitUniforms.uLitFrac`).
- **Underground car parks (`js/underground.js`):** a ramp runs down off a street into a basement deck
  with columns, painted bays, ceiling lamps that stay on, and parked cars. The ground is not drawn over
  the ramp (`setGroundHoles` in `js/world.js`); the deck lies under the blocks and is drawn only when
  the camera is near. The same module will carry the desert base's underground floors.
- **Joined streets:** a street that stopped short of another one, or of the ring road round the old
  city, gets a short link to it when no mapped building stands in the way, so lanes form loops. Where a
  building is in the way, the street ends at a paved yard with a steel gate.
- **Flying into the car park:** the drone can fly down the ramp, about the deck and back out. Each
  underground space is a set of boxes with floors, walls, ceilings and the ways between them
  (`spaces` and `confine` in `js/underground.js`); the doorway is as tall as the deck, and the drone
  eases to its height so it never sticks. The sea's surface, which runs under the land, is hidden while
  the camera is below ground. The desert base's floors will use the same system.

## Night rest, helipad and saved data

- **Night rest:** nobody works the tower crane or the port gantry cranes from 20:00 to 06:00. The tower
  crane eases to rest with the trolley in by the mast and the hook up, the load set down, and is left
  free to turn slowly with the wind. At night red lights burn over the cab, on the trolley over the
  hook, at the jib tip and on the counter-jib (`js/behaviours/crane.js`).
- **Helipad:** at 20:00 the helicopter leaves its loop, flies to the pad on the hospital roof, comes
  straight down onto it and its rotor runs down; at 06:00 the rotor runs up, it lifts straight off and
  flies back to its loop. Green lights ring the pad at night (`js/behaviours/helicopter.js`).
- **Saved data (`js/saved.js`, `sw.js`):** a banner asks once whether Living World may keep its files
  and your settings on this device. With "Accept", a service worker serves the site's files from the
  device on later visits (the page and the saved weather reading still try the network first), the
  vehicle models are kept in the browser's cache, and the panels' settings come back next time. With
  "No thanks", nothing is kept, and anything kept before is deleted. "Saved data" in World controls
  asks again. Only the answer itself is remembered either way.

## Airport

- **Airport (`js/airport.js`, `js/behaviours/aeroplane.js`):** built from Imaad's airfield and plane
  models (`models/glb/airfield.glb`, `plane.glb`, light versions). It stands outside the city wall, on
  the levelled grass inside the rail loop between the city and the mountains: a 140 m runway east to
  west along the mountains, a parallel taxiway, an apron, his terminal with its jet bridge, control
  tower, hangar, service vehicles and windsock, and his runway lights, which come on at night with the
  terminal glass. Steel mesh fences run round the field, with a solid wall behind the terminal and a
  guarded gate on the west side. The runway and the buildings are scaled separately (the runway long,
  the buildings and planes to people).
- **Planes:** two of his planes (`CAPS.planes`) take turns. One stands at the terminal while the other
  is pushed back, taxis to the east end, takes off westward and climbs away; a few minutes later it
  comes back in from the east over the sea on a 4 degree glide, lands, turns off at the west end and
  taxis back to its stand. Only one plane moves at a time, so only one is ever on the runway.
  "Airport" in Fly to goes there, and "Aeroplanes" can be followed or seen through their eyes.

## Military base in the desert, and passengers

- **Military base (`js/base.js`):** Imaad's own desert base, mostly underground, with his turret
  and tank. On the levelled sand stand his hangar, guard tower, tents, radar dish, entrance and
  fence; two of his tanks are parked by the hangar (not firing) and two of his turrets stand on the
  corners, turning slowly to watch. The world's own sand replaces the model's sand plate, so the base
  meets the dunes without a step. Below are three floors: a ramp runs down from the surface to the
  top floor, and an open stairwell joins the floors. The shell (floors, ceilings, walls, stairwell
  and ramp) is built to his layout and sizes so the drone can fly down, through every floor and back
  out, using the same underground system as the car park; the rooms' contents are his: barracks
  bunks, command room, vehicles, the missile silo and the missile, which stands still. Nothing
  fires. It stands inland in the desert, east of the railway, on a levelled 77 × 63 m site
  (15 m to one unit of his model). His inner walls stand on the middle and lowest floors, each with a
  doorway cut in its middle, and the drone cannot pass through them. Each floor says what it is: the
  command room on top (a long table and a wall of lit screens), rows of two-tier bunks with lockers in
  the middle, and the vehicle bay below with painted bays. "Military base" in Fly to goes there. His files are in `models/glb/` (light versions).
- **Passengers (`js/passengers.js`):** people gather on each platform between trains (more by day,
  few late at night), board one after another when the train stops, and a few get off and walk to
  the back of the platform.

## New land: industrial area, school campus and hospital

North-east of the city, where there was only sea, a new stretch of land (about 260 by 250 m, its
own wandering coast) holds Imaad's newer models (`js/newland.js`, sites in `NEWSITES` in `js/world.js`):

- **Road out:** a new gate in the city's north wall; the road passes the school campus gate and
  runs out to the industrial area. Traffic drives on it too.
- **Industrial area:** his factory and factory estate side by side, his truck yard in front of them.
  His trucks are split apart; one drives to the loading doors and back in working hours (8:00 to
  18:00) and counts within the truck cap in `js/caps.js`.
- **School campus:** his campus at the city end, gate facing the road; the hostel windows light at night.
- **Hospital:** his hospital faces the industrial road (no city plot is large enough without pulling
  down mapped buildings). The helicopter stands on his rooftop helipad; the ambulance drives out to
  the city's north gate and back, its beacon flashing, and counts with the cars. Its basement car
  park is lit; the ground is cut over his ramp so the drone can fly down into it.
- Planes come in to land along z = -103, so nothing tall stands near that line.
- Fly to: Industrial area, School campus, Hospital. Light copies are in `models/glb/`.

## Far sea: mountain island and icebergs

- **Mountain island:** Imaad's wild mountain island far out to the west (about 430 m across, peaks
  about 220 m), his birds circling it slowly. Fly to: Mountain island.
- **Icebergs:** five, of his two shapes, drifting and bobbing in the far north sea, cut at the
  waterline where his white part meets the blue. Fly to: Icebergs.
- Each keeps a coarse height map, so the drone flies over them and never through them, and its
  ceiling rises over the island's peaks. Settings in `js/islands.js`.

## The university

Imaad's university campus model stands on the new land north of the factories, on ground that reaches further out to sea for it. The road from the city gate runs on past the factories to its gate.

- The model was rebuilt as clean boxes, cylinders and round crowns, about 37,800 triangles, one crown on each tree trunk. His original stays in his models folder with the light copy beside it.
- The gate sign reads "University of Engineering and Technology" in light letters on his dark red board.
- The gates and the main doors slide open when someone comes within about 10 m between 6:00 and 21:00, and close after.
- Lamps glow at night, the fountain plays, and the glass doors are see-through.
- Its mosque is one of the places people gather to pray: those living nearest it go there (`js/behaviours/human_common.js`).
- The buildings block walkers and the drone wall by wall, so the paths between them stay open.
- "University (UET)" in Fly to takes you there.

## The village matched to its map

Imaad chose to match the village to the real map in every way:

- Houses stand only inside the village's mapped edge, along its mapped lanes, so there are fewer of them (about 100).
- The river comes down from the mountains inside the railway loop, west of the village, and then follows the mapped river through the village's south-west to the sea. Near the top it bends round Imaad's desert base, which stands where the map's river runs.
- The two city roads end at the village's edge and run on as its lanes; no city road crosses the village.
- The bazaar lines the village's longest mapped lane.
- The farmsteads keep to the new river banks.

## Cargo ship loop

Imaad's coaster now sails between the port and the city island far out at sea, as Imaad asked: "make it loop through the other city island but 3 to 4 hrs stay at each port and with full loading and unloading" (`js/behaviours/cargo_ship.js`, routes in `js/fleet.js`). Where the ship is comes from the world clock (Peshawar time): a timetable is worked out from 06:00 on 1 January 2026, so everyone sees the same ship at the same hour. At each end the cranes lift all 30 containers off, one at a time, and then put 30 new ones on, each load in its own colours, so what comes off is not what goes on. A stay is 3 to 4 hours of crane work, and the cranes keep their night rest (none from 20:00 to 06:00), so a ship in port at night waits and finishes in the morning. At the port the two gantry cranes take turns, their trolleys running out over the ship and back over the quay; what comes off is stacked between the crane legs, the next load waits either side, and lorries clear and refill the yard while the ship is away. At the island the ship lies alongside the pier, bow to the shore, under a new harbour crane on the pier whose jib turns from the ship to the pier and the beach; to leave it backs out, then turns for home. The run out is about 660 m and the run home about 700 m, at 4.5 m/s, slowing into each berth. On the way a fault was found and fixed: 43 shoppers headed for a market given as a pair of numbers instead of a place, got no position at all and were never drawn; following one through their eyes broke the camera (`js/behaviours/human_common.js` now reads either form). The smoke test's walking check now sets the clock to late morning and lets people wake, so it gives the same answer at any hour it is run. The stepped bow of the coaster is now a smooth pointed bow, and the hull sits deeper (the waterline 2.8 m up its side, and 0.35 m more with all 30 boxes on board), so its red bottom stays under water at both ports, loaded or empty.

## Imaad's six people

The people of the world are now Imaad's own six models: a man, a woman, a boy, a girl, an old man and an old woman (`js/people.js`, made by `tools/people/`). Each is a light copy of 1,100 to 1,800 triangles (the old drawn bodies were 1,900), cut at the hips, knees, shoulders, elbows, wrists and neck, so everyone still walks, sits, prays, works and sleeps as before, each body with its own joint positions. Children are the boy and the girl; about one in five villagers, shoppers, farmers and beach-goers is old, walks more slowly and a little bent, and leans on a cane whose tip stays on the ground. Clothes, skin and hair are coloured person by person (shirt, trousers or skirt, a waistcoat on some men, a pakol or white topi, a beard, a dupatta on most women and some girls), so no two look alike. Each kind of person is one instanced mesh: the shader reads where every piece of every person is from a small texture, so all 300 people take six draw calls, fewer than before. `?oldpeople` in the address brings back the old bodies.

## Children and old people have their own days

Children, old men and old women now each follow a file of their own (`js/behaviours/child.js`, `elder_male.js`, `elder_female.js`). Children go to the nearest school on weekdays (none on Friday), come home for lunch, run about outside with the children of the same few streets in the afternoon, and are in for dinner and in bed by about nine. Old men are up early, go to the mosque for the sunset and Friday prayers, spend the morning sitting in a circle with other old men by the mosque or the market, facing in to talk, rest at home after lunch, sit out again in the late afternoon and are home before dark; when one sits, he holds his cane upright beside him. Old women keep a quiet day at home, sit out at their door with the neighbours in the cool of the morning and late afternoon, now and then walk slowly to a neighbour's house, and are home early. Everyone still sleeps between 8 and 11 PM and wakes between 6 and 8 AM.

## The school campus bus

A yellow school bus (`js/campusbus.js`, timetable in `js/behaviours/campus_bus.js`) brings pupils from a stop on the city's coastal road to the school campus on the new land in two rounds each morning (from 7:00 and 7:30) and takes them back in two rounds each afternoon (from 13:36 and 14:06), keeping to the left of the road, and stands with its nose at the campus gate the rest of the day and all night. There are no rounds on Friday. It is one of the three buses the caps allow.

## Somewhere to sit

Each old man has a moorha, a round reed stool, in his neighbourhood's circle by the mosque or the market, facing in; each old woman has one by her door, her back to the house, looking out at the lane. When they sit, they sit on it, and the old men's canes stand on the ground in front of them, leaning in to the hand. Everyone else who sits down sits on the ground with their legs out in front. The long kameez of the women and girls is now split at the hips and moves with each leg, like a wide shalwar, so it no longer hangs through a stool.

## Every man has a job

Every grown man now has one fixed job and one workplace (`js/behaviours/jobs/`, one file for each kind of work, with its hours, its clothes and its place, and `common.js` for the day they share). Each morning he sets off half an hour before work, walks there, is seen working (bent to the work, or standing on duty), has lunch nearby, and walks home after; on his day off (Friday for most) and after work he keeps the routine of his part of town. The jobs are office worker, police officer, street cleaner, airport ground crew, food cart seller, shop worker, farm worker, soldier, boat worker, builder, factory hand, truck driver, loader, teacher, doctor or nurse, student, professor and taxi driver. Each takes the nearest workplace of his kind that he can walk to without crossing the sea or a river; soldiers live in the barracks of the desert base. A man who makes no headway for two minutes (a long wall, the river in the way) takes a rickshaw: he is out of sight for the ride and gets down at his workplace. Clothes go with the job: a black shirt, khaki trousers and peaked cap for the police, olive green and a cap for soldiers, a hard hat and an orange hi-vis vest for builders, an orange overall for street cleaners, a hi-vis vest for the airport crew and loaders, a blue overall for factory hands, a white coat at the hospital, and a waistcoat for teachers and professors. Two new small two-storey offices stand beside the new land's north road (`js/offices.js`), with the city's offices as the others' workplaces. Tapping a person shows his job while he is on duty. Village children with no school they can walk to have their lessons at the village mosque or near home. Women, children and old people keep their own routines.

Women's dress: the long kameez is the colour of the top, split at the hips so it moves with each leg, a baggy shalwar now reaches the ankles, and when a woman or girl sits the kameez lies closed over her lap and falls over her knees.

## The university area

North of Imaad's engineering university model lies a university area laid out from the real campus map (OpenStreetMap), at a quarter of its real size, the same scale as the village. Its outline is the real campus outline, placed so that the engineering university's own spot inside it falls on Imaad's model, as the two are neighbours in real life. The ground was raised out of the sea for it (`world.js`, `EDU`), level with his university, which stays exactly as it was; where the outline touches the corner of the mountains, the mountains stand. Its roads, lawns, sports fields and buildings come from the map on their real outlines (the roads a little narrower so the smaller blocks keep their room), and every building blocks walkers. Where the outline overlaps his university's grounds and the new land's roads, nothing of the map is built, so those stay as they are. Half of the professors teach in its departments. Two icebergs moved further out to make room, and the minimap now shows the whole area. No real names show in the view. Map data (c) OpenStreetMap contributors, ODbL.

## Keeping time at walking speed

Every man walks to his nearest mosque and sets off early enough for the walk, so he is there when the prayer begins; nobody sets off once it has started. Working men are up in time (never before 6) to walk to work by their start time. A cart seller boxed in by shops still gets round to his cart. A smoke check runs a whole day at real walking speed: the morning walk to work, the sellers at their carts, and the old men at the mosque at sunset.

## The country at 6.25 m to the kilometre

The map is now five times larger: all of Pakistan at 6.25 m to the kilometre, about 10.5 by 9.5 km, with
each group of places set down in its own province (`js/worldmap.js`, `js/rehome.js`):

- **Punjab:** the city, where Lahore is, by the eastern border, with the airport and the industrial land.
- **Khyber Pakhtunkhwa:** the village where Jhagra is, with its farms, river, forest and mountains, and the
  UET and the university area beside it.
- **Balochistan:** the military base in the desert, near Kharan.
- **Gwadar:** the beach and the port, on the east bay beside the hammerhead headland.
- **Sindh:** a second port at Karachi (`js/karachi.js`), with two cranes, a container yard and a shed.

Between them lie the country's own ground (the northern ranges, Siachen's ice, the Indus and the Kabul river,
the Punjab plain, the Balochistan hills and desert, the Thar), an 18.7 km railway loop through four
stations (Karachi, Lahore, KPK, Balochistan) with a road beside it (`js/highways.js`), and the islands out
at sea. The cargo ship runs between Gwadar and Karachi with 3 to 4 hours at each port.

Every place is still built and run where it was designed; each one is moved to its province for drawing.
Add `?small` to the address for the earlier layout (the land at 1.25 m a km round the places).

## The land in Pakistan's shape

The land is now shaped like Pakistan (`world.js`, `PAK`): the country's real outline from Natural Earth (`data/real/pakistan_outline.json`, 1:50m, public domain), north up, at 1.25 m to the kilometre. Natural Earth draws the borders each side holds on the ground, so Gilgit-Baltistan and Azad Kashmir are in. It keeps the Siachen glacier as a separate area; at Imaad's ask it is joined on, with no coast along the border the two share, as a tongue of ice from the northern mountains down to the sea, coloured as ice in every season. Everything that was here before stays where it was: the outline is placed where the old land fits it best, so the old square becomes the south and the eastern belt (its south coast lies at Karachi's latitude), and the university area's top comes out near the real Peshawar. Balochistan's dry ranges are added in the west, the Punjab plain east of the university area, and mountains in the north-west and the far north, highest in Gilgit-Baltistan. The old mountains slope down into the added land. Two stretches of the old sea stay sea, in front of the city's sea wall and the port, so the outline there follows the old coast. The factories' strip of new land also sticks out a little past the real border. Beyond the borders is open sea, as before. The added land is one piece of coarser ground (8 m), about 16,000 triangles, with no shadow and no trees. The minimap shows the whole country. Two icebergs moved back out to sea, and the world now wraps round at 4.4 km.

## The propeller plane

Imaad's propeller plane (made in his Model Studio) stands at its own stand at the east end of the apron, beside the two jets. It takes its turn on the runway like them, one plane at a time, with follow and cockpit views. It is a light copy of his 232,000-triangle model (about 7,100 triangles, `models/glb/prop_plane.glb`), with a far copy of about 1,800 for when it is more than 120 m away. Its propeller and spinner are kept as their own pieces and turn about the nose: slowly while it taxis, fast on the runway and in the air, and not at all while it is parked or towed. His model's gentle rocking is left out. It taxis, takes off and lands more slowly than the jets (`behaviours/aeroplane.js`, `PROP`).

## Calmer, painted water

At Imaad's ask the sea, the river and the harbour are calmer and more opaque (`js/water.js`). The surface has one broad, slow swell with a faint finer ripple on top, the reflection is a quarter of what it was and softened toward the sky, and the sun glint is weaker. The colour comes from the depth of the water: light turquoise over the shallows, smoothly darker to deep blue far out, fully deep by 14 m, the depth of the open sea floor, so the edge of the map data shows no seam. The bottom shows only at the very edge of the shore, foam is a thin line there, and at night the water goes dark. The river uses the same colours, so the two read as one water where they meet, and still flows downstream.

## No repeating patterns

After Imaad's video on Wang tiles, the walls, paving, water, fields and new land were checked for a picture that repeats, from the drone at height and at street level. None showed a visible tile repeat: the ground already takes its colour from noise, the facade picture starts at a random point on each building and floor row, and the water now has no fine pattern. What did repeat was one beige on nearly every mapped city wall, so the walls are now plastered or painted from a range of Peshawar colours (creams and beiges with pale yellow, pink, grey, green and blue washes and the odd bare brick), each a little lighter or darker (`wallTint` in `js/osmcity.js`). Wang tiles are kept for any place where a repeat shows up later.

## Food carts

Imaad's food cart (a light copy beside his model: about 3,000 triangles from 195,000, colours kept) stands on four city street corners and in front of five shops in the village bazaar (`js/foodcarts.js`). In the city a cart takes the angle between two streets at a crossing, clear of both kerbs, of buildings and of the stalls, its counter facing the crossing. Each cart has its own seller (role `vendor` in `js/behaviours/human_male.js`): he comes out mid-morning, stands behind the counter facing his buyers, takes short breaks close by and goes home late. People out shopping or walking sometimes stop at a cart near them to buy, and in the village people stop at the counters along the bazaar. The cart's lantern is lit from 17:30 until the carts close at 23:00. All the carts in the city are drawn as one instanced cart and one lantern, and the same for the village, only when the camera is near.

## 300 people

The world holds 300 people (`js/caps.js`). The first 200 keep their old places. Of the other 100, forty work or study on the new land: by day they keep to the front of the factories, the truck yard, the school, the hospital and the university, some walk between them, and in the evening they go in at their site's gate. Thirty more live in the village and thirty in the city. People further than 40 m away are drawn without their small parts, so the busy views stay within their drawing limits.

## Gulls in flocks

By day the gulls over the sea fly as two loose flocks, by the three rules Craig Reynolds described in 1986: keep apart from your nearest neighbours, fly the way they fly, and stay close to them. Each gull keeps track of its flock-mates and heads for the middle of the whole flock, and one that falls behind flies harder to catch up; the flock opens round a crane or a mast and closes again behind it, and now and then one leaves to plunge for a fish. Some gulls still follow the ferry, walk the beach and roost there at night. There are 40 gulls, 13 starlings, 3 black kites and 4 fruit bats (60 birds in all). The flocking code is shared with the starlings' murmuration (`js/behaviours/shared/flying.js`, `js/behaviours/gull.js`).

## Drawing less, for phones

- Trees more than 180 m away are drawn as plain two-tier cones and round crowns in the same seasonal colours, all kinds together, so the whole forest costs a handful of draws.
- Reeds, pebbles and similar small plants, small props and four-legged animals are drawn only while they are more than a few pixels big.
- People further than 40 m are drawn without their small parts (hands, beard, cap, veil, waistcoat), and the base's tanks and turrets from within 130 m.
- Roof tanks, solar panels, low props and small body parts cast no shadows; the sea's mirror image is not redrawn when the camera is low and well inland.
- The mountain island is drawn from a coarse copy when it is far off.
- All shaders are compiled at the start, so nothing stalls when it first comes into view.

## Islands far out at sea

`js/islands.js` places Imaad's own models far out at sea: three palm islets and his round city
island (beach, ring road, houses, glass towers, park, striped lighthouse, pier and boat). Each has a
near version with every part and a far version with only the big shapes. At night the island's
windows light by the same rule as the city's flats (the share that is on follows the hour) and the
lighthouse lamp turns. The models' own spin and sun light from the export are not used.

## Village houses, bazaar, farmsteads and port

- **Village houses** follow Imaad's photos of a KP village: reddish-brown brick or plastered walls (blue-grey or cream) on a low plinth, a concrete band at each floor, a flat roof with a low parapet and a pale coping, often a stair-head room or rebar stubs where a floor may come later, a courtyard with brick paving and a shut gate in front, or the house standing right on the lane. Every roof has solar panels on steel frames, tilted about 25 degrees and facing south, 4 to 16 a house (instanced). About one roof in five has a small round plastic water tank; the village has no big water towers. Houses go first along the real lanes, then more are built against them, side by side with their courtyards in line or back to back, so the village grows in joined clusters with shared walls and narrow paths between (about 230 houses). The ground between them is packed earth, with green only towards the fields. (They were once storybook houses with tiled gable roofs; Imaad asked for flat roofs with solar panels instead.)
- **Village bazaar** (a place button): the main road through the south of the village is lined on both sides with one and two storey shops touching each other. Each has a roller shutter that is up from 06:00 to 21:00 (with goods on shelves, a counter and a tube light inside) and down otherwise, a sloping awning on thin posts, and a concrete pavement strip, an open drain and a slab over it at the door. Most have a board with a plain trade word in Urdu (general store, vegetables, grocery, tea, tailor and the like, no names). Some roof edges carry purple or yellow LED strips at night, bare bulbs hang over the fronts, and handcarts stand at the road edge. Inside an open shop the walls are whitewashed and lit, and at night the light spills onto the road. Through the village the road is old, dusty grey asphalt with patches and no painted lines. While the shops are open, villagers come to the bazaar and walk on the pavement and in the road; three rickshaws wait in a row and motorbikes are parked at the road edge (they count against the same caps as the moving ones). Side lanes keep their openings.
- **No street lamps in the village:** a bare white bulb by each door and gate instead, and power lines: concrete poles a little out of true along the bazaar and the lanes, sagging wires along each side and across the street at every angle, service wires to the roofs, meter boxes and one pole with a transformer.
- **Window lights:** each house's windows are lit only while someone who lives there is home and awake. Houses with nobody of their own on the map keep the usual hours of a village home: lit from dusk to a bedtime between 20:30 and 23:00, and for a while after waking before dawn. At 02:00 the village is dark.
- **Farmsteads up the river,** towards the mountains: a flat-roofed farmhouse, an open cattle shed with a manger and fodder, and fenced pens (posts, two rails, a shut gate). Cattle, water buffalo, sheep and goats live in the pens and don't roam (wild markhor and chital still do). A channel is dug from the river to a trough in each pen, and the buffalo pen has a pond to wallow in. The fences are walls in the collision grid, so the animals stay in. Each farmstead stands on a trodden earth yard that fades softly into the grass.
- **The port** has the quay with bollards, ship-to-shore cranes, stacks of 20 ft containers (6.06 x 2.44 x 2.59 m, corrugated sides, door bars) and a steel portal-frame warehouse.
- **The city bazaar** has timber stalls with cloth awnings, counters, shelves and goods, and food stalls with a cauldron and a tandoor, set out along the real streets without touching any building.

## Seafront

The city's east edge is an engineered seafront. From the sea inward: rock armour at the foot of the wall, a 1.5 m concrete sea wall with a 1.0 m parapet, joints every 10 m and steps down to the water every 60 m, an 8.5 m green belt with palms, shade trees and benches facing the sea, a 4 m paved walkway raised 150 mm above the road with lamps every 24 m, then the 9 m coastal road and the city. About 11,700 triangles in about 6 draw calls.

## Storybook farms

The farmland uses a soft, toy-like look: bright clean greens, tan field paths and round puff
trees in green, blossom pink and autumn orange (with little stacked-cone pines). The village
itself now follows Imaad's photos (see above).

## Grass, crops and drift planting

Grass tufts, farm crops and wildflowers are GPU-instanced (`js/grass.js`): the ground near the
camera is cut into 24 m tiles, each planted once, so thousands of plants cost four draw calls.
Plants follow drift planting: slow noise fields gather grass into lush swathes with thin patches
between, and wildflowers into soft-edged drifts of one species each (wild mustard, corn poppy,
field bindweed, common vetch, wild marigold) along field edges, river banks and open land. Most
flower heads open in spring and with the winter mustard; a few stay open all year.

## Coast

The city's south side ends in a stone quay wall with a paved strip and bollards
(`js/quaywall.js`); the east side keeps its sea wall, and the beach and village coast stay
natural. The lighthouse stands on a rubble-mound breakwater. The river has the sea's colours,
starts on land and stops at the coast. Cliff faces take their rock pattern from the face itself,
so they read as grey stone rather than dark streaks.

## Models from OpenSCAD code (96 models, each with an STL)

Every prop, farm building, facility, vehicle, person and animal in `models/scad/` is OpenSCAD code:
`farm.scad` (barn, silo, greenhouse, windmill, market stall, four raised crop beds with single
plants, fence, gate, bench, haystack, scarecrow, well, trough, beehive, hen coop, lamp),
`facilities.scad` (mosque, school, shop, bank, restaurant, fuel station, police station, fire
station, hospital, cinema, tube well, water tank), `vehicles.scad` (car, taxi, rickshaw, bus,
decorated truck, tractor, motorbike, bullock cart, bicycle) and `creatures.scad` (men, a woman,
a child, cows, buffalo, sheep, goat, markhor, chital, donkey, dog, chicken, starling, crow, gull,
black kite, flying fox, bullfrog, toad). Units are metres.

```bash
sudo apt-get install openscad && pip install trimesh
python3 tools/build_models.py            # all models, or name some: python3 tools/build_models.py barn silo
```

The script writes `models/stl/<model>.stl` (the whole model, ready for a slicer or any 3D viewer),
renders each colour part on its own and packs them, coloured, into `assets/scad_models.glb` for
the site. Open **models.html** to turn each model round and read its size and triangle count.

In the world, farmsteads (barn, silo, fenced yard, trough, tractor or cart), greenhouses with
beehives, a windmill, scarecrows, haystacks and tube wells stand on the farmland; raised crop
beds, hen coops with chickens, wells, benches, motorbikes and bicycles sit beside the village
houses. Everything placed is in the collision grid, so people and animals walk round it. The
moving people, animals and traffic still use their animated bodies; the OpenSCAD versions of
them are in the gallery and as STL files.

## Speed and the stats line

Add `?stats=1` to the address, or press I, to see a stats line: the page's own work per frame
(CPU ms), the time between frames, draw calls, triangles, the render scale and the graphics chip
in use. When the frame time is far above the CPU time, the graphics chip is the limit.
In automatic quality the page first turns costly effects down, one step at a time (slower mirror
and shadow updates, no grass, no water mirror, lighter fog and no glow, no fog, smaller shadow
map), and only then lowers the resolution, never below 0.75, so edges stay sharp. It steps back up
when there is room. Grass is left out of the water's mirror image, sun shadows fade out before
sunset and are skipped once gone, and the shadow box is tighter round the view.

## Train timetable

The train runs on the world's clock (`js/railway.js`): it speeds up to 11 m/s, runs to the next
station, slows down and stands there for `CAPS.trainStopMinutes` (15 minutes, in `js/caps.js`).
Its place is worked out from the clock, so a visitor can arrive mid-journey or mid-stop, a reload
does not restart it, and a faster clock in the Time menu moves it faster. A lap takes about
64 minutes, of which about 4 are spent moving (6%). Each station has a board that reads
"Departs in 12 min" while the train stands there, or "Next train 12:15". The rails are two
continuous strips round the loop, each platform follows the track's curve, the name boards stand on
the platforms, and the track bed and platform edges are fenced off for people and animals.
Where the two roads cross the line there is a level crossing (`js/crossings.js`): the track dips
so the rail tops sit just above the road, red and white barriers come down when the train is within
90 m and coming, the lamps flash, and traffic waits until the train has cleared the road.

## Trees

Besides Imaad's four OpenSCAD trees (round, low-poly, pine and palm, kept as he designed them),
the world has nine trees of our own in `models/scad/trees_wild.scad`, in the same low-poly style:
an oak, a tall slender tree, a spreading shade tree, a layered pine, a birch, a weeping tree, a
bare tree, a stump and a fallen log. Each tree has a visible branching trunk under faceted leaf
clumps. Each of the seven standing trees also has a far version with about half the triangles,
and every 0.4 s each tree is drawn with the near or the far version by its distance (90 m).
Bark is drawn in the shader, with no picture files: brown bark gets long fissures and a little
moss near the ground, and pale bark (birch, palm) gets dark marks and faint rings. Leaves turn
yellow and red in autumn and some trees drop them in winter, following the world's seasons.
Layered pines and birches grow in the forest with stumps and fallen logs on its floor, oaks and
shade trees in the village groves, weeping and tall trees by the river, and bare trees on dry
ground. Triangle counts stayed about the same as before (forest view 1.50 M before, 1.47 M after).

## Asphalt roads

The black roads (the city's mapped streets and the two roads out to the village, bridges included)
are drawn with an asphalt surface made in the shader (`js/asphalt.js`), with no picture files: dark
stone grain in two sizes, a few worn and patched areas, a solid yellow line near each edge and
white centre dashes, 3 m on and 3 m off, running along the road. Streets narrower than 7 m are plain
asphalt with no lines, as in town. The lines fade out over the last few metres of a road and where
streets meet, so they never cross at a junction. The grain fades with distance so it does not
shimmer, and rain darkens the road and makes it shine.

Nothing stands on a street: market stalls sit on the pavement beside the street with their
corners clear of the kerb, filler buildings keep to their plots, the 9 m coastal road behind the
promenade is kept clear, and a mapped building that a street runs through or brushes is left out.
The smoke test checks every city building and stall against the streets and the coastal road.

## The whole village

The village is built from the whole of the village's mapped outline in OpenStreetMap (its
residential area, about 850 by 800 m), fitted at about a quarter of its real size into a circle
of radius 112 m in the middle of the farms (scale 0.237). Every mapped lane in that circle is laid
out: about 3.2 km of real lanes, 748 m in the world (1.6 km of the real lanes lie inside the outline
itself, the rest just round it). The lanes stop at the edge of the two roads from the city and join
them there. Houses stand along the lanes, facing them, and keep clear of the roads, the river bank
and the railway. OpenStreetMap has no houses mapped in the village, so the houses are placed by the
code: 38 along the real lanes and 23 more filling the parts where the map has no lanes. The fields ring the village. The map data covers a 3 km square round
the village (`Fetch map data` with `only = jhagra` and `jhagra_half_m = 1500`).

## Imaad's own models in the world

These OpenSCAD models are Imaad's designs, kept as he wrote them (only scaled to metres, coloured with
the library's `P()` parts, and joined where a part floated): `trees.scad` (pine, round, palm,
low-poly), `train.scad` (locomotive, coach, wagon, straight track), `helicopter.scad`,
`dolphin.scad`, `tractor.scad` (cab tractor), `bicycle.scad`, `fishing_boat.scad`,
`cargo_ship.scad` and `star_container.scad`. Each has its STL in `models/stl/` and shows in
`models.html`.

- **Trees:** palms along the beach and seafront, pines through the forest and up the hills,
  round and low-poly trees in the groves round the village and farms (`js/vegetation.js`).
- **Railway** (`js/railway.js`): a 1.6 km closed loop that wanders (not a circle or an ellipse)
  through four stations: City, Mountain, Desert and Port. The track is `track_straight` bent piece
  by piece along the curve, so the rails run on without gaps; it rides on a ballast bank, crosses
  the river twice on bridges with piers and railings, and each station has a platform, a shelter
  and a sign. The train (locomotive and three cars) slows into each station, waits, and sets off.
- **Sea** (`js/fleet.js`): five fishing boats, each on its own wandering loop over open water; the
  cargo ship sails a loop between the port and the city island (see Cargo ship loop); old boats lie on the beach; a
  pod of dolphins swims offshore and leaps now and then; star containers sit on the port stacks.
- **Air:** the helicopter flies a slow loop over the city with its main and tail rotors turning;
  a helipad sits on the hospital roof.

## How many things move: `js/caps.js`

Every moving thing is capped in one place: 300 people, 100 animals, 60 birds, 5 dolphins, 5 cars,
3 buses, 2 trucks, 5 rickshaws, 1 tractor, 10 bicycles, 10 motorbikes, 5 small boats, 1 large ship,
1 helicopter, and a train of a locomotive and 3 cars. Change a number there and every system
follows. Trees, buildings and crops are not capped.

## River flats

The river's banks look like the winter river flats near the city: a pale dusty floodplain in broad
soft patches, worn footpaths and faint tracks winding across it, dry kans reed in loose clumps that
thicken into a dense belt along the water, a few dark shrubs, and small pink and white stones.

## Smoke test

`tests/smoke.mjs` loads the site in a headless browser and checks that it starts with no errors,
that every moving thing keeps to its cap, that the railway has its four stations and the train its
cars, that the OpenSCAD models load, that no real place names show, and that frames render and the
helicopter moves.

```
python3 -m http.server 8811                                  # in the site folder
npm i -D playwright && npx playwright install chromium       # once
node tests/smoke.mjs                                         # or: node tests/smoke.mjs <url>
```

It prints PASS or FAIL for each check and exits with 1 if anything fails. `SHOTS=<folder>` saves a
screenshot; `CHROME=<path>` uses a browser you already have.

## Buildings from the map's tags

Inside the real Peshawar and Gwadar chunks, a mapped point of interest picks a model: a place of
worship gets the mosque, a shop the shop, a bank, ATM or money changer the bank, a restaurant the
restaurant, a cinema or theatre the cinema, a doctor or laboratory a small clinic, and a building
tagged hospital or school gets that model. Inside a mapped building the model takes the
building's place, turned and sized to its footprint; on open ground it is built at the point,
facing the nearest street, when it fits.

## Minimap

The minimap in the top-left corner is the island drawn from the world's own masks (sea, beach,
farms, village, forest, mountains, desert, city) with the roads, the river and the village houses.
The arrow is where you are and which way you face. Tap or click the map to fly there.

## Buildings made in Blender

The city's buildings, the tower under construction and the tower crane are generated by a Python script that drives Blender (`blender/build_city_kit.py`, run headless with the `bpy` package) and exported as one GLB (`assets/city_kit.glb`, about 3.9 MB). Every model is built from parameters with a fixed seed, so no two are the same: 14 apartment blocks and shop-houses, 10 office towers (taller ones step back near the top), 14 brick houses with boundary walls and gates, the construction tower and the crane, and the civic buildings: a fire station with three 4.2 x 4.6 m appliance bays and a hose-drying tower, a police station with a 2.4 m boundary wall, gate, sentry box and flagpole, a fuel station with a 5.5 m canopy over four pump islands and a kiosk, a U-shaped two-storey school with a verandah, and a red-brick college hall with a clock tower and domes.

**Standards and dimensions used** (common practice for RCC-frame buildings in Pakistan and the building-code ranges they follow):

| Element | Value |
|---|---|
| Floor-to-floor height | 3.2 m residential, 3.8 m offices, 4.2 m shop and office ground floors, 3.6 m construction tower |
| Slab | 0.15 to 0.22 m RCC slab with a 0.25 m edge band |
| Columns | 0.35 m (residential) and 0.6 m (office) on the building corners; 6 m grid in the construction tower |
| Windows | sill 0.9 m (1.0 m in houses), head 2.1 to 2.2 m above the floor, glass set back 0.12 m in a reveal |
| Balconies | 1.2 to 1.5 m deep on alternate bays, 1.0 m railing |
| Parapet | 1.0 m on every roof |
| Roof | stair and lift room 3.0 m high, overhead water tanks |
| Houses | set back from the plot line, 2.1 m boundary wall, 1.8 m gate |
| Scaffolding | standards every 2 m, ledgers every 2 m in height, working boards on two faces |
| Tower crane | 2 m lattice mast, 60 m jib, 12 m counter-jib with counterweight |
| City roads | 9 m carriageway (two 3.65 m lanes plus gutters), 2 m footpaths |

**Triangle counts:** apartments 1,000 to 5,200 each, offices 1,200 to 6,500, houses about 380 to 480, construction tower 13,500, crane mast 3,400, jib 360, civic buildings 270 to 1,150 each, KP village houses with courtyards about 480 (one storey) and 690 (two storeys), bazaar and food stalls 100 to 250, a 20 ft container (with corrugated sides) about 280, a portal-frame warehouse about 130; about 103,000 for the whole kit (61 models, 4.4 MB). In the world, all modelled buildings, houses, stalls and containers together come to about 101,000 triangles; the whole scene is about 440,000 to 580,000 triangles in about 235 draw calls from the overview. As placed in the city (about 60 buildings plus the tower and crane), about 114,000 triangles, drawn in about a dozen calls because every copy of a material is merged into one mesh. When the camera is far from the city, the simple box buildings stand in for the modelled ones (a two-level LOD).

**Surface layers:** each model surface is shaded in three layers in the shader, so the models stay light: (1) a colour layer, the paint or material colour with a per-building tint; (2) a texture layer, a procedural pattern for the material: plaster grain, brick courses in stretcher bond (230 x 75 mm bricks with 10 mm joints), concrete formwork lines (1.2 x 0.6 m panels), brushed metal, glass pane edges, also used to bend the normals; (3) a noise sheet on top for stains and rain streaks, so no two walls look alike. At night a different set of windows is lit in each building.

To rebuild the kit: `pip install bpy` (Blender as a Python module, version 5.3 was used), then `python3 blender/build_city_kit.py`.

## Speed

- **Auto quality:** the render resolution drops when the frame rate falls below about 40 fps and rises again above about 57 fps, between 50% and 150% of the screen.
- Volumetric fog is ray-marched at half resolution and composited at full resolution; the mirror image for the sea and river and the shadow map are redrawn every second frame.
- Cheaper terrain shader (fewer noise calls), lamp glow only near towns, PCF shadows, and no shadows from small birds and frogs.
- The top bar shows the current frame rate.

## Local time, seasons and weather

- **Time:** Pakistan Standard Time (UTC+5). Live by default, or fast-forward, or pick any hour and day.
- **Sun and moon:** real positions for Peshawar (34.0151 N, 71.5249 E), with moon phase, so sunrise, sunset and day length match the date.
- **Seasons:** grass and leaf colour, autumn colours, bare winter trees, spring blossom, the snow line, river flow and crops (green wheat in winter, mustard flowers in January and February, golden wheat in April, harvest in May, flooded rice paddies in the monsoon).
- **Weather:** live from Open-Meteo (free, no key), refreshed every 15 minutes: clouds, rain, thunderstorms with lightning, fog, wind (drives leaf sway, water ripples, clouds and rain slant) and temperature. Rain shows only when rain is measured: a rain or drizzle code with 0 mm shows as cloud, drizzle stays light, and when the nearby airport's own observation (NOAA Aviation Weather Center, public domain) reports no rain, none is shown. Every hour a GitHub workflow (`.github/workflows/weather.yml`, `tools/fetch_weather.py`) saves the reading as `weather.json` on the `weather-data` branch, keeping only one commit there and never touching `main`; if a visitor's network blocks Open-Meteo, the page reads that saved file (up to 6 hours old) and shows its time. With neither, it uses the typical climate for the month, always dry. You can also pick clear, overcast, rain, thunderstorm, fog or dust storm by hand, and "Back to live weather" returns to the live reading. Weather data by Open-Meteo.com (CC BY 4.0).

## Creatures and their real behaviour

Behaviour for each species was read from Wikipedia and Animal Diversity Web and stored in `data/behaviour.json`, with a link for every source (see `SOURCES.md`). Each animal has its own size, colour, pace, timing and bout lengths, so no two act alike. Use **Follow a creature** to ride along and read what it is doing and why.

| Creature | Where | What it does, by time of day |
|---|---|---|
| People | City pavements, bazaar, school, port, village, fields | Walk at 1.1 to 1.65 m/s each, shop, study, farm, work at the port, sit at the hujra in the evening, gather at the mosques at sunset and Friday noon, go home at night |
| Cattle (with zebu humps) | Farmland herds | Graze in daylight, lie down to chew the cud mostly at night, calves suckle near 06:00, 11:30 and 19:00 |
| Sheep | Farmland flocks | Graze dawn to dusk in 20 to 90 minute bouts, rest in 45 to 90 minute bouts, keep together, run from people who come close |
| Goats | Badlands | Browse, stand on hind legs for high leaves, climb rocks, shelter at night, in rain and in midday heat |
| Water buffalo | River banks | Graze morning and evening, wallow at midday with only eyes and nostrils above water, rest together at night |
| Markhor | Mountain ledges | Females in herds of about 8 to 9, adult males alone; forage most in early morning and late afternoon; males lock horns in the winter rut |
| Chital (spotted deer) | Forest herds | Feed before sunrise and late afternoon to midnight, rest at midday, drink twice a day, sleep before sunrise |
| Common starlings | Over the farmland | Feed on the ground near cattle, roller-feed, form a murmuration just before sunset in the cooler months (each bird follows its 7 nearest neighbours), roost at night |
| Gulls | Coast and sea | Soar, hover and plunge-dive, follow the ferry, walk the beach with head bobs, roost in the evening |
| Black kites | Over the city | Soar in circles on thermals (higher at midday), swoop on bazaar scraps, roost at night |
| Indian flying fox (fruit bat) | Roost tree by the village | Hang upside down by day and fan their wings in sunshine, leave one by one 20 to 30 minutes after sunset, feed in the orchards at night |
| Indian bullfrog | River banks | Hide by day, hop along the bank at night, call in the monsoon chorus with puffed vocal sacs |
| Asian common toad | Village lanes | Shelter by day, catch insects under street lamps at night, call at the start of the monsoon |

Speeds for most animals are not given in the sources, so they are estimates and are marked as such in the data file.

## Screenshots

| | |
|---|---|
| ![All effects off](screenshots/02-same-view-all-effects-off.png) All 11 effects off | ![City at night](screenshots/03-city-at-night.png) City at night |
| ![Bazaar](screenshots/04-bazaar-and-food-stalls-night.png) Bazaar and food stalls | ![Port](screenshots/05-port-river-mouth.png) Port and river mouth |
| ![Monsoon storm](screenshots/06-monsoon-thunderstorm-village.png) Monsoon thunderstorm, flooded paddies | ![Winter fog](screenshots/07-winter-fog-morning.png) Winter fog morning |
| ![Cattle](screenshots/08-follow-cattle-herd.png) Following a cattle herd | ![Phone](screenshots/09-phone.png) Phone layout |
| ![Beach](screenshots/10-beach.png) The beach | ![City wall](screenshots/11-city-wall-and-gates.png) City wall, gates and bridges |

The screenshots were taken in a software renderer with no GPU, so a real browser looks smoother.

## Tech

- **Three.js r170** (bundled in `vendor/`, no CDN), plain ES modules, no build step.
- Custom GLSL injected into Three's PBR material (`onBeforeCompile`) for terrain, foliage, rim light and SSS; custom shaders for sky, water and fog.
- Render pipeline: scene to an HDR target with depth → volumetric fog pass → bloom → ACES output.
- Instanced meshes for trees, animals and vehicles, merged geometry for buildings, so the whole world draws in a few hundred calls.

```
index.html, css/style.css
js/main.js        renderer, post-processing, time and weather loop
js/world.js       terrain, biomes, river, terrain shader
js/sky.js         sky, sun, moon phase, stars, clouds
js/water.js       sea and river with planar reflection
js/fog.js         volumetric fog pass
js/vegetation.js  procedural trees, shrubs and rocks
js/city.js        buildings, places, bridges, flyover, port, ships
js/village.js     village houses with solar panels, bazaar, power lines, window lights, mosque, hujra
js/farmsteads.js  farmsteads up the river with fenced pens, channels and troughs
js/underground.js car park ramps cut into the ground and lit decks below
js/saved.js       saved-data banner, remembered settings (with sw.js, the service worker)
js/airport.js     airport from Imaad's airfield and planes; behaviours/aeroplane.js the planes
js/base.js        military base in the desert (Imaad's base, turret and tank), flyable floors
js/passengers.js  passengers on the station platforms
js/islands.js     Imaad's palm islets and city island far out at sea
js/beach.js       beach props: umbrellas, huts, lifeguard tower, boats, stall
js/traffic.js     vehicles (left-hand traffic)
js/creatures.js   13 species, body rigs and behaviour
js/astro.js       Peshawar sun and moon positions, local time
js/season.js      seasons and climate averages
js/weather.js     live Open-Meteo weather and fallback
js/ui.js          panels, fly-to, follow camera
js/view.js        drone, follow and through-their-eyes views; WASD, Q/E, Space/Ctrl and touch
js/cull.js        draws only the props in view and within reach
js/signs.js       place-name signboards (one texture atlas)
js/seafront.js    sea wall, green belt, walkway and rock armour
js/osmcity.js     builds streets, land use and buildings from OpenStreetMap data
js/physics.js     collision grid, steering and crowd separation
js/polyfork.js    loads and caches the Polyfork vehicle models
tools/fetch_map_data.py  downloads OpenStreetMap and elevation data (run by the Fetch map data action)
js/kit.js         loads the Blender kit, layered surface shader, merges copies
blender/build_city_kit.py  Blender script that builds assets/city_kit.glb
data/behaviour.json  researched creature behaviour with sources
```

## Repo setup

`docs/CLAUDE-IN-CHROME-SETUP.md` has step-by-step instructions (and a ready prompt) for Claude in Chrome to switch on GitHub Pages and polish this repo's page.

## Licence and credits

Code © 2026 Imaad Ullah Khan Yameen. Three.js is MIT-licensed (`vendor/three/LICENSE`). Behaviour data and climate sources are listed in `SOURCES.md`.
