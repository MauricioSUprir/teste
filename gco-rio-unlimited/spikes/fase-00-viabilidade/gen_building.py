# Spike: prédio procedural (bloco residencial estilo orla carioca) gerado sem editor e exportado em glTF.
import bpy, sys, random
out = sys.argv[sys.argv.index("--")+1]
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(name, rgb, rough, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    return m
facade, glass, slab = mat("Facade",(0.86,0.80,0.68),0.8), mat("Glass",(0.08,0.12,0.16),0.08,0.6), mat("Slab",(0.92,0.92,0.9),0.6)
W, D, FLOORS, FH = 14.0, 10.0, 8, 3.0
def box(name, loc, scale, m):
    bpy.ops.mesh.primitive_cube_add(location=loc); o = bpy.context.object; o.name=name; o.scale=scale; o.data.materials.append(m); return o
parts = [box("core",(0,0,FLOORS*FH/2),(W/2-0.3,D/2-0.3,FLOORS*FH/2),facade)]
for f in range(FLOORS):
    z = f*FH
    parts.append(box(f"slab{f}",(0,0,z+0.1),(W/2+0.6,D/2+0.6,0.1),slab))     # laje/varanda
    for i in range(5):
        x = -W/2+1.6+i*2.7
        parts.append(box(f"win{f}_{i}",(x,-D/2+0.25,z+1.6),(0.9,0.06,0.8),glass))
        if random.random()<0.6: parts.append(box(f"rail{f}_{i}",(x,-D/2-0.5,z+0.7),(1.2,0.04,0.45),slab))
parts.append(box("roof",(0,0,FLOORS*FH+0.15),(W/2+0.2,D/2+0.2,0.15),slab))
bpy.ops.object.select_all(action='DESELECT')
for p in parts: p.select_set(True)
bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join()
bpy.ops.object.transform_apply(scale=True)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True)
o = bpy.context.object
print("OK tris=", sum(len(p.vertices)-2 for p in o.data.polygons), "materials=", len(o.data.materials))
