import sys, os, time; from kit import *; import specs, specs2
key = sys.argv[1]; t = time.time(); reset(); specs.build(key); print(key, 'собрана', round(time.time()-t, 1), 'c, треугольников', sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'))
studio(); D = os.path.dirname(os.path.abspath(__file__))+'/out/'; os.makedirs(D, exist_ok=True)
q = int(sys.argv[2]) if len(sys.argv) > 2 else 20
cam_render(D+key+'_f.png', (-4.1, 1.6, 6.2), (0, .62, .1), (900, 500), q, 50); cam_render(D+key+'_r.png', (4.2, 1.75, -6.1), (0, .62, -.1), (900, 500), q, 50)
print('итого', round(time.time()-t, 1), 'c')
