"""Download the real-world data Living World is based on, and save it in small files the site can load.

Run by the "Fetch map data" GitHub Action (Actions tab > Fetch map data > Run workflow).
It can also be run on any computer with internet: pip install requests numpy rasterio, then
python tools/fetch_map_data.py

What it saves (under data/real/):
  osm_<area>.json   buildings, roads, water and named places from OpenStreetMap, in metres around the area's centre
  dem_<area>.bin    terrain heights from the Copernicus GLO-30 elevation model, 256 x 256 little-endian uint16 (decimetres)
  dem_<area>.json   size, bounds and height range for the .bin file
  areas.json        the centre and box actually used for every area, and where each centre came from
Map data (c) OpenStreetMap contributors, ODbL. Elevation: Copernicus DEM GLO-30, see SOURCES.md.
"""
import json, math, os, sys, time
import numpy as np
import requests

OUT = os.path.join(os.path.dirname(__file__), '..', 'data', 'real')
UA = {'User-Agent': 'LivingWorld-map-fetch/1.0 (static website build; GitHub Actions)'}
OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']

# Areas from OpenStreetMap. The centre is looked up by name; the fallback is only used if the lookup fails.
OSM_AREAS = {
    'peshawar': {'query': 'Qissa Khwani Bazaar, Peshawar, Pakistan', 'fallback': (34.0080, 71.5685), 'half_m': 600},
    'jhagra': {'query': 'Jhagra, Peshawar, Pakistan', 'fallback': (34.0390, 71.6070), 'half_m': 650},
    'gwadar': {'query': 'Gwadar Port, Gwadar, Pakistan', 'fallback': (25.1110, 62.3420), 'half_m': 900},
    # the educational area: the university campus in University Town (Imaad, 25 Dec), with the colleges beside it
    'education': {'query': 'University of Peshawar, Peshawar, Pakistan', 'fallback': (34.0010, 71.4860), 'half_m': 1000},
}
# Areas from the elevation model: (south, west, north, east) in degrees.
DEM_AREAS = {
    'kalam': (35.455, 72.545, 35.535, 72.625),
    'kumrat': (35.480, 72.175, 35.580, 72.275),
    'cholistan': (28.720, 71.290, 28.800, 71.370),
}
SIZE = 256


def env_override(name):
    v = os.environ.get(name.upper() + '_CENTRE', '').strip()
    if not v:
        return None
    lat, lon = (float(t) for t in v.split(','))
    return lat, lon


def geocode(q):
    r = requests.get('https://nominatim.openstreetmap.org/search', params={'q': q, 'format': 'json', 'limit': 1}, headers=UA, timeout=60)
    r.raise_for_status()
    js = r.json()
    if not js:
        return None
    time.sleep(1.1)  # Nominatim allows one request a second
    return float(js[0]['lat']), float(js[0]['lon']), js[0].get('display_name', '')


def overpass(q):
    last = None
    for url in OVERPASS:
        for attempt in range(3):
            try:
                r = requests.post(url, data={'data': q}, headers=UA, timeout=240)
                if r.status_code == 200:
                    return r.json()
                last = f'{url} HTTP {r.status_code}'
            except requests.RequestException as e:
                last = f'{url} {e}'
            time.sleep(10 * (attempt + 1))
    raise RuntimeError('Overpass failed: ' + str(last))


def to_local(lat0, lon0):
    k = 111320.0
    c = math.cos(math.radians(lat0))
    # x east, z south (the site's +z points to the south coast), metres
    return lambda lat, lon: (round((lon - lon0) * k * c, 1), round(-(lat - lat0) * k, 1))


def osm_area(name, a):
    centre = env_override(name)
    source = 'workflow input'
    if not centre:
        try:
            g = geocode(a['query'])
        except requests.RequestException as e:
            g = None
            print('  lookup failed:', e)
        if g:
            centre, source = (g[0], g[1]), 'Nominatim: ' + g[2]
        else:
            centre, source = a['fallback'], 'fallback (approximate)'
    lat0, lon0 = centre
    h = a['half_m']
    dlat = h / 111320.0
    dlon = h / (111320.0 * math.cos(math.radians(lat0)))
    s, w, n, e = lat0 - dlat, lon0 - dlon, lat0 + dlat, lon0 + dlon
    bbox = f'{s},{w},{n},{e}'
    q = f"""[out:json][timeout:180];
(
  way["building"]({bbox});
  way["highway"]({bbox});
  way["waterway"]({bbox});
  way["natural"~"water|coastline|beach|wood|scrub|tree_row"]({bbox});
  way["landuse"]({bbox});
  way["leisure"~"park|garden|pitch"]({bbox});
  way["man_made"~"pier|breakwater|groyne|quay"]({bbox});
  way["railway"]({bbox});
  way["amenity"~"university|college|school|hospital"]({bbox});
  relation["amenity"~"university|college|school|hospital"]({bbox});
  node["amenity"]({bbox});
  node["shop"]({bbox});
  node["natural"="tree"]({bbox});
);
out body geom;"""
    print(f'  {name}: centre {lat0:.5f},{lon0:.5f} ({source})')
    js = overpass(q)
    P = to_local(lat0, lon0)
    out = {'name': name, 'centre': [lat0, lon0], 'centre_source': source, 'half_m': h,
           'credit': '(c) OpenStreetMap contributors, ODbL', 'buildings': [], 'roads': [], 'water': [], 'areas': [], 'places': [], 'trees': []}
    for el in js.get('elements', []):
        t = el.get('tags', {})
        if el['type'] == 'node':
            x, z = P(el['lat'], el['lon'])
            if t.get('natural') == 'tree':
                out['trees'].append([x, z])
            else:
                out['places'].append({'x': x, 'z': z, 'amenity': t.get('amenity') or ('shop' if 'shop' in t else ''), 'name': t.get('name:en') or t.get('name', '')})
            continue
        if el['type'] == 'relation':  # a campus mapped as several outer rings: keep each ring as its own outline
            for m in el.get('members', []):
                if m.get('role') == 'outer' and m.get('geometry'):
                    out['areas'].append({'p': [P(g['lat'], g['lon']) for g in m['geometry']], 'type': t.get('amenity', ''), 'name': t.get('name:en') or t.get('name', '')})
            continue
        pts = [P(g['lat'], g['lon']) for g in el.get('geometry', [])]
        if len(pts) < 2:
            continue
        if 'building' in t:
            lv = t.get('building:levels', '')
            out['buildings'].append({'p': pts, 'type': t['building'], 'levels': float(lv) if lv.replace('.', '', 1).isdigit() else None,
                                     'height': t.get('height'), 'name': t.get('name:en') or t.get('name', '')})
        elif 'highway' in t:
            out['roads'].append({'p': pts, 'type': t['highway'], 'lanes': t.get('lanes'), 'bridge': t.get('bridge') == 'yes', 'tunnel': t.get('tunnel') == 'yes', 'name': t.get('name:en') or t.get('name', '')})
        elif 'waterway' in t or t.get('natural') in ('water', 'coastline'):
            out['water'].append({'p': pts, 'type': t.get('waterway') or t.get('natural')})
        else:
            kind = t.get('amenity') or t.get('landuse') or t.get('leisure') or t.get('natural') or t.get('man_made') or t.get('railway')
            out['areas'].append({'p': pts, 'type': kind, **({'name': t.get('name:en') or t.get('name', '')} if t.get('amenity') else {})})
    path = os.path.join(OUT, f'osm_{name}.json')
    with open(path, 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    print(f'    {len(out["buildings"])} buildings, {len(out["roads"])} roads, {len(out["water"])} water, {len(out["places"])} places -> {os.path.getsize(path)//1024} KB')
    return {'centre': [lat0, lon0], 'centre_source': source, 'bbox': [s, w, n, e]}


def dem_tile_url(lat, lon):
    ns = 'N' if lat >= 0 else 'S'
    ew = 'E' if lon >= 0 else 'W'
    name = f'Copernicus_DSM_COG_10_{ns}{abs(int(math.floor(lat))):02d}_00_{ew}{abs(int(math.floor(lon))):03d}_00_DEM'
    return f'https://copernicus-dem-30m.s3.amazonaws.com/{name}/{name}.tif'


def dem_area(name, box):
    import rasterio
    from rasterio.windows import from_bounds
    from rasterio.enums import Resampling
    s, w, n, e = box
    url = dem_tile_url(s, w)
    if dem_tile_url(n, e) != url:
        raise RuntimeError('area crosses a tile edge; pick a box inside one 1-degree tile')
    with rasterio.open(url) as src:
        win = from_bounds(w, s, e, n, src.transform)
        z = src.read(1, window=win, out_shape=(SIZE, SIZE), resampling=Resampling.bilinear).astype(np.float64)
    lo, hi = float(z.min()), float(z.max())
    dm = np.clip(np.round(z * 10), 0, 65535).astype('<u2')  # decimetres above sea level
    dm.tofile(os.path.join(OUT, f'dem_{name}.bin'))
    lat0 = (s + n) / 2
    meta = {'name': name, 'size': SIZE, 'bounds': box, 'units': 'decimetres, row 0 = north',
            'width_m': round((e - w) * 111320 * math.cos(math.radians(lat0))), 'height_m': round((n - s) * 111320),
            'min_m': lo, 'max_m': hi, 'source': url,
            'credit': 'Copernicus DEM GLO-30, (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA'}
    with open(os.path.join(OUT, f'dem_{name}.json'), 'w') as f:
        json.dump(meta, f, indent=1)
    print(f'  {name}: {lo:.0f} to {hi:.0f} m over {meta["width_m"]} x {meta["height_m"]} m')
    return {'bbox': list(box), 'min_m': lo, 'max_m': hi}


def main():
    os.makedirs(OUT, exist_ok=True)
    # ONLY=jhagra (comma list) fetches just those areas; JHAGRA_HALF_M widens the village square
    only = [x.strip() for x in os.environ.get('ONLY', '').split(',') if x.strip()]
    if os.environ.get('JHAGRA_HALF_M', '').strip().isdigit():
        OSM_AREAS['jhagra']['half_m'] = min(3000, int(os.environ['JHAGRA_HALF_M']))
    report, failed = {}, []
    rp = os.path.join(OUT, 'areas.json')
    if only and os.path.exists(rp):  # keep the report lines of the areas not fetched this time
        report = {k: v for k, v in json.load(open(rp)).items() if not k.startswith('_')}
    print('OpenStreetMap areas')
    for k, a in OSM_AREAS.items():
        if only and k not in only: continue
        try:
            report[k] = osm_area(k, a)
        except Exception as e:  # keep going so one failure doesn't lose the rest
            print('  FAILED', k, e); failed.append(k)
    print('Elevation areas')
    for k, b in DEM_AREAS.items():
        if only and k not in only: continue
        try:
            report[k] = dem_area(k, b)
        except Exception as e:
            print('  FAILED', k, e); failed.append(k)
    report['_fetched'] = time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime())
    report['_failed'] = failed
    with open(os.path.join(OUT, 'areas.json'), 'w') as f:
        json.dump(report, f, indent=1)
    print('Done.' + (' Failed: ' + ', '.join(failed) if failed else ' Everything downloaded.'))
    sys.exit(1 if failed and (only and set(failed) >= set(only) or len(failed) == len(OSM_AREAS) + len(DEM_AREAS)) else 0)


if __name__ == '__main__':
    main()
