# Blender: the ship as edges, as clay, as an unfinished render and as the finished render.
# Blender -b --factory-startup -P birth.py -- <look> <from> <to> <step> [percent]
import bpy, bmesh, json, math, os, sys
from mathutils import Matrix, Vector

here = os.path.dirname(os.path.abspath(__file__))
look, a, b, step, *rest = sys.argv[sys.argv.index("--") + 1 :]
a, b, step, percent = int(a), int(b), int(step), int(rest[0]) if rest else 100
data = json.load(open(f"{here}/out/birth.json"))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
Z_UP = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def v(x, y, z):
    return Vector((x, -z, y))


def load(name):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f"{here}/out/models/{name}.glb")
    new = [o for o in bpy.data.objects if o not in before]
    for o in [o for o in new if o.name.startswith("Icosphere")]:
        new.remove(o)
        bpy.data.objects.remove(o)
    return new


ship = load("ship")
pilot = load("astronaut")
SCALE = 1.15
fx, _, fz = data["ship"]["forward"]
yaw = math.atan2(fx, fz)
base = bpy.data.objects.new("base", None)
scene.collection.objects.link(base)
base.location = v(data["ship"]["at"][0], data["ship"]["at"][1] - 1.54 * SCALE, data["ship"]["at"][2])
base.rotation_euler = (0, 0, yaw)
base.scale = (SCALE,) * 3
for o in ship:
    if o.parent is None:
        o.parent = base
seat = bpy.data.objects["Socket_Pilot"]
for o in pilot:
    if o.parent is None:
        o.parent = base
        o.location = seat.location
        body = o
if body.type == "ARMATURE":
    act = bpy.data.actions["Pilot"]
    body.animation_data_create()
    body.animation_data.action = act
    if act.slots:
        body.animation_data.action_slot = act.slots[0]
    for t in list(body.animation_data.nla_tracks):
        body.animation_data.nla_tracks.remove(t)
bpy.context.view_layer.update()

cam = bpy.data.cameras.new("cam")
camera = bpy.data.objects.new("cam", cam)
scene.collection.objects.link(camera)
scene.camera = camera
cam.sensor_fit = "VERTICAL"
cam.clip_start = 0.05
cam.clip_end = 2000
scene.render.fps = 60
camera.rotation_mode = "QUATERNION"
last = None
for f in range(a - 1, b + 2):
    x = data["frames"][
        max(0, min(len(data["frames"]) - 1, f * 4 + 2))
    ]  # the middle of the game's averaged sub-frames
    eye, to = v(*x[0:3]), v(*x[3:6])
    q = (to - eye).to_track_quat("-Z", "Y")
    if last and q.dot(last) < 0:
        q.negate()
    last = q
    camera.location = eye
    camera.rotation_quaternion = q
    cam.angle_y = math.radians(x[6])
    camera.keyframe_insert("location", frame=f)
    camera.keyframe_insert("rotation_quaternion", frame=f)
    cam.keyframe_insert("lens", frame=f)

world = bpy.data.worlds.new("w")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0, 0, 0, 1)
bg.inputs[1].default_value = 0


def material(name, color, emit=0.0, rough=0.6):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = m.node_tree.nodes["Principled BSDF"]
    n.inputs["Base Color"].default_value = (*color, 1)
    n.inputs["Roughness"].default_value = rough
    if emit:
        n.inputs["Base Color"].default_value = (0, 0, 0, 1)
        n.inputs["Specular IOR Level"].default_value = 0
        n.inputs["Emission Color"].default_value = (*color, 1)
        n.inputs["Emission Strength"].default_value = emit
    return m


def light(name, at, size, power, color):
    l = bpy.data.lights.new(name, "AREA")
    l.energy = power
    l.size = size
    l.color = color
    o = bpy.data.objects.new(name, l)
    scene.collection.objects.link(o)
    c = Vector(base.location) + Vector((0, 0, 2))
    o.location = c + v(*at)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = (c - o.location).to_track_quat("-Z", "Y")
    o.visible_camera = False
    return o


def floor():
    # Blender's own ground grid, fading into the dark, with its red and green axes.
    y = data["ship"]["at"][1] - 1.54 * SCALE + 0.0
    X, Z = data["ship"]["at"][0], data["ship"]["at"][2]

    def line(pts, mat, r):
        c = bpy.data.curves.new("grid", "CURVE")
        c.dimensions = "3D"
        c.bevel_depth = r
        c.bevel_resolution = 0
        for p, q in pts:
            s = c.splines.new("POLY")
            s.points.add(40)
            for i in range(41):
                s.points[i].co = (*p.lerp(q, i / 40), 1)
        o = bpy.data.objects.new("grid", c)
        c.materials.append(mat)
        scene.collection.objects.link(o)
        o.visible_shadow = o.visible_glossy = o.visible_diffuse = False

    def fade(name, color, power, reach):
        m = material(name, color, 1)
        t = m.node_tree
        em = t.nodes["Principled BSDF"]
        g = t.nodes.new("ShaderNodeNewGeometry")
        d = t.nodes.new("ShaderNodeVectorMath")
        d.operation = "DISTANCE"
        d.inputs[1].default_value = v(X, y, Z)
        r = t.nodes.new("ShaderNodeMapRange")
        r.interpolation_type = "SMOOTHERSTEP"
        r.inputs[1].default_value = 1.5
        r.inputs[2].default_value = reach
        r.inputs[3].default_value = power
        r.inputs[4].default_value = 0
        t.links.new(g.outputs["Position"], d.inputs[0])
        t.links.new(d.outputs["Value"], r.inputs[0])
        t.links.new(r.outputs[0], em.inputs["Emission Strength"])
        return m

    n = 30
    line(
        [(v(X + i, y, Z - n), v(X + i, y, Z + n)) for i in range(-n, n + 1) if i]
        + [(v(X - n, y, Z + i), v(X + n, y, Z + i)) for i in range(-n, n + 1) if i],
        fade("g", (0.35, 0.4, 0.5), 0.34, 17),
        0.006,
    )
    line([(v(X - 60, y, Z), v(X + 60, y, Z))], fade("gx", (0.8, 0.06, 0.09), 1.0, 26), 0.01)
    line([(v(X, y, Z - 60), v(X, y, Z + 60))], fade("gz", (0.2, 0.5, 0.05), 1.0, 26), 0.01)


def along(t):
    # Distance along the ship, 0 at the tail and 1 at the nose.
    g = t.nodes.new("ShaderNodeNewGeometry")
    s = t.nodes.new("ShaderNodeVectorMath")
    s.operation = "SUBTRACT"
    s.inputs[1].default_value = v(*data["ship"]["at"])
    d = t.nodes.new("ShaderNodeVectorMath")
    d.operation = "DOT_PRODUCT"
    d.inputs[1].default_value = v(*data["ship"]["forward"])
    m = t.nodes.new("ShaderNodeMapRange")
    m.inputs[1].default_value = -4
    m.inputs[2].default_value = 4
    t.links.new(g.outputs["Position"], s.inputs[0])
    t.links.new(s.outputs[0], d.inputs[0])
    t.links.new(d.outputs["Value"], m.inputs[0])
    return m.outputs[0]


def drawn(name, color, power):
    # Lines that appear from the nose to the tail, brightest where they are being drawn.
    m = material(name, color, 1)
    t = m.node_tree
    p = t.nodes.new("ShaderNodeValue")
    p.outputs[0].default_value = 0.97
    p.outputs[0].keyframe_insert("default_value", frame=-10)
    p.outputs[0].default_value = -0.25
    p.outputs[0].keyframe_insert("default_value", frame=104)
    r = t.nodes.new("ShaderNodeMath")
    r.operation = "SUBTRACT"
    t.links.new(along(t), r.inputs[0])
    t.links.new(p.outputs[0], r.inputs[1])
    c = t.nodes.new("ShaderNodeValToRGB")
    e = c.color_ramp.elements
    e[0].position = 0
    e[0].color = (0, 0, 0, 1)
    e[1].position = 0.02
    e[1].color = (1, 1, 1, 1)
    x = e.new(0.22)
    x.color = (0.24,) * 3 + (1,)
    k = t.nodes.new("ShaderNodeMath")
    k.operation = "MULTIPLY"
    k.inputs[1].default_value = power / 0.24
    t.links.new(r.outputs[0], c.inputs[0])
    t.links.new(c.outputs[0], k.inputs[0])
    t.links.new(k.outputs[0], t.nodes["Principled BSDF"].inputs["Emission Strength"])
    return m


meshes = [o for o in ship + pilot if o.type == "MESH"]
if look == "wire":
    floor()
    black = material("black", (0, 0, 0), 0.0001)
    lines = drawn("lines", (1, 0.3, 0.07), 0.8)
    faint = drawn("faint", (1, 0.26, 0.06), 0.13)
    deps = bpy.context.evaluated_depsgraph_get()
    for o in meshes:
        ev = o.evaluated_get(deps)
        me = bpy.data.meshes.new_from_object(ev)
        mw = o.matrix_world.copy()
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bmesh.ops.join_triangles(
            bm, faces=bm.faces, angle_face_threshold=math.radians(12), angle_shape_threshold=math.radians(40)
        )
        strong, weak = [], []
        for e in bm.edges:
            hard = len(e.link_faces) != 2 or e.calc_face_angle(0) > math.radians(24)
            (strong if hard else weak).append((mw @ e.verts[0].co, mw @ e.verts[1].co))
        bm.free()
        for pts, mat, r in ((strong, lines, 0.0034), (weak, faint, 0.0024)):
            c = bpy.data.curves.new("edges", "CURVE")
            c.dimensions = "3D"
            c.bevel_depth = r
            c.bevel_resolution = 0
            for p, q in pts:
                s = c.splines.new("POLY")
                s.points.add(1)
                s.points[0].co = (*p, 1)
                s.points[1].co = (*q, 1)
            c.materials.append(mat)
            n = bpy.data.objects.new("edges", c)
            scene.collection.objects.link(n)
        o.data = o.data.copy()
        for i in range(len(o.data.materials)):
            o.data.materials[i] = black
elif look == "clay":
    floor()
    clay = material("clay", (0.42, 0.42, 0.43), rough=0.72)
    glass = material("glass", (0.16, 0.16, 0.17), rough=0.25)
    for o in meshes:
        for i, m in enumerate(o.data.materials):
            o.data.materials[i] = glass if m and ("Solar" in m.name or "Gold" in m.name) else clay
    light("key", (-3, 12, 5), 5, 1500, (1, 0.97, 0.93))
    light("fill", (10, 2, 2), 9, 130, (0.75, 0.85, 1))
    light("rim", (-6, 5, 10), 4, 900, (1, 0.8, 0.66))
    light("kick", (4, 5, -11), 4, 420, (0.8, 0.88, 1))
elif look == "pos":
    m = material("pos", (1, 1, 1), 1)
    t = m.node_tree
    t.links.new(along(t), t.nodes["Principled BSDF"].inputs["Emission Strength"])
    for o in meshes:
        for i in range(len(o.data.materials)):
            o.data.materials[i] = m
else:
    for m in bpy.data.materials:
        n = m.node_tree and m.node_tree.nodes.get("Principled BSDF")
        if not n:
            continue
        if "Solar" in m.name:
            n.inputs["Transmission Weight"].default_value = 0
            n.inputs["Alpha"].default_value = 0.6
            n.inputs["Base Color"].default_value = (0.02, 0.008, 0.002, 1)
            n.inputs["Roughness"].default_value = 0.05
            n.inputs["Metallic"].default_value = 0.4
    # The sun of this world is the disk behind the ship: one warm source, one cold.
    light("disk", (3, 1.5, 11), 9, 2300, (1, 0.6, 0.36))
    light("sky", (9, 8, -5), 8, 1500, (0.86, 0.92, 1))
    light("cold", (-7, 9, -9), 6, 1300, (0.7, 0.82, 1))
    light("low", (0, -7, -5), 9, 160, (1, 0.42, 0.2))

r = scene.render
r.engine = "CYCLES"
r.resolution_x, r.resolution_y, r.resolution_percentage = 1920, 1080, percent
r.use_motion_blur = look != "noise"
r.motion_blur_shutter = 0.8
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = os.environ.get("CYCLES", "OPTIX")
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == prefs.compute_device_type
c = scene.cycles
c.device = "GPU"
c.use_adaptive_sampling = look != "noise"
c.adaptive_threshold = 0.05
c.samples = {"pos": 4, "wire": 24, "clay": 32, "noise": 2, "render": 48}[look]
c.use_denoising = look in ("clay", "render")
c.denoiser = "OPENIMAGEDENOISE"
c.denoising_use_gpu = os.environ.get("GPU_DENOISE") == "1"
c.denoising_prefilter = os.environ.get("PREFILTER", "FAST")
c.denoising_quality = os.environ.get("QUALITY", "BALANCED")
c.use_denoising = c.use_denoising and os.environ.get("RAW") != "1"
c.max_bounces = 5
c.use_animated_seed = True
r.use_persistent_data = os.environ.get("KEEP", "1") == "1"
scene.view_settings.view_transform = (
    "AgX" if look in ("render", "noise") else "Raw" if look == "pos" else "Standard"
)
if look in ("render", "noise"):
    scene.view_settings.look = "AgX - Medium High Contrast"
r.image_settings.file_format = "PNG"
r.image_settings.color_mode = "RGB"
r.image_settings.compression = 10
DIR = os.environ.get("OUT", f"{here}/out/birth/{look}")
os.makedirs(DIR, exist_ok=True)
if look == "pos":
    r.image_settings.color_mode = "BW"
    r.image_settings.color_depth = "16"
r.filepath = f"{DIR}/####"
scene.frame_start, scene.frame_end, scene.frame_step = a, b, step
r.use_overwrite = False  # a stopped run goes on where it was
bpy.ops.render.render(animation=True)
