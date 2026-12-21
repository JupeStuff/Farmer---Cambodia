import bpy
import bmesh
import math
import os
import sys
import numpy as np
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from common_utils import (
    clear_collection, make_mat, make_obj, bm_box, bm_cyl, bm_sphere,
    bm_tube_along_points, export_collection_glb, make_image_from_array, BLEND_PATH
)


def _lerp(a, b, t):
    return max(0.0, min(1.0, (t - a) / (b - a))) if b != a else 0.0


def _gauss(x, mu, sigma):
    return math.exp(-0.5 * ((x - mu) / sigma) ** 2)


def _make_fabric_tex(name, base_rgb, wrinkle_amp=0.06, grain_amp=0.025):
    s = 256
    yy, xx = np.mgrid[0:s, 0:s].astype(np.float32) / s
    rng = np.random.default_rng(abs(hash(name)) % (2**31))
    base = np.array(base_rgb, dtype=np.float32)
    weave = grain_amp * 0.5 * (np.sin(xx * 180 * math.pi) + np.sin(yy * 180 * math.pi))
    folds = wrinkle_amp * (np.sin(yy * 16 + 0.7 * np.sin(xx * 8)) * 0.6 + np.cos(yy * 28 - 0.5 * np.sin(xx * 12)) * 0.4)
    noise = rng.normal(0, 0.012, (s, s)).astype(np.float32)
    arr = np.ones((s, s, 4), dtype=np.float32)
    arr[..., :3] = base[None, None, :] + weave[..., None] + folds[..., None] + noise[..., None]
    return make_image_from_array(name, arr)


def _make_mat_tex(name, img, roughness=0.82, metallic=0.0, subsurface=0.0):
    if name in bpy.data.materials:
        bpy.data.materials.remove(bpy.data.materials[name], do_unlink=True)
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if subsurface > 0 and "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = subsurface
    tn = nt.nodes.new("ShaderNodeTexImage")
    tn.image = img
    nt.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def _create_weighted(name, bm, mat, col, arm_obj, weight_fn, uv_scale=2.2, compute_uv=True):
    obj = make_obj(name, bm, mat=mat, col=col, smooth=True, uv_scale=uv_scale, compute_uv=compute_uv)
    obj.parent = arm_obj
    mod = obj.modifiers.new("Armature", 'ARMATURE')
    mod.object = arm_obj
    vgroups = {}
    for v in obj.data.vertices:
        ws = weight_fn(v.co)
        tot = sum(w for _, w in ws if w > 1e-4)
        if tot <= 1e-4:
            ws = [("Hips", 1.0)]
            tot = 1.0
        for bn, w in ws:
            if w <= 1e-4:
                continue
            if bn not in vgroups:
                vgroups[bn] = obj.vertex_groups.new(name=bn)
            vgroups[bn].add([v.index], w / tot, 'REPLACE')
    return obj


def build_apose_armature(col):
    """Textbook 7.5-head A-pose adult human armature (~1.76m tall, facing -Y -> +Z in Three.js)."""
    arm_data = bpy.data.armatures.new("HumanoArmature")
    arm_obj = bpy.data.objects.new("FarmerRig", arm_data)
    col.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm_data.edit_bones

    def add_b(n, h, t, parent=None, conn=False):
        b = eb.new(n)
        b.head = Vector(h)
        b.tail = Vector(t)
        if parent:
            b.parent = eb[parent]
            b.use_connect = conn
        return b

    add_b("Root", (0, 0, 0), (0, 0, 0.25))
    add_b("Hips", (0, 0, 0.93), (0, 0, 1.04), "Root")
    add_b("Spine", (0, 0, 1.04), (0, 0, 1.22), "Hips", True)
    add_b("Chest", (0, 0, 1.22), (0, 0, 1.44), "Spine", True)
    add_b("Neck", (0, 0, 1.44), (0, 0, 1.53), "Chest", True)
    add_b("Head", (0, 0, 1.53), (0, 0, 1.76), "Neck", True)

    # True relaxed A-pose arms (~42 degrees out from vertical) matching reference photo!
    for side, sgn in (("L", 1.0), ("R", -1.0)):
        add_b(f"Shoulder_{side}", (sgn * 0.05, 0, 1.41), (sgn * 0.195, 0.005, 1.415), "Chest")
        add_b(f"UpperArm_{side}", (sgn * 0.195, 0.005, 1.415), (sgn * 0.375, 0.015, 1.225), f"Shoulder_{side}", True)
        add_b(f"Forearm_{side}", (sgn * 0.375, 0.015, 1.225), (sgn * 0.545, -0.020, 1.055), f"UpperArm_{side}", True)
        add_b(f"Hand_{side}", (sgn * 0.545, -0.020, 1.055), (sgn * 0.625, -0.032, 0.975), f"Forearm_{side}", True)

        add_b(f"Thigh_{side}", (sgn * 0.095, 0, 0.93), (sgn * 0.095, -0.008, 0.50), "Hips")
        add_b(f"Shin_{side}", (sgn * 0.095, -0.008, 0.50), (sgn * 0.095, 0.016, 0.095), f"Thigh_{side}", True)
        add_b(f"Foot_{side}", (sgn * 0.095, 0.016, 0.095), (sgn * 0.095, -0.14, 0.028), f"Shin_{side}", True)
        add_b(f"Toe_{side}", (sgn * 0.095, -0.14, 0.028), (sgn * 0.095, -0.22, 0.018), f"Foot_{side}", True)

    add_b("ToolSocket_R", (-0.59, -0.03, 1.01), (-0.59, -0.20, 1.01), "Hand_R")
    bpy.ops.object.mode_set(mode='OBJECT')
    return arm_obj


def _build_realistic_head_bm():
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=36, v_segments=26, radius=1.0)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        px = x * 0.088
        py = y * 0.105
        pz = z * 0.118

        if z < 0:
            t = min(1.0, -z)
            px *= (1.0 - 0.34 * (t ** 1.32))
            if y < 0:
                py -= 0.013 * _gauss(z, -0.80, 0.22) * _gauss(x, 0.0, 0.36)
            else:
                py *= (1.0 - 0.26 * (t ** 1.25))
        elif y > 0:
            py += 0.010 * _gauss(z, 0.35, 0.38)

        if y < -0.15:
            front = min(1.0, (-y - 0.15) / 0.65)
            # Subtle realistic cheekbones & sculpted jaw
            cheek = 0.006 * _gauss(z, -0.18, 0.20) * (_gauss(x, 0.50, 0.22) + _gauss(x, -0.50, 0.22))
            px += math.copysign(cheek * 0.55, x)
            py -= cheek
            # Clean brow & recessed eye sockets
            brow = 0.007 * _gauss(z, 0.18, 0.09) * _gauss(abs(x), 0.34, 0.26)
            sock = 0.012 * _gauss(z, 0.02, 0.10) * (_gauss(x, 0.36, 0.15) + _gauss(x, -0.36, 0.15))
            py += (sock - brow) * front
            # Refined natural nose
            nb = 0.016 * _gauss(x, 0.0, 0.10) * _gauss(z, -0.03, 0.17)
            nt = 0.021 * _gauss(x, 0.0, 0.11) * _gauss(z, -0.22, 0.085)
            nw = 0.008 * _gauss(z, -0.26, 0.055) * (_gauss(x, 0.13, 0.065) + _gauss(x, -0.13, 0.065))
            py -= (nb + nt + nw) * front
            # Natural calm mouth mound
            mm = 0.009 * _gauss(x, 0.0, 0.20) * _gauss(z, -0.47, 0.095)
            mc = 0.0045 * _gauss(x, 0.0, 0.18) * _gauss(z, -0.49, 0.028)
            py -= (mm - mc) * front

        v.co = Vector((px, py + 0.004, 1.635 + pz))

    # Realistic sloped neck & trapezius collar transition
    neck_pts = [(0, 0.012, 1.405), (0, 0.009, 1.455), (0, 0.004, 1.505), (0, 0.000, 1.565)]
    bm_tube_along_points(bm, neck_pts, [(0.082, 0.064), (0.056, 0.052), (0.050, 0.049), (0.052, 0.052)], segs=20)
    # Ears
    for sgn in (1.0, -1.0):
        bm_sphere(bm, 0.026, u=12, v=8, loc=(sgn * 0.088, 0.008, 1.618), scale=(0.34, 0.62, 1.12), rot=(0.06, 0, sgn * 0.14))
    return bm


def build_humano_meshes(arm_obj, col):
    # Realistic Humano-style materials with subtle fabric folds & natural warm skin!
    img_shirt = _make_fabric_tex("Humano_ShirtTex", (0.48, 0.49, 0.51), wrinkle_amp=0.012, grain_amp=0.022)
    img_pants = _make_fabric_tex("Humano_PantsTex", (0.24, 0.25, 0.28), wrinkle_amp=0.010, grain_amp=0.020)
    img_krama = None

    mat_skin = make_mat("Humano_Skin", (0.72, 0.50, 0.36, 1), roughness=0.58, texture="skin_cambodian", subsurface=0.18)
    mat_lips = make_mat("Humano_Lips", (0.50, 0.29, 0.24, 1), roughness=0.48)
    mat_eye = make_mat("Humano_Eye", (0.94, 0.93, 0.91, 1), roughness=0.12, texture="eye_iris")
    mat_hair = make_mat("Humano_Hair", (0.055, 0.042, 0.036, 1), roughness=0.44)
    mat_shirt = _make_mat_tex("Humano_CrewShirt", img_shirt, roughness=0.88)
    mat_pants = _make_mat_tex("Humano_ChinoPants", img_pants, roughness=0.90)
    mat_shoe = make_mat("Humano_Sneakers", (0.86, 0.85, 0.82, 1), roughness=0.55)
    mat_sole = make_mat("Humano_ShoeSole", (0.74, 0.72, 0.68, 1), roughness=0.82)
    mat_krama = make_mat("Humano_KramaBelt", (0.58, 0.14, 0.12, 1), roughness=0.90, texture="krama_red", uv_scale=2.4)

    def torso_w(co):
        z = co.z
        if z < 0.98:
            t = _lerp(0.88, 0.98, z)
            return [("Hips", 1.0 - t), ("Spine", t)]
        if z < 1.20:
            t = _lerp(0.98, 1.20, z)
            return [("Spine", 1.0 - t), ("Chest", t)]
        if abs(co.x) > 0.165:
            s = "L" if co.x > 0 else "R"
            t = _lerp(0.165, 0.24, abs(co.x))
            return [("Chest", 1.0 - t), (f"UpperArm_{s}", t * 0.75), (f"Shoulder_{s}", t * 0.25)]
        return [("Chest", 1.0)]

    def arm_w(side):
        def fn(co):
            ax = abs(co.x)
            if ax < 0.24:
                t = _lerp(0.16, 0.24, ax)
                return [("Chest", 1.0 - t), (f"UpperArm_{side}", t)]
            if ax < 0.40:
                t = _lerp(0.32, 0.40, ax)
                return [(f"UpperArm_{side}", 1.0 - t), (f"Forearm_{side}", t)]
            if ax < 0.56:
                t = _lerp(0.50, 0.56, ax)
                return [(f"Forearm_{side}", 1.0 - t), (f"Hand_{side}", t)]
            return [(f"Hand_{side}", 1.0)]
        return fn

    def leg_w(side):
        def fn(co):
            z = co.z
            if z > 0.85:
                t = _lerp(0.85, 0.96, z)
                return [(f"Thigh_{side}", 1.0 - t), ("Hips", t)]
            if z > 0.45:
                t = _lerp(0.45, 0.55, z)
                return [(f"Shin_{side}", 1.0 - t), (f"Thigh_{side}", t)]
            if z > 0.08:
                t = _lerp(0.08, 0.14, z)
                return [(f"Foot_{side}", 1.0 - t), (f"Shin_{side}", t)]
            if co.y < -0.11:
                t = _lerp(-0.11, -0.16, co.y)
                return [(f"Foot_{side}", 1.0 - t), (f"Toe_{side}", t)]
            return [(f"Foot_{side}", 1.0)]
        return fn

    # ---- 1. TAILORED LONG-SLEEVE CREW-NECK SHIRT (A-pose, soft natural folds) ----
    bm = bmesh.new()
    shirt_pts = [
        (0, 0.000, 0.945),
        (0, -0.004, 1.020),
        (0, -0.006, 1.125),
        (0, 0.000, 1.245),
        (0, 0.006, 1.355),
        (0, 0.006, 1.425),
        (0, 0.006, 1.452),
    ]
    shirt_rads = [
        (0.156, 0.112),  # slight draped hem
        (0.142, 0.104),
        (0.148, 0.108),
        (0.178, 0.118),
        (0.196, 0.112),  # natural shoulders
        (0.148, 0.095),
        (0.082, 0.072),  # crew neck opening
    ]
    bm_tube_along_points(bm, shirt_pts, shirt_rads, segs=26)
    # Crew-neck ribbed collar ring
    collar = [(math.sin(2*math.pi*i/24)*0.078, math.cos(2*math.pi*i/24)*0.068 + 0.006, 1.448) for i in range(25)]
    bm_tube_along_points(bm, collar, 0.011, segs=8, cap_start=False, cap_end=False)
    _create_weighted("Farmer_Shirt", bm, mat_shirt, col, arm_obj, torso_w, uv_scale=2.0)

    # Long sleeves cleanly following exact A-pose arm bones!
    for side, sgn in (("L", 1.0), ("R", -1.0)):
        bm = bmesh.new()
        sl_pts = [
            (sgn * 0.155, 0.004, 1.392),
            (sgn * 0.215, 0.006, 1.372),
            (sgn * 0.295, 0.012, 1.298),
            (sgn * 0.375, 0.015, 1.225),
            (sgn * 0.458, -0.002, 1.140),
            (sgn * 0.532, -0.018, 1.066),
        ]
        sl_rads = [0.072, 0.068, 0.056, 0.052, 0.045, 0.036]
        bm_tube_along_points(bm, sl_pts, sl_rads, segs=18)
        bm_sphere(bm, 0.068, u=14, v=10, loc=(sgn * 0.192, 0.005, 1.378), scale=(1.05, 0.96, 0.95))
        # Subtle ribbed wrist cuff
        bm_tube_along_points(bm, [sl_pts[-2], sl_pts[-1]], [0.046, 0.038], segs=16)
        _create_weighted(f"Farmer_Sleeve_{side}", bm, mat_shirt, col, arm_obj, arm_w(side), uv_scale=2.2)

    # Subtle authentic Cambodian Krama cloth tucked at hip/side (tasteful nod without clutter!)
    bm = bmesh.new()
    bm_tube_along_points(bm, [
        (0.11, -0.105, 0.945), (0.125, -0.116, 0.875), (0.132, -0.112, 0.805)
    ], [(0.028, 0.012), (0.034, 0.010), (0.032, 0.009)], segs=8)
    _create_weighted("Farmer_KramaAccent", bm, mat_krama, col, arm_obj, lambda co: [("Hips", 1.0)], uv_scale=2.6)

    # ---- 2. TAILORED SLIM-FIT TROUSERS (natural chino drape, subtle ankle stacking!) ----
    bm = bmesh.new()
    bm_tube_along_points(bm, [(0, 0, 0.80), (0, 0, 0.88), (0, 0, 0.968)], [(0.168, 0.118), (0.162, 0.114), (0.152, 0.109)], segs=24)
    _create_weighted("Farmer_PelvisPants", bm, mat_pants, col, arm_obj, lambda co: [("Hips", 1.0)], uv_scale=2.0)

    for side, sgn in (("L", 1.0), ("R", -1.0)):
        bm = bmesh.new()
        leg_pts = [
            (sgn * 0.095, 0.000, 0.91),
            (sgn * 0.095, -0.004, 0.72),
            (sgn * 0.095, -0.008, 0.50),
            (sgn * 0.095, 0.006, 0.31),
            (sgn * 0.095, 0.016, 0.125),
            (sgn * 0.095, 0.016, 0.098),
        ]
        leg_rads = [(0.088, 0.092), (0.078, 0.082), (0.064, 0.068), (0.060, 0.064), (0.050, 0.054), (0.054, 0.058)]
        bm_tube_along_points(bm, leg_pts, leg_rads, segs=20)
        _create_weighted(f"Farmer_Pants_{side}", bm, mat_pants, col, arm_obj, leg_w(side), uv_scale=2.2)

    # ---- 3. CLEAN LOW-TOP SNEAKERS / WORK SHOES (matching reference silhouette!) ----
    for side, sgn in (("L", 1.0), ("R", -1.0)):
        bm = bmesh.new()
        bm_sphere(bm, 0.056, u=16, v=10, loc=(sgn * 0.095, -0.054, 0.052), scale=(0.94, 2.08, 0.72))
        bm_box(bm, (0.098, 0.115, 0.062), loc=(sgn * 0.095, -0.012, 0.052), bevel=0.022)
        _create_weighted(f"Farmer_Shoe_{side}", bm, mat_shoe, col, arm_obj, leg_w(side), uv_scale=3.0)

        bm = bmesh.new()
        bm_box(bm, (0.098, 0.232, 0.022), loc=(sgn * 0.095, -0.054, 0.011), bevel=0.008)
        _create_weighted(f"Farmer_Sole_{side}", bm, mat_sole, col, arm_obj, leg_w(side), uv_scale=3.0)

    # ---- 4. REALISTIC HANDS WITH 5 FINGERS (A-pose open palms!) ----
    for side, sgn in (("L", 1.0), ("R", -1.0)):
        bm = bmesh.new()
        # Wrist peeking out of sleeve cuff
        w_pts = [(sgn * 0.525, -0.017, 1.072), (sgn * 0.548, -0.021, 1.052)]
        bm_tube_along_points(bm, w_pts, [0.029, 0.028], segs=12)
        # Sculpted palm oriented along A-pose angle
        palm = Vector((sgn * 0.578, -0.026, 1.022))
        bm_sphere(bm, 0.033, u=12, v=8, loc=palm, scale=(0.82, 0.65, 1.25), rot=(0, -sgn * 0.72, 0))
        # Thumb pointing forward/inward
        bm_tube_along_points(bm, [
            palm + Vector((-sgn * 0.010, -0.024, 0.010)),
            palm + Vector((sgn * 0.005, -0.050, -0.016)),
            palm + Vector((sgn * 0.018, -0.068, -0.036)),
        ], [0.011, 0.0095, 0.0075], segs=7)
        # 4 slender distinct fingers
        for fi, fy in enumerate((-0.024, -0.008, 0.008, 0.022)):
            fl = 0.062 if fi in (1, 2) else (0.056 if fi == 0 else 0.044)
            fdir = Vector((sgn * 0.68, -0.10, -0.72)).normalized()
            fstart = palm + Vector((sgn * 0.024, fy, -0.022))
            bm_tube_along_points(bm, [fstart, fstart + fdir * (fl * 0.55), fstart + fdir * fl],
                                 [0.0085, 0.0072, 0.0058], segs=7)
        _create_weighted(f"Farmer_Hand_{side}", bm, mat_skin, col, arm_obj, arm_w(side), uv_scale=2.5)

    # ---- 5. REALISTIC HEAD, CALM EYES, NATURAL SIDE-PART HAIR ----
    bm_h = _build_realistic_head_bm()
    _create_weighted("Farmer_Head", bm_h, mat_skin, col, arm_obj,
                     lambda co: [("Neck", 1.0 - _lerp(1.47, 1.54, co.z)), ("Head", _lerp(1.47, 1.54, co.z))], uv_scale=2.0)

    bm = bmesh.new()
    bm_sphere(bm, 0.020, u=14, v=8, loc=(0, -0.097, 1.580), scale=(1.15, 0.34, 0.20))
    bm_sphere(bm, 0.018, u=14, v=8, loc=(0, -0.096, 1.574), scale=(1.04, 0.35, 0.22))
    _create_weighted("Farmer_Lips", bm, mat_lips, col, arm_obj, lambda co: [("Head", 1.0)])

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    for sgn in (1.0, -1.0):
        cx, cy, cz = sgn * 0.031, -0.084, 1.635
        res = bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=10, radius=0.0122,
                                        matrix=Matrix.Translation((cx, cy, cz)))
        for v in res["verts"]:
            for loop in v.link_loops:
                dx = (v.co.x - cx) / 0.0122
                dz = (v.co.z - cz) / 0.0122
                loop[uv_layer].uv = (0.5 + dx * 0.45, 0.5 + dz * 0.45) if v.co.y < cy else (0.04, 0.04)
    _create_weighted("Farmer_Eyes", bm, mat_eye, col, arm_obj, lambda co: [("Head", 1.0)], compute_uv=False)

    # Clean short modern layered hair matching reference photo!
    bm = bmesh.new()
    for sgn in (1.0, -1.0):
        bm_tube_along_points(bm, [
            (sgn * 0.012, -0.097, 1.653), (sgn * 0.032, -0.096, 1.656), (sgn * 0.051, -0.083, 1.650)
        ], [0.0040, 0.0045, 0.0030], segs=6)
    bm_sphere(bm, 0.096, u=24, v=16, loc=(0, 0.016, 1.656), scale=(0.94, 1.12, 1.05))
    bm_sphere(bm, 0.072, u=16, v=12, loc=(0, 0.068, 1.598), scale=(0.96, 0.62, 1.00))
    # Subtle side-part crown volume
    bm_sphere(bm, 0.068, u=16, v=12, loc=(0.022, -0.022, 1.716), scale=(1.22, 1.08, 0.48), rot=(0.12, 0.08, -0.18))
    # Short tapered sideburns
    for sgn in (1.0, -1.0):
        bm_box(bm, (0.018, 0.028, 0.055), loc=(sgn * 0.084, -0.014, 1.618), bevel=0.005)
    _create_weighted("Farmer_Hair", bm, mat_hair, col, arm_obj, lambda co: [("Head", 1.0)], uv_scale=3.0)


def create_action(arm_obj, name, frame_end, key_specs):
    action = bpy.data.actions.new(name=name)
    arm_obj.animation_data_create()
    arm_obj.animation_data.action = action
    pose_bones = arm_obj.pose.bones
    for pb in pose_bones:
        pb.rotation_mode = 'XYZ'
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)
    all_bones = sorted({bn for _, d, _ in key_specs for bn in d.keys()})
    for frame, rot_dict, hips_off in key_specs:
        bpy.context.scene.frame_set(frame)
        for bn in all_bones:
            pb = pose_bones[bn]
            r = rot_dict.get(bn, (0, 0, 0))
            pb.rotation_euler = Euler((math.radians(r[0]), math.radians(r[1]), math.radians(r[2])), 'XYZ')
            pb.keyframe_insert(data_path="rotation_euler", frame=frame)
        if hips_off is not None:
            pb_h = pose_bones["Hips"]
            pb_h.location = Vector(hips_off)
            pb_h.keyframe_insert(data_path="location", frame=frame)
    track = arm_obj.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 1, action)
    strip.action_frame_start = 1
    strip.action_frame_end = frame_end
    arm_obj.animation_data.action = None
    return action


def build_animations_for_apose(arm_obj):
    """All 14 smooth gameplay animations cleanly offsetting down from A-pose rest!"""
    if arm_obj.animation_data:
        for tr in list(arm_obj.animation_data.nla_tracks):
            arm_obj.animation_data.nla_tracks.remove(tr)

    # Measured axis: L rot (-12, 0, +34) & R rot (-12, 0, -34) drops A-pose arms straight down beside hips!
    BASE = {
        "Hips": (0,0,0), "Spine": (0,0,0), "Chest": (0,0,0), "Head": (0,0,0),
        "Thigh_L": (0,0,0), "Shin_L": (0,0,0), "Foot_L": (0,0,0),
        "Thigh_R": (0,0,0), "Shin_R": (0,0,0), "Foot_R": (0,0,0),
        "UpperArm_L": (-12,0,34), "Forearm_L": (-10,0,0), "Hand_L": (0,0,0),
        "UpperArm_R": (-12,0,-34), "Forearm_R": (-10,0,0), "Hand_R": (0,0,0),
    }
    def pose(over):
        d = dict(BASE)
        d.update(over)
        return d

    create_action(arm_obj, "Idle", 60, [
        (1,  pose({}), (0,0,0)),
        (16, pose({"Chest": (-2,0,0), "Head": (1,0,3), "UpperArm_L": (-10,0,32), "UpperArm_R": (-10,0,-32)}), (0,0.010,0)),
        (31, pose({}), (0,0,0)),
        (46, pose({"Chest": (-2,0,0), "Head": (1,0,-3), "UpperArm_L": (-14,0,32), "UpperArm_R": (-14,0,-32)}), (0,0.010,0)),
        (60, pose({}), (0,0,0)),
    ])
    create_action(arm_obj, "Walk", 32, [
        (1,  pose({"Hips": (0,0,-4), "Chest": (4,0,5), "Thigh_L": (26,0,0), "Shin_L": (-8,0,0), "Foot_L": (-10,0,0),
                   "Thigh_R": (-22,0,0), "Shin_R": (-26,0,0), "Foot_R": (14,0,0),
                   "UpperArm_L": (-30,0,34), "Forearm_L": (-18,0,0), "UpperArm_R": (12,0,-34), "Forearm_R": (-10,0,0)}), (0,0,0)),
        (9,  pose({"Chest": (3,0,0), "Thigh_L": (4,0,0), "Shin_L": (-12,0,0), "Thigh_R": (6,0,0), "Shin_R": (-40,0,0)}), (0,-0.030,0)),
        (17, pose({"Hips": (0,0,4), "Chest": (4,0,-5), "Thigh_R": (26,0,0), "Shin_R": (-8,0,0), "Foot_R": (-10,0,0),
                   "Thigh_L": (-22,0,0), "Shin_L": (-26,0,0), "Foot_L": (14,0,0),
                   "UpperArm_R": (-30,0,-34), "Forearm_R": (-18,0,0), "UpperArm_L": (12,0,34), "Forearm_L": (-10,0,0)}), (0,0,0)),
        (25, pose({"Chest": (3,0,0), "Thigh_R": (4,0,0), "Shin_R": (-12,0,0), "Thigh_L": (6,0,0), "Shin_L": (-40,0,0)}), (0,-0.030,0)),
        (32, pose({"Hips": (0,0,-4), "Chest": (4,0,5), "Thigh_L": (26,0,0), "Shin_L": (-8,0,0), "Foot_L": (-10,0,0),
                   "Thigh_R": (-22,0,0), "Shin_R": (-26,0,0), "Foot_R": (14,0,0),
                   "UpperArm_L": (-30,0,34), "Forearm_L": (-18,0,0), "UpperArm_R": (12,0,-34), "Forearm_R": (-10,0,0)}), (0,0,0)),
    ])
    create_action(arm_obj, "Run", 20, [
        (1,  pose({"Spine": (10,0,0), "Chest": (8,0,8), "Thigh_L": (44,0,0), "Shin_L": (-16,0,0), "Thigh_R": (-36,0,0), "Shin_R": (-60,0,0),
                   "UpperArm_L": (-46,0,32), "Forearm_L": (-74,0,0), "UpperArm_R": (26,0,-32), "Forearm_R": (-66,0,0)}), (0,0.035,0)),
        (6,  pose({"Spine": (12,0,0), "Chest": (8,0,0), "Thigh_L": (10,0,0), "Shin_L": (-24,0,0), "Thigh_R": (14,0,0), "Shin_R": (-76,0,0),
                   "Forearm_L": (-70,0,0), "Forearm_R": (-70,0,0)}), (0,-0.042,0)),
        (11, pose({"Spine": (10,0,0), "Chest": (8,0,-8), "Thigh_R": (44,0,0), "Shin_R": (-16,0,0), "Thigh_L": (-36,0,0), "Shin_L": (-60,0,0),
                   "UpperArm_R": (-46,0,-32), "Forearm_R": (-74,0,0), "UpperArm_L": (26,0,32), "Forearm_L": (-66,0,0)}), (0,0.035,0)),
        (16, pose({"Spine": (12,0,0), "Chest": (8,0,0), "Thigh_R": (10,0,0), "Shin_R": (-24,0,0), "Thigh_L": (14,0,0), "Shin_L": (-76,0,0),
                   "Forearm_L": (-70,0,0), "Forearm_R": (-70,0,0)}), (0,-0.042,0)),
        (20, pose({"Spine": (10,0,0), "Chest": (8,0,8), "Thigh_L": (44,0,0), "Shin_L": (-16,0,0), "Thigh_R": (-36,0,0), "Shin_R": (-60,0,0),
                   "UpperArm_L": (-46,0,32), "Forearm_L": (-74,0,0), "UpperArm_R": (26,0,-32), "Forearm_R": (-66,0,0)}), (0,0.035,0)),
    ])
    create_action(arm_obj, "Jump", 30, [
        (1,  pose({}), (0,0,0)),
        (7,  pose({"Spine": (16,0,0), "Thigh_L": (36,0,0), "Shin_L": (-54,0,0), "Thigh_R": (36,0,0), "Shin_R": (-54,0,0),
                   "UpperArm_L": (-24,0,-24), "UpperArm_R": (-24,0,24)}), (0,-0.15,0)),
        (15, pose({"Spine": (-6,0,0), "Thigh_L": (22,0,0), "Shin_L": (-38,0,0), "Thigh_R": (-14,0,0), "Shin_R": (-28,0,0),
                   "UpperArm_L": (64,0,-18), "UpperArm_R": (64,0,18), "Forearm_L": (-26,0,0), "Forearm_R": (-26,0,0)}), (0,0.22,0)),
        (23, pose({"Spine": (14,0,0), "Thigh_L": (32,0,0), "Shin_L": (-46,0,0), "Thigh_R": (32,0,0), "Shin_R": (-46,0,0)}), (0,-0.11,0)),
        (30, pose({}), (0,0,0)),
    ])
    create_action(arm_obj, "Hoe", 30, [
        (1,  pose({"UpperArm_R": (16,0,30), "Forearm_R": (-25,0,0), "UpperArm_L": (16,0,-30), "Forearm_L": (-25,0,0)}), (0,0,0)),
        (10, pose({"Spine": (-8,0,0), "Chest": (-12,0,-10), "UpperArm_R": (118,0,12), "Forearm_R": (-42,0,0),
                   "UpperArm_L": (112,0,-12), "Forearm_L": (-46,0,0), "Head": (-10,0,0)}), (0,0,0)),
        (17, pose({"Spine": (24,0,0), "Chest": (16,0,10), "UpperArm_R": (36,0,26), "Forearm_R": (-16,0,0),
                   "UpperArm_L": (34,0,-26), "Forearm_L": (-22,0,0), "Thigh_L": (22,0,0), "Shin_L": (-24,0,0),
                   "Thigh_R": (14,0,0), "Shin_R": (-18,0,0), "Head": (16,0,0)}), (0,-0.08,0)),
        (30, pose({"UpperArm_R": (16,0,30), "Forearm_R": (-25,0,0), "UpperArm_L": (16,0,-30), "Forearm_L": (-25,0,0)}), (0,0,0)),
    ])
    create_action(arm_obj, "Water", 48, [
        (1,  pose({"Spine": (12,0,0), "UpperArm_R": (46,0,28), "Forearm_R": (-40,0,0), "Hand_R": (-16,0,0)}), (0,-0.02,0)),
        (14, pose({"Spine": (14,0,10), "UpperArm_R": (52,0,16), "Forearm_R": (-44,0,0), "Hand_R": (-22,0,0), "Head": (12,0,10)}), (0,-0.03,0)),
        (32, pose({"Spine": (14,0,-10), "UpperArm_R": (52,0,36), "Forearm_R": (-44,0,0), "Hand_R": (-22,0,0), "Head": (12,0,-10)}), (0,-0.03,0)),
        (48, pose({"Spine": (12,0,0), "UpperArm_R": (46,0,28), "Forearm_R": (-40,0,0), "Hand_R": (-16,0,0)}), (0,-0.02,0)),
    ])
    create_action(arm_obj, "Harvest", 32, [
        (1,  pose({}), (0,0,0)),
        (11, pose({"Spine": (30,0,0), "Chest": (16,0,0), "Thigh_L": (46,0,0), "Shin_L": (-64,0,0), "Thigh_R": (46,0,0), "Shin_R": (-64,0,0),
                   "UpperArm_R": (64,0,26), "Forearm_R": (-28,0,0), "UpperArm_L": (62,0,-26), "Forearm_L": (-30,0,0), "Head": (12,0,0)}), (0,-0.20,0)),
        (20, pose({"Spine": (14,0,0), "UpperArm_R": (48,0,24), "Forearm_R": (-60,0,0), "UpperArm_L": (48,0,-24), "Forearm_L": (-60,0,0)}), (0,-0.07,0)),
        (32, pose({}), (0,0,0)),
    ])
    create_action(arm_obj, "Scythe", 28, [
        (1,  pose({}), (0,0,0)),
        (8,  pose({"Spine": (10,0,-22), "Chest": (6,0,-20), "UpperArm_R": (45,0,4), "Forearm_R": (-32,0,0),
                   "UpperArm_L": (38,0,-12), "Forearm_L": (-46,0,0)}), (0,-0.04,0)),
        (16, pose({"Spine": (16,0,24), "Chest": (12,0,22), "UpperArm_R": (58,0,44), "Forearm_R": (-24,0,0),
                   "UpperArm_L": (44,0,-40), "Forearm_L": (-34,0,0)}), (0,-0.06,0)),
        (28, pose({}), (0,0,0)),
    ])
    create_action(arm_obj, "Plant", 28, [
        (1,  pose({"Spine": (8,0,0)}), (0,0,0)),
        (9,  pose({"Spine": (14,0,8), "UpperArm_L": (36,0,-22), "Forearm_L": (-66,0,0), "UpperArm_R": (42,0,28), "Forearm_R": (-76,0,0)}), (0,-0.04,0)),
        (18, pose({"Spine": (18,0,-10), "UpperArm_R": (56,0,12), "Forearm_R": (-16,0,0), "UpperArm_L": (24,0,-24), "Forearm_L": (-46,0,0)}), (0,-0.06,0)),
        (28, pose({"Spine": (8,0,0)}), (0,0,0)),
    ])
    create_action(arm_obj, "Fish_Cast", 34, [
        (1,  pose({"UpperArm_R": (26,0,28), "Forearm_R": (-34,0,0)}), (0,0,0)),
        (12, pose({"Spine": (-12,0,-10), "UpperArm_R": (128,0,10), "Forearm_R": (-28,0,0), "UpperArm_L": (44,0,-16), "Forearm_L": (-42,0,0)}), (0,0,0)),
        (22, pose({"Spine": (18,0,8), "UpperArm_R": (46,0,28), "Forearm_R": (-18,0,0), "UpperArm_L": (38,0,-20), "Forearm_L": (-32,0,0)}), (0,-0.04,0)),
        (34, pose({"Spine": (4,0,0), "UpperArm_R": (44,0,28), "Forearm_R": (-38,0,0), "UpperArm_L": (34,0,-18), "Forearm_L": (-52,0,0)}), (0,0,0)),
    ])
    create_action(arm_obj, "Fish_Idle", 60, [
        (1,  pose({"Spine": (4,0,0), "UpperArm_R": (44,0,28), "Forearm_R": (-38,0,0), "UpperArm_L": (34,0,-18), "Forearm_L": (-52,0,0)}), (0,0,0)),
        (30, pose({"Spine": (7,0,2), "UpperArm_R": (48,0,28), "Forearm_R": (-42,0,0), "UpperArm_L": (38,0,-18), "Forearm_L": (-56,0,0), "Head": (4,0,3)}), (0,-0.014,0)),
        (60, pose({"Spine": (4,0,0), "UpperArm_R": (44,0,28), "Forearm_R": (-38,0,0), "UpperArm_L": (34,0,-18), "Forearm_L": (-52,0,0)}), (0,0,0)),
    ])
    create_action(arm_obj, "Fish_Reel", 24, [
        (1,  pose({"Spine": (-10,0,0), "UpperArm_R": (54,0,26), "Forearm_R": (-44,0,0), "UpperArm_L": (42,0,-18), "Forearm_L": (-64,0,0)}), (0,-0.04,0)),
        (12, pose({"Spine": (-14,0,0), "UpperArm_R": (58,0,26), "Forearm_R": (-48,0,0), "UpperArm_L": (54,0,-22), "Forearm_L": (-86,0,0)}), (0,-0.05,0)),
        (24, pose({"Spine": (-10,0,0), "UpperArm_R": (54,0,26), "Forearm_R": (-44,0,0), "UpperArm_L": (42,0,-18), "Forearm_L": (-64,0,0)}), (0,-0.04,0)),
    ])
    create_action(arm_obj, "Wave", 40, [
        (1,  pose({}), (0,0,0)),
        (10, pose({"UpperArm_R": (132,0,10), "Forearm_R": (0,0,22), "Head": (0,0,-6)}), (0,0,0)),
        (18, pose({"UpperArm_R": (134,0,12), "Forearm_R": (0,0,-22), "Head": (0,0,4)}), (0,0,0)),
        (26, pose({"UpperArm_R": (132,0,10), "Forearm_R": (0,0,22), "Head": (0,0,-6)}), (0,0,0)),
        (40, pose({}), (0,0,0)),
    ])
    create_action(arm_obj, "Sit", 40, [
        (1,  pose({"Spine": (4,0,0), "Thigh_L": (86,0,6), "Shin_L": (-86,0,0), "Thigh_R": (86,0,-6), "Shin_R": (-86,0,0),
                   "UpperArm_L": (22,0,-28), "Forearm_L": (-48,0,0), "UpperArm_R": (22,0,28), "Forearm_R": (-48,0,0)}), (0,-0.38,0)),
        (20, pose({"Spine": (6,0,0), "Thigh_L": (86,0,6), "Shin_L": (-86,0,0), "Thigh_R": (86,0,-6), "Shin_R": (-86,0,0),
                   "UpperArm_L": (24,0,-28), "Forearm_L": (-52,0,0), "UpperArm_R": (24,0,28), "Forearm_R": (-52,0,0), "Head": (3,0,2)}), (0,-0.39,0)),
        (40, pose({"Spine": (4,0,0), "Thigh_L": (86,0,6), "Shin_L": (-86,0,0), "Thigh_R": (86,0,-6), "Shin_R": (-86,0,0),
                   "UpperArm_L": (22,0,-28), "Forearm_L": (-48,0,0), "UpperArm_R": (22,0,28), "Forearm_R": (-48,0,0)}), (0,-0.38,0)),
    ])


def run():
    col = clear_collection("Farmer_Human")
    for act in list(bpy.data.actions):
        if act.users == 0 or act.name in ("Idle","Walk","Run","Jump","Hoe","Water","Harvest","Scythe","Plant","Fish_Cast","Fish_Idle","Fish_Reel","Wave","Sit"):
            bpy.data.actions.remove(act, do_unlink=True)
    arm_obj = build_apose_armature(col)
    build_humano_meshes(arm_obj, col)
    build_animations_for_apose(arm_obj)
    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = False
    out = export_collection_glb("Farmer_Human", "farmer_human.glb", with_animation=True)
    # Mute NLA inside .blend preview so opening Blender shows the clean textbook A-pose!
    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = True
    for pb in arm_obj.pose.bones:
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)
    bpy.context.scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    print("Humano A-pose rig exported:", out)


if __name__ == "__main__":
    run()
