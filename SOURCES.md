# Sources
## Creature behaviour
Each creature's daily pattern, group size, speeds and actions come from the pages below, read on 23 Dec 2026. The full notes are in `data/behaviour.json`; values marked `"estimate": true` there are guesses where no source gave a number.

**Human pedestrian** (*Homo sapiens*)
- https://en.wikipedia.org/wiki/Preferred_walking_speed
- https://en.wikipedia.org/wiki/Circadian_rhythm
- https://en.wikipedia.org/wiki/Transition_from_walking_to_running

**Cattle (taurine and zebu)** (*Bos taurus (incl. zebu, Bos indicus)*)
- https://en.wikipedia.org/wiki/Cattle
- https://www.msdvetmanual.com/behavior/behavior-of-production-animals/behavior-of-cattle

**Domestic sheep** (*Ovis aries*)
- https://en.wikipedia.org/wiki/Sheep
- https://www.msdvetmanual.com/behavior/behavior-of-production-animals/behavior-of-sheep?media=%27

**Domestic goat** (*Capra hircus*)
- https://en.wikipedia.org/wiki/Goat
- https://www.msdvetmanual.com/behavior/behavior-of-production-animals/behavior-of-goats

**Water buffalo** (*Bubalus bubalis*)
- https://en.wikipedia.org/wiki/Water_buffalo
- https://animaldiversity.org/accounts/Bubalus_bubalis

**Markhor** (*Capra falconeri*)
- https://en.wikipedia.org/wiki/Markhor
- https://animaldiversity.org/accounts/Capra_falconeri

**Chital (spotted deer)** (*Axis axis*)
- https://en.wikipedia.org/wiki/Chital
- https://animaldiversity.org/accounts/Axis_axis/

**Common starling** (*Sturnus vulgaris*)
- https://en.wikipedia.org/wiki/Common_starling
- https://en.wikipedia.org/wiki/Flocking
- https://www.biokids.umich.edu/critters/Sturnus_vulgaris/

**Black-headed gull** (*Chroicocephalus ridibundus*)
- https://en.wikipedia.org/wiki/Black-headed_gull
- https://en.wikipedia.org/wiki/Gull
- https://en.wikipedia.org/wiki/Bird_flight
- https://animaldiversity.org/accounts/Larus_ridibundus

**Black kite** (*Milvus migrans*)
- https://en.wikipedia.org/wiki/Black_kite
- https://en.wikipedia.org/wiki/Bird_flight
- https://animaldiversity.org/accounts/Milvus_migrans/

**Indian flying fox** (*Pteropus medius*)
- https://en.wikipedia.org/wiki/Indian_flying_fox
- https://animaldiversity.org/accounts/Pteropus_giganteus

**Indian bullfrog** (*Hoplobatrachus tigerinus*)
- https://en.wikipedia.org/wiki/Hoplobatrachus_tigerinus
- https://animaldiversity.org/accounts/Hoplobatrachus_tigerinus

**Asian common toad** (*Duttaphrynus melanostictus*)
- https://en.wikipedia.org/wiki/Duttaphrynus_melanostictus
- https://animaldiversity.org/accounts/Duttaphrynus_melanostictus/

## Peshawar climate, time and sky

- Monthly temperatures, rain and rain days: https://en.wikipedia.org/wiki/Climate_of_Peshawar
- Live weather: Open-Meteo forecast API (no key), https://open-meteo.com/
- Sun and moon positions: low-precision formulas from the Astronomical Almanac, worked out for Peshawar (34.0151 N, 71.5249 E, Pakistan Standard Time UTC+5).
- Crop calendar (wheat sown in November and harvested in May, mustard flowering in Jan-Feb, rice and maize in the monsoon) and the winter haze and summer dust used in offline mode are general knowledge of the Peshawar valley, not from a cited page.

## Code

- three.js r170 (MIT), bundled in `vendor/three/`.
- 2D and 3D simplex noise in GLSL by Ashima Arts and Stefan Gustavson (MIT).
- Water caustic pattern: a widely shared iterative sine formula, adapted.
