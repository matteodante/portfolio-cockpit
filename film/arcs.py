# Blender: the subjects of the opening. Every one has the same arc at the same place of the picture.
# Blender -b --factory-startup -P arcs.py -- <subject> <from> <to> <step> [percent] [samples]
# The arc is a circle of radius 1 around the origin in the plane XZ, seen from -Y. The picture is 4:5 with the top of the arc in its middle;
# the 16:9 film cuts a band out of it.
import bpy, bmesh, math, os, random, sys
from mathutils import Matrix, Vector

here = os.path.dirname(os.path.abspath(__file__))
name, a, b, step, *rest = sys.argv[sys.argv.index("--") + 1 :]
a, b, step = int(a), int(b), int(step)
percent = int(rest[0]) if rest else 100
samples = int(rest[1]) if len(rest) > 1 else 48
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection
random.seed(5)
WIDTH, DIST = 1.25, 8.0

cam = bpy.data.cameras.new("cam")
camera = bpy.data.objects.new("cam", cam)
col.objects.link(camera)
scene.camera = camera
camera.location = (0, -DIST, 0)
camera.rotation_euler = (math.pi / 2, 0, 0)
cam.sensor_fit = "HORIZONTAL"
cam.lens = 36 * DIST / WIDTH
cam.shift_y = 1 / WIDTH
cam.clip_start = 0.1
cam.clip_end = 100
cam.dof.use_dof = True
cam.dof.focus_distance = DIST
cam.dof.aperture_fstop = 0.9

world = scene.world = bpy.data.worlds.new("w")
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0, 0, 0, 1)
bg.inputs[1].default_value = 0


def link(o):
    col.objects.link(o)
    return o


def spin(o, axis, start, speed):
    """Slow movement under the arc: radians at frame 0 and per frame."""
    for f in (-10, 200):
        o.rotation_euler[axis] = start + speed * f
        o.keyframe_insert("rotation_euler", index=axis, frame=f)
    act = o.animation_data.action
    for layer in act.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for fc in bag.fcurves:
                    for k in fc.keyframe_points:
                        k.interpolation = "LINEAR"


class Mat:
    """A principled material with short names for the nodes that I need."""

    def __init__(self, name, color=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, emit=0.0, **extra):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.p = self.t.nodes["Principled BSDF"]
        self.set("Base Color", (*color, 1))
        self.set("Roughness", rough)
        self.set("Metallic", metal)
        if emit:
            self.set("Emission Color", (*color, 1))
            self.set("Emission Strength", emit)
        for k, x in extra.items():
            self.set(k.replace("_", " "), x)

    def set(self, k, x):
        if isinstance(x, bpy.types.NodeSocket):
            self.t.links.new(x, self.p.inputs[k])
        else:
            self.p.inputs[k].default_value = x

    def node(self, kind, inputs=None, **props):
        n = self.t.nodes.new(kind)
        for k, x in props.items():
            setattr(n, k, x)
        for k, x in (inputs or {}).items():
            if isinstance(x, bpy.types.NodeSocket):
                self.t.links.new(x, n.inputs[k])
            else:
                n.inputs[k].default_value = x
        return n

    def math(self, op, x, y=0.0):
        return self.node("ShaderNodeMath", {0: x, 1: y}, operation=op).outputs[0]

    def noise(self, scale, detail=6, rough=0.6, vec=None):
        n = self.node("ShaderNodeTexNoise", {"Scale": scale, "Detail": detail, "Roughness": rough})
        self.t.links.new(vec or self.node("ShaderNodeTexCoord").outputs["Object"], n.inputs["Vector"])
        return n.outputs["Fac"]

    def ramp(self, fac, stops):
        n = self.node("ShaderNodeValToRGB", {"Fac": fac})
        e = n.color_ramp.elements
        while len(e) < len(stops):
            e.new(0.5)
        for x, (pos, c) in zip(e, stops):
            x.position = pos
            x.color = (*c, 1) if len(c) == 3 else c
        return n.outputs["Color"]

    def bump(self, height, strength=0.3, dist=0.01):
        self.set(
            "Normal",
            self.node("ShaderNodeBump", {"Height": height, "Strength": strength, "Distance": dist}).outputs[
                0
            ],
        )
        return self


def light(at, size, power, color=(1, 1, 1), to=(0, 0, 0.9), size_y=None, hidden=True):
    l = bpy.data.lights.new("l", "AREA")
    l.energy, l.size, l.color = power, size, color
    if size_y:
        l.shape = "RECTANGLE"
        l.size_y = size_y
    o = link(bpy.data.objects.new("l", l))
    o.location = at
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y")
    o.visible_camera = not hidden
    return o


def mesh(name, verts, faces, mat=None, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    if smooth:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    if mat:
        me.materials.append(mat.m if isinstance(mat, Mat) else mat)
    return link(bpy.data.objects.new(name, me))


def lathe(profile, mat, n=512, name="lathe", smooth=True):
    """Turns (radius, y) points around the Y axis: seen from the front it is made of circles."""
    v, f = [], []
    for r, y in profile:
        for i in range(n):
            t = 2 * math.pi * i / n
            v.append((r * math.sin(t), y, r * math.cos(t)))
    for k in range(len(profile) - 1):
        for i in range(n):
            j = (i + 1) % n
            f.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    o = mesh(name, v, f, mat, smooth)
    m = o.modifiers.new("e", "EDGE_SPLIT")
    m.split_angle = math.radians(35)
    return o


def curve(points, mat, r, name="c", cyclic=False, res=2):
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions = "3D"
    c.bevel_depth = r
    c.bevel_resolution = res
    for pts in points:
        s = c.splines.new("POLY")
        s.points.add(len(pts) - 1)
        for i, p in enumerate(pts):
            s.points[i].co = (*p, 1)
        s.use_cyclic_u = cyclic
    c.materials.append(mat.m)
    return link(bpy.data.objects.new(name, c))


def models(which, at, scale, turn=0.0):
    """Loads ship or astronaut so that its point `at` (glTF axes) lies on the origin and `scale` units become 1."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f"{here}/out/models/{which}.glb")
    new = [o for o in bpy.data.objects if o not in before]
    for o in [o for o in new if o.name.startswith("Icosphere")]:
        new.remove(o)
        bpy.data.objects.remove(o)
    base = link(bpy.data.objects.new("base", None))
    x, y, z = at
    p = Vector((x, -z, y))
    k = 1 / scale
    base.matrix_world = Matrix.Rotation(turn, 4, "Z") @ Matrix.Scale(k, 4) @ Matrix.Translation(-p)
    for o in new:
        if o.parent is None:
            o.parent = base
    bpy.context.view_layer.update()
    return new, base


def replace(objs, mat):
    for o in objs:
        if o.type == "MESH":
            o.data = o.data.copy()
            for i in range(len(o.data.materials)):
                o.data.materials[i] = mat.m


def rounder(objs, n=3):
    """The low-poly suit, rounded as if it were real."""
    for o in objs:
        if o.type == "MESH":
            w = o.modifiers.new("w", "WELD")
            w.merge_threshold = 0.0005
            m = o.modifiers.new("r", "SUBSURF")
            m.levels = m.render_levels = n


def xray():
    """Additive glass: bright where the ray meets many walls or grazes them."""
    m = bpy.data.materials.new("xray")
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    out = t.nodes.new("ShaderNodeOutputMaterial")
    add = t.nodes.new("ShaderNodeAddShader")
    tr = t.nodes.new("ShaderNodeBsdfTransparent")
    em = t.nodes.new("ShaderNodeEmission")
    lw = t.nodes.new("ShaderNodeLayerWeight")
    lw.inputs[0].default_value = 0.35
    pw = t.nodes.new("ShaderNodeMath")
    pw.operation = "POWER"
    pw.inputs[1].default_value = 2.2
    mu = t.nodes.new("ShaderNodeMath")
    mu.operation = "MULTIPLY_ADD"
    mu.inputs[1].default_value = 0.16
    mu.inputs[2].default_value = 0.022
    t.links.new(lw.outputs["Facing"], pw.inputs[0])
    t.links.new(pw.outputs[0], mu.inputs[0])
    t.links.new(mu.outputs[0], em.inputs["Strength"])
    t.links.new(tr.outputs[0], add.inputs[0])
    t.links.new(em.outputs[0], add.inputs[1])
    t.links.new(add.outputs[0], out.inputs[0])
    return type("X", (), {"m": m})


HELMET = dict(at=(0, float(os.environ.get("HY", 1.655)), 0), scale=float(os.environ.get("HR", 0.236)))
NOZZLE = dict(at=(-1.13, 2.215, -2.9), scale=0.575)
HATCH = dict(at=(1.6, 1.5, -0.78), scale=0.575)
VIEW = "AgX"


def s_xray():
    global VIEW
    VIEW = "Standard"
    objs, base = models("astronaut", turn=0, **HELMET)
    replace(objs, xray())
    rounder(objs)
    spin(base, 2, float(os.environ.get("TURN", 0.16)), -0.0045)
    cam.dof.use_dof = False


def s_thermal():
    global VIEW
    VIEW = "Standard"
    objs, base = models("astronaut", turn=0, **HELMET)
    m = Mat("t", (0.5, 0.5, 0.5), 1, emit=0.0)
    lw = m.node("ShaderNodeLayerWeight", {"Blend": 0.5}).outputs["Facing"]
    n = m.noise(5, 3)
    h = m.math("SUBTRACT", 0.95, m.math("MULTIPLY", lw, 0.75))
    h = m.math("ADD", h, m.math("MULTIPLY", m.math("SUBTRACT", n, 0.5), 0.9))
    m.set("Base Color", (0, 0, 0, 1))
    m.set("Emission Color", (1, 1, 1, 1))
    m.set("Emission Strength", h)
    m.set("Specular IOR Level", 0)
    replace(objs, m)
    rounder(objs)
    cam.dof.use_dof = False
    spin(base, 2, -0.12, 0.004)


def s_nozzle():
    """The mouth of an engine: a polished lip, a ring of blades, cold light from inside."""
    cam.dof.aperture_fstop = 2.8
    lip = Mat("lip", (0.55, 0.75, 0.78), 0.2, 1.0)
    lip.set("Roughness", lip.math("ADD", 0.14, lip.math("MULTIPLY", lip.noise(9, 8, 0.7), 0.22)))
    lip.bump(lip.noise(220, 3), 0.04, 0.002)
    lathe(
        [
            (0.885, 0.5),
            (0.885, -0.02),
            (0.893, -0.09),
            (0.912, -0.135),
            (0.94, -0.155),
            (0.968, -0.145),
            (0.99, -0.11),
            (1.0, -0.05),
            (1.0, 0.4),
        ],
        lip,
    )
    dark = Mat("dark", (0.03, 0.05, 0.055), 0.35, 0.8)
    lathe([(0.884, 0.012), (0.874, 0.0), (0.866, 0.012)], dark)
    for k in range(48):
        t = k * math.pi / 24
        c = Vector((math.sin(t), 0, math.cos(t)))
        bpy.ops.mesh.primitive_uv_sphere_add(
            radius=0.0085, segments=16, ring_count=8, location=c * 0.945 + Vector((0, -0.153, 0))
        )
        bpy.context.object.data.materials.append(dark.m)
    blade = Mat("blade", (0.25, 0.42, 0.45), 0.22, 1.0)
    hub = link(bpy.data.objects.new("hub", None))
    for k in range(34):
        v, f = [], []
        n = 40
        for i in range(n):
            u = i / (n - 1)
            r = 0.2 + u * 0.66
            chord = 0.085 + 0.095 * u
            tw = 0.55 + 0.55 * u
            for s in range(9):
                w = s / 8 - 0.5
                bow = 0.16 * chord * (1 - (2 * (s / 8) - 1) ** 2)
                v.append(
                    (
                        w * chord * math.cos(tw) + bow * math.sin(tw) + 0.10 * u * u,
                        w * chord * math.sin(tw) - bow * math.cos(tw) + 0.16,
                        r,
                    )
                )
        for i in range(n - 1):
            for s in range(8):
                f.append((i * 9 + s, i * 9 + s + 1, i * 9 + s + 10, i * 9 + s + 9))
        o = mesh("blade", v, f, blade)
        o.modifiers.new("s", "SOLIDIFY").thickness = 0.007
        o.parent = hub
        o.rotation_euler = (0, k * 2 * math.pi / 34, 0)
    glow = Mat("glow", (0.02, 0.62, 0.7), 1, emit=1.5)
    lathe([(0.0, 0.62), (0.88, 0.62)], glow)
    spin(hub, 1, 0.0, 0.016)
    light((-1.9, -2.6, 2.7), 0.35, 150, (0.55, 0.95, 1))
    light((2.5, -0.6, 2.0), 0.5, 120, (0.05, 0.8, 0.85))
    light((0.2, -2.4, 0.2), 0.9, 45, (0.2, 0.9, 1))


def edges(objs, strong, weak, r1, r2, angle=24):
    deps = bpy.context.evaluated_depsgraph_get()
    for o in [o for o in objs if o.type == "MESH"]:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(deps))
        mw = o.matrix_world.copy()
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bmesh.ops.join_triangles(
            bm, faces=bm.faces, angle_face_threshold=math.radians(12), angle_shape_threshold=math.radians(40)
        )
        s, w = [], []
        for e in bm.edges:
            hard = len(e.link_faces) != 2 or e.calc_face_angle(0) > math.radians(angle)
            (s if hard else w).append((mw @ e.verts[0].co, mw @ e.verts[1].co))
        bm.free()
        curve(s, strong, r1, res=0)
        if weak:
            curve(w, weak, r2, res=0)


def s_blueprint():
    global VIEW
    VIEW = "Standard"
    cam.dof.use_dof = False
    objs, base = models("ship", turn=math.pi, **NOZZLE)
    edges(objs, Mat("l", (1, 1, 1), 1, emit=1), Mat("w", (0.3, 0.3, 0.3), 1, emit=0.3), 0.0022, 0.0012)
    black = Mat("k", (0, 0, 0), 1, Specular_IOR_Level=0)
    replace(objs, black)


def s_wire():
    s_hatch("wire")


def s_clay():
    s_hatch("clay")


def s_hatch(look="render"):
    objs, base = models("ship", turn=0, at=(0, 0, 0), scale=1)
    h = next(o for o in objs if o.name.startswith("Hatch"))
    P = [h.matrix_world @ Vector(c) for c in h.bound_box]
    lo, hi = [Vector((f(p[k] for p in P) for k in range(3))) for f in (min, max)]
    c, size = (lo + hi) / 2, hi - lo
    print("HATCH", c, size)
    c.x = hi.x
    k = 1 / (float(os.environ.get("HATCHR", 0.5)) * max(size.y, size.z))
    base.matrix_world = Matrix.Rotation(-math.pi / 2, 4, "Z") @ Matrix.Scale(k, 4) @ Matrix.Translation(-c)
    bpy.context.view_layer.update()
    if look == "wire":
        global VIEW
        VIEW = "Standard"
        cam.dof.use_dof = False
        edges(objs, Mat("l", (1, 1, 1), 1, emit=1.3), Mat("w", (0.2, 0.2, 0.2), 1, emit=0.2), 0.003, 0.0015)
        replace(objs, Mat("k", (0, 0, 0), 1, Specular_IOR_Level=0))
        return
    if look == "clay":
        replace(objs, Mat("clay", (0.42, 0.42, 0.43), 0.7))
        light((-2.4, -2.2, 3), 0.5, 260)
        light((3, -2, 0), 2, 20, (0.7, 0.8, 1))
        return
    light((-2.2, -1.6, 2.4), 0.35, 210, (1, 0.93, 0.85))
    light((2.6, -1.5, 1.2), 0.6, 60, (0.6, 0.8, 1))


def s_visor():
    """Gold film: a dome that sees a ring of fire."""
    m = Mat("gold", (1.0, 0.62, 0.2), 0.07, 1.0, Coat_Weight=0.6, Coat_Roughness=0.03)
    n = m.noise(3.2, 8, 0.65)
    m.set("Roughness", m.math("ADD", 0.015, m.math("MULTIPLY", n, 0.05)))
    m.bump(m.noise(160, 2), 0.03, 0.002)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=256, ring_count=128, radius=0.93)
    o = bpy.context.object
    o.data.materials.append(m.m)
    bpy.ops.object.shade_smooth()
    rim = Mat("rim", (0.02, 0.018, 0.015), 0.35, 0.2)
    rim.bump(rim.noise(60, 4), 0.25, 0.004)
    lathe([(0.925, 0.1), (0.935, -0.10), (0.955, -0.15), (0.985, -0.15), (1.0, -0.12), (1.0, 0.2)], rim)
    gold = Mat("trim", (1, 0.55, 0.12), 0.25, 1)
    lathe([(0.948, -0.154), (0.952, -0.162), (0.96, -0.162), (0.964, -0.154)], gold)
    fire = Mat("fire", (0, 0, 0), 1, emit=0)
    pic = fire.node(
        "ShaderNodeTexImage",
        {"Vector": fire.node("ShaderNodeTexCoord").outputs["UV"]},
        image=bpy.data.images.load(f"{here}/out/arcs/hole.jpg"),
    )
    fire.set("Emission Color", pic.outputs["Color"])
    fire.set("Emission Strength", 2.2)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 4.6, 9), rotation=(-0.47, 0, 0))
    t = bpy.context.object
    t.scale = (28, 16, 1)
    t.data.materials.append(fire.m)
    t.visible_camera = False
    for fr in (-10, 200):
        t.location.x = -0.6 + 0.02 * fr
        t.keyframe_insert("location", index=0, frame=fr)
    light((-3.0, 0.8, 3.0), 0.5, 160, (1, 0.6, 0.3)).visible_glossy = False
    light((3.2, 0.8, 2.2), 0.4, 30, (1, 0.6, 0.3))


def s_fabric():
    """Woven suit cloth under an electron microscope: two families of yarns over a ball."""
    global VIEW
    VIEW = "Standard"
    cam.dof.aperture_fstop = 1.6
    m = Mat("sem", (0, 0, 0), 1, Specular_IOR_Level=0)
    lw = m.node("ShaderNodeLayerWeight", {"Blend": 0.45}).outputs["Facing"]
    n = m.noise(30, 5)
    geo = m.node("ShaderNodeNewGeometry").outputs["Normal"]
    side = m.node("ShaderNodeVectorMath", {0: geo, 1: (-0.6, -0.2, 0.77)}, operation="DOT_PRODUCT").outputs[
        "Value"
    ]
    ao = m.node("ShaderNodeAmbientOcclusion", {"Distance": 0.07}, samples=8).outputs["AO"]
    e = m.math("ADD", 0.10, m.math("MULTIPLY", m.math("POWER", lw, 1.4), 0.7))
    e = m.math("ADD", e, m.math("MULTIPLY", m.math("MAXIMUM", side, 0), 0.38))
    e = m.math("MULTIPLY", e, m.math("ADD", 0.7, m.math("MULTIPLY", n, 0.55)))
    e = m.math("MULTIPLY", e, m.math("POWER", ao, 2.2))
    m.set("Emission Color", (1, 1, 1, 1))
    m.set("Emission Strength", e)
    base = link(bpy.data.objects.new("cloth", None))
    c = Vector((0, -0.75, 0.66)).normalized()
    ex = Vector((1, 0, 0))
    ey = c.cross(ex)
    if ey.z < 0:
        ey = -ey
    pitch, amp, R = 0.085, 0.021, 0.965
    rr = random.Random(4)
    paths = []
    for fam in (0, 1):
        A, B = (ex, ey) if fam == 0 else (ey, ex)
        for i in range(-13, 14):
            v = (i + 0.5 * fam) * pitch
            path = []
            for q in range(-170, 171):
                u = q / 170 * 1.12
                d = (c + A * math.tan(u) + B * (math.tan(v) / math.cos(u))).normalized()
                s_ = math.cos(u / pitch * math.pi + i * math.pi + (math.pi / 2 if fam == 0 else 0)) * (
                    1 if fam == 0 else -1
                )
                sd = (B - d * B.dot(d)).normalized()
                path.append((d * (R + amp * s_), d, sd))
            for k in range(26):
                ph, rad = rr.random() * 6.283, 0.032 * math.sqrt((k + 0.5) / 26)
                tw = 0.05 + rr.random() * 0.01
                paths.append(
                    [
                        p + up * (rad * 0.62 * math.sin(ph + x * tw)) + sd * (rad * math.cos(ph + x * tw))
                        for x, (p, up, sd) in enumerate(path)
                    ]
                )
    o = curve(paths, m, 0.0043, res=1)
    hairs = []
    for _ in range(90):
        p = (c + ex * rr.uniform(-1.2, 1.2) + ey * rr.uniform(-0.9, 1.5)).normalized() * (R + 0.02)
        d = (p + Vector((rr.gauss(0, 1), rr.gauss(0, 1), rr.gauss(0, 1)))).normalized()
        pts = []
        for k in range(26):
            pts.append(p.copy())
            d = (d + Vector((rr.gauss(0, 0.18), rr.gauss(0, 0.18), rr.gauss(0, 0.18)))).normalized()
            p = p + d * 0.01
            if p.length < R + 0.02:
                p = p.normalized() * (R + 0.02)
        hairs.append(pts)
    h = curve(hairs, m, 0.0026, res=1)
    for x in (o, h):
        x.parent = base
    spin(base, 2, 0.0, 0.0011)


def s_prop():
    """A ducted propeller: the guard is the arc."""
    guard = Mat("guard", (0.75, 0.77, 0.8), 0.42)
    guard.bump(guard.noise(240, 3), 0.08, 0.002)
    lathe(
        [
            (0.9, 0.25),
            (0.9, -0.16),
            (0.915, -0.2),
            (0.94, -0.215),
            (0.97, -0.205),
            (0.99, -0.17),
            (1, -0.1),
            (1, 0.25),
        ],
        guard,
    )
    dark = Mat("dark", (0.02, 0.02, 0.022), 0.4)
    for k in range(16):
        t = k * math.pi / 8 + 0.1
        c = Vector((math.sin(t), 0, math.cos(t)))
        bpy.ops.mesh.primitive_cylinder_add(
            radius=0.016,
            depth=0.02,
            vertices=6,
            location=c * 0.95 + Vector((0, -0.212, 0)),
            rotation=(math.pi / 2, 0, 0),
        )
        bpy.context.object.data.materials.append(dark.m)
    blade = Mat("blade", (0.9, 0.16, 0.04), 0.22, Transmission_Weight=0.25)
    hub = link(bpy.data.objects.new("hub", None))
    for k in range(5):
        v, f = [], []
        n = 40
        for i in range(n):
            u = i / (n - 1)
            r = 0.12 + u * 0.755
            chord = 0.10 + 0.13 * math.sin(math.pi * min(1, u * 0.9 + 0.12)) - 0.11 * u**6
            tw = 0.75 - 0.5 * u
            for s in range(9):
                w = s / 8 - 0.45
                bow = 0.10 * chord * (1 - (2 * (s / 8) - 1) ** 2)
                x = w * chord * math.cos(tw)
                y = w * chord * math.sin(tw) - bow
                v.append((x + 0.09 * u * u, y - 0.03, r))
        for i in range(n - 1):
            for s in range(8):
                f.append((i * 9 + s, i * 9 + s + 1, i * 9 + s + 10, i * 9 + s + 9))
        o = mesh("blade", v, f, blade)
        so = o.modifiers.new("s", "SOLIDIFY")
        so.thickness = 0.012
        o.parent = hub
        o.rotation_euler = (0, k * 2 * math.pi / 5, 0)
    spin(hub, 1, 0.3, 0.19)
    light((-2, -2.6, 2.6), 0.4, 200, (1, 1, 1))
    light((2.6, 0.4, 2.0), 0.5, 220, (1, 1, 1))
    light((0, 2.5, 0.6), 1.5, 120, (1, 1, 1))


def text(s, size, mat, depth=0.02, y=0, z=0, x=0, font="social-unbounded-900.ttf", bevel=0.003):
    c = bpy.data.curves.new("t", "FONT")
    c.body = s
    c.size = size
    c.align_x = "CENTER"
    c.align_y = "CENTER"
    c.extrude = depth
    c.bevel_depth = bevel
    c.font = bpy.data.fonts.load(f"{here}/../public/fonts/{font}")
    c.materials.append(mat.m)
    o = link(bpy.data.objects.new("t", c))
    o.location = (x, y, z)
    o.rotation_euler = (math.pi / 2, 0, 0)
    return o


def s_plate():
    """A 15 kg plate, chalk on yellow rubber."""
    cam.dof.aperture_fstop = 1.6
    m = Mat("rubber", (0.95, 0.56, 0.0), 0.55)
    n = m.noise(7, 10, 0.72)
    chalk = m.ramp(
        n,
        [
            (0.0, (0.86, 0.47, 0.0)),
            (0.56, (0.93, 0.54, 0.01)),
            (0.7, (0.95, 0.78, 0.42)),
            (1, (0.95, 0.9, 0.8)),
        ],
    )
    m.set("Base Color", chalk)
    m.bump(m.noise(130, 8, 0.7), 0.35, 0.004)
    base = link(bpy.data.objects.new("plate", None))
    o = lathe(
        [
            (0.3, -0.05),
            (0.70, -0.05),
            (0.715, -0.06),
            (0.72, -0.15),
            (0.735, -0.165),
            (0.955, -0.165),
            (0.985, -0.15),
            (1.0, -0.12),
            (1.0, 0.2),
        ],
        m,
    )
    o.parent = base
    white = Mat("white", (0.9, 0.88, 0.82), 0.5)
    white.bump(white.noise(90, 6), 0.3, 0.004)
    n = 11
    letters = "MAX REPS · 15 KG · GYMTREE · 15 KG · "
    for i, ch in enumerate(letters):
        t = (i - 13.5) * 2 * math.pi / len(letters)
        k = text(ch, 0.15, white, 0.012, -0.17)
        k.rotation_mode = "XYZ"
        k.parent = base
        k.location = (0.845 * math.sin(t), -0.17, 0.845 * math.cos(t))
        k.rotation_euler = (math.pi / 2, t, 0)
        k.rotation_euler = (Matrix.Rotation(t, 4, "Y") @ Matrix.Rotation(math.pi / 2, 4, "X")).to_euler()
    spin(base, 1, -0.02, 0.0016)
    light((-2.6, -1.6, 2.4), 0.35, 230, (1, 0.96, 0.9))
    light((2.8, -2.4, 1.0), 1.2, 45, (1, 0.9, 0.7))


def s_pages():
    """The edge of an open book: sheets of paper bent over each other."""
    m = Mat("paper", (0.93, 0.84, 0.62), 0.85, Subsurface_Weight=0.25)
    m.bump(m.noise(300, 4), 0.2, 0.002)
    base = link(bpy.data.objects.new("book", None))
    rr = random.Random(3)
    r = 1.0
    k = 0
    while r > 0.62:
        a0, a1 = rr.uniform(0, 6), rr.uniform(0, 6)
        depth = -0.35 + rr.gauss(0, 0.018)
        n = 160
        v, f = [], []
        lift = 0.03 * max(0, 1 - k / 5)
        for i in range(n):
            t = -1.0 + 2.0 * i / (n - 1)
            q = r + 0.0016 * math.sin(3 * t + a0) + 0.0012 * math.sin(7 * t + a1) + lift * max(0, t) ** 2
            for y in (depth, depth + 0.02, 1.0):
                v.append((q * math.sin(t), y, q * math.cos(t)))
        for i in range(n - 1):
            for s in range(2):
                f.append((i * 3 + s, i * 3 + s + 1, i * 3 + s + 4, i * 3 + s + 3))
        o = mesh("page", v, f, m)
        so = o.modifiers.new("s", "SOLIDIFY")
        so.thickness = 0.0042
        o.parent = base
        r -= 0.0068 + abs(rr.gauss(0, 0.0016))
        k += 1
    spin(base, 1, 0.05, -0.0014)
    light((-2.2, -2.4, 2.8), 0.3, 260, (1, 0.9, 0.7))
    light((0.4, 2, 2.6), 0.8, 130, (1, 0.8, 0.45))


def s_film():
    """A strip of film bent into the arc, lit from behind."""
    base = link(bpy.data.objects.new("film", None))
    img = bpy.data.images.load(f"{here}/out/arcs/strip.png")
    m = Mat("film", (0.02, 0.01, 0.005), 0.12, Coat_Weight=1.0)
    uv = m.node("ShaderNodeTexCoord").outputs["UV"]
    tex = m.node("ShaderNodeTexImage", {"Vector": uv}, image=img, extension="REPEAT")
    m.set("Emission Color", tex.outputs["Color"])
    m.set("Emission Strength", 4.2)
    m.set("Alpha", tex.outputs["Alpha"])
    m.bump(m.noise(50, 8, 0.7), 0.05, 0.002)
    for r, off, y0 in ((1.0, 0.0, -0.1), (0.62, 0.31, 0.15)):
        v, f, u = [], [], []
        n = 400
        for i in range(n):
            t = -1.3 + 2.6 * i / (n - 1)
            for s, rad in ((1, r), (0, r - 0.34)):
                v.append((rad * math.sin(t), y0 + 0.03 * math.sin(2 * t), rad * math.cos(t)))
                u.append(((t * 0.83 * r) / 0.34 / 12 * 1.0 + off, s))
        for i in range(n - 1):
            f.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
        o = mesh("strip", v, f, m)
        l = o.data.uv_layers.new()
        for p in o.data.polygons:
            for li in p.loop_indices:
                l.data[li].uv = u[o.data.loops[li].vertex_index]
        o.parent = base
    spin(base, 1, -0.05, 0.0035)
    light((-2, -2.5, 2.4), 0.25, 60, (1, 0.7, 0.4))
    light((1.6, -1.5, 2.2), 0.2, 45, (1, 0.8, 0.5))


def s_thread():
    """A ball of red thread."""
    cam.dof.aperture_fstop = 2.2
    m = Mat("thread", (0.75, 0.012, 0.012), 0.75, Sheen_Weight=0.6)
    m.set("Sheen Tint", (1, 0.3, 0.25, 1))
    n = m.noise(18, 4)
    m.set("Base Color", m.ramp(n, [(0.3, (0.42, 0.003, 0.004)), (0.7, (0.86, 0.02, 0.015))]))
    base = link(bpy.data.objects.new("ball", None))
    rr = random.Random(21)
    lines, fuzz = [], []
    for w in range(34):
        ax = Vector((rr.gauss(0, 1), rr.gauss(0, 1), rr.gauss(0, 1))).normalized()
        x = ax.orthogonal().normalized()
        y = ax.cross(x)
        rad = 0.94 + 0.045 * w / 33
        band = rr.randint(10, 18)
        for b_ in range(band):
            off = (b_ - band / 2) * 0.0155 + rr.gauss(0, 0.002)
            q = rad + rr.gauss(0, 0.003)
            rc = math.sqrt(max(0.01, q * q - off * off))
            for ply in (0, math.pi):
                pts = []
                for i in range(420):
                    t = 2 * math.pi * i / 420
                    h = 95 * t + ply
                    d = x * math.cos(t) + y * math.sin(t)
                    pts.append(d * (rc + 0.0042 * math.cos(h)) + ax * (off + 0.0042 * math.sin(h)))
                lines.append(pts)
    o = curve(lines, m, 0.0052, cyclic=True, res=1)
    o.parent = base
    for _ in range(5200):
        p = Vector((rr.gauss(0, 1), rr.gauss(-0.4, 1), rr.gauss(0.6, 1))).normalized()
        d = (p + Vector((rr.gauss(0, 0.8), rr.gauss(0, 0.8), rr.gauss(0, 0.8)))).normalized()
        p = p * 0.985
        pts = []
        for k in range(6):
            pts.append(p.copy())
            d = (d + Vector((rr.gauss(0, 0.35), rr.gauss(0, 0.35), rr.gauss(0, 0.35)))).normalized()
            p = p + d * 0.0075
        fuzz.append(pts)
    h = curve(fuzz, m, 0.0007, res=0)
    h.parent = base
    spin(base, 1, 0, 0.003)
    light((-2.4, -1.8, 2.8), 0.4, 300, (1, 0.75, 0.7))
    light((2.6, 1.2, 1.8), 0.6, 260, (1, 0.25, 0.2))


globals()["s_" + name]()

r = scene.render
r.engine = "CYCLES"
r.resolution_x, r.resolution_y, r.resolution_percentage = 1920, 2400, percent
r.fps = 60
r.use_motion_blur = name in ("prop", "nozzle")
r.motion_blur_shutter = 0.8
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
c.use_denoising = VIEW == "AgX" or name in ("fabric", "thermal")
c.denoiser = "OPENIMAGEDENOISE"
c.denoising_use_gpu = True
c.max_bounces = 6
c.transparent_max_bounces = 64
r.use_persistent_data = True
scene.view_settings.view_transform = VIEW
if VIEW == "AgX":
    scene.view_settings.look = "AgX - High Contrast"
r.image_settings.file_format = "PNG"
r.image_settings.color_mode = "RGB"
r.image_settings.color_depth = "16" if VIEW == "Standard" else "8"
r.image_settings.compression = 10
DIR = os.environ.get("OUT", f"{here}/out/arcs/{name}")
os.makedirs(DIR, exist_ok=True)
r.filepath = f"{DIR}/####"
scene.frame_start, scene.frame_end, scene.frame_step = a, b, step
r.use_overwrite = os.environ.get("OVER") == "1"
bpy.ops.render.render(animation=True)
