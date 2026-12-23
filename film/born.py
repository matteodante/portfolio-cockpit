# Blender: the ship as lines, as clay and finished, in one single camera move that goes on through the three.
# Blender -b --factory-startup -P born.py -- <wire|clay|render> <from> <to> <step> [percent] [samples]
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector

here = os.path.dirname(os.path.abspath(__file__))
look, a, b, step, *rest = sys.argv[sys.argv.index("--") + 1 :]
a, b, step = int(a), int(b), int(step)
percent = int(rest[0]) if rest else 100
samples = int(rest[1]) if len(rest) > 1 else {"wire": 32, "clay": 48, "render": 64}[look]
TALL = os.environ.get("SHAPE") == "4:5"
CLAY, FULL, FIRE, END = (
    55,
    109,
    164,
    218,
)  # first frames: clay, finished ship, engines; the ship stands on z = 0 and looks towards -Y
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection


def load(name):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f"{here}/out/models/{name}.glb")
    new = [o for o in bpy.data.objects if o not in before]
    for o in [o for o in new if o.name.startswith("Icosphere")]:
        new.remove(o)
        bpy.data.objects.remove(o)
    return new


ship, pilot = load("ship"), load("astronaut")
seat = bpy.data.objects["Socket_Pilot"].matrix_world.translation.copy()
for o in pilot:
    if o.parent is None:
        o.location = seat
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

# The move: from under the nose, along the hull, to the engines. Frame, eye, target, lens, focus point.
KEYS = [
    (-20, (1.15, -5.15, 0.42), (0.05, -2.2, 1.55), 30, (0.4, -2.6, 1.3)),
    (0, (1.55, -5.05, 0.42), (0.10, -2.0, 1.55), 30, (0.5, -2.5, 1.3)),
    (CLAY, (3.75, -4.10, 0.45), (0.20, -0.75, 1.55), 28, (1.0, -1.9, 1.4)),
    (FULL, (5.35, -1.60, 0.42), (0.15, -0.10, 1.62), 27, (1.5, 0.0, 1.5)),
    (FIRE, (5.05, 2.75, 0.40), (0.25, 0.35, 1.72), 26, (1.6, 1.4, 1.9)),
    (END, (3.55, 5.55, 0.50), (0.30, 0.65, 1.85), 25, (1.2, 2.7, 2.2)),
    (END + 30, (2.6, 6.3, 0.55), (0.30, 0.7, 1.9), 25, (1.2, 2.7, 2.2)),
]
kt = np.array([k[0] for k in KEYS], float)
kv = np.array([[*k[1], *k[2], k[3], *k[4]] for k in KEYS], float)
slope = np.gradient(kv, kt, axis=0)


def at(f):
    i = int(np.clip(np.searchsorted(kt, f, "right") - 1, 0, len(kt) - 2))
    h = kt[i + 1] - kt[i]
    u = (f - kt[i]) / h
    return (
        (2 * u**3 - 3 * u**2 + 1) * kv[i]
        + (u**3 - 2 * u**2 + u) * h * slope[i]
        + (-2 * u**3 + 3 * u**2) * kv[i + 1]
        + (u**3 - u**2) * h * slope[i + 1]
    )


cam = bpy.data.cameras.new("cam")
camera = bpy.data.objects.new("cam", cam)
col.objects.link(camera)
scene.camera = camera
cam.sensor_fit = "HORIZONTAL"
cam.clip_start, cam.clip_end = 0.03, 500
cam.dof.use_dof = True
cam.dof.aperture_fstop = 0.35 if look == "wire" else 0.5
camera.rotation_mode = "QUATERNION"
last = None
for f in range(a - 2, b + 3):
    x = at(f)
    eye, to, sharp = Vector(x[0:3]), Vector(x[3:6]), Vector(x[7:10])
    q = (to - eye).to_track_quat("-Z", "Y")
    if last and q.dot(last) < 0:
        q.negate()
    last = q
    camera.location, camera.rotation_quaternion = eye, q
    cam.lens = x[6] * (0.8 if TALL else 1)
    cam.dof.focus_distance = (sharp - eye).dot((to - eye).normalized())
    camera.keyframe_insert("location", frame=f)
    camera.keyframe_insert("rotation_quaternion", frame=f)
    cam.keyframe_insert("lens", frame=f)
    cam.dof.keyframe_insert("focus_distance", frame=f)

world = scene.world = bpy.data.worlds.new("w")
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0, 0, 0, 1)
bg.inputs[1].default_value = 0


def material(name, color, emit=0.0, rough=0.6, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = m.node_tree.nodes["Principled BSDF"]
    n.inputs["Base Color"].default_value = (*color, 1)
    n.inputs["Roughness"].default_value = rough
    n.inputs["Metallic"].default_value = metal
    if emit:
        n.inputs["Base Color"].default_value = (0, 0, 0, 1)
        n.inputs["Specular IOR Level"].default_value = 0
        n.inputs["Emission Color"].default_value = (*color, 1)
        n.inputs["Emission Strength"].default_value = emit
    return m


def light(at, to, size, power, color, long=None):
    l = bpy.data.lights.new("l", "AREA")
    l.energy, l.color, l.size = power, color, size
    if long:
        l.shape, l.size_y = "RECTANGLE", long
    o = bpy.data.objects.new("l", l)
    col.objects.link(o)
    o.location = at
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y")
    o.visible_camera = False
    return o


def keys(owner, prop, pairs, linear=True):
    for f, v in pairs:
        setattr(owner, prop, v)
        owner.keyframe_insert(prop, frame=f)


def ground(rough, color, bump=0.0, wet=False):
    bpy.ops.mesh.primitive_plane_add(size=240)
    o = bpy.context.object
    m = material("ground", color, rough=rough)
    t = m.node_tree
    p = t.nodes["Principled BSDF"]
    if wet:  # puddles on dark concrete
        c = t.nodes.new("ShaderNodeTexCoord")
        n = t.nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = 0.42
        n.inputs["Detail"].default_value = 7
        r = t.nodes.new("ShaderNodeMapRange")
        r.inputs[1].default_value, r.inputs[2].default_value = 0.44, 0.60
        r.inputs[3].default_value, r.inputs[4].default_value = 0.035, 0.42
        t.links.new(c.outputs["Object"], n.inputs["Vector"])
        t.links.new(n.outputs[0], r.inputs[0])
        t.links.new(r.outputs[0], p.inputs["Roughness"])
        g = t.nodes.new("ShaderNodeTexNoise")
        g.inputs["Scale"].default_value = 9
        g.inputs["Detail"].default_value = 8
        t.links.new(c.outputs["Object"], g.inputs["Vector"])
        k = t.nodes.new("ShaderNodeMath")
        k.operation = "MULTIPLY"
        t.links.new(g.outputs[0], k.inputs[0])
        t.links.new(r.outputs[0], k.inputs[1])
        u = t.nodes.new("ShaderNodeBump")
        u.inputs["Strength"].default_value = bump
        u.inputs["Distance"].default_value = 0.05
        t.links.new(k.outputs[0], u.inputs["Height"])
        t.links.new(u.outputs[0], p.inputs["Normal"])
    o.data.materials.append(m)
    return o


def fog(density, color=(1, 1, 1)):
    bpy.ops.mesh.primitive_cube_add(size=60, location=(0, 0, 29.9))
    o = bpy.context.object
    m = bpy.data.materials.new("fog")
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    v = t.nodes.new("ShaderNodeVolumeScatter")
    v.inputs["Color"].default_value = (*color, 1)
    v.inputs["Density"].default_value = density
    v.inputs["Anisotropy"].default_value = 0.45
    q = t.nodes.new("ShaderNodeOutputMaterial")
    t.links.new(v.outputs[0], q.inputs["Volume"])
    o.data.materials.append(m)


meshes = [o for o in ship + pilot if o.type == "MESH"]


def drawn(name, color, power):
    """Lines that appear from the nose to the tail, brightest where they are being drawn."""
    m = material(name, color, 1)
    t = m.node_tree
    g = t.nodes.new("ShaderNodeNewGeometry")
    s = t.nodes.new("ShaderNodeSeparateXYZ")
    t.links.new(g.outputs["Position"], s.inputs[0])
    p = t.nodes.new("ShaderNodeValue")
    for f, v in ((-6, -3.2), (46, 3.4)):
        p.outputs[0].default_value = v
        p.outputs[0].keyframe_insert("default_value", frame=f)
    r = t.nodes.new("ShaderNodeMath")
    r.operation = "SUBTRACT"
    t.links.new(p.outputs[0], r.inputs[0])
    t.links.new(s.outputs["Y"], r.inputs[1])
    c = t.nodes.new("ShaderNodeValToRGB")
    e = c.color_ramp.elements
    e[0].position, e[0].color = 0, (0, 0, 0, 1)
    e[1].position, e[1].color = 0.02, (1, 1, 1, 1)
    e.new(0.55).color = (0.16, 0.16, 0.16, 1)
    k = t.nodes.new("ShaderNodeMath")
    k.operation = "MULTIPLY"
    k.inputs[1].default_value = power / 0.16
    t.links.new(r.outputs[0], c.inputs[0])
    t.links.new(c.outputs[0], k.inputs[0])
    t.links.new(k.outputs[0], t.nodes["Principled BSDF"].inputs["Emission Strength"])
    return m


if look == "wire":
    o = ground(0.13, (0.30, 0.30, 0.32))
    o.data.materials[0].node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 1
    black = material("black", (0, 0, 0), 0.0001)
    lines, faint = drawn("lines", (1, 0.30, 0.07), 1.1), drawn("faint", (1, 0.26, 0.06), 0.12)
    deps = bpy.context.evaluated_depsgraph_get()
    for o in meshes:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(deps))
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
        for pts, mat, r in ((strong, lines, 0.0034), (weak, faint, 0.0022)):
            c = bpy.data.curves.new("edges", "CURVE")
            c.dimensions = "3D"
            c.bevel_depth = r
            c.bevel_resolution = 0
            for p, q in pts:
                n = max(1, int((q - p).length / 0.12))
                s = c.splines.new("POLY")
                s.points.add(n)
                for i in range(n + 1):
                    s.points[i].co = (*p.lerp(q, i / n), 1)
            c.materials.append(mat)
            col.objects.link(bpy.data.objects.new("edges", c))
        o.data = o.data.copy()
        for i in range(len(o.data.materials)):
            o.data.materials[i] = black
elif look == "clay":
    ground(0.5, (0.10, 0.10, 0.105))
    clay = material("clay", (0.46, 0.45, 0.44), rough=0.62)
    glass = material("glass", (0.05, 0.05, 0.055), rough=0.12)
    for o in meshes:
        for i, m in enumerate(o.data.materials):
            o.data.materials[i] = glass if m and ("Solar" in m.name or "Gold" in m.name) else clay
    # one lamp that travels along the hull and wakes up every plate
    key = light((3.2, -7, 4.2), (0, -1, 1.5), 1.2, 900, (1, 0.93, 0.84))
    for f, y in ((CLAY - 4, -7.5), (FULL + 2, 5.5)):
        key.location = (3.4, y, 4.4)
        key.rotation_quaternion = (Vector((0.2, y * 0.30, 1.6)) - key.location).to_track_quat("-Z", "Y")
        key.keyframe_insert("location", frame=f)
        key.keyframe_insert("rotation_quaternion", frame=f)
    light((-5, 3, 5), (0, 0, 1.5), 2, 700, (0.62, 0.76, 1), 7)
    fog(0.006)
else:
    for m in bpy.data.materials:
        n = m.node_tree and m.node_tree.nodes.get("Principled BSDF")
        if n and "Solar" in m.name:
            n.inputs["Transmission Weight"].default_value = 0
            n.inputs["Alpha"].default_value = 0.6
            n.inputs["Base Color"].default_value = (0.02, 0.008, 0.002, 1)
            n.inputs["Roughness"].default_value = 0.05
            n.inputs["Metallic"].default_value = 0.4
    ground(0.2, (0.018, 0.018, 0.02), 0.35, True)
    # a hangar whose lamps come on one bank after the other, half a beat apart
    for i, y in enumerate((-3.6, 0.0, 3.6)):
        on = FULL + i * 14
        for x, w in ((2.6, 1.0), (-2.6, 0.8)):
            l = light((x, y, 6.2), (x * 0.25, y * 0.9, 0), 0.35, 1, (0.86, 0.93, 1), 3.0)
            for f, v in (
                (on - 1, 0),
                (on, 1.5),
                (on + 2, 0.55),
                (on + 4, 1.15),
                (on + 7, 1.0),
                (FIRE - 1, 1.0),
                (FIRE + 6, 0.42),
            ):
                l.data.energy = 430 * w * v
                l.data.keyframe_insert("energy", frame=f)
    light((-8, -5, 2.6), (0, 0, 1.4), 3, 900, (1, 0.40, 0.16), 5).visible_glossy = False
    light((-16, 23, 0.5), (0, 23, 1.2), 90, 2600, (1, 0.34, 0.12), 0.3)
    light(
        (29, -22, 0.5), (29, 0, 1.2), 90, 2600, (1, 0.34, 0.12), 0.3
    )  # a warm line of light along the floor behind
    light((9, -7, 3), (0.5, -1, 1.4), 5, 60, (0.75, 0.86, 1))
    # the engines
    for side in ("L", "R"):
        o = bpy.data.objects["Nacelle." + side]
        for i, m in enumerate(o.data.materials):
            if "Ion" in m.name:
                m = o.data.materials[i] = m.copy()
                n = m.node_tree.nodes["Principled BSDF"]
                n.inputs["Emission Color"].default_value = (0.22, 0.80, 1, 1)
                for f, v in (
                    (FULL, 0.3),
                    (FIRE - 1, 0.6),
                    (FIRE + 3, 34),
                    (FIRE + 8, 14),
                    (FIRE + 26, 20),
                    (END, 30),
                ):
                    n.inputs["Emission Strength"].default_value = v
                    n.inputs["Emission Strength"].keyframe_insert("default_value", frame=f)
        x = 1.13 if side == "L" else -1.13
        l = light((x, 2.95, 2.3), (x, 9, 1.5), 0.55, 1, (0.30, 0.82, 1))
        l.data.shape = "DISK"
        for f, v in ((FIRE - 1, 0), (FIRE + 3, 1300), (FIRE + 8, 600), (END, 1100)):
            l.data.energy = v
            l.data.keyframe_insert("energy", frame=f)
    fog(0.0065, (0.9, 0.95, 1))

r = scene.render
r.engine = "CYCLES"
r.resolution_x, r.resolution_y, r.resolution_percentage = (
    (1080, 1350, percent) if TALL else (1920, 1080, percent)
)
r.fps = 60
r.use_motion_blur = True
r.motion_blur_shutter = 0.6
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = os.environ.get("CYCLES", "OPTIX")
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == prefs.compute_device_type
c = scene.cycles
c.device = "GPU"
c.samples = samples
c.use_adaptive_sampling = True
c.adaptive_threshold = 0.03
c.use_denoising = True
c.denoiser = "OPENIMAGEDENOISE"
c.denoising_use_gpu = True
c.max_bounces = 6
c.volume_bounces = 0
c.use_animated_seed = True
c.sample_clamp_indirect = 4
r.use_persistent_data = True
scene.view_settings.view_transform = "Standard" if look == "wire" else "AgX"
if look != "wire":
    scene.view_settings.look = "AgX - High Contrast"
    scene.view_settings.exposure = float(os.environ.get("EV", 0))
r.image_settings.file_format = "PNG"
r.image_settings.color_mode = "RGB"
r.image_settings.compression = 10
DIR = os.environ.get("OUT", f"{here}/out/born{'-45' if TALL else ''}/{look}")
os.makedirs(DIR, exist_ok=True)
r.filepath = f"{DIR}/####"
scene.frame_start, scene.frame_end, scene.frame_step = a, b, step
r.use_overwrite = os.environ.get("OVER") == "1"
bpy.ops.render.render(animation=True)
