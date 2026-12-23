"""
Builds the Living World city kit in Blender (headless, via the bpy package) and exports assets/city_kit.glb.

Every building is generated from parameters, so no two variants are the same. Dimensions follow common
building practice (see README, "Standards and dimensions"):
  - floor-to-floor height: 3.2 m residential, 3.8 m offices, 4.2 m shop ground floor
  - RCC slab 0.15-0.2 m shown with a 0.25 m edge band; columns 0.35-0.6 m on a 3.6-6 m grid
  - window sill 0.9 m, window head 2.1-2.4 m above floor; parapet 1.0 m; balcony 1.2-1.5 m deep, railing 1.0 m
  - stair and lift headroom (mumty) on the roof 3.0 m high; overhead water tanks
Run:  python3 blender/build_city_kit.py
"""
import bpy, bmesh, random, math, os, sys

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'city_kit.glb')
MATS = {}

def mat(name, rgb, rough=0.8, metal=0.0):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    MATS[name] = m; return m

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    mat('wall', (0.85, 0.82, 0.76)); mat('trim', (0.62, 0.61, 0.58)); mat('glass', (0.10, 0.16, 0.20), 0.08, 0.2)
    mat('frame', (0.16, 0.17, 0.18), 0.4, 0.6); mat('rail', (0.30, 0.31, 0.32), 0.4, 0.7); mat('shutter', (0.55, 0.57, 0.58), 0.5, 0.5)
    mat('roof', (0.42, 0.40, 0.37)); mat('brick', (0.62, 0.36, 0.24), 0.9); mat('steel', (0.95, 0.70, 0.05), 0.5, 0.4)
    mat('net', (0.18, 0.50, 0.25), 0.9); mat('scaffold', (0.55, 0.56, 0.58), 0.5, 0.7); mat('tank', (0.08, 0.08, 0.09), 0.6)
    mat('sign', (0.85, 0.25, 0.15), 0.6)
    mat('mud', (0.69, 0.54, 0.38), 0.95); mat('wood', (0.36, 0.24, 0.14), 0.8); mat('paint', (0.9, 0.9, 0.9), 0.5, 0.3)
    mat('cloth', (0.85, 0.30, 0.20), 0.9); mat('goods', (0.80, 0.55, 0.20), 0.9)
    mat('blue', (0.12, 0.24, 0.55), 0.6); mat('green', (0.04, 0.48, 0.22), 0.5, 0.2); mat('school', (0.90, 0.78, 0.45))

class Builder:
    """Collects boxes per material into one bmesh each, then makes one object with material slots."""
    def __init__(self, name): self.name = name; self.parts = {}
    def bm(self, m):
        if m not in self.parts: self.parts[m] = bmesh.new()
        return self.parts[m]
    def box(self, m, x0, x1, y0, y1, z0, z1):
        # x east-west, y north-south (Blender), z up; exported to glTF as y-up
        bm = self.bm(m)
        v = [bm.verts.new((x, y, z)) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
        for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
            bm.faces.new([v[i] for i in f])
    def quad(self, m, p0, p1, p2, p3):
        bm = self.bm(m); bm.faces.new([bm.verts.new(p) for p in (p0, p1, p2, p3)])
    def cyl(self, m, x, y, z0, z1, r, seg=10):
        bm = self.bm(m)
        ring = lambda z: [bm.verts.new((x + r * math.cos(a), y + r * math.sin(a), z)) for a in [i / seg * math.tau for i in range(seg)]]
        b, t = ring(z0), ring(z1)
        for i in range(seg): bm.faces.new((b[i], b[(i + 1) % seg], t[(i + 1) % seg], t[i]))
        bm.faces.new(t)
    def finish(self, props=None):
        me = bpy.data.meshes.new(self.name); obj = bpy.data.objects.new(self.name, me)
        full = bmesh.new(); slot = 0
        for m, bm in self.parts.items():
            for f in bm.faces: f.material_index = slot
            me.materials.append(MATS[m]); slot += 1
        # join the per-material bmeshes
        tmp = bpy.data.meshes.new('tmp'); offs = 0
        verts, faces, mids = [], [], []
        for idx, (m, bm) in enumerate(self.parts.items()):
            bm.verts.index_update()
            verts += [tuple(v.co) for v in bm.verts]
            for f in bm.faces: faces.append([offs + v.index for v in f.verts]); mids.append(idx)
            offs += len(bm.verts); bm.free()
        me.from_pydata(verts, [], faces)
        for p, mi in zip(me.polygons, mids): p.material_index = mi
        me.update(); bpy.data.meshes.remove(tmp)
        bm2 = bmesh.new(); bm2.from_mesh(me); bmesh.ops.remove_doubles(bm2, verts=bm2.verts, dist=0.001); bm2.to_mesh(me); bm2.free()
        bpy.context.scene.collection.objects.link(obj)
        if props:
            for k, v in props.items(): obj[k] = v
        return obj

def facade_windows(B, face, L, z, h, sill, head, bay, style, rnd, balcony=False):
    """One storey of one face. face: (ox, oy, ux, uy, nx, ny) origin, along-vector, outward normal."""
    ox, oy, ux, uy, nx, ny = face
    P = lambda s, t, d: (ox + ux * s + nx * d, oy + uy * s + ny * d, z + t)
    n = max(1, round(L / bay)); w = L / n
    for i in range(n):
        s0, s1 = i * w, (i + 1) * w
        if style == 'curtain':
            B.quad('glass', P(s0, 0.25, 0.02), P(s1, 0.25, 0.02), P(s1, h, 0.02), P(s0, h, 0.02))
            for s in (s0,):  # mullion
                x0, y0 = ox + ux * s, oy + uy * s
                B.box('frame', min(x0, x0 + nx * 0.12) - abs(uy) * 0.05, max(x0, x0 + nx * 0.12) + abs(uy) * 0.05,
                      min(y0, y0 + ny * 0.12) - abs(ux) * 0.05, max(y0, y0 + ny * 0.12) + abs(ux) * 0.05, z, z + h)
            continue
        m = w * (0.18 + 0.1 * rnd.random())
        a, b = s0 + m, s1 - m
        B.quad('glass', P(a, sill, -0.12), P(b, sill, -0.12), P(b, head, -0.12), P(a, head, -0.12))  # recessed glass
        # reveal (frame around the opening)
        for (p, q, r_, t) in ((a, a, sill, head), (b, b, sill, head)):
            B.quad('frame', P(p, r_, 0), P(p, r_, -0.12), P(p, t, -0.12), P(p, t, 0))
        B.quad('frame', P(a, sill, 0), P(b, sill, 0), P(b, sill, -0.12), P(a, sill, -0.12))
        # wall pieces around the opening (flush with the face)
        B.quad('wall', P(s0, 0, 0), P(s1, 0, 0), P(s1, sill, 0), P(s0, sill, 0))
        B.quad('wall', P(s0, head, 0), P(s1, head, 0), P(s1, h, 0), P(s0, h, 0))
        B.quad('wall', P(s0, sill, 0), P(a, sill, 0), P(a, head, 0), P(s0, head, 0))
        B.quad('wall', P(b, sill, 0), P(s1, sill, 0), P(s1, head, 0), P(b, head, 0))
        if balcony and i % 2 == 0:
            dep = 1.2 + 0.3 * rnd.random()
            q0, q1 = P(s0 + 0.1, 0, 0), P(s1 - 0.1, 0, dep)
            B.box('trim', min(q0[0], q1[0]), max(q0[0], q1[0]), min(q0[1], q1[1]), max(q0[1], q1[1]), z - 0.15, z)
            r0, r1 = P(s0 + 0.1, 0, dep - 0.05), P(s1 - 0.1, 0, dep)
            B.box('rail', min(r0[0], r1[0]), max(r0[0], r1[0]), min(r0[1], r1[1]), max(r0[1], r1[1]), z, z + 1.0)

def building(name, W, D, floors, kind, rnd):
    """kind: apartment, office, house, shophouse. Origin at footprint centre, ground at z=0."""
    B = Builder(name)
    fh = {'apartment': 3.2, 'office': 3.8, 'house': 3.1, 'shophouse': 3.2}[kind]
    gfh = 4.2 if kind in ('shophouse', 'office') else fh
    z = 0.0; w, d = W, D
    setback_at = floors - rnd.randint(2, 5) if (kind == 'office' and floors > 12) else 99
    col = 0.6 if kind == 'office' else 0.35
    for f in range(floors):
        h = gfh if f == 0 else fh
        if f == setback_at: w, d = w - rnd.uniform(3, 5), d - rnd.uniform(3, 5)
        hw, hd = w / 2, d / 2
        faces = [(-hw, -hd, 1, 0, 0, -1, w), (hw, -hd, 0, 1, 1, 0, d), (hw, hd, -1, 0, 0, 1, w), (-hw, hd, 0, -1, -1, 0, d)]
        # slab with a visible edge band
        B.box('trim', -hw - 0.12, hw + 0.12, -hd - 0.12, hd + 0.12, z - 0.25, z)
        for k, (ox, oy, ux, uy, nx, ny, L) in enumerate(faces):
            if f == 0 and kind == 'shophouse' and k in (0, 2):
                # shop fronts: rolling shutters and a sign band
                n = max(1, round(L / 3.6)); sw = L / n
                for i in range(n):
                    s0, s1 = i * sw + 0.2, (i + 1) * sw - 0.2
                    p = lambda s, t: (ox + ux * s, oy + uy * s, z + t)
                    B.quad('shutter' if rnd.random() < 0.5 else 'glass', p(s0, 0), p(s1, 0), p(s1, 3.0), p(s0, 3.0))
                p = lambda s, t, dd=0.2: (ox + ux * s + nx * dd, oy + uy * s + ny * dd, z + t)
                B.quad('sign', p(0, 3.1), p(L, 3.1), p(L, 4.0), p(0, 4.0))
                continue
            style = 'curtain' if kind == 'office' else 'punched'
            bay = {'apartment': 3.6, 'office': 1.5, 'house': 3.0, 'shophouse': 3.6}[kind]
            facade_windows(B, (ox, oy, ux, uy, nx, ny), L, z, h, 0.9, min(h - 0.6, 2.2), bay, style, rnd,
                           balcony=(kind == 'apartment' and k == 0 and f > 0))
        # columns at the corners and on the grid (exposed RCC frame)
        if kind != 'office' or f == 0:
            for (cx, cy) in ((-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd)):
                B.box('trim', cx - col / 2, cx + col / 2, cy - col / 2, cy + col / 2, z, z + h)
        z += h
    hw, hd = w / 2, d / 2
    B.box('roof', -hw, hw, -hd, hd, z - 0.25, z)
    # parapet 1.0 m
    for (x0, x1, y0, y1) in ((-hw, hw, -hd, -hd + 0.2), (-hw, hw, hd - 0.2, hd), (-hw, -hw + 0.2, -hd, hd), (hw - 0.2, hw, -hd, hd)):
        B.box('trim' if kind == 'office' else 'wall', x0, x1, y0, y1, z, z + 1.0)
    # stair and lift room (mumty) and water tanks
    mx, my = rnd.uniform(-hw / 3, hw / 3), rnd.uniform(-hd / 3, hd / 3)
    B.box('wall', mx - 2.2, mx + 2.2, my - 1.8, my + 1.8, z, z + 3.0)
    for _ in range(rnd.randint(1, 3)):
        B.cyl('tank', rnd.uniform(-hw + 1.5, hw - 1.5), rnd.uniform(-hd + 1.5, hd - 1.5), z, z + 1.4, 0.75)
    if kind == 'office' and floors > 15:
        B.cyl('rail', 0, 0, z, z + 9, 0.12, 6)
    obj = B.finish({'kind': kind, 'W': W, 'D': D, 'H': z})
    return obj

def house(name, W, D, rnd):
    """Peshawar-style brick house: 2-3 storeys, small windows, roof parapet and a boundary wall with a gate."""
    B = Builder(name)
    floors = rnd.choice((2, 2, 3)); fh = 3.1; z = 0
    hw, hd = W / 2 - 1.2, D / 2 - 1.8   # set back from the plot line
    for f in range(floors):
        B.box('trim', -hw - 0.1, hw + 0.1, -hd - 0.1, hd + 0.1, z - 0.2, z)
        faces = [(-hw, -hd, 1, 0, 0, -1, 2 * hw), (hw, -hd, 0, 1, 1, 0, 2 * hd), (hw, hd, -1, 0, 0, 1, 2 * hw), (-hw, hd, 0, -1, -1, 0, 2 * hd)]
        for (ox, oy, ux, uy, nx, ny, L) in faces:
            facade_windows(B, (ox, oy, ux, uy, nx, ny), L, z, fh, 1.0, 2.1, 3.0, 'punched', rnd)
        z += fh
    B.box('roof', -hw, hw, -hd, hd, z - 0.2, z)
    for (x0, x1, y0, y1) in ((-hw, hw, -hd, -hd + 0.2), (-hw, hw, hd - 0.2, hd), (-hw, -hw + 0.2, -hd, hd), (hw - 0.2, hw, -hd, hd)):
        B.box('wall', x0, x1, y0, y1, z, z + 1.0)
    B.cyl('tank', rnd.uniform(-hw + 1, hw - 1), rnd.uniform(-hd + 1, hd - 1), z, z + 1.2, 0.6)
    # boundary wall 2.1 m with a gate on the front (south, -y)
    pw, pd = W / 2 - 0.2, D / 2 - 0.2
    B.box('brick', -pw, -0.9, -pd - 0.12, -pd + 0.12, 0, 2.1); B.box('brick', 0.9, pw, -pd - 0.12, -pd + 0.12, 0, 2.1)
    B.box('frame', -0.9, 0.9, -pd - 0.05, -pd + 0.05, 0, 2.0)
    B.box('brick', -pw - 0.12, -pw + 0.12, -pd, pd, 0, 2.1); B.box('brick', pw - 0.12, pw + 0.12, -pd, pd, 0, 2.1)
    B.box('brick', -pw, pw, pd - 0.12, pd + 0.12, 0, 2.1)
    return B.finish({'kind': 'house', 'W': W, 'D': D, 'H': z})

def construction_tower(name, rnd):
    """A 34-storey RCC frame under construction: finished glazed floors, then bare frame, a net-wrapped zone,
    scaffolding on two faces, the core rising ahead, and formwork on top."""
    B = Builder(name)
    W = D = 24.0; fh = 3.6; floors = 34; done = 22; hw = hd = W / 2
    grid = [-hw, -hw / 2, 0, hw / 2, hw]
    for f in range(floors + 1):
        z = f * fh
        if f <= done + 6 or f % 2 == 0:
            B.box('trim', -hw - 0.1, hw + 0.1, -hd - 0.1, hd + 0.1, z, z + 0.22)
        if f < floors and f <= done + 8:
            for gx in grid:
                for gy in grid:
                    if abs(gx) == hw or abs(gy) == hw or (gx == 0 and gy == 0):
                        B.box('trim', gx - 0.35, gx + 0.35, gy - 0.35, gy + 0.35, z + 0.22, z + fh)
        if f < done - 6:
            for (ox, oy, ux, uy, nx, ny, L) in [(-hw, -hd, 1, 0, 0, -1, W), (hw, -hd, 0, 1, 1, 0, D), (hw, hd, -1, 0, 0, 1, W), (-hw, hd, 0, -1, -1, 0, D)]:
                facade_windows(B, (ox, oy, ux, uy, nx, ny), L, z + 0.22, fh - 0.22, 0.25, fh - 0.3, 1.5, 'curtain', rnd)
        elif f < done:
            B.quad('net', (-hw - 1.2, -hd - 1.2, z), (hw + 1.2, -hd - 1.2, z), (hw + 1.2, -hd - 1.2, z + fh), (-hw - 1.2, -hd - 1.2, z + fh))
    # concrete core (lift and stairs) runs ahead of the floors
    B.box('trim', -4, 4, -3.5, 3.5, 0, (done + 11) * fh)
    # scaffolding: standards every 2 m, ledgers every 2 m height, on two faces
    for side in (-1, 1):
        y = side * (hd + 1.0)
        for x in [i * 2.0 - hw for i in range(int(W / 2) + 1)]:
            B.box('scaffold', x - 0.04, x + 0.04, y - 0.04, y + 0.04, 0, (done + 2) * fh)
        for k in range(int((done + 2) * fh / 2.0)):
            B.box('scaffold', -hw, hw, y - 0.04, y + 0.04, k * 2.0, k * 2.0 + 0.08)
            B.box('scaffold', -hw, hw, y - 0.6, y + 0.04 if side < 0 else y + 0.6, k * 2.0 - 0.06, k * 2.0)  # working boards
    # formwork and rebar starters on the top deck
    top = (done + 8) * fh
    B.box('shutter', -hw, hw, -hd, hd, top + 0.22, top + 0.5)
    for gx in grid:
        for gy in grid:
            B.box('rail', gx - 0.05, gx + 0.05, gy - 0.05, gy + 0.05, top + 0.5, top + 2.0)
    return B.finish({'kind': 'construction', 'W': W, 'D': D, 'H': floors * fh})

def tower_crane(rnd, mast_h):
    """Lattice-mast tower crane: 2 m mast, 60 m jib, counter-jib with counterweight, cab and trolley.
    The jib is its own object so the site can turn it."""
    M = Builder('crane_mast'); s = 1.0; step = 2.0
    for (x, y) in ((-s, -s), (s, -s), (s, s), (-s, s)):
        M.box('steel', x - 0.1, x + 0.1, y - 0.1, y + 0.1, 0, mast_h)
    for k in range(int(mast_h / step)):
        z = k * step
        M.box('steel', -s, s, -s - 0.05, -s + 0.05, z, z + 0.1); M.box('steel', -s, s, s - 0.05, s + 0.05, z, z + 0.1)
        M.box('steel', -s - 0.05, -s + 0.05, -s, s, z, z + 0.1); M.box('steel', s - 0.05, s + 0.05, -s, s, z, z + 0.1)
    mast = M.finish({'kind': 'crane_mast', 'H': mast_h})
    J = Builder('crane_jib')
    J.box('steel', -12, 60, -0.8, 0.8, 0, 0.15); J.box('steel', -12, 60, -0.1, 0.1, 1.6, 1.75)
    for x in range(-12, 61, 3):
        J.box('steel', x - 0.06, x + 0.06, -0.8, 0.8, 0, 1.7)
    J.box('steel', -1.2, 1.2, -1.2, 1.2, 0, 6)                # apex
    J.box('frame', 1.2, 3.6, -1.2, 1.2, -2.6, 0)               # cab
    J.box('tank', -12, -8, -1.4, 1.4, -2.6, 0)                 # counterweight
    jib = J.finish({'kind': 'crane_jib'})
    return mast, jib

# ---------- civic buildings: fronts face -y in Blender (the street side, +z on the site) ----------
def _windows_front(B, x0, x1, y, floors, fh, z0, rnd, bay=3.0):
    for f in range(floors):
        facade_windows(B, (x0, y, 1, 0, 0, -1), x1 - x0, z0 + f * fh, fh, 0.9, 2.2, bay, 'punched', rnd)
def _walls(B, m, x0, x1, y0, y1, z0, z1):  # four solid walls as one box (back and sides)
    B.box(m, x0, x1, y0, y1, z0, z1)
def fire_station(rnd):
    # three appliance bays 4.2 m wide x 4.6 m high (fire engines need about 4 x 4.3 m doors), offices above, hose-drying tower
    B = Builder('fire_station')
    B.box('brick', -11, 11, -4 + 0.3, 10, 0, 9.0)              # body behind the front
    for k in range(3):
        x = -7 + k * 7
        B.box('shutter', x - 2.1, x + 2.1, -4.05, -3.95, 0, 4.6)  # roller door
        B.box('sign', x - 2.4, x + 2.4, -4.25, -3.9, 4.6, 5.0)     # red header
    for x in (-10.5, -3.5, 3.5, 10.5): B.box('brick', x - 0.5, x + 0.5, -4.1, -3.9, 0, 5.0)   # piers between doors
    B.box('brick', -11, 11, -4.1, -3.9, 5.0, 5.2)
    _windows_front(B, -11, 11, -4, 1, 3.8, 5.2, rnd)
    B.box('trim', -11.2, 11.2, -4.3, 10.2, 9.0, 10.0)            # parapet
    B.box('brick', 8.5, 11.5, 6.5, 9.5, 0, 16.0); B.box('trim', 8.3, 11.7, 6.3, 9.7, 16.0, 16.6)   # hose tower
    B.box('sign', -6, 6, -4.35, -4.2, 7.6, 8.6)                   # station sign band
    return B.finish({'kind': 'civic'})
def police_station(rnd):
    # two-storey block with a blue band, 2.4 m boundary wall, gate, sentry box and flagpole
    B = Builder('police_station')
    B.box('wall', -10, 10, -9 + 0.3, 5, 0, 7.6)
    _windows_front(B, -10, 10, -9 + 0.3, 2, 3.4, 0.4, rnd)
    B.box('blue', -10.1, 10.1, -9 + 0.1, 5.1, 6.6, 7.6); B.box('trim', -10.2, 10.2, -8.8, 5.2, 7.6, 8.6)
    B.box('wall', -2.5, 2.5, -10.5, -8.7, 0, 3.4); B.box('blue', -2.7, 2.7, -10.7, -8.6, 3.4, 3.8)   # entrance porch
    for (x0, x1, y0, y1) in ((-15, -3, -14.8, -14.5), (3, 15, -14.8, -14.5), (-15, 15, 14.5, 14.8), (-15, -14.7, -14.8, 14.8), (14.7, 15, -14.8, 14.8)):
        B.box('wall', x0, x1, y0, y1, 0, 2.4); B.box('blue', x0, x1, y0, y1, 2.4, 2.55)
    B.box('wall', 3.6, 5.2, -14.2, -12.6, 0, 2.6); B.box('blue', 3.5, 5.3, -14.3, -12.5, 2.6, 2.8)   # sentry box
    B.cyl('rail', 9, -7, 0, 12, 0.08, 6)
    return B.finish({'kind': 'civic'})
def fuel_station(rnd):
    # canopy 5.5 m clear height over four pump islands, green fascia, kiosk with a glass front at the back
    B = Builder('fuel_station')
    B.box('wall', -9, 9, -6, 6, 5.5, 6.1); B.box('green', -9.1, 9.1, -6.1, 6.1, 6.1, 6.9)
    for (x, y) in ((-6.5, -3), (6.5, -3), (-6.5, 3), (6.5, 3)): B.box('frame', x - 0.25, x + 0.25, y - 0.25, y + 0.25, 0, 5.5)
    for k in range(4):
        x = -4.5 + k * 3
        B.box('trim', x - 0.6, x + 0.6, -1.6, 1.6, 0, 0.2)        # island kerb
        B.box('wall', x - 0.4, x + 0.4, -0.3, 0.3, 0.2, 2.0); B.box('green', x - 0.42, x + 0.42, -0.32, 0.32, 1.5, 1.9)
    B.box('wall', -5, 5, 9, 14, 0, 3.6); B.quad('glass', (-4.5, 8.98, 0.3), (4.5, 8.98, 0.3), (4.5, 8.98, 3.0), (-4.5, 8.98, 3.0))
    B.box('green', -5.1, 5.1, 8.9, 14.1, 3.6, 4.1)
    B.box('frame', 10, 10.4, -8, -7.6, 0, 7); B.box('green', 9.2, 11.2, -8.1, -7.5, 7, 9.5)   # price pylon
    return B.finish({'kind': 'civic'})
def school(rnd):
    # U-shaped two-storey school round a courtyard, with a verandah of columns on the courtyard side
    B = Builder('school')
    fh = 3.4
    B.box('school', -12, 12, 6, 12, 0, 2 * fh + 0.6)              # back wing
    B.box('school', -12, -6, -8, 6, 0, 2 * fh + 0.6); B.box('school', 6, 12, -8, 6, 0, 2 * fh + 0.6)   # side wings
    _windows_front(B, -6, 6, 6, 2, fh, 0, rnd)
    for f in range(2):
        B.box('trim', -6, 6, 3.6, 6, f * fh + fh - 0.2, f * fh + fh)                   # corridor slab
        for x in (-6, -3, 0, 3, 6): B.box('trim', x - 0.15, x + 0.15, 3.6, 3.9, f * fh, f * fh + fh)
        B.box('rail', -6, 6, 3.55, 3.65, f * fh + fh, f * fh + fh + 1.0) if f == 0 else None
    for x in (-12, 6): B.box('trim', x, x + 6, -8.2, 12.2, 2 * fh + 0.6, 2 * fh + 1.4)
    B.box('trim', -12, 12, 5.8, 12.2, 2 * fh + 0.6, 2 * fh + 1.4)
    return B.finish({'kind': 'civic'})
def university(rnd):
    # red-brick hall with a central clock tower and white domes, in the style of Peshawar's old colleges
    B = Builder('university')
    B.box('brick', -13, 13, -10, 2, 0, 12)
    _windows_front(B, -13, 13, -10, 3, 3.8, 0.4, rnd, bay=3.2)
    B.box('brick', -4, 4, -11, -3, 0, 20); B.box('trim', -4.3, 4.3, -11.3, -2.7, 20, 20.8)
    for (x, r0) in ((0, 3.6), (-11, 2.0), (11, 2.0)):
        base = 20.8 if x == 0 else 12
        for k in range(6):
            a0 = k / 6 * math.pi / 2; a1 = (k + 1) / 6 * math.pi / 2
            B.cyl('wall', x, -7 if x == 0 else -4, base + r0 * math.sin(a0), base + r0 * math.sin(a1), r0 * math.cos(a0) * 0.98 + 0.05, 14)
    B.box('trim', -13.3, 13.3, -10.3, 2.3, 12, 12.8)
    return B.finish({'kind': 'civic'})

# ---------- village: KP mud-brick houses round a walled courtyard ----------
def village_house(name, W, D, storeys, rnd):
    # rooms along the back, a walled courtyard (2.2 m wall) in front with a timber gate, flat roof
    # with a 0.6 m parapet and roof spouts, an outside stair to the roof, a charpai and a tandoor in the yard
    B = Builder(name); hh = 3.2 * storeys; yard = rnd.uniform(5.5, 7.5)
    wallm = 'mud' if rnd.random() < 0.7 else 'brick'
    B.box(wallm, -W / 2, W / 2, -D / 2, D / 2, 0, hh)
    for k in range(max(2, int(W // 3))):                     # doors and small windows onto the yard
        x = -W / 2 + (k + 0.5) * W / max(2, int(W // 3))
        if k % 2 == 0: B.box('wood', x - 0.5, x + 0.5, -D / 2 - 0.05, -D / 2, 0, 2.1)
        else: B.box('frame', x - 0.45, x + 0.45, -D / 2 - 0.05, -D / 2, 1.2, 2.0)
        if storeys > 1: B.box('frame', x - 0.45, x + 0.45, -D / 2 - 0.05, -D / 2, 4.4, 5.2)
    B.box(wallm, -W / 2 - 0.1, W / 2 + 0.1, -D / 2 - 0.1, D / 2 + 0.1, hh, hh + 0.15)            # roof slab edge
    for (x0, x1, y0, y1) in ((-W / 2, W / 2, -D / 2, -D / 2 + 0.25), (-W / 2, W / 2, D / 2 - 0.25, D / 2), (-W / 2, -W / 2 + 0.25, -D / 2, D / 2), (W / 2 - 0.25, W / 2, -D / 2, D / 2)):
        B.box(wallm, x0, x1, y0, y1, hh + 0.15, hh + 0.75)      # parapet
    for x in (-W / 3, W / 3): B.box('wood', x - 0.08, x + 0.08, -D / 2 - 0.6, -D / 2, hh - 0.1, hh + 0.05)   # roof spouts
    y0 = -D / 2 - yard                                           # courtyard wall with a gate in the middle
    for (x0, x1) in ((-W / 2, -0.9), (0.9, W / 2)): B.box(wallm, x0, x1, y0, y0 + 0.3, 0, 2.2)
    B.box('wood', -0.9, 0.9, y0 - 0.02, y0 + 0.08, 0, 2.0); B.box(wallm, -1.1, 1.1, y0, y0 + 0.3, 2.0, 2.5)
    for xs in (-W / 2, W / 2 - 0.3): B.box(wallm, xs, xs + 0.3, y0, -D / 2, 0, 2.2)
    for k in range(int(hh / 0.2)):                               # outside stair to the roof
        B.box(wallm, W / 2 - 1.1, W / 2 - 0.2, -D / 2 - 1.2 - k * 0.25 * 0 + 0, -D / 2 - 0.2, k * 0.2, k * 0.2 + 0.2) if k == 0 else None
    st = max(1, int(hh / 0.2))
    for k in range(st):
        y = -D / 2 - 0.2 - (st - k) * 0.25
        B.box(wallm, W / 2 - 1.1, W / 2 - 0.3, y, y + 0.25, 0, (k + 1) * 0.2)
    cx, cy = -W / 4, -D / 2 - yard / 2                         # charpai (rope bed) and tandoor
    B.box('wood', cx - 0.5, cx + 0.5, cy - 1, cy + 1, 0.4, 0.5)
    for (dx, dy) in ((-0.45, -0.95), (0.45, -0.95), (-0.45, 0.95), (0.45, 0.95)): B.box('wood', cx + dx - 0.04, cx + dx + 0.04, cy + dy - 0.04, cy + dy + 0.04, 0, 0.45)
    B.cyl('mud', W / 4, cy, 0, 0.8, 0.45, 8)
    o = B.finish({'kind': 'village_house'}); o['W'] = W; o['D'] = D + yard; o['Droom'] = D; o['storeys'] = storeys
    return o

# ---------- bazaar: timber stalls with cloth awnings ----------
def stall(name, food, rnd):
    B = Builder(name)
    B.box('wood', -1.8, 1.8, -1.0, 1.0, 0, 0.95)                 # counter
    B.box('wood', -1.9, 1.9, -1.05, 1.05, 0.95, 1.0)
    for (x, y) in ((-1.8, -1.0), (1.8, -1.0), (-1.8, 1.0), (1.8, 1.0)): B.box('wood', x - 0.05, x + 0.05, y - 0.05, y + 0.05, 0, 2.9 if y > 0 else 2.6)
    B.box('cloth', -2.1, 2.1, -1.6, 1.2, 2.6, 2.7)                # awning (the site tilts it with the stall)
    B.box('wood', -1.7, 1.7, 0.7, 0.95, 1.0, 2.2)                 # back shelves
    for k in range(3): B.box('wood', -1.7, 1.7, 0.55, 0.95, 1.3 + k * 0.4, 1.35 + k * 0.4)
    if food:
        B.cyl('steel', 0.8, -0.2, 1.0, 1.45, 0.38, 10); B.cyl('mud', -0.9, 0.2, 0, 0.9, 0.42, 8)   # cauldron and tandoor
    else:
        for k in range(5):
            x = -1.5 + k * 0.75
            B.box('goods', x - 0.3, x + 0.3, -0.6, 0.2, 1.0, 1.0 + rnd.uniform(0.2, 0.45))   # baskets and sacks of goods
            B.box('goods', x - 0.3, x + 0.3, 0.6, 0.9, 1.35 + (k % 3) * 0.4, 1.6 + (k % 3) * 0.4)
    return B.finish({'kind': 'stall'})

# ---------- port: 20 ft container, warehouse ----------
def container(rnd):
    # ISO 20 ft: 6.06 x 2.44 x 2.59 m, corrugated sides (ribs every 0.3 m), doors at one end
    B = Builder('container_20ft')
    B.box('paint', -1.22, 1.22, -3.03, 3.03, 0, 2.59)
    for k in range(19):
        y = -2.7 + k * 0.3
        for x in (-1.25, 1.22): B.box('paint', x, x + 0.03, y, y + 0.12, 0.05, 2.5)
    for x in (-1.22, 1.12): B.box('frame', x, x + 0.1, -3.05, 3.05, 0, 0.1); B.box('frame', x, x + 0.1, -3.05, 3.05, 2.49, 2.59)
    for x in (-0.6, 0.6): B.box('frame', x - 0.02, x + 0.02, 3.03, 3.06, 0.1, 2.5)   # door locking bars
    return B.finish({'kind': 'container'})
def warehouse(rnd):
    # steel portal-frame shed 18 x 12 m, 7 m eaves, 1:6 roof pitch, two roller doors
    B = Builder('warehouse')
    B.box('paint', -9, 9, -6, 6, 0, 7)
    for k in range(10):
        a, b = k / 10, (k + 1) / 10
        B.quad('roof', (-9.2, -6.2 + 12.4 * a, 7 + 1.0 * (1 - abs(2 * a - 1))), (9.2, -6.2 + 12.4 * a, 7 + 1.0 * (1 - abs(2 * a - 1))), (9.2, -6.2 + 12.4 * b, 7 + 1.0 * (1 - abs(2 * b - 1))), (-9.2, -6.2 + 12.4 * b, 7 + 1.0 * (1 - abs(2 * b - 1))))
    for x in (-4.5, 4.5): B.box('shutter', x - 2.2, x + 2.2, -6.05, -5.95, 0, 5)
    for x in (-9, -4.5, 0, 4.5, 9): B.box('frame', x - 0.15, x + 0.15, -6.15, -5.95, 0, 7)
    B.box('sign', -3, 3, -6.2, -6.1, 5.6, 6.6)
    return B.finish({'kind': 'warehouse'})

def main():
    reset()
    rnd = random.Random(1984)
    made = []
    # residential apartments on half-block (about 11 m) and full-block (about 22 m) plots
    for i in range(14):
        cls = 'M' if i < 10 else 'L'
        W = rnd.uniform(9.8, 11.2) if cls == 'M' else rnd.uniform(20.5, 23.0)
        D = rnd.uniform(9.8, 11.2) if cls == 'M' else rnd.uniform(18.0, 23.0)
        floors = rnd.randint(4, 9) if cls == 'M' else rnd.randint(5, 11)
        o = building(f'apartment_{cls}_{i:02d}', W, D, floors, 'apartment' if rnd.random() < 0.75 else 'shophouse', rnd); o['cls'] = cls; made.append(o)
    for i in range(10):
        cls = 'M' if i < 4 else 'L'
        W = rnd.uniform(9.8, 11.2) if cls == 'M' else rnd.uniform(20.0, 23.0)
        D = rnd.uniform(9.8, 11.2) if cls == 'M' else rnd.uniform(19.0, 23.0)
        floors = rnd.randint(8, 14) if cls == 'M' else rnd.randint(10, 26)
        o = building(f'office_{cls}_{i:02d}', W, D, floors, 'office', rnd); o['cls'] = cls; made.append(o)
    for i in range(14):
        o = house(f'house_S_{i:02d}', rnd.uniform(7.2, 7.9), rnd.uniform(7.2, 7.9), rnd); o['cls'] = 'S'; made.append(o)
    ct = construction_tower('construction_tower', rnd); made.append(ct)
    mast, jib = tower_crane(rnd, 34 * 3.6 + 18)
    for f in (fire_station, police_station, fuel_station, school, university): made.append(f(rnd))
    for i in range(8): made.append(village_house(f'vhouse_{i:02d}', rnd.uniform(6.5, 10.5), rnd.uniform(5.5, 7.5), 2 if i % 4 == 3 else 1, rnd))
    for i in range(3): made.append(stall(f'stall_goods_{i}', False, rnd))
    for i in range(2): made.append(stall(f'stall_food_{i}', True, rnd))
    made.append(container(rnd)); made.append(warehouse(rnd))
    # spread them out so the exported scene is readable in a viewer; the site places them itself
    for k, o in enumerate(made + [mast, jib]):
        o.location = ((k % 8) * 40.0, (k // 8) * 40.0, 0)
    bpy.ops.object.select_all(action='SELECT')
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_extras=True, export_apply=True, export_yup=True, export_texcoords=False, export_normals=True)
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in made + [mast, jib])
    for o in made + [mast, jib]: print('  ', o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), 'tris')
    print('exported', OUT, 'objects', len(made) + 2, 'triangles', tris, 'bytes', os.path.getsize(OUT))

if __name__ == '__main__':
    main()
