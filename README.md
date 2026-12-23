# Living World · Peshawar

A real-time 3D world that runs in the browser. One procedural landscape holds a city, a KP village, farmland, forest, mountains, a river, the sea and red badlands. People, animals, birds and frogs go about their day, and the sun, moon, seasons and weather follow **real Peshawar time and weather**. Twelve shader effects can be switched on and off one by one to show what each one does.

**Live site:** https://danger-khan.github.io/Living-World/

![Overview on an autumn afternoon](screenshots/01-overview-autumn-afternoon.png)

**CV line:** *Living World (2026): real-time procedural 3D world in Three.js/WebGL with 12 hand-written shader effects (volumetric fog, planar reflections, caustics, subsurface scattering, PBR, ACES), live Peshawar weather and sun position, and 13 animal species whose behaviour is modelled on published field data.*

## Run it

It is a static site with no build step. Serve the folder with any web server:

```bash
git clone https://github.com/Danger-Khan/Living-World.git
cd Living-World
python -m http.server 8000
# open http://localhost:8000/
```

Opening `index.html` straight from the file system will not work, because browsers block ES modules from `file://`.

URL options: `?q=low|medium|high` (quality, phones default to low), `?seed=1234` (a different world), `?clean` (hide the panels for screenshots), `?still` (no auto-orbit), `?dpr=1` (force pixel ratio).

## The 12 shader effects

Every effect has its own switch in the left panel. Compare the first two screenshots: same view, all effects on, then all off.

| # | Effect | Where you see it | How it works |
|---|---|---|---|
| 01 | Procedural noise | Terrain detail, field patterns, cracked earth, clouds, fog, unique tree shapes | Simplex and fBm noise in GLSL and JS; no image textures for nature |
| 02 | Normal mapping | Rock grain, badland cracks, asphalt, building windows, water ripples | Normals bent from a procedural height field (finite differences); canvas-made normal maps for facades |
| 03 | Roughness map | Wet roads in rain, glass vs concrete, rice paddies, calm vs windy water | Per-pixel roughness from biome, wetness and noise; canvas roughness maps |
| 04 | Ambient occlusion | Valleys, gullies, river banks | Baked per terrain vertex by sampling the horizon in 8 directions |
| 05 | Soft shadows | Everything under the sun or moon | PCF soft shadow map; the shadow box follows the camera |
| 06 | Subsurface scattering | Leaves, animal ears and skin lit from behind | Wrap lighting plus a back-light transmission term in a patched PBR shader |
| 07 | Planar reflection | Sea and river | A mirrored camera renders the world into a texture, distorted by the water normals |
| 08 | Water caustics | River bed and shallow sea floor | Animated caustic pattern added under the water line, fading with depth |
| 09 | Fresnel rim light | Edges of trees, buildings and animals; water turns to mirror at grazing angles | Schlick Fresnel term |
| 10 | Volumetric fog | Winter haze, dust storms, rain mist, sun shafts | Full-screen ray march through 3D noise fog with a Henyey-Greenstein phase, using the depth buffer |
| 11 | Emissive bloom | Windows, street lamps, lanterns, headlights, lighthouse | HDR render target plus Unreal bloom |
| 12 | ACES tone mapping | Whole frame | ACES filmic curve on the HDR image |

## The world

- **City:** residential area, offices, a mosque, a school, a university (red brick with white domes), fire station, police station, gas station, a bazaar, food stalls, a taxi stand, a port with gantry cranes and a container ship, a huge tower under construction with a turning crane, a flyover with an underpass beneath, two bridges over the river, street lamps and a lighthouse.
- **City wall:** a brick wall with round towers and battlements marks the boundary between the countryside and the city, with arched gates where the two roads leave for the village and farms, in the spirit of Peshawar's old walled city.
- **Beach:** a wide sandy beach between the land and the sea, with wind ripples in the sand, palms, umbrellas and loungers, beach huts, a lifeguard tower, fishing boats pulled up on the sand, a tea stall and promenade lamps. Beach-goers sit, stroll and wade in by day and leave at night, and fewer come on cold days.
- **Traffic:** cars, yellow taxis, auto-rickshaws and painted buses. Pakistan drives on the left, so every vehicle keeps left. Fewer vehicles late at night, slower in rain.
- **Village:** flat-roofed mud and brick houses with courtyard walls, a mosque with a minaret, a hujra with a veranda, lanterns, haystacks and a tube-well.
- **Nature:** farmland with a Peshawar-valley crop calendar, a forest, snowy mountains, a river from the mountains to the sea, red badlands with mesas, beaches and the sea. (Peshawar has no coast; the sea is part of the made-up world.)
- **Nothing repeats:** the terrain, every building's size, paint, window pattern and rooftop clutter, and every tree's shape, tilt, size and colour come from the seed. Trees are also reshaped per instance in the vertex shader.

## Peshawar time, seasons and weather

- **Time:** Pakistan Standard Time (UTC+5). Live by default, or fast-forward, or pick any hour and day.
- **Sun and moon:** real positions for Peshawar (34.0151 N, 71.5249 E), with moon phase, so sunrise, sunset and day length match the date.
- **Seasons:** grass and leaf colour, autumn colours, bare winter trees, spring blossom, the snow line, river flow and crops (green wheat in winter, mustard flowers in January and February, golden wheat in April, harvest in May, flooded rice paddies in the monsoon).
- **Weather:** live from Open-Meteo (free, no key), refreshed every 15 minutes: clouds, rain, thunderstorms with lightning, fog, wind (drives leaf sway, water ripples, clouds and rain slant) and temperature. If the live request fails, it falls back to Peshawar's monthly climate averages. You can also pick clear, overcast, rain, thunderstorm, fog or dust storm by hand.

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
| ![All effects off](screenshots/02-same-view-all-effects-off.png) All 12 effects off | ![City at night](screenshots/03-city-at-night.png) City at night |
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
js/village.js     village, mosque, hujra, lanterns, haystacks
js/beach.js       beach props: umbrellas, huts, lifeguard tower, boats, stall
js/traffic.js     vehicles (left-hand traffic)
js/creatures.js   13 species, body rigs and behaviour
js/astro.js       Peshawar sun and moon positions, local time
js/season.js      seasons and climate averages
js/weather.js     live Open-Meteo weather and fallback
js/ui.js          panels, labels, fly-to, follow camera
data/behaviour.json  researched creature behaviour with sources
```

## Repo setup

`docs/CLAUDE-IN-CHROME-SETUP.md` has step-by-step instructions (and a ready prompt) for Claude in Chrome to switch on GitHub Pages and polish this repo's page.

## Licence and credits

Code © 2026 Imaad Ullah Khan Yameen. Three.js is MIT-licensed (`vendor/three/LICENSE`). Behaviour data and climate sources are listed in `SOURCES.md`.
