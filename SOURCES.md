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


## Real places (data/real)

- OpenStreetMap, © OpenStreetMap contributors, ODbL 1.0: https://www.openstreetmap.org/copyright . Extracts around Qissa Khwani Bazaar (Peshawar), Jhagra (Tehsil Chamkani, Peshawar) and Gwadar Port, downloaded with the Overpass API; centres looked up with Nominatim. The exact centres and boxes are in data/real/areas.json.
- Copernicus DEM GLO-30, © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved. Read from the public AWS open data copy: https://registry.opendata.aws/copernicus-dem/ . Areas: Kalam (35.455-35.535 N, 72.545-72.625 E), Kumrat valley (35.48-35.58 N, 72.175-72.275 E), Cholistan dunes near Derawar Fort (28.72-28.80 N, 71.29-71.37 E).
- Pakistan's outline: Natural Earth 1:50m Admin 0 Countries (https://www.naturalearthdata.com/), public domain; read from https://github.com/nvkelso/natural-earth-vector (geojson/ne_50m_admin_0_countries.geojson). Natural Earth draws de facto borders: Gilgit-Baltistan and Azad Kashmir are part of its Pakistan, and the Siachen glacier is a separate, undetermined area, joined on here at Imaad's ask.

## Forest and desert plants

- Forest inventory and analysis in Gilgit-Baltistan (International Journal of Climate Change Strategies and Management, 2017): https://www.emeraldinsight.com/doi/full/10.1108/IJCCSM-05-2017-0100 . Species shares (blue pine about 30%, spruce about 20%, then deodar, holm oak, fir, birch, juniper, chilgoza pine) and elevation bands (holm oak below 2,600 m; deodar and chilgoza 2,200-3,000 m; fir, blue pine and spruce 2,600-3,400 m; birch above 3,000 m; juniper at all elevations above 2,200 m).
- WWF, Western Himalayan subalpine conifer forests: https://ecoregions.worldwildlife.org/ecoregions/im0502 . Fir belt at 3,000-3,500 m, mixed fir, blue pine and spruce forest, birch and rhododendron near the tree line.
- Edaphic factors and distribution of vegetation in the Cholistan desert, Pakistan (FAO AGRIS record): https://agris.fao.org/search/en/records/64725332e17b74d2224fd464 . Calligonum polygonoides, Aerva javanica, Dipterygium glaucum, Capparis decidua and Haloxylon salicornicum on the less saline sands.
