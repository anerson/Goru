"""Folha de prévia com os 10 corpos (frente e perfil 3/4)."""
import bpy, os, math
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
mat = bpy.data.materials.new("clay"); mat.use_nodes = True
mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.55, .5, .46, 1)
mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = .7
for row, sex in enumerate(("male", "female")):
    for col, n in enumerate(("slim", "average", "athletic", "muscular", "heavy")):
        for k, ang in enumerate((0, 60)):
            old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f"{R}/assets/bodies/{sex}_{n}.glb")
            root = bpy.data.objects.new("p", None); sc.collection.objects.link(root)
            for o in set(bpy.data.objects) - old - {root}:
                if o.type == "ARMATURE": o.hide_render = True
                if o.type == "MESH":
                    if "Icosphere" in o.name: o.hide_render = True
                    o.data.materials.clear(); o.data.materials.append(mat)
                if not o.parent: o.parent = root
            root.location = (col * 2.5 + k * 1.15, 0, -row * 2.0); root.rotation_euler[2] = math.radians(ang)
cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = "ORTHO"; cam.data.ortho_scale = 12.8; cam.location = (5.6, -20, -.15); cam.rotation_euler = (math.pi/2, 0, 0)
for e, rot in ((3, (.9, 0, -.7)), (1, (1.2, 0, .9))):
    l = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); l.data.energy = e; l.data.angle = .2; l.rotation_euler = rot; sc.collection.objects.link(l)
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.8, .82, .85, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .5
sc.render.engine = "CYCLES"; sc.cycles.samples = 32; sc.cycles.device = "CPU"; sc.render.resolution_x, sc.render.resolution_y = 2560, 840
sc.view_settings.view_transform = "Standard"; sc.render.filepath = f"{R}/assets/bodies/preview.png"; bpy.ops.render.render(write_still=True)
