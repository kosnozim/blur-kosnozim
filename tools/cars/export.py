import sys, os, time, random; from kit import *; import specs, specs2, numpy as np; from mathutils.kdtree import KDTree; from mathutils.interpolate import poly_3d_calc
D = os.path.dirname(os.path.abspath(__file__))+'/'; os.makedirs(D+'out', exist_ok=True); key = sys.argv[1]; t0 = time.time(); reset()
KIND = dict(paint=1, head=2, drl=3, tail=4, brake=5, carbon=6, rubber=7, mesh=8)
def tris0(o): me = o.data; me.calc_loop_triangles(); vs = [v.co.copy() for v in me.vertices]; ns = [v.normal.copy() for v in me.vertices]; ts = [tuple(t.vertices) for t in me.loop_triangles]; return BVHTree.FromPolygons(vs, ts), vs, ns, ts
f, add = specs.S[key]; c = f(); o = body(c, 3); pr = Proj(o); CLN = tris0(o); panels(o); parts = add(c, pr); lin = shell(o); wells(o, c); inn = interior(c); bodyO = join([o, *parts], 'body'); inn = join([inn, lin], 'interior'); W = {}
for i, n in enumerate(('front', 'rear')): w, d, k = wheel(c['r'][i], c['w'][i], c['wheel'], n); W[n] = join([w, d], n); W[n+'_cal'] = k; k.name = n+'_cal'
# стёкла отдельно
def split_glass(o):
    bm = bmesh.new(); bm.from_mesh(o.data); gi = [i for i, m in enumerate(o.data.materials) if m.name == 'glass']; g = bpy.data.objects.new('glass', o.data.copy()); link(g); b2 = bmesh.new(); b2.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in gi], context='FACES'); bmesh.ops.delete(b2, geom=[f for f in b2.faces if f.material_index not in gi], context='FACES'); bm.to_mesh(o.data); b2.to_mesh(g.data); bm.free(); b2.free(); return g
glass = split_glass(bodyO); bodyO = join([bodyO, inn], 'body')
# затенение: лучи по полусфере, колёса и земля участвуют
def tris(o, M=None): me = o.data; vs = [(M @ v.co if M else v.co.copy()) for v in me.vertices]; return vs, [tuple(p.vertices) for p in me.polygons]
VV, FF = [], []
def addg(vs, fs): k = len(VV); VV.extend(vs); FF.extend(tuple(i+k for i in f) for f in fs)
addg(*tris(bodyO))
for i, n in enumerate(('front', 'rear')):
    for s in (1, -1): addg(*tris(W[n], Matrix.Translation(B(s*c['tr'][i], c['r'][i], c['ax'][i])) @ (Matrix.Rotation(math.pi, 4, 'Z') if s < 0 else Matrix())))
addg([B(-9,0,-9), B(9,0,-9), B(9,0,9), B(-9,0,9)], [(0,1,2,3)]); T = BVHTree.FromPolygons(VV, FF)
random.seed(4); DIR = []
for k in range(40): z = (k+.5)/40; a = k*2.39996; r_ = math.sqrt(1-z*z); DIR.append(V((r_*math.cos(a), r_*math.sin(a), z)))
def ao(o, tree, far=1.1):
    me = o.data; out = np.ones(len(me.vertices)); rc = tree.ray_cast
    for i, v in enumerate(me.vertices):
        n = v.normal; p = v.co+n*.004; q = n.to_track_quat('Z', 'Y').to_matrix(); s = 0; w = 0
        for d in DIR:
            h = rc(p, q @ d, far); w += d.z
            s += d.z*(1 if h[0] is None else min(1, h[3]/far)**.6)
        out[i] = s/w
    return out
def finish(o, A):
    me = o.data; nl = len(me.loops); vi = np.empty(nl, int); me.loops.foreach_get('vertex_index', vi); mi = np.empty(len(me.polygons), int); me.polygons.foreach_get('material_index', mi); lt = np.empty(len(me.polygons), int); me.polygons.foreach_get('loop_total', lt); pm = np.repeat(mi, lt)
    tab = np.array([[*MATS[m.name]['c'], 1] for m in me.materials]); aux = np.array([[MATS[m.name]['r'], MATS[m.name]['m'], KIND.get(m.name, 0)/8] for m in me.materials]); col = tab[pm].astype('f4'); isp = np.array([m.name == 'paint' for m in me.materials])[pm]; col[isp, :3] = 1
    a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', col.ravel()); x = me.attributes.new('_AUX', 'FLOAT_COLOR', 'CORNER'); d = np.ones((nl, 4), 'f4'); d[:, 0] = A[vi]; d[:, 1:] = aux[pm]; x.data.foreach_set('color', d.ravel())
    me.color_attributes.active_color = me.color_attributes['Color']; keep = {'Color', '_AUX', 'position', 'sharp_edge', 'sharp_face', 'custom_normal', '.corner_vert', '.corner_edge', '.edge_verts', 'material_index'}
    for n in [q.name for q in me.attributes if q.name not in keep and not q.name.startswith('.')]: me.attributes.remove(me.attributes[n])
    m = bpy.data.materials.get('car') or bpy.data.materials.new('car'); me.materials.clear(); me.materials.append(m)
    me.polygons.foreach_set('material_index', np.zeros(len(me.polygons), int))
# у щелей лучи тонут в зазоре: на краске берём не темнее, чем рядом на той же панели
def calm(o, A, R=.13):
    me = o.data; pi = {i for i, m in enumerate(me.materials) if m.name == 'paint'}; ids = sorted({v for p in me.polygons if p.material_index in pi for v in p.vertices}); kd = KDTree(len(ids)); B_ = A.copy()
    for i in ids: kd.insert(me.vertices[i].co, i)
    kd.balance()
    for i in ids:
        n = me.vertices[i].normal; q = [A[j] for _, j, _ in kd.find_range(me.vertices[i].co, R) if me.vertices[j].normal.dot(n) > .85]
        if len(q) > 3: B_[i] = max(A[i], np.percentile(q, 65))
    return B_
# нормали краски у щелей берём с гладкого кузова до прорезки: иначе отражение на кромке заламывается
def smoothN(o):
    me = o.data; tr, vs, ns, ts = CLN; pi = {i for i, m in enumerate(me.materials) if m.name == 'paint'}; cn = np.empty(len(me.loops)*3); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3); c = {}; k = 0
    for p in me.polygons:
        if p.material_index not in pi: continue
        for l in p.loop_indices:
            v = me.loops[l].vertex_index
            if v not in c:
                q = me.vertices[v].co; h = tr.find_nearest(q, .0025); c[v] = None
                if h[0]: t = ts[h[2]]; w = poly_3d_calc([vs[j] for j in t], h[0]); n = sum((ns[j]*w[a] for a, j in enumerate(t)), V((0, 0, 0))); c[v] = n.normalized()
            n = c[v]
            if n and n.dot(p.normal) > .8: k += n.dot(V(cn[l])) < .995; cn[l] = n
    return cn, k
CN, kn = smoothN(bodyO); A = calm(bodyO, ao(bodyO, T)); finish(bodyO, A)
for n in ('front', 'rear', 'front_cal', 'rear_cal'):
    vs, fs = tris(W[n]); finish(W[n], ao(W[n], BVHTree.FromPolygons(vs, fs), .25))
finish(glass, np.ones(len(glass.data.vertices)))
def lod(o, r, nm):
    q = o.copy(); q.data = o.data.copy(); q.name = nm; link(q); m = q.modifiers.new('d', 'DECIMATE'); m.ratio = r; apply(q); q.name = nm; return q
L = [lod(bodyO, .24, 'body_1'), lod(W['front'], .16, 'front_1'), lod(W['rear'], .16, 'rear_1')]
bodyO.data.normals_split_custom_set([tuple(n) for n in CN]); print(key, 'нормалей выправлено', kn)
for ob in list(bpy.data.objects):
    if ob.type == 'MESH': ob.data.name = ob.name
import json
bpy.context.scene['car'] = json.dumps({**{k: c[k] for k in ('ax', 'tr', 'r', 'w')}, **({'ex': PIPES} if PIPES else {})}); bpy.ops.export_scene.gltf(filepath=f'{D}out/{key}.glb', export_format='GLB', export_attributes=True, export_vertex_color='ACTIVE', export_materials='EXPORT', export_extras=True, export_yup=True, export_texcoords=False, export_apply=False)
print(key, round(time.time()-t0, 1), 'c', {o.name: sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'}, 'AO', round(float(A.min()), 2), round(float(A.mean()), 2))
