# Step 1 of 2 for Ena: gives her Sarah's bone, material and face-shape names, so avatar.ts drives both.
#   blender -b --factory-startup -P export_ena.py -- <Ena_Default.blend> <raw.glb>     (Blender 5.3 or newer)
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

src, out = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.open_mainfile(filepath=src, load_ui=False, use_scripts=False)
if bpy.context.mode != "OBJECT":
    bpy.ops.object.mode_set(mode="OBJECT")

KIND = {"head": "face", "L_white": "white", "R_white": "white", "L_pupil": "eyes", "R_pupil": "eyes", "eyebrow": "lash", "mouth": "mouth",
        "hair": "upper", "Offset_hair": "upper", "handskin": "hands", "stone": "stone", "stoneu": "stone", "ac": "trim", "ac_Metal": "trim",
        "skin": "body", "Metal": "body", "Surface": "body"}
IMAGE = {"face": "ch00_719_0000_head_ALBD.dds", "white": "ch00_719_0000_white_ALBD.dds", "eyes": "ch00_719_0000_pupil_ALBD.dds",
         "lash": "ch00_719_0000_lashbrow_ALBD.dds", "mouth": "ch00_719_0000_mouth_ALBD.dds", "upper": "ch01_719_0000_hair_ALBD.dds",
         "hands": "ch04_719_0000_handskin_ALBR.dds", "stone": "ch04_719_0000_ac_ALBD.dds", "trim": "ch04_719_0000_ac_ALBR.dds",
         "body": "ch04_719_0000_ALBR.dds"}
# The camera never goes below the belt
CUT_Z = 0.98
# Puts her eyes where Sarah's are, so the camera and the touch zones fit
SCALE = 0.96
KEEP_RATIO = {"body": 0.3, "trim": 0.5, "upper": 0.6, "hands": 0.3}


def kind_of(o):
    return KIND.get(o.name.split("_719_0000_")[-1])


rig = bpy.data.objects["Ena"]
objs = [o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("ch0") and not o.hide_render and kind_of(o)]
scene = bpy.data.scenes.new("export")
bpy.context.window.scene = scene
for o in [rig, *objs]:
    scene.collection.objects.link(o)
    o.hide_viewport = False
    o.hide_set(False)
layer = scene.view_layers[0]
# The exporter follows parents, also to objects outside the scene
for o in [o for o in bpy.data.objects if o is not rig and o not in objs]:
    bpy.data.objects.remove(o)

rig.animation_data_clear()
rig.data.animation_data_clear()
for pb in rig.pose.bones:
    for c in list(pb.constraints):
        pb.constraints.remove(c)
    pb.matrix_basis.identity()

# Which bones stay, under Sarah's names; every other one hands its weights to the nearest parent that does
KEEP = {"Waist_00": "Bip001 Pelvis", "Spine_00": "Bip001 Spine1", "Spine_01": "Bip001 Spine2", "Neck_00": "Bip001 Neck", "Head": "Bip001 Head",
        "L_Arm_01": "UpperArm_L", "R_Arm_01": "UpperArm_R", "L_Arm_02": "ForeArm_L", "R_Arm_02": "ForeArm_R",
        "L_Pupil": "Eye_Extra_L", "R_Pupil": "Eye_Extra_R"}
for side in "LR":
    for strand, letter in (("00", "A"), ("01", "B")):
        for n in range(4):
            KEEP[f"{side}_hair_CH_{strand}_0{n}"] = f"Ctr_{side}_Hair{letter}_0{n + 1}"
for n in range(2):
    KEEP[f"front_CH_00_0{n}"] = f"Ctr_T_Hair_0{n + 1}"
KEEP = {k: v for k, v in KEEP.items() if k in rig.data.bones}


def keeper(bone):
    while bone and bone.name not in KEEP:
        bone = bone.parent
    return bone.name if bone else "Waist_00"


# ---- Face shapes: pose the face bones (metres; x outwards, -y forwards), keep what that does to the skin ----
def one(side, name, x, y, z):
    return {f"{side}_{name}": (x if side == "L" else -x, y, z)}


def pair(name, x, y, z):
    return {**one("L", name, x, y, z), **one("R", name, x, y, z)}


def lids(side, top, low, inner=0.0, outer=0.0):
    """1 = the upper lid all the way down, or the lower one up"""
    fall, rise = -0.0205 * top, 0.007 * low
    push = -0.0015 * max(top, 0)
    return {
        **one(side, "Up_Eyelid", 0, push, fall), **one(side, "Up_Eyelid_00", 0, push, fall * 0.85 + inner),
        **one(side, "Up_Eyelid_01", 0, push, fall * 0.88 + outer),
        **one(side, "Lo_Eyelid", 0, 0, rise), **one(side, "Lo_Eyelid_00", 0, 0, rise * 0.8), **one(side, "Lo_Eyelid_01", 0, 0, rise * 0.8),
    }


def brows(inner, mid, outer):
    return {**pair("Brow_00", 0, 0, inner), **pair("Brow_01", 0, 0, inner * 0.7 + mid * 0.3), **pair("Brow_02", 0, 0, mid),
            **pair("Brow_03", 0, 0, outer), **pair("Brow_04", 0, 0, outer), "Brow": (0, 0, inner * 0.7)}


def mouth(jaw, wide, forward=0.0, up=0.0):
    shape = {"Jaw": jaw, "Up_Mouth": (0, -forward, up), "Lo_Mouth": (0, -forward, 0), **pair("Corner_Mouth", wide, -forward * 0.5, -0.01 * jaw)}
    for n, k in (("00", 0.25), ("01", 0.6), ("02", 0.9)):
        shape.update({**pair(f"Up_Mouth_{n}", wide * k, -forward, up), **pair(f"Lo_Mouth_{n}", wide * k, -forward, 0)})
    return shape


SHAPES = {
    "Fac_Ebr_Angry": brows(-0.009, -0.003, 0.005), "Fac_Ebr_Sad": brows(0.006, 0.001, -0.004), "Fac_Ebr_Relax": brows(0.005, 0.006, 0.005),
    "Fac_Mth_AaTalk": mouth(0.27, 0, 0, 0.0015), "Fac_Mth_Ee": mouth(0.13, 0.005, 0, 0.001), "Fac_Mth_Ii": mouth(0.07, 0.007, 0, 0.0008),
    "Fac_Mth_Oo": mouth(0.19, -0.007, 0.003), "Fac_Mth_Uu": mouth(0.09, -0.010, 0.005),
}
for s in "LR":
    def lips(corner, near):
        return {**one(s, "Corner_Mouth", *corner), **one(s, "Up_Mouth_02", *near), **one(s, "Lo_Mouth_02", *near)}
    SHAPES.update({
        f"Fac_Eye_{s}_Close": lids(s, 1.12, 0.45),
        f"Fac_Eye_{s}_Wink": {**lids(s, 0.62, 1.75), **one(s, "Cheek", 0, -0.001, 0.003)},
        f"Fac_Eye_{s}_HalfClose": lids(s, 0.42, 0.15),
        f"Fac_Eye_{s}_Open": lids(s, -0.16, -0.25),
        f"Fac_Eye_{s}_Angry": lids(s, 0.24, 0.35, inner=-0.0025, outer=0.002),
        f"Fac_Eye_{s}_Sad": lids(s, 0.22, 0, inner=0.0025, outer=-0.003),
        f"Fac_Mth_{s}_Up": {**lips((0.004, 0.001, 0.0065), (0.002, 0, 0.0035)), **one(s, "Cheek", 0, 0, 0.002)},
        f"Fac_Mth_{s}_Down": lips((0.001, 0, -0.005), (0, 0, -0.0025)),
        f"Fac_Mth_{s}_Out": lips((0.006, 0.002, 0), (0.004, 0.001, 0)),
    })


def pose(shape):
    for pb in rig.pose.bones:
        pb.matrix_basis.identity()
    for name, how in shape.items():
        rest = rig.data.bones[name].matrix_local
        if isinstance(how, float):
            at = Matrix.Translation(rest.translation)
            want = at @ Matrix.Rotation(how, 4, "X") @ at.inverted() @ rest
        else:
            want = Matrix.Translation(Vector(how)) @ rest
        # Matters for bones under the jaw: their own move comes on top of its turn
        rig.pose.bones[name].matrix_basis = rest.inverted() @ want
    layer.update()


def deformed(o):
    return [v.co.copy() for v in o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices]


for o in objs:
    world = o.matrix_world.copy()
    o.animation_data_clear()
    o.parent = None
    o.matrix_world = world
    if o.data.users > 1:
        o.data = o.data.copy()
    for m in list(o.modifiers):
        o.modifiers.remove(m)
    # Hands hang into the frame once the arms are down, so only the middle is cut
    bm = bmesh.new()
    bm.from_mesh(o.data)
    low = [f for f in bm.faces if all((o.matrix_world @ v.co).z < CUT_Z and abs((o.matrix_world @ v.co).x) < 0.36 for v in f.verts)]
    bmesh.ops.delete(bm, geom=low, context="FACES")
    bm.to_mesh(o.data)
    bm.free()
    ratio = KEEP_RATIO.get(kind_of(o))
    if ratio and len(o.data.polygons) > 500:
        layer.objects.active = o
        m = o.modifiers.new("less", "DECIMATE")
        m.ratio = ratio
        bpy.ops.object.modifier_apply(modifier=m.name)
    o.modifiers.new("rig", "ARMATURE").object = rig

face = [o for o in objs if kind_of(o) in ("face", "lash", "mouth")]
pose({})
base = {o: deformed(o) for o in face}
moved = {}
for name, shape in SHAPES.items():
    pose(shape)
    for o in face:
        moved[o, name] = [b - a for a, b in zip(base[o], deformed(o))]
for o in face:
    o.shape_key_add(name="Basis", from_mix=False)
    for name in SHAPES:
        # three.js r134 stumbles over shapes that move nothing
        if max(d.length for d in moved[o, name]) < 1e-5:
            continue
        key = o.shape_key_add(name=name, from_mix=False)
        for i, d in enumerate(moved[o, name]):
            key.data[i].co = o.data.vertices[i].co + d
        key.value = 0

# ---- Arms down as the new rest pose (avatar.ts lowers them a little more) ----
pose({})
for name, angle in (("L_Arm_01", 0.30), ("R_Arm_01", -0.30)):
    rest = rig.data.bones[name].matrix_local
    at = Matrix.Translation(rest.translation)
    rig.pose.bones[name].matrix_basis = rest.inverted() @ at @ Matrix.Rotation(angle, 4, "Y") @ at.inverted() @ rest
layer.update()
for o in objs:
    if o in face:
        o.modifiers.remove(o.modifiers["rig"])
    else:
        layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier="rig")
layer.objects.active = rig
bpy.ops.object.mode_set(mode="POSE")
bpy.ops.pose.armature_apply(selected=False)
bpy.ops.object.mode_set(mode="OBJECT")

# ---- Weights onto the kept bones ----
for o in objs:
    names = {g.index: g.name for g in o.vertex_groups}
    weights = []
    for v in o.data.vertices:
        w = {}
        for g in v.groups:
            b = rig.data.bones.get(names[g.group])
            if b and g.weight > 0.001:
                to = keeper(b)
                w[to] = w.get(to, 0) + g.weight
        top = sorted(w.items(), key=lambda x: -x[1])[:4] or [("Head", 1.0)]
        total = sum(x for _, x in top)
        weights.append([(n, x / total) for n, x in top])
    o.vertex_groups.clear()
    groups = {}
    for i, w in enumerate(weights):
        for n, x in w:
            if n not in groups:
                groups[n] = o.vertex_groups.new(name=KEEP[n])
            groups[n].add([i], x, "REPLACE")
    for name in [c.name for c in o.data.color_attributes]:
        o.data.color_attributes.remove(o.data.color_attributes[name])

bpy.ops.object.mode_set(mode="EDIT")
bones = rig.data.edit_bones
for n in KEEP:
    parent = bones[n].parent
    while parent and parent.name not in KEEP:
        parent = parent.parent
    bones[n].use_connect = False
    bones[n].parent = parent
for b in list(bones):
    if b.name not in KEEP:
        bones.remove(b)
bpy.ops.object.mode_set(mode="OBJECT")
for old, new in KEEP.items():
    rig.data.bones[old].name = new
for b in rig.data.bones:
    b.use_deform = True

# ---- One mesh per material ----
by_kind = {}
for o in objs:
    by_kind.setdefault(kind_of(o), []).append(o)
done = []
for kind, same in by_kind.items():
    mat = bpy.data.materials.new(kind)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images[IMAGE[kind]]
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if kind == "lash":
        mat.node_tree.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    for o in same:
        o.data.materials.clear()
        o.data.materials.append(mat)
        for p in o.data.polygons:
            p.material_index = 0
    bpy.ops.object.select_all(action="DESELECT")
    for o in same:
        o.select_set(True)
    layer.objects.active = same[0]
    if len(same) > 1:
        bpy.ops.object.join()
    same[0].name = kind
    done.append(same[0])

for o in [rig, *done]:
    o.matrix_world = Matrix.Scale(SCALE, 4) @ o.matrix_world
    o.select_set(True)
layer.objects.active = rig
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in done:
    o.parent = rig
    o.modifiers.new("rig", "ARMATURE").object = rig
    print("@@", o.name, len(o.data.polygons), "faces")

bpy.ops.export_scene.gltf(
    filepath=out, export_format="GLB", use_active_scene=True, export_yup=True,
    export_animations=False, export_skins=True, export_morph=True, export_morph_normal=False,
    export_extras=False, export_tangents=False, export_image_format="AUTO", export_apply=False,
)
print("@@ bones", len(rig.data.bones), "vertices", sum(len(o.data.vertices) for o in done))
