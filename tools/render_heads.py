"""Prévias. Uso: render_heads.py faces|hair male|female. Cada boneco é renderizado isolado e colado na folha."""
import bpy, os, math, sys, tempfile
import numpy as np
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); mode, sex = sys.argv[1:3]
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def clay(n, c):
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (*c, 1); b.inputs["Roughness"].default_value = .7; return m
skin, eye = clay("skin", (.55, .42, .34)), clay("eye", (.85, .85, .85))
FACES = ("oval", "round", "square", "heart", "long", "diamond"); H = dict(male=("buzz", "short", "quiff", "curly", "long"), female=("pixie", "bob", "long", "wavy", "ponytail"))
def put(files, x, z, ang, face=None):
    old = set(bpy.data.objects)
    for f in files: bpy.ops.import_scene.gltf(filepath=f)
    root = bpy.data.objects.new("p", None); sc.collection.objects.link(root)
    for o in set(bpy.data.objects) - old - {root}:
        if o.type == "ARMATURE" or "Icosphere" in o.name: o.hide_render = True
        elif o.type == "MESH" and "hair" not in o.name:
            o.data.materials.clear(); o.data.materials.append(eye if "eyes" in o.name else skin)
            if face and face != "oval" and o.data.shape_keys: o.data.shape_keys.key_blocks["face_" + face].value = 1
        if not o.parent: o.parent = root
    root.location = (x, 0, z); root.rotation_euler[2] = math.radians(ang)
faces = mode == "faces"; items = FACES if faces else H[sex]; angs = (0, 40) if faces else (0, 145)
for c, it in enumerate(items):
    for r, ang in enumerate(angs):
        put([f"{R}/assets/bodies/{sex}_average.glb"] + ([] if faces else [f"{R}/assets/hair/{sex}_hair_{it}.glb"]), c*5, -r*50, ang, it if faces else None)
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (.8, .82, .85, 1); bg.inputs[1].default_value = .6
for e, rot in ((3, (.9, 0, -.6)), (1, (1.2, 0, .9))):
    l = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); l.data.energy = e; l.data.angle = .2; l.rotation_euler = rot; sc.collection.objects.link(l)
cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = "ORTHO"; cam.rotation_euler = (math.pi/2, 0, 0)
wm, hm, zc = (.30, .33, 1.605) if faces else (.52, .66, 1.50); W, Hh = 400, int(400*hm/wm); cam.data.ortho_scale = max(wm, hm)
sc.render.engine = "CYCLES"; sc.cycles.samples = 24; sc.cycles.device = "CPU"; sc.render.use_persistent_data = True; sc.view_settings.view_transform = "Standard"; sc.render.resolution_x, sc.render.resolution_y = W, Hh
sheet = np.ones((Hh*2, W*len(items), 4), np.float32); tmp = tempfile.mkdtemp()
for c in range(len(items)):
    for r in range(2):
        cam.location = (c*5, -2.2, -r*50 + zc); sc.render.filepath = f"{tmp}/{c}_{r}.png"; bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(sc.render.filepath); sheet[(1-r)*Hh:(2-r)*Hh, c*W:(c+1)*W] = np.array(im.pixels[:], np.float32).reshape(Hh, W, 4)
out = bpy.data.images.new("sheet", W*len(items), Hh*2); out.pixels.foreach_set(sheet.ravel()); out.file_format = "PNG"
out.filepath_raw = f"{R}/assets/{'bodies' if faces else 'hair'}/preview_{mode}_{sex}.png"; out.save(); print("SHEET", out.filepath_raw, out.size[:])
# conferência em texto: fração de pixels escuros (cabelo) por quadro
if not faces: print("DARK", [[round(float((sheet[(1-r)*Hh:(2-r)*Hh, c*W:(c+1)*W, :3].max(2) < .4).mean()), 2) for c in range(len(items))] for r in range(2)])
