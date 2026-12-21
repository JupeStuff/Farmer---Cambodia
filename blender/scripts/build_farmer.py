import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from common_utils import (
    clear_collection, make_mat, make_obj, bm_box, bm_cyl, bm_sphere,
    bm_tube_along_points, export_collection_glb, BLEND_PATH
)


def _create_weighted_mesh(name, bm, mat, col, arm_obj, bone_weights_fn, uv_scale=2.0, compute_uv=True, smooth=True):
    obj = make_obj(name, bm, mat=mat, col=col, smooth=smooth, uv_scale=uv_scale, compute_uv=compute_uv)
    obj.parent = arm_obj
    mod = obj.modifiers.new("Armature", 'ARMATURE')
    mod.object = arm_obj

    vgroups = {}
    for v in obj.data.vertices:
        weights = bone_weights_fn(v.co)
        total = sum(w for _, w in weights if w > 1e-4)
        if total <= 1e-4:
            weights = [("Hips", 1.0)]
            total = 1.0
        for bname, w in weights:
            if w <= 1e-4:
                continue
            if bname not in vgroups:
                vgroups[bname] = obj.vertex_groups.new(name=bname)
            vgroups[bname].add([v.index], w / total, 'REPLACE')
    return obj


def _lerp(a, b, t):
    return max(0.0, min(1.0, (t - a) / (b - a))) if b != a else 0.0


def _gauss(x, mu, sigma):
    return math.exp(-0.5 * ((x - mu) / sigma) ** 2)


def build_armature(col):
    arm_data = bpy.data.armatures.new("FarmerArmature")
    arm_obj = bpy.data.objects.new("FarmerRig", arm_data)
    col.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='EDIT')

    eb = arm_data.edit_bones

    def add_bone(name, head, tail, parent=None, connect=False, roll=0.0):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        b.roll = roll
        if parent:
            b.parent = eb[parent]
            b.use_connect = connect
        return b

    # Character faces -Y in Blender (exports to +Z in Three.js)
    add_bone("Root", (0, 0, 0), (0, 0, 0.25))
    add_bone("Hips", (0, 0, 0.90), (0, 0, 1.02), "Root")
    add_bone("Spine", (0, 0, 1.02), (0, 0, 1.18), "Hips", True)
    add_bone("Chest", (0, 0, 1.18), (0, 0, 1.40), "Spine", True)
    add_bone("Neck", (0, 0, 1.40), (0, 0, 1.50), "Chest", True)
    add_bone("Head", (0, 0, 1.50), (0, 0, 1.73), "Neck", True)

    for side, sgn in (("L", 1.0), ("R", -1.0)):
        add_bone(f"Shoulder_{side}", (sgn * 0.05, 0, 1.37), (sgn * 0.185, 0, 1.37), "Chest")
        add_bone(f"UpperArm_{side}", (sgn * 0.185, 0, 1.37), (sgn * 0.245, 0.006, 1.12), f"Shoulder_{side}", True)
        add_bone(f"Forearm_{side}", (sgn * 0.245, 0.006, 1.12), (sgn * 0.275, -0.015, 0.87), f"UpperArm_{side}", True)
        add_bone(f"Hand_{side}", (sgn * 0.275, -0.015, 0.87), (sgn * 0.285, -0.024, 0.77), f"Forearm_{side}", True)

        add_bone(f"Thigh_{side}", (sgn * 0.095, 0, 0.90), (sgn * 0.095, -0.006, 0.49), "Hips")
        add_bone(f"Shin_{side}", (sgn * 0.095, -0.006, 0.49), (sgn * 0.095, 0.016, 0.10), f"Thigh_{side}", True)
        add_bone(f"Foot_{side}", (sgn * 0.095, 0.016, 0.10), (sgn * 0.095, -0.13, 0.03), f"Shin_{side}", True)
        add_bone(f"Toe_{side}", (sgn * 0.095, -0.13, 0.03), (sgn * 0.095, -0.21, 0.02), f"Foot_{side}", True)

    add_bone("ToolSocket_R", (-0.282, -0.035, 0.82), (-0.282, -0.20, 0.82), "Hand_R")
    bpy.ops.object.mode_set(mode='OBJECT')
    return arm_obj


def torso_weights(co):
    z = co.z
    if z < 0.99:
        t = _lerp(0.86, 0.99, z)
        return [("Hips", 1.0 - t), ("Spine", t)]
    if z < 1.17:
        t = _lerp(0.99, 1.17, z)
        return [("Spine", 1.0 - t), ("Chest", t)]
    if z < 1.40:
        ax = abs(co.x)
        if ax > 0.165:
            side = "L" if co.x > 0 else "R"
            t = _lerp(0.165, 0.23, ax)
            return [("Chest", 1.0 - t), (f"UpperArm_{side}", t * 0.8), (f"Shoulder_{side}", t * 0.2)]
        return [("Chest", 1.0)]
    t = _lerp(1.40, 1.47, z)
    return [("Chest", 1.0 - t), ("Neck", t)]


def leg_weights(side):
    def fn(co):
        z = co.z
        if z > 0.84:
            t = _lerp(0.84, 0.94, z)
            return [(f"Thigh_{side}", 1.0 - t), ("Hips", t)]
        if z > 0.44:
            t = _lerp(0.44, 0.54, z)
            return [(f"Shin_{side}", 1.0 - t), (f"Thigh_{side}", t)]
        if z > 0.08:
            t = _lerp(0.08, 0.15, z)
            return [(f"Foot_{side}", 1.0 - t), (f"Shin_{side}", t)]
        if co.y < -0.11:
            t = _lerp(-0.11, -0.15, co.y)
            return [(f"Foot_{side}", 1.0 - t), (f"Toe_{side}", t)]
        return [(f"Foot_{side}", 1.0)]
    return fn


def arm_weights(side):
    def fn(co):
        z = co.z
        if z > 1.32:
            t = _lerp(1.32, 1.40, z)
            return [(f"UpperArm_{side}", 1.0 - t * 0.55), (f"Shoulder_{side}", t * 0.55)]
        if z > 1.08:
            t = _lerp(1.08, 1.17, z)
            return [(f"Forearm_{side}", 1.0 - t), (f"UpperArm_{side}", t)]
        if z > 0.84:
            t = _lerp(0.84, 0.91, z)
            return [(f"Hand_{side}", 1.0 - t), (f"Forearm_{side}", t)]
        return [(f"Hand_{side}", 1.0)]
    return fn


def build_smooth_head_bm():
    """Creates a single seamless, realistically proportioned human head & neck mesh."""
    bm = bmesh.new()
    # Start from a high-resolution UV sphere centered at (0, 0, 1.605)
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=24, radius=1.0)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Base anatomical head proportions
        px = x * 0.095
        py = y * 0.112
        pz = z * 0.122

        # Taper lower face smoothly into jaw and chin
        if z < 0.0:
            t = min(1.0, -z)
            # Slightly narrower jaw towards chin
            jaw_narrow = 1.0 - 0.34 * (t ** 1.35)
            px *= jaw_narrow
            if y < 0:
                # Forward gentle chin contour
                py -= 0.012 * _gauss(z, -0.78, 0.22) * _gauss(x, 0.0, 0.38)
            else:
                # Tuck under back of skull smoothly
                py *= (1.0 - 0.24 * (t ** 1.2))
        else:
            # Slightly rounder cranium at top-back
            if y > 0:
                py += 0.012 * _gauss(z, 0.32, 0.38)

        # Gentle cheekbones (subtle, smooth — NO puffy spheres!)
        if y < -0.15:
            cheek = 0.008 * _gauss(z, -0.18, 0.20) * (_gauss(x, 0.50, 0.22) + _gauss(x, -0.50, 0.22))
            px += math.copysign(cheek * 0.65, x)
            py -= cheek

        # Subtle brow ridge & eye sockets
        if y < -0.25:
            front = min(1.0, (-y - 0.25) / 0.55)
            brow = 0.008 * _gauss(z, 0.16, 0.10) * _gauss(abs(x), 0.34, 0.26)
            socket = 0.013 * _gauss(z, 0.00, 0.11) * (_gauss(x, 0.36, 0.16) + _gauss(x, -0.36, 0.16))
            py += socket * front - brow * front

            # Smooth sculpted nose bridge & tip
            nose_bridge = 0.018 * _gauss(x, 0.0, 0.11) * _gauss(z, -0.04, 0.18)
            nose_tip = 0.022 * _gauss(x, 0.0, 0.12) * _gauss(z, -0.23, 0.09)
            nose_wing = 0.009 * _gauss(z, -0.27, 0.06) * (_gauss(x, 0.14, 0.07) + _gauss(x, -0.14, 0.07))
            py -= (nose_bridge + nose_tip + nose_wing) * front

            # Smooth subtle philtrum & lip mound
            mouth_mound = 0.010 * _gauss(x, 0.0, 0.22) * _gauss(z, -0.47, 0.10)
            mouth_crease = 0.005 * _gauss(x, 0.0, 0.20) * _gauss(z, -0.49, 0.03)
            py -= (mouth_mound - mouth_crease) * front

        v.co = Vector((px, py + 0.004, 1.608 + pz))

    # Seamless tapered neck
    neck_pts = [(0, 0.010, 1.385), (0, 0.006, 1.44), (0, 0.002, 1.495), (0, 0.000, 1.535)]
    bm_tube_along_points(bm, neck_pts, [(0.064, 0.058), (0.054, 0.052), (0.052, 0.050), (0.054, 0.054)], segs=18)

    # Subtle sculpted ears
    for sgn in (1.0, -1.0):
        bm_sphere(bm, 0.027, u=12, v=8, loc=(sgn * 0.094, 0.010, 1.592), scale=(0.35, 0.65, 1.15), rot=(0.06, 0, sgn * 0.12))

    return bm


def build_farmer_meshes(arm_obj, col):
    mat_skin = make_mat("Farmer_Skin", (0.70, 0.48, 0.33, 1), roughness=0.62, texture="skin_cambodian", subsurface=0.16)
    mat_lips = make_mat("Farmer_Lips", (0.46, 0.25, 0.20, 1), roughness=0.52)
    mat_eye = make_mat("Farmer_Eye", (0.94, 0.92, 0.89, 1), roughness=0.14, texture="eye_iris")
    mat_hair = make_mat("Farmer_Hair", (0.045, 0.036, 0.032, 1), roughness=0.54)
    mat_shirt = make_mat("Farmer_Shirt", (0.82, 0.77, 0.67, 1), roughness=0.90, texture="linen_shirt")
    mat_pants = make_mat("Farmer_Pants", (0.14, 0.20, 0.29, 1), roughness=0.92, texture="indigo_cloth")
    mat_krama = make_mat("Farmer_Krama", (0.58, 0.14, 0.12, 1), roughness=0.92, texture="krama_red", uv_scale=2.2)
    mat_leather = make_mat("Farmer_Leather", (0.20, 0.12, 0.07, 1), roughness=0.54)
    mat_sole = make_mat("Farmer_Sole", (0.07, 0.06, 0.06, 1), roughness=0.95)
    mat_brass = make_mat("Farmer_Brass", (0.68, 0.50, 0.22, 1), roughness=0.34, metallic=0.84)
    mat_hat = make_mat("Farmer_StrawHat", (0.74, 0.61, 0.36, 1), roughness=0.92, texture="straw_hat", double_sided=True)
    mat_hat_band = make_mat("Farmer_HatBand", (0.26, 0.17, 0.10, 1), roughness=0.90)

    # ---- 1. SHIRT / TORSO (seamless anatomical shoulders + rolled short sleeves) ----
    bm = bmesh.new()
    shirt_pts = [
        (0, 0.00, 0.955),
        (0, -0.004, 1.035),
        (0, -0.002, 1.14),
        (0, 0.002, 1.255),
        (0, 0.004, 1.345),
        (0, 0.004, 1.395),
        (0, 0.004, 1.422),
    ]
    shirt_rads = [
        (0.148, 0.106),
        (0.142, 0.102),
        (0.156, 0.112),
        (0.184, 0.122),
        (0.194, 0.114),
        (0.160, 0.098),
        (0.086, 0.074),
    ]
    bm_tube_along_points(bm, shirt_pts, shirt_rads, segs=24)

    # Tailored rolled short sleeves blended smoothly into upper shoulder (no pinched joints)
    for sgn in (1.0, -1.0):
        sl_pts = [
            (sgn * 0.145, 0.004, 1.352),
            (sgn * 0.192, 0.004, 1.335),
            (sgn * 0.218, 0.005, 1.280),
            (sgn * 0.232, 0.006, 1.215),
        ]
        bm_tube_along_points(bm, sl_pts, [0.072, 0.068, 0.062, 0.059], segs=16)
        bm_sphere(bm, 0.068, u=14, v=10, loc=(sgn * 0.184, 0.004, 1.345), scale=(1.02, 1.0, 0.96))
        # Crisp rolled sleeve cuff
        bm_cyl(bm, 0.064, 0.064, 0.030, 16, loc=(sgn * 0.233, 0.006, 1.214), rot=(0, sgn * 0.20, 0))
    # Subtle shirt front placket
    bm_box(bm, (0.038, 0.016, 0.34), loc=(0, -0.114, 1.185), bevel=0.004)
    _create_weighted_mesh("Farmer_Shirt", bm, mat_shirt, col, arm_obj, torso_weights, uv_scale=2.2)

    bm = bmesh.new()
    for bz in (1.08, 1.155, 1.23, 1.305):
        bm_cyl(bm, 0.0085, 0.0085, 0.010, 10, loc=(0, -0.122, bz), rot=(math.pi / 2, 0, 0))
    _create_weighted_mesh("Farmer_Buttons", bm, mat_brass, col, arm_obj, lambda co: [("Chest", 1.0)], uv_scale=4.0)

    # ---- 2. AUTHENTIC CAMBODIAN KRAMA SCARF (draped cleanly outside shirt) ----
    bm = bmesh.new()
    ring_pts = []
    for i in range(25):
        a = 2 * math.pi * i / 24
        ring_pts.append((math.sin(a) * 0.098, math.cos(a) * 0.088 + 0.004, 1.418 + math.sin(a * 2) * 0.008))
    bm_tube_along_points(bm, ring_pts, (0.030, 0.025), segs=12, cap_start=False, cap_end=False)
    # Two scarf tails sitting comfortably IN FRONT of the shirt chest (outside chest radius)
    tail_l = [(0.028, -0.115, 1.404), (0.036, -0.145, 1.335), (0.044, -0.150, 1.245), (0.050, -0.142, 1.145)]
    tail_r = [(-0.024, -0.115, 1.404), (-0.032, -0.143, 1.345), (-0.040, -0.148, 1.268), (-0.046, -0.140, 1.188)]
    bm_tube_along_points(bm, tail_l, [(0.026, 0.010), (0.035, 0.010), (0.038, 0.009), (0.036, 0.008)], segs=8)
    bm_tube_along_points(bm, tail_r, [(0.025, 0.010), (0.033, 0.010), (0.036, 0.009), (0.034, 0.008)], segs=8)
    _create_weighted_mesh("Farmer_Krama", bm, mat_krama, col, arm_obj,
                          lambda co: [("Chest", 0.78), ("Neck", 0.22)] if co.z > 1.39 else [("Chest", 1.0)],
                          uv_scale=2.6)

    # ---- 3. TROUSERS & MATCHED CONTOURED BELT ----
    bm = bmesh.new()
    pelvis_pts = [(0, 0, 0.84), (0, 0, 0.90), (0, 0, 0.962)]
    bm_tube_along_points(bm, pelvis_pts, [(0.156, 0.114), (0.154, 0.111), (0.149, 0.107)], segs=22)
    _create_weighted_mesh("Farmer_PelvisPants", bm, mat_pants, col, arm_obj, lambda co: [("Hips", 1.0)], uv_scale=2.4)

    for side, sgn in (("L", 1.0), ("R", -1.0)):
        bm = bmesh.new()
        leg_pts = [
            (sgn * 0.095, 0.0, 0.89),
            (sgn * 0.095, -0.005, 0.72),
            (sgn * 0.095, -0.010, 0.50),
            (sgn * 0.095, 0.006, 0.34),
            (sgn * 0.095, 0.015, 0.21),
        ]
        leg_rads = [(0.084, 0.086), (0.078, 0.080), (0.064, 0.068), (0.062, 0.065), (0.056, 0.058)]
        bm_tube_along_points(bm, leg_pts, leg_rads, segs=18)
        bm_cyl(bm, 0.062, 0.061, 0.034, 18, loc=(sgn * 0.095, 0.015, 0.205))
        _create_weighted_mesh(f"Farmer_Pants_{side}", bm, mat_pants, col, arm_obj, leg_weights(side), uv_scale=2.5)

    # Belt lofted cleanly around exact waist ellipse!
    bm = bmesh.new()
    bm_tube_along_points(bm, [(0, 0, 0.946), (0, 0, 0.986)], [(0.154, 0.112), (0.153, 0.111)], segs=24)
    _create_weighted_mesh("Farmer_Belt", bm, mat_leather, col, arm_obj, lambda co: [("Hips", 0.7), ("Spine", 0.3)], uv_scale=3.0)

    bm = bmesh.new()
    bm_box(bm, (0.058, 0.018, 0.048), loc=(0, -0.116, 0.966), bevel=0.005)
    _create_weighted_mesh("Farmer_Buckle", bm, mat_brass, col, arm_obj, lambda co: [("Hips", 0.7), ("Spine", 0.3)], uv_scale=4.0)

    # ---- 4. ANKLES & LEATHER BOOTS ----
    for side, sgn in (("L", 1.0), ("R", -1.0)):
        bm = bmesh.new()
        bm_tube_along_points(bm, [(sgn * 0.095, 0.016, 0.21), (sgn * 0.095, 0.018, 0.135)], [0.045, 0.044], segs=14)
        _create_weighted_mesh(f"Farmer_Ankle_{side}", bm, mat_skin, col, arm_obj, leg_weights(side), uv_scale=2.5)

        bm = bmesh.new()
        bm_cyl(bm, 0.052, 0.054, 0.105, 16, loc=(sgn * 0.095, 0.015, 0.102))
        bm_sphere(bm, 0.055, u=14, v=10, loc=(sgn * 0.095, -0.050, 0.056), scale=(0.94, 1.85, 0.72))
        bm_box(bm, (0.092, 0.088, 0.066), loc=(sgn * 0.095, -0.015, 0.056), bevel=0.018)
        _create_weighted_mesh(f"Farmer_Boot_{side}", bm, mat_leather, col, arm_obj, leg_weights(side), uv_scale=3.0)

        bm = bmesh.new()
        bm_box(bm, (0.104, 0.232, 0.025), loc=(sgn * 0.095, -0.054, 0.0125), bevel=0.008)
        _create_weighted_mesh(f"Farmer_Sole_{side}", bm, mat_sole, col, arm_obj, leg_weights(side), uv_scale=4.0)

    # ---- 5. ARMS, FOREARMS & ARTICULATED HANDS ----
    for side, sgn in (("L", 1.0), ("R", -1.0)):
        bm = bmesh.new()
        arm_pts = [
            (sgn * 0.232, 0.006, 1.22),
            (sgn * 0.246, 0.006, 1.12),
            (sgn * 0.264, -0.006, 1.00),
            (sgn * 0.275, -0.015, 0.88),
        ]
        bm_tube_along_points(bm, arm_pts, [0.046, 0.044, 0.040, 0.031], segs=16)
        bm_sphere(bm, 0.036, u=12, v=8, loc=(sgn * 0.280, -0.019, 0.840), scale=(0.66, 1.02, 1.25))
        bm_tube_along_points(bm, [(sgn * 0.266, -0.042, 0.858), (sgn * 0.256, -0.064, 0.824)], [0.013, 0.010], segs=8)
        for fi, fy in enumerate((-0.035, -0.022, -0.009, 0.004)):
            flen = 0.064 if fi in (1, 2) else (0.056 if fi == 0 else 0.048)
            bm_tube_along_points(bm, [
                (sgn * 0.282, fy, 0.810),
                (sgn * 0.276, fy - 0.005, 0.810 - flen * 0.55),
                (sgn * 0.268, fy - 0.008, 0.810 - flen),
            ], [0.0098, 0.0085, 0.0070], segs=8)
        _create_weighted_mesh(f"Farmer_Arm_{side}", bm, mat_skin, col, arm_obj, arm_weights(side), uv_scale=2.5)

    # ---- 6. SEAMLESS REALISTIC HUMAN HEAD & FACE ----
    bm_head = build_smooth_head_bm()
    _create_weighted_mesh("Farmer_Head", bm_head, mat_skin, col, arm_obj,
                          lambda co: [("Neck", 1.0 - _lerp(1.45, 1.52, co.z)), ("Head", _lerp(1.45, 1.52, co.z))],
                          uv_scale=2.0)

    # Subtle natural lips seated cleanly on front of face contour
    bm = bmesh.new()
    bm_sphere(bm, 0.023, u=14, v=8, loc=(0, -0.104, 1.552), scale=(1.15, 0.42, 0.24))
    bm_sphere(bm, 0.021, u=14, v=8, loc=(0, -0.103, 1.545), scale=(1.06, 0.42, 0.26))
    _create_weighted_mesh("Farmer_Lips", bm, mat_lips, col, arm_obj, lambda co: [("Head", 1.0)], uv_scale=4.0)

    # Realistic properly-sized recessed eyes with crisp dark amber iris UV
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    for sgn in (1.0, -1.0):
        cx, cy, cz = sgn * 0.033, -0.088, 1.608
        res = bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=10, radius=0.0135,
                                        matrix=Matrix.Translation((cx, cy, cz)))
        for v in res["verts"]:
            for loop in v.link_loops:
                dx = (v.co.x - cx) / 0.0135
                dz = (v.co.z - cz) / 0.0135
                if v.co.y < cy:
                    loop[uv_layer].uv = (0.5 + dx * 0.45, 0.5 + dz * 0.45)
                else:
                    loop[uv_layer].uv = (0.04, 0.04)
    _create_weighted_mesh("Farmer_Eyes", bm, mat_eye, col, arm_obj, lambda co: [("Head", 1.0)], compute_uv=False)

    # Eyebrows placed cleanly proud of the brow ridge
    bm = bmesh.new()
    for sgn in (1.0, -1.0):
        bm_tube_along_points(bm, [
            (sgn * 0.014, -0.104, 1.630),
            (sgn * 0.034, -0.103, 1.634),
            (sgn * 0.055, -0.090, 1.628),
        ], [0.0045, 0.0052, 0.0036], segs=6)
    # Smooth sculpted hair cap hugging the skull
    bm_sphere(bm, 0.104, u=24, v=16, loc=(0, 0.018, 1.630), scale=(0.94, 1.12, 1.05))
    bm_sphere(bm, 0.080, u=16, v=12, loc=(0, 0.072, 1.568), scale=(0.96, 0.62, 1.02))
    # Soft side-swept front bangs
    for i, ang in enumerate((-0.72, -0.44, -0.18, 0.10, 0.38, 0.64)):
        hx = math.sin(ang) * 0.086
        hy = -math.cos(ang) * 0.092 + 0.010
        bm_tube_along_points(bm, [
            (hx * 0.80, hy * 0.70, 1.700),
            (hx * 0.96, hy - 0.004, 1.668),
            (hx * 1.02, hy - 0.008, 1.648),
        ], [0.019, 0.016, 0.008], segs=8)
    _create_weighted_mesh("Farmer_Hair", bm, mat_hair, col, arm_obj, lambda co: [("Head", 1.0)], uv_scale=3.0)

    # ---- 7. TRADITIONAL WOVEN CAMBODIAN PALM-LEAF HAT (raised slightly so face shines!) ----
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    segs = 32
    rings_spec = [
        (0.010, 1.855),
        (0.060, 1.828),
        (0.118, 1.786),
        (0.178, 1.742),
        (0.246, 1.708),
        (0.308, 1.688),
        (0.340, 1.682),
    ]
    ring_verts = []
    for r, hz in rings_spec:
        rv = []
        for s in range(segs):
            a = 2 * math.pi * s / segs
            rv.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r + 0.022, hz)))
        ring_verts.append(rv)
    for ri in range(len(ring_verts) - 1):
        r0, r1 = ring_verts[ri], ring_verts[ri + 1]
        for s in range(segs):
            s2 = (s + 1) % segs
            f = bm.faces.new((r0[s], r0[s2], r1[s2], r1[s]))
            for loop in f.loops:
                vco = loop.vert.co
                loop[uv_layer].uv = (0.5 + vco.x * 1.38, 0.5 + (vco.y - 0.022) * 1.38)
    apex = bm.verts.new((0, 0.022, 1.860))
    for s in range(segs):
        s2 = (s + 1) % segs
        f = bm.faces.new((apex, ring_verts[0][s2], ring_verts[0][s]))
        for loop in f.loops:
            loop[uv_layer].uv = (0.5 + loop.vert.co.x * 1.38, 0.5 + (loop.vert.co.y - 0.022) * 1.38)
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.008)
    _create_weighted_mesh("Farmer_StrawHat", bm, mat_hat, col, arm_obj, lambda co: [("Head", 1.0)], compute_uv=False)

    bm = bmesh.new()
    rim_pts = [(math.cos(2 * math.pi * i / 32) * 0.340, math.sin(2 * math.pi * i / 32) * 0.340 + 0.022, 1.682) for i in range(33)]
    bm_tube_along_points(bm, rim_pts, 0.0075, segs=8, cap_start=False, cap_end=False)
    band_pts = [(math.cos(2 * math.pi * i / 24) * 0.118, math.sin(2 * math.pi * i / 24) * 0.118 + 0.022, 1.755) for i in range(25)]
    bm_tube_along_points(bm, band_pts, 0.010, segs=6, cap_start=False, cap_end=False)
    _create_weighted_mesh("Farmer_HatTrim", bm, mat_hat_band, col, arm_obj, lambda co: [("Head", 1.0)], uv_scale=4.0)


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


def build_all_animations(arm_obj):
    if arm_obj.animation_data:
        for tr in list(arm_obj.animation_data.nla_tracks):
            arm_obj.animation_data.nla_tracks.remove(tr)

    # Ensure Idle keyframes ALL major bones back to neutral standing pose (crucial for Three.js cross-fades!)
    neutral_legs = {
        "Hips": (0,0,0), "Spine": (0,0,0), "Thigh_L": (0,0,0), "Shin_L": (0,0,0), "Foot_L": (0,0,0),
        "Thigh_R": (0,0,0), "Shin_R": (0,0,0), "Foot_R": (0,0,0), "Hand_L": (0,0,0), "Hand_R": (0,0,0),
    }
    def with_neutral(d):
        out = dict(neutral_legs)
        out.update(d)
        return out

    create_action(arm_obj, "Idle", 60, [
        (1,  with_neutral({"Chest": (0,0,0), "Head": (0,0,0), "UpperArm_L": (0,0,4), "UpperArm_R": (0,0,-4), "Forearm_L": (-8,0,0), "Forearm_R": (-8,0,0)}), (0,0,0)),
        (16, with_neutral({"Chest": (-2,0,0), "Head": (2,0,3), "UpperArm_L": (2,0,6), "UpperArm_R": (2,0,-6), "Forearm_L": (-11,0,0), "Forearm_R": (-11,0,0)}), (0,0.012,0)),
        (31, with_neutral({"Chest": (0,0,0), "Head": (0,0,0), "UpperArm_L": (0,0,4), "UpperArm_R": (0,0,-4), "Forearm_L": (-8,0,0), "Forearm_R": (-8,0,0)}), (0,0,0)),
        (46, with_neutral({"Chest": (-2,0,0), "Head": (1,0,-3), "UpperArm_L": (-2,0,6), "UpperArm_R": (-2,0,-6), "Forearm_L": (-11,0,0), "Forearm_R": (-11,0,0)}), (0,0.012,0)),
        (60, with_neutral({"Chest": (0,0,0), "Head": (0,0,0), "UpperArm_L": (0,0,4), "UpperArm_R": (0,0,-4), "Forearm_L": (-8,0,0), "Forearm_R": (-8,0,0)}), (0,0,0)),
    ])
    create_action(arm_obj, "Walk", 32, [
        (1,  {"Hips": (0,0,-4), "Chest": (4,0,5), "Thigh_L": (28,0,0), "Shin_L": (-8,0,0), "Foot_L": (-12,0,0),
              "Thigh_R": (-24,0,0), "Shin_R": (-28,0,0), "Foot_R": (16,0,0),
              "UpperArm_L": (-24,0,4), "Forearm_L": (-22,0,0), "UpperArm_R": (26,0,-4), "Forearm_R": (-12,0,0)}, (0,0.00,0)),
        (9,  {"Hips": (0,0,0), "Chest": (3,0,0), "Thigh_L": (4,0,0), "Shin_L": (-14,0,0),
              "Thigh_R": (6,0,0), "Shin_R": (-42,0,0),
              "UpperArm_L": (0,0,4), "Forearm_L": (-16,0,0), "UpperArm_R": (0,0,-4), "Forearm_R": (-16,0,0)}, (0,-0.032,0)),
        (17, {"Hips": (0,0,4), "Chest": (4,0,-5), "Thigh_R": (28,0,0), "Shin_R": (-8,0,0), "Foot_R": (-12,0,0),
              "Thigh_L": (-24,0,0), "Shin_L": (-28,0,0), "Foot_L": (16,0,0),
              "UpperArm_R": (-24,0,-4), "Forearm_R": (-22,0,0), "UpperArm_L": (26,0,4), "Forearm_L": (-12,0,0)}, (0,0.00,0)),
        (25, {"Hips": (0,0,0), "Chest": (3,0,0), "Thigh_R": (4,0,0), "Shin_R": (-14,0,0),
              "Thigh_L": (6,0,0), "Shin_L": (-42,0,0),
              "UpperArm_R": (0,0,-4), "Forearm_R": (-16,0,0), "UpperArm_L": (0,0,4), "Forearm_L": (-16,0,0)}, (0,-0.032,0)),
        (32, {"Hips": (0,0,-4), "Chest": (4,0,5), "Thigh_L": (28,0,0), "Shin_L": (-8,0,0), "Foot_L": (-12,0,0),
              "Thigh_R": (-24,0,0), "Shin_R": (-28,0,0), "Foot_R": (16,0,0),
              "UpperArm_L": (-24,0,4), "Forearm_L": (-22,0,0), "UpperArm_R": (26,0,-4), "Forearm_R": (-12,0,0)}, (0,0.00,0)),
    ])
    create_action(arm_obj, "Run", 20, [
        (1,  {"Spine": (10,0,0), "Chest": (8,0,8), "Thigh_L": (46,0,0), "Shin_L": (-16,0,0),
              "Thigh_R": (-38,0,0), "Shin_R": (-62,0,0),
              "UpperArm_L": (-42,0,8), "Forearm_L": (-78,0,0), "UpperArm_R": (42,0,-8), "Forearm_R": (-68,0,0)}, (0,0.04,0)),
        (6,  {"Spine": (12,0,0), "Chest": (8,0,0), "Thigh_L": (10,0,0), "Shin_L": (-26,0,0),
              "Thigh_R": (14,0,0), "Shin_R": (-78,0,0),
              "UpperArm_L": (0,0,8), "Forearm_L": (-74,0,0), "UpperArm_R": (0,0,-8), "Forearm_R": (-74,0,0)}, (0,-0.045,0)),
        (11, {"Spine": (10,0,0), "Chest": (8,0,-8), "Thigh_R": (46,0,0), "Shin_R": (-16,0,0),
              "Thigh_L": (-38,0,0), "Shin_L": (-62,0,0),
              "UpperArm_R": (-42,0,-8), "Forearm_R": (-78,0,0), "UpperArm_L": (42,0,8), "Forearm_L": (-68,0,0)}, (0,0.04,0)),
        (16, {"Spine": (12,0,0), "Chest": (8,0,0), "Thigh_R": (10,0,0), "Shin_R": (-26,0,0),
              "Thigh_L": (14,0,0), "Shin_L": (-78,0,0),
              "UpperArm_R": (0,0,-8), "Forearm_R": (-74,0,0), "UpperArm_L": (0,0,8), "Forearm_L": (-74,0,0)}, (0,-0.045,0)),
        (20, {"Spine": (10,0,0), "Chest": (8,0,8), "Thigh_L": (46,0,0), "Shin_L": (-16,0,0),
              "Thigh_R": (-38,0,0), "Shin_R": (-62,0,0),
              "UpperArm_L": (-42,0,8), "Forearm_L": (-78,0,0), "UpperArm_R": (42,0,-8), "Forearm_R": (-68,0,0)}, (0,0.04,0)),
    ])
    create_action(arm_obj, "Jump", 30, [
        (1,  {"Spine": (0,0,0), "Thigh_L": (0,0,0), "Thigh_R": (0,0,0)}, (0,0,0)),
        (7,  {"Spine": (18,0,0), "Thigh_L": (38,0,0), "Shin_L": (-58,0,0), "Thigh_R": (38,0,0), "Shin_R": (-58,0,0),
              "UpperArm_L": (-28,0,12), "UpperArm_R": (-28,0,-12)}, (0,-0.16,0)),
        (15, {"Spine": (-6,0,0), "Thigh_L": (24,0,0), "Shin_L": (-42,0,0), "Thigh_R": (-16,0,0), "Shin_R": (-32,0,0),
              "UpperArm_L": (68,0,22), "UpperArm_R": (68,0,-22), "Forearm_L": (-28,0,0), "Forearm_R": (-28,0,0)}, (0,0.22,0)),
        (23, {"Spine": (16,0,0), "Thigh_L": (34,0,0), "Shin_L": (-48,0,0), "Thigh_R": (34,0,0), "Shin_R": (-48,0,0),
              "UpperArm_L": (12,0,10), "UpperArm_R": (12,0,-10)}, (0,-0.12,0)),
        (30, {"Spine": (0,0,0), "Thigh_L": (0,0,0), "Thigh_R": (0,0,0)}, (0,0,0)),
    ])
    create_action(arm_obj, "Hoe", 30, [
        (1,  {"Chest": (0,0,0), "UpperArm_R": (15,0,-8), "Forearm_R": (-25,0,0), "UpperArm_L": (15,0,8), "Forearm_L": (-25,0,0)}, (0,0,0)),
        (10, {"Spine": (-8,0,0), "Chest": (-12,0,-10), "UpperArm_R": (125,0,-14), "Forearm_R": (-42,0,0),
              "UpperArm_L": (118,0,16), "Forearm_L": (-46,0,0), "Head": (-10,0,0)}, (0,0,0)),
        (17, {"Spine": (24,0,0), "Chest": (18,0,12), "UpperArm_R": (38,0,-8), "Forearm_R": (-16,0,0),
              "UpperArm_L": (34,0,12), "Forearm_L": (-22,0,0), "Thigh_L": (22,0,0), "Shin_L": (-24,0,0),
              "Thigh_R": (14,0,0), "Shin_R": (-18,0,0), "Head": (18,0,0)}, (0,-0.08,0)),
        (30, {"Chest": (0,0,0), "UpperArm_R": (15,0,-8), "Forearm_R": (-25,0,0), "UpperArm_L": (15,0,8), "Forearm_L": (-25,0,0)}, (0,0,0)),
    ])
    create_action(arm_obj, "Water", 48, [
        (1,  {"Spine": (12,0,0), "UpperArm_R": (48,0,-10), "Forearm_R": (-40,0,0), "Hand_R": (-18,0,0), "UpperArm_L": (12,0,10)}, (0,-0.02,0)),
        (14, {"Spine": (14,0,10), "UpperArm_R": (54,0,-20), "Forearm_R": (-45,0,0), "Hand_R": (-24,0,0), "Head": (12,0,10)}, (0,-0.03,0)),
        (32, {"Spine": (14,0,-10), "UpperArm_R": (54,0,4), "Forearm_R": (-45,0,0), "Hand_R": (-24,0,0), "Head": (12,0,-10)}, (0,-0.03,0)),
        (48, {"Spine": (12,0,0), "UpperArm_R": (48,0,-10), "Forearm_R": (-40,0,0), "Hand_R": (-18,0,0), "UpperArm_L": (12,0,10)}, (0,-0.02,0)),
    ])
    create_action(arm_obj, "Harvest", 32, [
        (1,  {"Spine": (0,0,0)}, (0,0,0)),
        (11, {"Spine": (32,0,0), "Chest": (18,0,0), "Thigh_L": (48,0,0), "Shin_L": (-68,0,0), "Thigh_R": (48,0,0), "Shin_R": (-68,0,0),
              "UpperArm_R": (66,0,-12), "Forearm_R": (-28,0,0), "UpperArm_L": (64,0,12), "Forearm_L": (-30,0,0), "Head": (12,0,0)}, (0,-0.22,0)),
        (20, {"Spine": (16,0,0), "UpperArm_R": (52,0,-18), "Forearm_R": (-64,0,0), "UpperArm_L": (52,0,18), "Forearm_L": (-64,0,0)}, (0,-0.08,0)),
        (32, {"Spine": (0,0,0)}, (0,0,0)),
    ])
    create_action(arm_obj, "Scythe", 28, [
        (1,  {"Chest": (0,0,0)}, (0,0,0)),
        (8,  {"Spine": (10,0,-24), "Chest": (6,0,-22), "UpperArm_R": (45,0,-48), "Forearm_R": (-32,0,0),
              "UpperArm_L": (38,0,28), "Forearm_L": (-48,0,0)}, (0,-0.04,0)),
        (16, {"Spine": (16,0,28), "Chest": (12,0,24), "UpperArm_R": (58,0,24), "Forearm_R": (-24,0,0),
              "UpperArm_L": (44,0,-18), "Forearm_L": (-36,0,0)}, (0,-0.06,0)),
        (28, {"Chest": (0,0,0)}, (0,0,0)),
    ])
    create_action(arm_obj, "Plant", 28, [
        (1,  {"Spine": (8,0,0)}, (0,0,0)),
        (9,  {"Spine": (14,0,8), "UpperArm_L": (36,0,18), "Forearm_L": (-68,0,0), "UpperArm_R": (42,0,8), "Forearm_R": (-78,0,0)}, (0,-0.04,0)),
        (18, {"Spine": (18,0,-10), "UpperArm_R": (58,0,-28), "Forearm_R": (-16,0,0), "UpperArm_L": (24,0,14), "Forearm_L": (-46,0,0)}, (0,-0.06,0)),
        (28, {"Spine": (8,0,0)}, (0,0,0)),
    ])
    create_action(arm_obj, "Fish_Cast", 34, [
        (1,  {"UpperArm_R": (28,0,-8), "Forearm_R": (-34,0,0)}, (0,0,0)),
        (12, {"Spine": (-12,0,-10), "UpperArm_R": (132,0,-18), "Forearm_R": (-28,0,0), "UpperArm_L": (44,0,18), "Forearm_L": (-42,0,0)}, (0,0,0)),
        (22, {"Spine": (18,0,8), "UpperArm_R": (48,0,-8), "Forearm_R": (-18,0,0), "UpperArm_L": (38,0,12), "Forearm_L": (-32,0,0)}, (0,-0.04,0)),
        (34, {"Spine": (4,0,0), "UpperArm_R": (44,0,-8), "Forearm_R": (-38,0,0), "UpperArm_L": (34,0,16), "Forearm_L": (-52,0,0)}, (0,0,0)),
    ])
    create_action(arm_obj, "Fish_Idle", 60, [
        (1,  {"Spine": (4,0,0), "UpperArm_R": (44,0,-8), "Forearm_R": (-38,0,0), "UpperArm_L": (34,0,16), "Forearm_L": (-52,0,0)}, (0,0,0)),
        (30, {"Spine": (7,0,2), "UpperArm_R": (48,0,-8), "Forearm_R": (-42,0,0), "UpperArm_L": (38,0,16), "Forearm_L": (-56,0,0), "Head": (4,0,3)}, (0,-0.015,0)),
        (60, {"Spine": (4,0,0), "UpperArm_R": (44,0,-8), "Forearm_R": (-38,0,0), "UpperArm_L": (34,0,16), "Forearm_L": (-52,0,0)}, (0,0,0)),
    ])
    create_action(arm_obj, "Fish_Reel", 24, [
        (1,  {"Spine": (-10,0,0), "UpperArm_R": (56,0,-10), "Forearm_R": (-44,0,0), "UpperArm_L": (42,0,18), "Forearm_L": (-64,0,0)}, (0,-0.04,0)),
        (12, {"Spine": (-14,0,0), "UpperArm_R": (60,0,-10), "Forearm_R": (-48,0,0), "UpperArm_L": (54,0,14), "Forearm_L": (-88,0,0)}, (0,-0.05,0)),
        (24, {"Spine": (-10,0,0), "UpperArm_R": (56,0,-10), "Forearm_R": (-44,0,0), "UpperArm_L": (42,0,18), "Forearm_L": (-64,0,0)}, (0,-0.04,0)),
    ])
    create_action(arm_obj, "Wave", 40, [
        (1,  {"UpperArm_R": (0,0,-4), "Forearm_R": (-8,0,0)}, (0,0,0)),
        (10, {"UpperArm_R": (140,0,-24), "Forearm_R": (0,0,22), "Head": (0,0,-6)}, (0,0,0)),
        (18, {"UpperArm_R": (142,0,-22), "Forearm_R": (0,0,-22), "Head": (0,0,4)}, (0,0,0)),
        (26, {"UpperArm_R": (140,0,-24), "Forearm_R": (0,0,22), "Head": (0,0,-6)}, (0,0,0)),
        (40, {"UpperArm_R": (0,0,-4), "Forearm_R": (-8,0,0)}, (0,0,0)),
    ])
    create_action(arm_obj, "Sit", 40, [
        (1,  {"Spine": (4,0,0), "Thigh_L": (86,0,6), "Shin_L": (-86,0,0), "Thigh_R": (86,0,-6), "Shin_R": (-86,0,0),
              "UpperArm_L": (22,0,10), "Forearm_L": (-48,0,0), "UpperArm_R": (22,0,-10), "Forearm_R": (-48,0,0)}, (0,-0.38,0)),
        (20, {"Spine": (6,0,0), "Thigh_L": (86,0,6), "Shin_L": (-86,0,0), "Thigh_R": (86,0,-6), "Shin_R": (-86,0,0),
              "UpperArm_L": (24,0,10), "Forearm_L": (-52,0,0), "UpperArm_R": (24,0,-10), "Forearm_R": (-52,0,0), "Head": (3,0,2)}, (0,-0.39,0)),
        (40, {"Spine": (4,0,0), "Thigh_L": (86,0,6), "Shin_L": (-86,0,0), "Thigh_R": (86,0,-6), "Shin_R": (-86,0,0),
              "UpperArm_L": (22,0,10), "Forearm_L": (-48,0,0), "UpperArm_R": (22,0,-10), "Forearm_R": (-48,0,0)}, (0,-0.38,0)),
    ])

    # Leave Pose cleanly reset to rest stance for inspection
    for pb in arm_obj.pose.bones:
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)


def run():
    col = clear_collection("Farmer_Human")
    for act in list(bpy.data.actions):
        if act.users == 0 or act.name in ("Idle","Walk","Run","Jump","Hoe","Water","Harvest","Scythe","Plant","Fish_Cast","Fish_Idle","Fish_Reel","Wave","Sit"):
            bpy.data.actions.remove(act, do_unlink=True)
    arm_obj = build_armature(col)
    build_farmer_meshes(arm_obj, col)
    build_all_animations(arm_obj)
    # Mute Sit while saving/inspecting? No, reset pose cleanly via rest-pose check on frame 0
    bpy.context.scene.frame_set(0)
    # Export with ALL tracks present (glTF exports every NLA strip cleanly as separate clips),
    # then mute all except Idle so Blender viewport previews standing hero!
    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = False
    out = export_collection_glb("Farmer_Human", "farmer_human.glb", with_animation=True)
    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = (tr.name != "Idle")
    bpy.context.scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    print(f"Farmer v3 rebuilt & exported: {out}")


if __name__ == "__main__":
    run()
