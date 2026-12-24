"""Render every OpenSCAD model in models/scad to STL and pack them, coloured, into one GLB.

For each model it writes models/stl/<model>.stl (the whole model, ready for a slicer or a 3D
viewer) and renders each colour part on its own, then joins the parts with vertex colours into
assets/scad_models.glb, one mesh per model, turned from OpenSCAD's z-up/front -Y frame into the
site's y-up/front +Z frame.  Run:  python3 tools/build_models.py [model ...]
"""
import os, re, subprocess, sys, json, concurrent.futures as cf
import numpy as np, trimesh

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCAD, STL, PARTS = os.path.join(ROOT, 'models/scad'), os.path.join(ROOT, 'models/stl'), '/tmp/scad_parts'
os.makedirs(STL, exist_ok=True); os.makedirs(PARTS, exist_ok=True)
PALETTE = {  # part name -> colour (sRGB 0-255)
  'wall': (240, 228, 204), 'trim': (246, 243, 234), 'white': (245, 243, 238), 'roof': (92, 104, 120), 'red': (196, 58, 48),
  'wood': (130, 88, 52), 'dark': (40, 42, 46), 'metal': (176, 182, 188), 'glass': (150, 200, 220), 'stone': (168, 160, 146),
  'straw': (226, 190, 96), 'strawdark': (186, 150, 70), 'leaf': (78, 150, 60), 'leaflight': (150, 200, 100), 'soil': (110, 76, 50),
  'orange': (236, 128, 40), 'yellow': (240, 200, 50), 'cloth': (238, 232, 216), 'hat': (150, 110, 60), 'water': (70, 140, 180),
  'blue': (60, 110, 200), 'green': (50, 140, 80), 'teal': (50, 150, 140), 'concrete': (190, 188, 182), 'tyre': (30, 30, 32),
  'skin': (196, 140, 100), 'hair': (40, 30, 26), 'kameez': (226, 222, 210), 'waist': (120, 100, 80), 'pink': (240, 170, 190),
  'fur_brown': (120, 80, 52), 'fur_white': (236, 232, 222), 'fur_black': (40, 38, 40), 'fur_tan': (190, 150, 100), 'horn': (220, 210, 180),
  'hoof': (50, 44, 40), 'nose': (200, 140, 140), 'feather_black': (35, 38, 44), 'feather_white': (236, 238, 240), 'beak': (240, 170, 40),
  'frog': (110, 150, 60), 'frog_belly': (220, 210, 160), 'eye': (20, 20, 22), 'gold': (220, 180, 60), 'purple': (130, 80, 170),
  'light': (255, 240, 200), 'deck': (176, 136, 92), 'chrome': (210, 214, 220), 'brick': (170, 90, 66), 'green_dome': (60, 150, 100), 'cream': (240, 222, 180),
  'bark': (104, 74, 50), 'bark_birch': (226, 222, 210), 'leaf_dark': (52, 104, 62),
}

def models_in(path):
  src = open(path).read()
  names = re.findall(r'if \(model == "([^"]+)"\)', src)
  return names

def parts_in(path):
  src = open(path).read() + open(os.path.join(SCAD, 'lib.scad')).read()
  ps = set(re.findall(r'P\("([a-z_]+)"\)', src)) | set(re.findall(r'"([a-z_]+)"', src)) & set(PALETTE)
  return sorted(p for p in ps if p in PALETTE)

def render(args):
  path, model, part, out = args
  r = subprocess.run(['openscad', '-q', '-D', f'model="{model}"', '-D', f'part="{part}"', '-o', out, path], capture_output=True, text=True, timeout=600)
  return out if (r.returncode == 0 and os.path.exists(out) and os.path.getsize(out) > 200) else None

def main(only):
  jobs, plan = [], {}
  for f in sorted(os.listdir(SCAD)):
    if not f.endswith('.scad') or f == 'lib.scad': continue
    path = os.path.join(SCAD, f)
    for m in models_in(path):
      if only and m not in only: continue
      plan[m] = (path, parts_in(path))
      jobs.append((path, m, 'all', os.path.join(STL, m + '.stl')))
      for p in plan[m][1]:
        out = os.path.join(PARTS, f'{m}__{p}.stl')
        if os.path.exists(out): os.remove(out)
        jobs.append((path, m, p, out))
  with cf.ThreadPoolExecutor(max_workers=os.cpu_count() or 4) as ex: list(ex.map(render, jobs))
  for m in plan:  # OpenSCAD writes text STL; keep the binary form, a quarter of the size
    fp = os.path.join(STL, m + '.stl')
    if os.path.exists(fp): trimesh.load(fp).export(fp)
  glb_path = os.path.join(ROOT, 'assets/scad_models.glb')
  scene = trimesh.Scene()
  info = {}
  if only and os.path.exists(glb_path):  # keep the models not rebuilt this time (and their sizes)
    old = trimesh.load(glb_path, force='scene')
    for name, g in old.geometry.items():
      if name not in plan:
        scene.add_geometry(g, geom_name=name, node_name=name)
        lo, hi = g.bounds; info[name] = {'tris': int(len(g.faces)), 'size': [round(float(v), 2) for v in (hi - lo)]}
  rot = trimesh.transformations.rotation_matrix(-np.pi / 2, [1, 0, 0])  # z-up, front -Y  ->  y-up, front +Z
  for m, (path, parts) in plan.items():
    meshes = []
    for p in parts:
      fp = os.path.join(PARTS, f'{m}__{p}.stl')
      if not os.path.exists(fp): continue
      t = trimesh.load(fp)
      if not len(t.faces): continue
      t.visual = trimesh.visual.ColorVisuals(t, vertex_colors=np.tile(np.array(PALETTE[p] + (255,), dtype=np.uint8), (len(t.vertices), 1)))
      meshes.append(t)
    if not meshes: print('empty', m); continue
    mm = trimesh.util.concatenate(meshes); mm.apply_transform(rot)
    mm.metadata['name'] = m
    scene.add_geometry(mm, geom_name=m, node_name=m)
    lo, hi = mm.bounds
    info[m] = {'tris': int(len(mm.faces)), 'size': [round(float(v), 2) for v in (hi - lo)]}
    print(f'{m:16s} {len(mm.faces):6d} tris  size {info[m]["size"]}')
  scene.export(glb_path)
  json.dump(dict(sorted(info.items())), open(os.path.join(ROOT, 'models/models.json'), 'w'), indent=1)
  print('wrote', glb_path, os.path.getsize(glb_path), 'bytes')

if __name__ == '__main__':
  main(set(sys.argv[1:]))
