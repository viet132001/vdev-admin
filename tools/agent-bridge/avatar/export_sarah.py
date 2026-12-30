# Step 1 of 2: strips the Blender file down to what a browser needs (see README.md next to this file).
#   blender -b --factory-startup -P export_sarah.py -- <Sarah_V1.blend> <raw.glb>
import re
import sys

import bpy

src, out = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.open_mainfile(filepath=src, load_ui=False, use_scripts=False)
if bpy.context.mode != "OBJECT":
    bpy.ops.object.mode_set(mode="OBJECT")

MESHES = ["Body", "Face", "Hair", "Jacket", "Earrings"]
TEXTURES = {
    "Sarah MAT 1": ("body", "Sarah_Body_1_D.png"),
    "Sarah MAT 2": ("upper", "Sarah_Body_2_D.png"),
    "Sarah Hair": ("upper", "Sarah_Body_2_D.png"),
    "Sarah Face": ("face", "Sarah_Face_D.png"),
    "Sarah Eyes": ("eyes", "Sarah_Face_D.png"),
}

# The metarig keeps the clean game hierarchy; the generated rig (IK, controls) stays behind
rig = bpy.data.objects["Sarah"]
objs = [bpy.data.objects[n] for n in MESHES]

scene = bpy.data.scenes.new("export")
bpy.context.window.scene = scene
for o in [rig, *objs]:
    scene.collection.objects.link(o)
    o.hide_viewport = False
    o.hide_set(False)

materials = {}
for old, (name, image) in TEXTURES.items():
    if name in materials:
        continue
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images[image]
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    materials[name] = mat

for o in objs:
    world = o.matrix_world.copy()
    o.animation_data_clear()
    o.parent = None
    o.matrix_world = world
    for i, slot in enumerate(o.material_slots):
        slot.material = materials[TEXTURES[slot.material.name][0]]
    for m in list(o.modifiers):
        o.modifiers.remove(m)
    for g in o.vertex_groups:
        bone = re.sub(r"\.\d+$", "", g.name.removeprefix("DEF-"))
        if bone != g.name and bone in rig.data.bones and bone not in o.vertex_groups:
            g.name = bone
    # The metarig lost these two; they sit on the pelvis and never move on their own
    for g in [g for g in o.vertex_groups if g.name in ("DEF-Pelvis_01_L", "DEF-Pelvis_01_R")]:
        pelvis = o.vertex_groups.get("Bip001 Pelvis") or o.vertex_groups.new(name="Bip001 Pelvis")
        for v in o.data.vertices:
            w = next((x.weight for x in v.groups if x.group == g.index), 0)
            if w:
                pelvis.add([v.index], w, "ADD")
        o.vertex_groups.remove(g)
    uv = o.data.uv_layers
    for name in [u.name for u in uv if u.name != "UV0"]:
        uv.remove(uv[name])
    for name in [c.name for c in o.data.color_attributes]:
        o.data.color_attributes.remove(o.data.color_attributes[name])
    keys = o.data.shape_keys
    if keys:
        keys.animation_data_clear()
        o.shape_key_remove(keys.key_blocks["Fac_Mth_BPM"])
        for k in keys.key_blocks:
            k.value = 0

bpy.ops.object.select_all(action="DESELECT")
upper = bpy.data.objects["Hair"]
for n in ["Jacket", "Earrings", "Hair"]:
    bpy.data.objects[n].select_set(True)
scene.view_layers[0].objects.active = upper
bpy.ops.object.join()
upper.name = "Upper"
objs = [bpy.data.objects[n] for n in ["Body", "Face", "Upper"]]

# Weighted bones plus their parents; everything else only adds bytes
used = set()
for o in objs:
    names = {g.index: g.name for g in o.vertex_groups}
    for v in o.data.vertices:
        used.update(names[g.group] for g in v.groups if g.weight > 0.001)
missing = sorted(n for n in used if n not in rig.data.bones)
assert not missing, f"weights without a bone: {missing}"
keep = set()
for n in used:
    b = rig.data.bones[n]
    while b:
        keep.add(b.name)
        b = b.parent

rig.animation_data_clear()
for pb in rig.pose.bones:
    for c in list(pb.constraints):
        pb.constraints.remove(c)
    pb.matrix_basis.identity()
scene.view_layers[0].objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
for b in list(rig.data.edit_bones):
    if b.name not in keep:
        rig.data.edit_bones.remove(b)
bpy.ops.object.mode_set(mode="OBJECT")
for b in rig.data.bones:
    b.use_deform = True

for o in objs:
    o.parent = rig
    o.modifiers.new("rig", "ARMATURE").object = rig

bpy.ops.export_scene.gltf(
    filepath=out, export_format="GLB", use_active_scene=True, export_yup=True,
    export_animations=False, export_skins=True, export_morph=True, export_morph_normal=False,
    export_extras=False, export_tangents=False, export_image_format="AUTO", export_apply=False,
)
print("bones", len(keep), "vertices", sum(len(o.data.vertices) for o in objs))
