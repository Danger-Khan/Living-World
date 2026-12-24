"""Fetch the current weather for the world and save it as weather.json.

Run every hour by .github/workflows/weather.yml. Two free sources, no keys:
  - Open-Meteo (https://open-meteo.com, CC BY 4.0): the reading the site uses.
  - NOAA Aviation Weather Center (https://aviationweather.gov, public domain): the nearby
    airport's latest observation (METAR), used only to cross-check whether it is really raining.
Usage: python tools/fetch_weather.py OUT.json
"""
import json, sys, time, datetime as dt, urllib.request

LAT, LON = 34.0151, 71.5249          # the same point as PESHAWAR in js/astro.js
STATION = 'OPPS'                      # the nearby airport's ICAO code
UA = {'User-Agent': 'living-world-weather/1.0 (GitHub Actions)'}

def get(url, timeout=30):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode('utf-8'))

def open_meteo():
    url = ('https://api.open-meteo.com/v1/forecast?latitude=%s&longitude=%s'
           '&current=temperature_2m,relative_humidity_2m,precipitation,rain,cloud_cover,weather_code,'
           'wind_speed_10m,wind_direction_10m,visibility,is_day&timezone=Asia%%2FKarachi') % (LAT, LON)
    c = get(url)['current']
    return {'temp': c['temperature_2m'], 'hum': c['relative_humidity_2m'], 'rain': c.get('rain', c.get('precipitation', 0)),
            'cloud': c['cloud_cover'], 'code': c['weather_code'], 'wind': c['wind_speed_10m'], 'windDir': c['wind_direction_10m'],
            'vis': c.get('visibility'), 'time': c['time']}

PRECIP = ('RA', 'DZ', 'SN', 'SG', 'PL', 'GR', 'GS', 'UP', 'SH', 'TS')

def airport():
    rows = get('https://aviationweather.gov/api/data/metar?ids=%s&format=json&hours=3' % STATION)
    if not rows:
        return None
    m = max(rows, key=lambda x: x.get('obsTime') or 0)
    wx = (m.get('wxString') or '').strip()
    # precipitation at the station itself (VC... means only in the vicinity, so it doesn't count)
    here = [t for t in wx.split() if not t.startswith('VC')]
    precip = any(p in t for t in here for p in PRECIP)
    t = m.get('obsTime')
    return {'time': dt.datetime.fromtimestamp(t, dt.timezone.utc).isoformat().replace('+00:00', 'Z') if t else None,
            'precip': precip, 'wx': wx, 'credit': 'NOAA Aviation Weather Center'}

def main(out):
    data = {'fetched': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z'),
            'credit': 'Weather data by Open-Meteo.com (CC BY 4.0)'}
    errors = []
    for k, f in (('current', open_meteo), ('obs', airport)):
        for attempt in range(3):
            try:
                data[k] = f(); break
            except Exception as e:  # keep going: one source failing shouldn't lose the other
                err = '%s: %s' % (k, e); time.sleep(5)
        else:
            data[k] = None; errors.append(err)
    if errors:
        data['errors'] = errors
    if not data.get('current'):
        print('No Open-Meteo reading:', errors); sys.exit(1)
    with open(out, 'w') as fh:
        json.dump(data, fh, indent=1)
    print(json.dumps(data))

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'weather.json')
