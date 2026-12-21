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


def _add_curved_blade(bm, origin, dir_vec, length, width, arch_h, droop, segs=6, v_fold=0.04):
    """Builds a real sculpted curved leaf blade with center vein V-fold & tapering tip."""
    d = dir_vec.normalized()
    up = Vector((0, 0, 1))
    side = d.cross(up)
    if side.length < 1e-4:
        side = Vector((1, 0, 0))
    else:
        side.normalize()

    rings = []
    for i in range(segs + 1):
        t = i / segs
        # Natural graceful arch then gravity droop
        z = math.sin(t * math.pi * 0.72) * arch_h - (t ** 2.2) * droop
        center = origin + d * (t * length) + Vector((0, 0, z))
        # Realistic tapered leaf width (broad mid-blade, sharp tip)
        w = width * math.sin(max(0.08, t) * math.pi * 0.96) * (1.0 - 0.15 * t)
        if i == segs:
            w = 0.004
        left = bm.verts.new(center - side * w + Vector((0, 0, v_fold * w)))
        mid = bm.verts.new(center - Vector((0, 0, v_fold * w * 0.35)))
        right = bm.verts.new(center + side * w + Vector((0, 0, v_fold * w)))
        rings.append((left, mid, right))

    for i in range(segs):
        l0, m0, r0 = rings[i]
        l1, m1, r1 = rings[i + 1]
        bm.faces.new((l0, m0, m1, l1))
        bm.faces.new((m0, r0, r1, m1))


def _mats():
    return {
        "palm_bark": make_mat("R_PalmBark", (0.31, 0.23, 0.17, 1), roughness=0.94, texture="palm_bark"),
        "palm_leaf": make_mat("R_PalmLeaf", (0.14, 0.33, 0.12, 1), roughness=0.68, double_sided=True, subsurface=0.14),
        "palm_stem": make_mat("R_PalmStem", (0.28, 0.34, 0.16, 1), roughness=0.82),
        "palm_fruit": make_mat("R_PalmFruit", (0.16, 0.10, 0.07, 1), roughness=0.52),
        "banana_stem": make_mat("R_BananaStem", (0.30, 0.42, 0.19, 1), roughness=0.78),
        "banana_leaf": make_mat("R_BananaLeaf", (0.17, 0.44, 0.14, 1), roughness=0.56, double_sided=True, subsurface=0.18),
        "banana_fruit": make_mat("R_BananaFruit", (0.68, 0.64, 0.18, 1), roughness=0.55),
        "banana_bud": make_mat("R_BananaBud", (0.42, 0.12, 0.18, 1), roughness=0.62),
        "rice_stalk": make_mat("R_RiceStalk", (0.38, 0.48, 0.19, 1), roughness=0.78, double_sided=True),
        "rice_gold": make_mat("R_RiceGold", (0.80, 0.62, 0.20, 1), roughness=0.74),
        "lotus_pad": make_mat("R_LotusPad", (0.13, 0.34, 0.15, 1), roughness=0.54, double_sided=True, subsurface=0.12),
        "lotus_pink": make_mat("R_LotusPink", (0.90, 0.44, 0.58, 1), roughness=0.44, double_sided=True, subsurface=0.22),
        "lotus_tip": make_mat("R_LotusCenter", (0.86, 0.68, 0.22, 1), roughness=0.65),
        "cow_coat": make_mat("R_CowCoat", (0.58, 0.46, 0.36, 1), roughness=0.88),
        "cow_dark": make_mat("R_CowDark", (0.28, 0.21, 0.16, 1), roughness=0.86),
        "horn": make_mat("R_Horn", (0.16, 0.14, 0.12, 1), roughness=0.44),
        "hoof": make_mat("R_Hoof", (0.10, 0.09, 0.08, 1), roughness=0.65),
        "chicken_body": make_mat("R_ChickenBody", (0.76, 0.48, 0.26, 1), roughness=0.86),
        "chicken_dark": make_mat("R_ChickenDark", (0.18, 0.13, 0.10, 1), roughness=0.78),
        "comb": make_mat("R_Comb", (0.72, 0.12, 0.10, 1), roughness=0.55),
        "beak": make_mat("R_Beak", (0.82, 0.58, 0.16, 1), roughness=0.52),
    }


def build_realistic_sugar_palm(m):
    """Authentic Cambodian Sugar Palm (Thnot) with exposed roots, ringed trunk & real fan-frond leaflets!"""
    col = clear_collection("P_SugarPalm")
    bm_tr, bm_st, bm_lf, bm_fr = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    # Tall gently leaning ringed trunk with flared root base
    pts, rads = [], []
    for i in range(14):
        t = i / 13.0
        pts.append((math.sin(t * 2.2) * 0.26, math.cos(t * 1.4) * 0.10, t * 4.4))
        flare = 0.12 * math.exp(-t * 9.0)
        rads.append(0.18 - 0.07 * t + flare)
    bm_tube_along_points(bm_tr, pts, rads, segs=12)

    # Ring ridges along trunk for authentic bark silhouette
    for i in range(1, 13):
        p = pts[i]
        r = rads[i] + 0.018
        bm_cyl(bm_tr, r, r * 0.92, 0.08, 12, loc=p)

    top = Vector(pts[-1])
    # Hanging dark palm fruit clusters beneath crown
    for a in (0.3, 2.3, 4.3):
        for off in (-0.06, 0.0, 0.06):
            bm_sphere(bm_fr, 0.085, u=8, v=6, loc=(top.x + math.cos(a) * 0.24 + off, top.y + math.sin(a) * 0.24, top.z - 0.22 - abs(off)))

    # 16 real radiating fan-palm fronds (petiole + 7 pointed fan leaflets each!)
    for i in range(16):
        tier = i % 3
        ang = (2 * math.pi * i / 16) + tier * 0.12
        pitch_up = 0.42 if tier == 0 else (0.14 if tier == 1 else -0.18)
        ca, sa = math.cos(ang), math.sin(ang)
        pet_len = 0.85 + tier * 0.16
        tip = Vector((top.x + ca * pet_len, top.y + sa * pet_len, top.z + pitch_up * 0.95 - 0.08))
        mid = Vector((top.x + ca * pet_len * 0.5, top.y + sa * pet_len * 0.5, top.z + pitch_up * 0.72 + 0.12))
        bm_tube_along_points(bm_st, [top, mid, tip], [0.036, 0.024, 0.016], segs=5)

        # True fan of 9 sculpted pointed palm blades!
        for j in range(9):
            fan_a = ang + (j - 4) * 0.21
            bdir = Vector((math.cos(fan_a), math.sin(fan_a), pitch_up * 0.35 - 0.12))
            _add_curved_blade(bm_lf, tip, bdir, length=0.72 - abs(j - 4) * 0.05, width=0.075, arch_h=0.14, droop=0.38, segs=5, v_fold=0.18)

    make_obj("Palm_Trunk", bm_tr, m["palm_bark"], col, uv_scale=1.5)
    make_obj("Palm_Stems", bm_st, m["palm_stem"], col)
    make_obj("Palm_Fronds", bm_lf, m["palm_leaf"], col)
    make_obj("Palm_Fruit", bm_fr, m["palm_fruit"], col)
    return export_collection_glb("P_SugarPalm", "sugar_palm.glb")


def build_realistic_banana_tree(m):
    """Lush Cambodian Banana Plant with real arched split broad leaves + hanging fruit bunch!"""
    col = clear_collection("P_BananaTree")
    bm_st, bm_lf, bm_fr, bm_bd = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    bm_tube_along_points(bm_st, [(0, 0, 0), (0.04, 0, 0.65), (0.03, 0.02, 1.35), (0.02, 0.02, 1.72)], [0.16, 0.125, 0.10, 0.075], segs=12)
    crown = Vector((0.02, 0.02, 1.65))
    # 9 sculpted broad arched banana leaves (NO oval pancakes!)
    for i in range(9):
        ang = (2 * math.pi * i / 9) + (i % 2) * 0.18
        elev = 0.55 if i < 3 else (0.28 if i < 6 else 0.04)
        length = 1.15 + (i % 3) * 0.22
        bdir = Vector((math.cos(ang), math.sin(ang), elev))
        _add_curved_blade(bm_lf, crown + Vector((math.cos(ang) * 0.05, math.sin(ang) * 0.05, -0.04)),
                          bdir, length=length, width=0.26, arch_h=0.45, droop=0.82, segs=7, v_fold=0.22)
    # Hanging banana stem + bunch + purple blossom bud
    bm_tube_along_points(bm_st, [crown, (0.24, 0.02, 1.62), (0.34, 0.02, 1.24)], [0.028, 0.024, 0.018], segs=6)
    for row in range(3):
        rz = 1.44 - row * 0.11
        for k in range(5):
            a = -0.8 + k * 0.4
            bm_sphere(bm_fr, 0.034, u=6, v=5, loc=(0.30 + math.cos(a) * 0.07, 0.02 + math.sin(a) * 0.07, rz), scale=(1.1, 0.7, 2.2), rot=(0, 0.35, a))
    bm_sphere(bm_bd, 0.068, u=8, v=6, loc=(0.34, 0.02, 1.04), scale=(0.82, 0.82, 1.65))

    make_obj("Banana_Stem", bm_st, m["banana_stem"], col)
    make_obj("Banana_Leaves", bm_lf, m["banana_leaf"], col)
    make_obj("Banana_Fruit", bm_fr, m["banana_fruit"], col)
    make_obj("Banana_Bud", bm_bd, m["banana_bud"], col)
    return export_collection_glb("P_BananaTree", "banana_tree.glb")


def build_realistic_rice_crop(m):
    """Dense natural cluster of arching Jasmine Rice culms with heavy golden drooping panicles."""
    col = clear_collection("P_RiceCrop")
    bm_st, bm_gd = bmesh.new(), bmesh.new()
    for i in range(14):
        ang = (2 * math.pi * i / 14) + (i % 3) * 0.2
        r = 0.04 + (i % 4) * 0.048
        origin = Vector((math.cos(ang) * r, math.sin(ang) * r, 0))
        d = Vector((math.cos(ang), math.sin(ang), 0.9))
        # Narrow arching grass blade
        _add_curved_blade(bm_st, origin, Vector((math.cos(ang), math.sin(ang), 0.55)),
                          length=0.52 + (i % 3) * 0.09, width=0.022, arch_h=0.22, droop=0.28, segs=5, v_fold=0.1)
        # Golden drooping panicle head
        tip = origin + Vector((math.cos(ang) * 0.26, math.sin(ang) * 0.26, 0.54 + (i % 2) * 0.08))
        for k in range(3):
            bm_sphere(bm_gd, 0.018, u=6, v=5,
                      loc=(tip.x + math.cos(ang) * k * 0.032, tip.y + math.sin(ang) * k * 0.032, tip.z - k * 0.032),
                      scale=(0.8, 0.8, 1.9), rot=(math.sin(ang) * 0.9, -math.cos(ang) * 0.9, 0))

    make_obj("Rice_Stalks", bm_st, m["rice_stalk"], col)
    make_obj("Rice_Grains", bm_gd, m["rice_gold"], col)
    return export_collection_glb("P_RiceCrop", "rice_crop.glb")


def build_realistic_lotus(m):
    """Authentic Sacred Cambodian Pink Lotus with cupped lily pads & layered pointed petals!"""
    col = clear_collection("P_LotusFlower")
    bm_pd, bm_pt, bm_ct = bmesh.new(), bmesh.new(), bmesh.new()

    # Two natural cupped wavy lily pads with subtle notch
    for ox, oy, oz, rad in ((0.0, 0.0, 0.03, 0.28), (-0.22, 0.14, 0.05, 0.18)):
        bm_cyl(bm_pd, rad, rad * 0.94, 0.018, 18, loc=(ox, oy, oz))
    bm_cyl(bm_pd, 0.014, 0.017, 0.34, 7, loc=(0, 0, 0.19))

    # 3 staggered rings of sculpted pointed lotus petals!
    for ring, (count, r, tilt, plen, pwid) in enumerate((
        (9, 0.05, 0.25, 0.18, 0.048),
        (8, 0.035, 0.58, 0.15, 0.044),
        (6, 0.02, 0.95, 0.11, 0.036),
    )):
        for i in range(count):
            a = 2 * math.pi * i / count + ring * 0.38
            pdir = Vector((math.cos(a) * math.cos(tilt), math.sin(a) * math.cos(tilt), math.sin(tilt)))
            _add_curved_blade(bm_pt, Vector((math.cos(a) * r, math.sin(a) * r, 0.35)),
                              pdir, length=plen, width=pwid, arch_h=0.05, droop=0.02, segs=4, v_fold=0.35)
    bm_cyl(bm_ct, 0.042, 0.024, 0.045, 10, loc=(0, 0, 0.37))

    make_obj("Lotus_Pad", bm_pd, m["lotus_pad"], col)
    make_obj("Lotus_Petals", bm_pt, m["lotus_pink"], col)
    make_obj("Lotus_Center", bm_ct, m["lotus_tip"], col)
    return export_collection_glb("P_LotusFlower", "lotus_flower.glb")


def build_realistic_cow(m):
    """Cambodian Brahman/Zebu countryside cow with shoulder hump, dewlap, horns & grounded proportions."""
    col = clear_collection("An_Cow")
    bm_b, bm_d, bm_h, bm_hv = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    # Smooth anatomical torso with slight shoulder hump (typical of Cambodian cattle!)
    bm_tube_along_points(bm_b, [
        (0, 0.48, 0.62), (0, 0.20, 0.66), (0, -0.10, 0.66), (0, -0.34, 0.72), (0, -0.46, 0.66)
    ], [(0.19, 0.21), (0.25, 0.27), (0.26, 0.28), (0.23, 0.29), (0.18, 0.21)], segs=18)
    # Shoulder hump
    bm_sphere(bm_b, 0.14, u=12, v=10, loc=(0, -0.30, 0.88), scale=(0.82, 1.25, 1.05))
    # Dewlap & neck
    bm_tube_along_points(bm_b, [(0, -0.36, 0.66), (0, -0.58, 0.74), (0, -0.70, 0.75)],
                         [(0.16, 0.22), (0.12, 0.18), (0.11, 0.13)], segs=14)
    # Sculpted head & dark muzzle
    bm_sphere(bm_b, 0.12, u=14, v=10, loc=(0, -0.72, 0.76), scale=(0.82, 1.38, 0.92))
    bm_sphere(bm_d, 0.072, u=10, v=8, loc=(0, -0.88, 0.70), scale=(1.08, 0.78, 0.82))
    # Ears, eyes, curved horns
    for sgn in (1.0, -1.0):
        bm_sphere(bm_d, 0.055, u=8, v=6, loc=(sgn * 0.12, -0.66, 0.81), scale=(1.5, 0.45, 0.35), rot=(0, sgn * 0.28, -sgn * 0.2))
        bm_sphere(bm_hv, 0.015, u=8, v=6, loc=(sgn * 0.078, -0.74, 0.79))
        bm_tube_along_points(bm_h, [
            (sgn * 0.055, -0.66, 0.86), (sgn * 0.13, -0.64, 0.94), (sgn * 0.17, -0.69, 1.02)
        ], [0.022, 0.014, 0.005], segs=8)
        # Articulated tapered legs with knees & hooves
        for ly, rear in ((-0.32, False), (0.34, True)):
            kx = ly + (0.04 if rear else -0.02)
            bm_tube_along_points(bm_b, [
                (sgn * 0.135, ly, 0.56), (sgn * 0.135, kx, 0.31), (sgn * 0.135, ly, 0.06)
            ], [0.072, 0.044, 0.032], segs=10)
            bm_cyl(bm_hv, 0.038, 0.044, 0.06, 10, loc=(sgn * 0.135, ly, 0.03))
    # Tail & dark switch tuft
    bm_tube_along_points(bm_b, [(0, 0.48, 0.66), (0, 0.56, 0.45), (0, 0.55, 0.22)], [0.022, 0.014, 0.012], segs=6)
    bm_sphere(bm_d, 0.038, u=8, v=6, loc=(0, 0.55, 0.18), scale=(0.7, 0.7, 1.6))

    make_obj("Cow_Body", bm_b, m["cow_coat"], col)
    make_obj("Cow_Dark", bm_d, m["cow_dark"], col)
    make_obj("Cow_Horns", bm_h, m["horn"], col)
    make_obj("Cow_Hooves", bm_hv, m["hoof"], col)
    return export_collection_glb("An_Cow", "cow.glb")


def build_realistic_chicken(m):
    """Natural Southeast Asian farm hen with warm brown/black plumage & arched tail feathers."""
    col = clear_collection("An_Chicken")
    bm_b, bm_d, bm_c, bm_bk = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    bm_tube_along_points(bm_b, [(0, 0.16, 0.22), (0, 0.0, 0.24), (0, -0.14, 0.34)], [(0.10, 0.11), (0.14, 0.135), (0.068, 0.074)], segs=14)
    bm_sphere(bm_b, 0.074, u=10, v=8, loc=(0, -0.16, 0.40), scale=(0.88, 1.12, 0.96))
    # Folded wings & arched dark tail feathers
    for sgn in (1.0, -1.0):
        bm_sphere(bm_d, 0.095, u=10, v=6, loc=(sgn * 0.11, 0.02, 0.24), scale=(0.45, 1.35, 0.75), rot=(0.15, 0, 0))
    for ang in (-0.28, 0.0, 0.28):
        _add_curved_blade(bm_d, Vector((0, 0.15, 0.26)), Vector((math.sin(ang) * 0.4, 0.75, 0.85)),
                          length=0.20, width=0.036, arch_h=0.06, droop=0.08, segs=4, v_fold=0.1)
    bm_box(bm_c, (0.018, 0.075, 0.048), loc=(0, -0.16, 0.48), bevel=0.006)
    bm_cyl(bm_bk, 0.003, 0.020, 0.058, 8, loc=(0, -0.24, 0.39), rot=(-math.pi / 2, 0, 0))
    for sx in (-0.05, 0.05):
        bm_cyl(bm_bk, 0.010, 0.010, 0.14, 6, loc=(sx, 0.01, 0.07))
        bm_box(bm_bk, (0.048, 0.08, 0.014), loc=(sx, -0.02, 0.007))
    make_obj("Chicken_Body", bm_b, m["chicken_body"], col)
    make_obj("Chicken_DarkFeathers", bm_d, m["chicken_dark"], col)
    make_obj("Chicken_Comb", bm_c, m["comb"], col)
    make_obj("Chicken_BeakLegs", bm_bk, m["beak"], col)
    return export_collection_glb("An_Chicken", "chicken.glb")


def run():
    m = _mats()
    out = [
        build_realistic_sugar_palm(m),
        build_realistic_banana_tree(m),
        build_realistic_rice_crop(m),
        build_realistic_lotus(m),
        build_realistic_cow(m),
        build_realistic_chicken(m),
    ]
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    print("Realistic foliage & animals rebuilt:", [os.path.basename(p) for p in out])


if __name__ == "__main__":
    run()
