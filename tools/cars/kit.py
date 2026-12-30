# Генератор кузовов: клетка -> subsurf -> прорезанные зазоры -> колёсные ниши -> оптика, салон, колёса
import bpy, bmesh, math, sys, os, time
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
V = Vector
def B(x, y, z): return V((x, -z, y))          # игра (x влево, y вверх, z вперёд) -> Blender
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
MATS = {
 'paint': dict(c=(.55,.03,.02), m=.35, r=.32, coat=1), 'gap': dict(c=(.004,.004,.005), m=0, r=.9), 'trim': dict(c=(.012,.012,.014), m=0, r=.45),
 'plastic': dict(c=(.02,.021,.023), m=0, r=.62), 'glass': dict(c=(.02,.025,.03), m=0, r=.02, a=.42), 'rubber': dict(c=(.014,.014,.015), m=0, r=.82),
 'rim': dict(c=(.42,.43,.45), m=1, r=.24), 'chrome': dict(c=(.75,.76,.78), m=1, r=.1), 'disc': dict(c=(.36,.35,.34), m=1, r=.33), 'caliper': dict(c=(.6,.05,.02), m=.2, r=.35),
 'interior': dict(c=(.018,.018,.02), m=0, r=.85), 'seat': dict(c=(.035,.03,.03), m=0, r=.7), 'lens': dict(c=(.03,.032,.036), m=.1, r=.05), 'carbon': dict(c=(.018,.018,.02), m=.3, r=.3),
 'head': dict(c=(1,1,1), m=0, r=.3, e=(1,.95,.86), es=6), 'drl': dict(c=(1,1,1), m=0, r=.3, e=(.85,.93,1), es=5), 'tail': dict(c=(.3,0,0), m=0, r=.3, e=(1,.02,.015), es=2.2), 'brake': dict(c=(.25,0,0), m=0, r=.25, e=(1,.02,.01), es=.35),
 'rimb': dict(c=(.035,.036,.04), m=.85, r=.30), 'rimg': dict(c=(.40,.25,.09), m=1, r=.30), 'amber': dict(c=(.4,.13,.01), m=0, r=.3), 'plate': dict(c=(.7,.7,.68), m=0, r=.5), 'ink': dict(c=(.02,.02,.03), m=0, r=.6), 'refl': dict(c=(.30,.008,.006), m=0, r=.18), 'mesh': dict(c=(.016,.016,.018), m=.2, r=.55), 'mirror': dict(c=(.8,.8,.8), m=1, r=.03) }
def mat(n):
    m = bpy.data.materials.get(n)
    if m: return m
    d = MATS[n]; m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*d['c'], 1); b.inputs['Metallic'].default_value = d['m']; b.inputs['Roughness'].default_value = d['r']
    if d.get('coat'): b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .04
    if 'a' in d: b.inputs['Alpha'].default_value = d['a']
    if 'e' in d: b.inputs['Emission Color'].default_value = (*d['e'], 1); b.inputs['Emission Strength'].default_value = d['es']
    return m
def link(o): bpy.context.scene.collection.objects.link(o); return o
def obj(name, verts, faces, mats, fm=None, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.validate(); o = link(bpy.data.objects.new(name, me))
    for m in (mats if isinstance(mats, (list, tuple)) else [mats]): me.materials.append(mat(m))
    for i, p in enumerate(me.polygons):
        p.use_smooth = smooth
        if fm: p.material_index = fm[i]
    return o
def apply(o):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); old = o.data; o.modifiers.clear(); o.data = me; bpy.data.meshes.remove(old); return o
def cv(pts):
    # монотонный кубический сплайн по контрольным точкам (z, значение)
    pts = sorted(pts); xs = [p[0] for p in pts]; ys = [p[1] for p in pts]; n = len(xs); h = [xs[i+1]-xs[i] for i in range(n-1)]; d = [(ys[i+1]-ys[i])/h[i] for i in range(n-1)]; m = [0]*n
    for i in range(1, n-1): m[i] = 0 if d[i-1]*d[i] <= 0 else 3*(h[i-1]+h[i])/((2*h[i]+h[i-1])/d[i-1]+(h[i]+2*h[i-1])/d[i])
    m[0] = d[0]; m[-1] = d[-1]
    def f(x):
        if x <= xs[0]: return ys[0]
        if x >= xs[-1]: return ys[-1]
        i = max(k for k in range(n-1) if xs[k] <= x); t = (x-xs[i])/h[i]; t2, t3 = t*t, t*t*t
        return (2*t3-3*t2+1)*ys[i]+(t3-2*t2+t)*h[i]*m[i]+(-2*t3+3*t2)*ys[i+1]+(t3-t2)*h[i]*m[i+1]
    return f
NV = 12; NS = 14
# в описаниях машин ряды сечения считаются без плечевого (их 11), J переводит номер в настоящий
J = lambda j: j if j <= 4 else j+1
def body(c, lvl=3):
    zl, zu = c['zl'], c['zu']; f = {k: cv(v) for k, v in c['cv'].items()}; wz = c['ax']; P = []
    for i in range(NS):
        a, b = zl[i], zu[i]; row = [None]*11; bul = sum(math.exp(-((a-w)/.36)**2) for w in wz)
        X = f['midX'](a)+c.get('bulge', .03)*bul; sx, sy = f['sillX'](a), f['sillY'](a); my = f['midY'](a); bx, by = f['beltX'](a)+c.get('bulge', .03)*.7*bul, f['beltY'](a)+c.get('hump', .02)*bul
        row[0] = (0, sy+.0, a); row[1] = (sx*.8, sy, a); row[2] = (sx, sy+.05, a); row[3] = (lerp(sx, X, c.get('low', .62)), lerp(sy, my, .5), a); row[4] = (X, my, a); row[5] = (bx, by, lerp(a, b, .4))
        top = f['topY'](b); cab = 2 <= i <= 9
        if cab:
            wx, wy = f['winX'](b), f['winY'](b); rx = f['roofX'](b); k = {2: .0, 9: .0}.get(i, 1)
            ry = top-c.get('crown', .045)
            row[6] = (wx, wy, b); dl = c.get('dlo', .95); row[7] = (lerp(wx, rx, dl), lerp(wy, ry, dl), b); row[8] = (rx, ry, b); row[9] = (rx*.55, top-c.get('crown', .045)*.28, b); row[10] = (0, top, b)
            if i in (2, 9):
                for j, q in ((6, 1), (7, .965), (8, c.get('pq', .90)), (9, .5), (10, 0)): row[j] = (wx*q, lerp(top, wy, q**2.2), b+(c.get('cowl', .10) if i == 9 else -c.get('rcowl', .05))*-(q**2))
        else:
            for j, q in ((6, .9), (7, .76), (8, .58), (9, .31), (10, 0)):
                hx = bx*q; hy = lerp(top, by, max(0, (q-.0)/.95)**c.get('hp', 2.6)); row[j] = (hx, hy, b)
        # нос и корма скруглены в плане
        bow = c['bowF'] if i >= 11 else c['bowR'] if i <= 2 else 0; wt = {13: 1, 12: .75, 11: .22, 0: 1, 1: .75, 2: .15}.get(i, 0); s = -1 if i >= 11 else 1
        row = [(x, y, z+s*bow*wt*(abs(x)/.9)**2.4) for x, y, z in row]; P.append(row)
    if 'tweak' in c: c['tweak'](P)
    # плечо: под подоконной линией борт чуть поджат, поэтому по нему тянется длинный блик, как на штампованной двери
    st, sd = c.get('sh', (.70, .010))
    for i in range(NS): (x4, y4, z4), (x5, y5, z5) = P[i][4], P[i][5]; k = {0: .2, 1: .6, 12: .6, 13: .2}.get(i, 1); P[i].insert(5, (lerp(x4, x5, st)-sd*k, lerp(y4, y5, st), lerp(z4, z5, st)))
    verts, idx = [], {}
    for i in range(NS):
        for j in range(NV):
            for s in (1, -1):
                if P[i][j][0] == 0 and s == -1: idx[i, j, -1] = idx[i, j, 1]; continue
                idx[i, j, s] = len(verts); verts.append(B(P[i][j][0]*s, P[i][j][1], P[i][j][2]))
    ML = ['paint', 'glass', 'trim', 'plastic', 'gap']; faces, fm = [], []
    def glass(i, j):
        if j == J(6): return (i in c.get('sideWin', (3, 4, 6, 7, 8)))
        if j in (J(8), J(9)): return i == 8 or i in c.get('rearWin', (2, 3))
        return False
    for i in range(NS-1):
        for j in range(NV-1):
            for s in (1, -1):
                q = [idx[i, j, s], idx[i+1, j, s], idx[i+1, j+1, s], idx[i, j+1, s]]
                if s == 1: q.reverse()
                m = 1 if glass(i, j) else 3 if j <= 1 else 2 if (j == J(6) and i == c.get('pillar', 5)) else 0
                faces.append(q); fm.append(m)
    for i, fl in ((0, 1), (NS-1, -1)):
        for s in (1, -1):
            for a in range(5):
                q = [idx[i, a, s], idx[i, a+1, s], idx[i, NV-2-a, s], idx[i, NV-1-a, s]]
                if s*fl == 1: q.reverse()
                faces.append(q); fm.append(0)
    o = obj('body', verts, faces, ML, fm); me = o.data
    cr = me.attributes.new('crease_edge', 'FLOAT', 'EDGE'); inv = {}
    for (i, j, s), k in idx.items(): inv.setdefault(k, (i, j, s))
    seams = set(); G = [(k, J(v), lo, hi) if k == 'h' else (k, v, J(lo), J(hi)) for k, v, lo, hi in c['gaps']]; C = {J(k): v for k, v in c.get('crease', {}).items()}; C[5] = c.get('shc', .45); rail = c.get('rail', .45)
    for e in me.edges:
        a, b = inv[e.vertices[0]], inv[e.vertices[1]]; i0, i1 = sorted((a[0], b[0])); j0, j1 = sorted((a[1], b[1])); w = 0
        if i0 != i1 and j0 == j1: w = C.get(j0, 0); w = max(w, rail) if j0 in (J(7), J(8)) and 2 <= i0 and i1 <= 9 else w; g = any(k == 'h' and v == j0 and lo <= i0 and i1 <= hi for k, v, lo, hi in G)
        elif i0 == i1 and j1-j0 == 1: w = c.get('creaseS', {}).get(i0, 0); g = any(k == 'v' and v == i0 and lo <= j0 and j1 <= hi for k, v, lo, hi in G)
        else: g = False
        if J(6) <= j0 and 2 <= i0 and i1 <= 9 and i0 == i1 and i0 in (2, 9): w = max(w, .5)
        cr.data[e.index].value = w; e.use_seam = g
    m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = lvl; m.subdivision_type = 'CATMULL_CLARK'; apply(o); return o
def lerp(a, b, t): return a+(b-a)*t
def panels(o, w=.0032, d=.011):
    bm = bmesh.new(); bm.from_mesh(o.data); ed = [e for e in bm.edges if e.seam]
    # уплотнитель вокруг стёкол
    gl = [e for e in bm.edges if len(e.link_faces) == 2 and (e.link_faces[0].material_index == 1) != (e.link_faces[1].material_index == 1)]
    before = {}; bm.normal_update(); nrm = {v: v.normal.copy() for v in bm.verts}
    r = bmesh.ops.bevel(bm, geom=ed, offset=w, offset_type='OFFSET', segments=2, profile=.5, affect='EDGES', clamp_overlap=True, material=-1); fs = set(r['faces']); vs = {}
    for f in fs:
        f.material_index = 4
        for v in f.verts: vs.setdefault(v, 0)
    bm.normal_update()
    for v in vs:
        if all(f in fs for f in v.link_faces): v.co -= v.normal*d
    gl = [e for e in bm.edges if len(e.link_faces) == 2 and (e.link_faces[0].material_index == 1) != (e.link_faces[1].material_index == 1)]
    r = bmesh.ops.bevel(bm, geom=gl, offset=.009, offset_type='OFFSET', segments=2, profile=.5, affect='EDGES', clamp_overlap=True, material=-1)
    fs = set(r['faces'])
    for f in fs: f.material_index = 2
    bm.normal_update()
    for v in {v for f in fs for v in f.verts}:
        if all(f in fs for f in v.link_faces): v.co += v.normal*.0025
    bm.to_mesh(o.data); bm.free(); return o
def cylX(r, x0, x1, y, z, n=64, m='plastic'):
    v, f = [], []
    for x in (x0, x1):
        for k in range(n): a = 2*math.pi*k/n; v.append(B(x, y+math.cos(a)*r, z+math.sin(a)*r))
    f = [[k, (k+1)%n, n+(k+1)%n, n+k] for k in range(n)]+[list(range(n))[::-1], list(range(n, 2*n))]; o = obj('cyl', v, f, m); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o
def wells(o, c):
    src = o.copy(); src.data = o.data.copy(); link(src)
    for z, r, tr, w in zip(c['ax'], c['ar'], c['tr'], c['w']):
        for s in (1, -1):
            k = cylX(r, s*(tr-w/2-.05), s*1.3, c['ay'], z); m = o.modifiers.new('b', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = k; m.solver = 'EXACT'; m.material_mode = 'TRANSFER'; apply(o); bpy.data.objects.remove(k)
    for i, m in enumerate(o.data.materials): pass
    # нормали возвращаем с целого кузова, иначе у арок видны заломы
    paint = [i for i, m in enumerate(o.data.materials) if m and m.name == 'paint']; g = o.vertex_groups.new(name='p'); keep, bad = set(), set()
    for p in o.data.polygons: (keep if p.material_index in paint else bad).update(p.vertices)
    g.add(list(keep-bad) or [0], 1, 'REPLACE')
    for p in o.data.polygons: p.use_smooth = True
    o.data.set_sharp_from_angle(angle=math.radians(38)); m = o.modifiers.new('n', 'DATA_TRANSFER'); m.object = src; m.use_loop_data = True; m.data_types_loops = {'CUSTOM_NORMAL'}; m.loop_mapping = 'POLYINTERP_NEAREST'; m.vertex_group = 'p'; apply(o); bpy.data.objects.remove(src); return o
class Proj:
    # накладка по форме кузова: контур на плоскости проецируется на поверхность
    def __init__(s, o): s.t = BVHTree.FromPolygons([v.co.copy() for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])
    def hit(s, u, v, d):
        if d == 'f': p, r = B(u, v, 4), B(0, 0, -1)
        elif d == 'r': p, r = B(u, v, -4), B(0, 0, 1)
        elif d == 't': p, r = B(u, 4, v), B(0, -1, 0)
        elif d == 'l': p, r = B(3, v, u), B(-1, 0, 0)
        else: p, r = B(-3, v, u), B(1, 0, 0)
        h = s.t.ray_cast(p, r); return (h[0], h[1]) if h[0] else (None, None)
    def patch(s, name, outline, d, m, off=.003, n=14, mirror=True, rim=.0, round_=0):
        # outline: четыре стороны как два края-ломаных [нижний, верхний]
        if m == 'gap' and name in ('gr','lo','gi','gc','mesh','in','in2','bf'): m = 'mesh'   # решётки и заборники забраны сотами
        lo, hi = (cv2(outline[0]), cv2(outline[1])); vs, fs = [], []; out = []
        for sg in ((1, -1) if mirror else (1,)):
            vs, fs, ok = [], [], True; mm = max(2, n//3)
            for a in range(n+1):
                for b in range(mm+1):
                    p, q = lo(a/n), hi(a/n); u, v = lerp(p[0], q[0], b/mm), lerp(p[1], q[1], b/mm); dd = d
                    if d == 'l' and sg < 0: dd = 'R'
                    h, nn = s.hit(u*(sg if d in 'frt' else 1), v, dd)
                    if h is None: ok = False; h = vs[-1] if vs else V((0,0,0)); nn = V((0,0,0))
                    vs.append(h+nn*off)
            for a in range(n):
                for b in range(mm): i = a*(mm+1)+b; fs.append([i, i+1, i+mm+2, i+mm+1])
            o = obj(name, vs, fs, m); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.normal_update()
            want = {'f': B(0,0,1), 'r': B(0,0,-1), 't': B(0,1,0), 'l': B(1,0,0)}[d]*(sg if d == 'l' else 1)
            if sum((f.normal*f.calc_area() for f in bm.faces), V((0,0,0))).dot(want) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
            if rim: # кромка уходит вглубь, накладка перестаёт быть наклейкой
                be = [e for e in bm.edges if e.is_boundary]; r = bmesh.ops.extrude_edge_only(bm, edges=be); bm.normal_update()
                for v in (x for x in r['geom'] if isinstance(x, bmesh.types.BMVert)): v.co -= want*rim
            bm.to_mesh(o.data); bm.free(); out.append(o)
        return out
def line(p, name, pts, d, m, w=.010, off=.004, n=24, mirror=True, rim=0):
    # полоса ширины w вдоль ломаной: лючок, выштамповка, нить света
    lo, hi = [], []
    for i, (u, v) in enumerate(pts):
        a, b = pts[max(0, i-1)], pts[min(len(pts)-1, i+1)]; l = math.dist(a, b) or 1; nx, ny = -(b[1]-a[1])/l*w/2, (b[0]-a[0])/l*w/2; lo.append((u-nx, v-ny)); hi.append((u+nx, v+ny))
    return p.patch(name, [lo, hi], d, m, off, n, mirror, rim)
def seam(p, *pts, d='r', w=.0055, n=60): return line(p, 'sm', list(pts), d, 'gap', w, .0018, n, mirror=False)
def refl(p, x0, x1, y, h=.024, d='r'): return p.patch('rx', [[(x0,y),(x1,y)], [(x0,y+h),(x1,y+h)]], d, 'refl', .006, 6, rim=.01)
def plate(p, y, txt, w=.50, h=.108, d='r', off=.012):
    # номер: рамка, белое поле и буквы, выложенные по форме кузова
    q = lambda e, m, k: p.patch('pl', [[(-w/2-e,y-e),(w/2+e,y-e)], [(-w/2-e,y+h+e),(w/2+e,y+h+e)]], d, m, k, 10, mirror=False, rim=.02 if e else 0)
    o = q(.012, 'trim', off)+q(0, 'plate', off+.004); cu = bpy.data.curves.new('t', 'FONT'); cu.body = txt; cu.size = .12; cu.resolution_u = 2; to = link(bpy.data.objects.new('t', cu)); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(to.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(to); X = [v.co.x for v in me.vertices]; Y = [v.co.y for v in me.vertices]; k = min(w*.88/(max(X)-min(X)), h*.66/(max(Y)-min(Y))); cx, cy = (max(X)+min(X))/2, (max(Y)+min(Y))/2; s = -1 if d == 'r' else 1; vs = []
    for v in me.vertices: a, nn = p.hit(s*(v.co.x-cx)*k, y+h/2+(v.co.y-cy)*k, d); vs.append(a+nn*(off+.0065))
    t = obj('tx', vs, [list(f.vertices) for f in me.polygons], 'ink'); bm = bmesh.new(); bm.from_mesh(t.data); bm.normal_update()
    if sum(f.normal.y*f.calc_area() for f in bm.faces)*(1 if d == 'r' else -1) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(t.data); bm.free(); return o+[t]
def flap(p, z, y, r=.062):
    # лючок бака: скруглённый квадрат
    q = [(z+math.copysign(abs(math.cos(a))**.6, math.cos(a))*r, y+math.copysign(abs(math.sin(a))**.6, math.sin(a))*r) for a in (2*math.pi*k/24 for k in range(25))]; return line(p, 'fl', q, 'l', 'gap', .0045, .0015, 48, mirror=False)
def ringp(pr, x, y, r0, r1, d, m, off=.006, n=36, flat=None, mirror=True, rim=.0, sy=1, name='rg'):
    # круг или кольцо на кузове: по поверхности, либо плоско, если задан flat (отступ от самой дальней точки)
    out = []; f = 1 if d == 'f' else -1
    for sg in ((1, -1) if mirror else (1,)):
        R_ = [r0, (r0+r1)/2, r1] if r0 else [r1*.001, r1*.35, r1*.7, r1]; vs, fs = [], []; q = []
        for r in R_:
            for k in range(n): a = 2*math.pi*k/n; q.append((sg*x+math.cos(a)*r, y+math.sin(a)*r*sy))
        H = [pr.hit(u, v, d) for u, v in q]; zs = [-h[0].y for h in H if h[0]]; z0 = (min(zs) if f > 0 else max(zs)) if zs else 0
        for (u, v), (h, nn) in zip(q, H): vs.append(B(u, v, (max(zs) if f > 0 else min(zs))+f*flat) if flat is not None else (h+nn*off if h else B(u, v, z0)))
        for i in range(len(R_)-1):
            for k in range(n): fs.append([i*n+k, i*n+(k+1)%n, (i+1)*n+(k+1)%n, (i+1)*n+k])
        o = obj(name, vs, fs, m); bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update()
        if sum((g.normal.y*g.calc_area() for g in bm.faces))*-f < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        if rim:
            r_ = bmesh.ops.extrude_edge_only(bm, edges=[e for e in bm.edges if e.is_boundary])
            for v in (k for k in r_['geom'] if isinstance(k, bmesh.types.BMVert)): v.co.y += f*rim
        bm.to_mesh(o.data); bm.free(); o.data.set_sharp_from_angle(angle=math.radians(40)); out.append(o)
    return out
def strip(rows, m, name='strip', closed=True):
    # лента с замкнутым сечением: rows — сечения из одинакового числа точек (координаты игры)
    k = len(rows[0]); vs = [B(*p) for r in rows for p in r]; fs = []
    for i in range(len(rows)-1):
        for j in range(k if closed else k-1): fs.append([i*k+j, i*k+(j+1)%k, (i+1)*k+(j+1)%k, (i+1)*k+j])
    if closed: fs += [list(range(k))[::-1], [(len(rows)-1)*k+j for j in range(k)]]
    o = obj(name, vs, fs, m); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); o.data.set_sharp_from_angle(angle=math.radians(35)); return o
def lip(pr, d, y, x1, yh, out, th=.02, m='carbon', n=30, back=.16, up=0):
    # губа бампера: повторяет линию кузова на высоте yh
    f = 1 if d == 'f' else -1; R_ = []; last = None
    for i in range(n+1):
        x = lerp(-x1, x1, i/n); h, _ = pr.hit(x, yh, d)
        if h is None: h = last
        if h is None: continue
        last = h; z = -h.y; t = abs(x)/x1; e = out*(1-.35*t**6); yy = y+up*t**4; R_.append([(x, yy, z-f*back), (x, yy, z+f*e), (x, yy-th, z+f*(e-.006)), (x, yy-th, z-f*back)])
    return strip(R_, m, 'lip')
def skirt(pr, c, y, out=.035, th=.05, m='carbon', n=22, yh=None):
    o = []; z0, z1 = c['ax'][1]+c['ar'][1]+.02, c['ax'][0]-c['ar'][0]-.02
    for s in (1, -1):
        R_ = []
        for i in range(n+1):
            z = lerp(z0, z1, i/n); h, _ = pr.hit(z, yh or y+.09, 'l' if s > 0 else 'R')
            if h is None: continue
            x = abs(h.x); e = out*(1+.6*max(0, 1-i/n*5)); R_.append([(s*(x-.10), y, z), (s*(x+e), y, z), (s*(x+e-.006), y-th*.4, z), (s*(x-.08), y-th, z)])
        o.append(strip(R_, m, 'skirt'))
    return o
def foil(w, ch, y, z, ang=-.14, m='carbon', th=.022, bow=.0, n=20, tip=1):
    S = [(-.5,0),(-.3,.55),(0,.85),(.32,.6),(.5,.1),(.32,-.35),(0,-.4),(-.3,-.15)]; R_ = []
    for i in range(n+1):
        x = lerp(-w/2, w/2, i/n); t = abs(x)/(w/2); k = lerp(1, tip, t**2); R_.append([(x, y+bow*(1-t*t)+(v*th*math.cos(ang)-u*ch*k*math.sin(ang)), z+(u*ch*k*math.cos(ang)+v*th*math.sin(ang))) for u, v in S])
    return strip(R_, m, 'foil')
def arcs(pr, c, r0, r1, off, m, a0=-1.75, a1=1.75, n=36, rim=.03):
    o = []
    for z, r in zip(c['ax'], c['ar']):
        for sg in (1, -1):
            vs, fs, last = [], [], None
            for i in range(n+1):
                a = lerp(a0, a1, i/n)
                for q in range(4):
                    rr = r+lerp(r0, r1, q/3); y, zz = c['ay']+math.cos(a)*rr, z+math.sin(a)*rr; h, nn = pr.hit(zz, y, 'l' if sg > 0 else 'R')
                    if h is None or abs(h.x) < c['tr'][0]*.7: h = V((last.x if last else sg*c['tr'][0], -zz, y))
                    last = h; vs.append(V((h.x+sg*off*(1 if q in (1, 2) else .5), -zz, y)))
            for i in range(n):
                for q in range(3): fs.append([i*4+q, i*4+q+1, i*4+q+5, i*4+q+4])
            ob = obj('arc', vs, fs, m); bm = bmesh.new(); bm.from_mesh(ob.data); bm.normal_update()
            if sum((f.normal.x*f.calc_area() for f in bm.faces))*sg < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
            r_ = bmesh.ops.extrude_edge_only(bm, edges=[e for e in bm.edges if e.is_boundary])
            for v in (x for x in r_['geom'] if isinstance(x, bmesh.types.BMVert)): v.co.x -= sg*rim
            bm.to_mesh(ob.data); bm.free(); ob.data.set_sharp_from_angle(angle=math.radians(40)); o.append(ob)
    return o
def cv2(p):
    L = [0]
    for a, b in zip(p, p[1:]): L.append(L[-1]+math.dist(a, b))
    T = L[-1] or 1
    def f(t):
        x = t*T
        for i in range(len(p)-1):
            if x <= L[i+1]+1e-9: q = (x-L[i])/((L[i+1]-L[i]) or 1); return (lerp(p[i][0], p[i+1][0], q), lerp(p[i][1], p[i+1][1], q))
        return p[-1]
    return f
def bx(name, sx, sy, sz, x, y, z, m, bev=.01, seg=2, rot=(0,0,0), sub=0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    if sub: bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=sub, use_grid_fill=True)
    if bev: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0) > .5] if sub else bm.edges[:], offset=min(bev, sx*.45, sy*.45, sz*.45), segments=seg, profile=.6, affect='EDGES')
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(mat(m)); o = link(bpy.data.objects.new(name, me))
    for p in me.polygons: p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(40)); me.transform(Matrix.Translation(B(x, y, z)) @ Matrix.Rotation(-rot[1], 4, 'Z') @ Matrix.Rotation(rot[0], 4, 'X') @ Matrix.Rotation(-rot[2], 4, 'Y')); return o
def spin(name, prof, m, x=0, y=0, z=0, axis='x', n=48, fm=None, mats=None):
    # тело вращения: prof = [(вдоль оси, радиус)]
    v, f, mi = [], [], []
    for a, r in prof:
        for k in range(n):
            t = 2*math.pi*k/n; c, s = math.cos(t)*r, math.sin(t)*r
            v.append(B(x+a, y+c, z+s) if axis == 'x' else B(x+c, y+s, z+a) if axis == 'z' else B(x+c, y+a, z+s))
    for i in range(len(prof)-1):
        for k in range(n): f.append([i*n+k, i*n+(k+1)%n, (i+1)*n+(k+1)%n, (i+1)*n+k]); mi.append(fm[i] if fm else 0)
    o = obj(name, v, f, mats or m, mi); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); o.data.set_sharp_from_angle(angle=math.radians(35)); return o
def join(os_, name):
    os_ = [o for o in os_ if o]; bpy.ops.object.select_all(action='DESELECT')
    for o in os_: o.select_set(True)
    bpy.context.view_layer.objects.active = os_[0]
    if len(os_) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name; return o
def wheel(r, w, style, name):
    # шина с рельефом боковины, диск со спицами, тормозной диск и суппорт отдельно
    h = w/2; R = r*style.get('rim', .73); P = [(-h*.80, R), (-h*.93, R+.012), (-h*1.0, lerp(R, r, .45)), (-h*.97, lerp(R, r, .8)), (-h*.86, r*.985), (-h*.62, r*.998), (-h*.42, r), (-h*.40, r-.008), (-h*.36, r-.008), (-h*.34, r), (-h*.03, r), (-h*.02, r-.008), (h*.02, r-.008), (h*.03, r), (h*.34, r), (h*.36, r-.008), (h*.40, r-.008), (h*.42, r), (h*.62, r*.998), (h*.86, r*.985), (h*.97, lerp(R, r, .8)), (h*1.0, lerp(R, r, .45)), (h*.93, R+.012), (h*.80, R)]
    parts = [spin('tire', P, 'rubber', n=56)]; m = style.get('mat', 'rim')
    parts.append(spin('barrel', [(h*.80, R+.004), (h*.90, R+.006), (h*.90, R-.012), (h*.74, R-.022), (h*.2, R-.05), (-h*.8, R-.04), (-h*.86, R)], m, n=56))
    n = style['n']; tw = style.get('twist', 0); wd = style.get('wd', .05); hub = .062; face = h*style.get('face', .74); dish = style.get('dish', .03)
    for k in range(n):
        for off in style.get('split', (0,)):
            a = 2*math.pi*k/n; v, f = [], []; S = 7
            for i in range(S+1):
                t = i/S; rr = lerp(hub*.8, R-.016, t); an = a+tw*t+off*(t**.8); ww = lerp(wd*1.25, wd*style.get('tip', .8), t); x = face-dish*math.sin(t*math.pi*.5)**2*0-dish*(1-t)+.012*t
                for q, dx in ((-.5, -.034), (-.5, -.006), (-.34, 0), (.34, 0), (.5, -.006), (.5, -.034)): c, s = math.cos(an), math.sin(an); v.append(B(x+dx, rr*c-q*ww*s, rr*s+q*ww*c))
            for i in range(S):
                for j in range(5): f.append([i*6+j, i*6+j+1, i*6+j+7, i*6+j+6])
            o = obj('sp', v, f, m); bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update()
            if sum((q.normal.x*q.calc_area() for q in bm.faces)) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
            bm.to_mesh(o.data); bm.free(); o.data.set_sharp_from_angle(angle=math.radians(40)); parts.append(o)
    parts.append(spin('hub', [(face-dish-.05, hub*1.15), (face-dish-.004, hub*1.12), (face-dish+.008, hub*.95), (face-dish+.008, .034), (face-dish+.018, .031), (face-dish+.02, .001)], m, n=28))
    for k in range(5): a = 2*math.pi*(k+.5)/5; parts.append(spin('nut', [(face-dish+.004, .009), (face-dish+.016, .008), (face-dish+.017, .0005)], 'chrome', y=math.cos(a)*.047, z=math.sin(a)*.047, n=6))
    W = join(parts, name); D = R*.80
    disc = spin('disc', [(h*.18, .05), (h*.18, .085), (h*.10, .09), (h*.10, D), (h*.10-.024, D), (h*.10-.024, .06)], 'disc', n=48)
    cal = []
    for k in range(5): a = -.42+.21*k; cal.append(bx('c', .085, .052, D*.24, h*.10-.012, math.sin(a)*(D-.028), -math.cos(a)*(D-.028), 'caliper', bev=.012, rot=(-a, 0, 0)))
    return W, join([disc], name+'_disc'), join(cal, name+'_cal')
def interior(c):
    s = c.get('seat', dict(z=-.28, y=.32, x=.36)); o = []; y, z = s['y'], s['z']
    for sg in (1, -1):
        X = sg*s['x']; o += [bx('sb', .46, .13, .5, X, y, z+.1, 'seat', .05, 3, (-.1,0,0)), bx('sk', .46, .6, .13, X, y+.34, z-.2, 'seat', .055, 3, (-.22,0,0)), bx('hr', .24, .17, .09, X, y+.72, z-.31, 'seat', .04, 3, (-.16,0,0))]
        for q in (-1, 1): o += [bx('sw', .07, .5, .16, X+q*.21, y+.32, z-.15, 'seat', .03, 2, (-.22,0,0)), bx('sl', .07, .11, .44, X+q*.21, y+.07, z+.1, 'seat', .03, 2)]
    dz, dy, dw = c['dash']; o += [bx('dash', dw*2, .2, .42, 0, dy, dz, 'interior', .06, 3), bx('hood', .42, .08, .24, s['x'], dy+.12, dz-.1, 'interior', .035, 3), bx('tun', .24, .28, 1.5, 0, y-.04, z+.35, 'interior', .04, 2), bx('floor', dw*1.8, .05, 2.4, 0, c.get('floor', .2), z+.25, 'interior', 0), bx('scr', .28, .15, .02, 0, dy+.13, dz-.18, 'lens', .006), bx('shelf', dw*1.7, .05, .5, 0, dy-.02, z-.75, 'interior', .02)]
    st = []
    for k in range(24):
        a = 2*math.pi*k/24; st.append((math.cos(a)*.172, math.sin(a)*.172))
    v, f = [], []; tilt = .38
    for k, (a, b) in enumerate(st):
        for q in range(8): t = 2*math.pi*q/8; rr = 1+.017/.172*math.cos(t); yy = b*rr; zz = .017*math.sin(t); v.append(B(s['x']+a*rr, dy+.02+yy*math.cos(tilt)+zz*math.sin(tilt), dz-.33-zz*math.cos(tilt)+yy*math.sin(tilt)))
    for k in range(24):
        for q in range(8): f.append([k*8+q, k*8+(q+1)%8, ((k+1)%24)*8+(q+1)%8, ((k+1)%24)*8+q])
    o += [obj('steer', v, f, 'trim'), bx('spk', .32, .035, .02, s['x'], dy+.02, dz-.33, 'trim', .006, 1, (-tilt,0,0)), bx('col', .06, .06, .3, s['x'], dy, dz-.2, 'trim', .01, 1)]
    return join(o, 'interior')
def shell(o):
    # внутренняя обивка: копия крыши, стоек и дверей, отступ внутрь
    n = o.copy(); n.data = o.data.copy(); n.name = 'liner'; link(n); bm = bmesh.new(); bm.from_mesh(n.data); names = [m.name if m else '' for m in n.data.materials]
    kill = [f for f in bm.faces if names[f.material_index] in ('glass', 'gap') or f.calc_center_median().z < .5 or f.calc_center_median().y < -1.15 or f.calc_center_median().y > 1.9]; bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.normal_update()
    for v in bm.verts: v.co -= v.normal*.055
    bmesh.ops.reverse_faces(bm, faces=bm.faces); bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges); bm.to_mesh(n.data); bm.free(); n.data.materials.clear(); n.data.materials.append(mat('interior'))
    for p in n.data.polygons: p.material_index = 0
    if n.data.attributes.get('custom_normal'): n.data.attributes.remove(n.data.attributes['custom_normal'])
    m = n.modifiers.new('d', 'DECIMATE'); m.ratio = .4; return apply(n)
def mirrors(x, y, z, sc=1, m='paint'):
    o = []
    for s in (1, -1): o += [bx('mh', .205*sc, .100*sc, .105*sc, s*(x+.10*sc), y+.062, z, m, .042*sc, 4, (.10, s*-.16, 0)), bx('mb', .185*sc, .040*sc, .092*sc, s*(x+.095*sc), y+.012, z-.004, 'trim', .016*sc, 3, (0, s*-.16, 0)), bx('mt', .085*sc, .011, .02, s*(x+.150*sc), y+.040, z+.044*sc, 'amber', .004, 1, (0, s*-.20, 0)), bx('ma', .12, .022, .06, s*(x-.02), y-.008, z+.01, 'trim', .01, 2, (0, 0, s*.18)), bx('mg', .165*sc, .095*sc, .006, s*(x+.10*sc), y+.05, z-.051*sc, 'mirror', .003, 1, (0, s*-.12, 0))]
    return o
PIPES = []   # срезы выхлопных труб (x, y, z, радиус): отсюда идёт огонь турбо
def pipe(x, y, z, r): PIPES.append((round(x, 3), round(y, 3), round(z, 3), r))
def exhaust(xs, y, z, r=.045, m='chrome'):
    for x in xs: pipe(x, y, z, r)
    return [spin('ex', [(.14, r*.8), (.10, r*.82), (0, r*.84), (-.006, r*.92), (0, r), (.14, r)], [m], x=x, y=y, z=z, axis='z', n=28) for x in xs]+[spin('exi', [(.034, r*.82), (.035, .001)], 'gap', x=x, y=y, z=z, axis='z', n=16) for x in xs]
def cam_render(path, loc, tgt, res=(960, 540), samples=24, lens=50):
    sc = bpy.context.scene; cd = bpy.data.cameras.new('c'); cd.lens = lens; co = link(bpy.data.objects.new('c', cd)); co.location = B(*loc); co.rotation_euler = (B(*tgt)-B(*loc)).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co
    sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = res; sc.render.filepath = path; sc.view_settings.view_transform = 'AgX'; bpy.ops.render.render(write_still=True); bpy.data.objects.remove(co)
def studio():
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.16, .18, .22, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
    g = obj('ground', [B(-30,0,-30), B(30,0,-30), B(30,0,30), B(-30,0,30)], [[0,3,2,1]], 'plastic'); g.data.materials.clear(); m = bpy.data.materials.new('floor'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.12,.12,.13,1); b.inputs['Roughness'].default_value = .35; g.data.materials.append(m); os_ = [g]
    for (x, y, z, sx, sy, e) in ((0, 6, 0, 2.2, 7, 260), (5.5, 2.6, 3, 5, .7, 240), (-5.5, 2.6, 2, 5, .7, 200), (0, 2.4, 8, 5, .8, 160), (0, 2.6, -8, 5, .8, 160)):
        l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y, l.energy = sx, sy, e; o = link(bpy.data.objects.new('l', l)); o.location = B(x, y, z); o.rotation_euler = (B(0, .5, 0)-o.location).to_track_quat('-Z', 'Y').to_euler(); os_.append(o)
    return os_
