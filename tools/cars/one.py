import sys, os, time; from kit import *; import specs
key = sys.argv[1]; t = time.time(); reset(); specs.build(key); print(key, 'собрана', round(time.time()-t, 1), 'c, треугольников', sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'))
studio(); D = os.path.dirname(os.path.abspath(__file__))+'/out/'; os.makedirs(D, exist_ok=True)
q = int(sys.argv[2]) if len(sys.argv) > 2 else 20
cam_render(D+key+'_f.png', (-3.9, 1.55, 5.6), (0, .52, .1), (900, 500), q, 58); cam_render(D+key+'_r.png', (4.1, 1.7, -5.4), (0, .55, -.1), (900, 500), q, 58)
print('итого', round(time.time()-t, 1), 'c')
