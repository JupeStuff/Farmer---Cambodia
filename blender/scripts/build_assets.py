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


def _mats():
    return {
        "teak": make_mat("A_Teak", (0.44, 0.27, 0.14, 1), roughness=0.72, texture="teak_wood"),
        "darkwood": make_mat("A_DarkWood", (0.20, 0.12, 0.06, 1), roughness=0.78, texture="dark_wood"),
        "bamboo": make_mat("A_Bamboo", (0.72, 0.57, 0.30, 1), roughness=0.70, texture="bamboo_weave"),
        "iron": make_mat("A_Iron", (0.26, 0.28, 0.31, 1), roughness=0.38, metallic=0.86, texture="forged_iron"),
        "steel": make_mat("A_Steel", (0.72, 0.75, 0.78, 1), roughness=0.22, metallic=0.92),
        "brass": make_mat("A_Brass", (0.80, 0.60, 0.22, 1), roughness=0.26, metallic=0.88),
        "palm_bark": make_mat("A_PalmBark", (0.34, 0.25, 0.18, 1), roughness=0.92, texture="palm_bark"),
        "palm_leaf": make_mat("A_PalmLeaf", (0.16, 0.42, 0.15, 1), roughness=0.68, double_sided=True),
        "banana_leaf": make_mat("A_BananaLeaf", (0.22, 0.52, 0.16, 1), roughness=0.62, double_sided=True),
        "banana_stem": make_mat("A_BananaStem", (0.34, 0.46, 0.22, 1), roughness=0.80),
        "rice_gold": make_mat("A_RiceGold", (0.86, 0.68, 0.22, 1), roughness=0.72),
        "lotus_pink": make_mat("A_LotusPink", (0.94, 0.46, 0.62, 1), roughness=0.45, subsurface=0.2),
        "lotus_pad": make_mat("A_LotusPad", (0.14, 0.38, 0.18, 1), roughness=0.58, double_sided=True),
        "cow_coat": make_mat("A_CowCoat", (0.52, 0.36, 0.24, 1), roughness=0.84),
        "cow_white": make_mat("A_CowWhite", (0.90, 0.87, 0.82, 1), roughness=0.86),
        "horn": make_mat("A_Horn", (0.18, 0.16, 0.14, 1), roughness=0.48),
        "chicken_white": make_mat("A_ChickenWhite", (0.94, 0.90, 0.82, 1), roughness=0.88),
        "comb_red": make_mat("A_CombRed", (0.78, 0.14, 0.12, 1), roughness=0.62),
        "beak": make_mat("A_Beak", (0.88, 0.62, 0.14, 1), roughness=0.55),
        "wool": make_mat("A_Wool", (0.92, 0.89, 0.84, 1), roughness=0.96),
        "dark_skin": make_mat("A_DarkSkin", (0.16, 0.13, 0.12, 1), roughness=0.75),
        "tin": make_mat("A_TinCan", (0.58, 0.64, 0.68, 1), roughness=0.34, metallic=0.82),
        "palm_fruit": make_mat("A_PalmFruit", (0.20, 0.12, 0.08, 1), roughness=0.55),
    }


# ---------------- TOOLS ----------------
def build_tool_hoe(m):
    col = clear_collection("T_Hoe")
    bm_w, bm_i = bmesh.new(), bmesh.new()
    # Curved hardwood handle extending forward (+Y -> -Z / adjusted in hand)
    bm_tube_along_points(bm_w, [(0, 0.0, 0.0), (0, -0.35, 0.02), (0, -0.78, 0.0)], [0.020, 0.022, 0.024], segs=12)
    bm_cyl(bm_i, 0.032, 0.032, 0.08, 12, loc=(0, -0.78, 0), rot=(math.pi / 2, 0, 0))
    bm_box(bm_i, (0.22, 0.018, 0.18), loc=(0, -0.80, -0.10), rot=(0.18, 0, 0), bevel=0.005)
    make_obj("Hoe_Handle", bm_w, m["teak"], col)
    make_obj("Hoe_Blade", bm_i, m["iron"], col)
    return export_collection_glb("T_Hoe", "tool_hoe.glb")


def build_tool_watering_can(m):
    col = clear_collection("T_WateringCan")
    bm_t, bm_b = bmesh.new(), bmesh.new()
    bm_cyl(bm_t, 0.12, 0.135, 0.24, 18, loc=(0, -0.12, -0.02))
    # Rear & top arched handle
    pts = [(0, 0.00, 0.05), (0, 0.08, 0.06), (0, 0.10, -0.05), (0, 0.01, -0.10)]
    bm_tube_along_points(bm_t, pts, 0.014, segs=8)
    arch = [(0, -0.02, 0.08), (0, -0.12, 0.20), (0, -0.22, 0.08)]
    bm_tube_along_points(bm_t, arch, 0.014, segs=8)
    # Tapered pouring spout + brass rose head
    sp = [(0, -0.22, -0.08), (0, -0.36, 0.02), (0, -0.45, 0.08)]
    bm_tube_along_points(bm_t, sp, [0.032, 0.022, 0.016], segs=12)
    bm_cyl(bm_b, 0.018, 0.044, 0.045, 14, loc=(0, -0.465, 0.092), rot=(1.02, 0, 0))
    make_obj("Can_Body", bm_t, m["tin"], col)
    make_obj("Can_Rose", bm_b, m["brass"], col)
    return export_collection_glb("T_WateringCan", "tool_watering_can.glb")


def build_tool_scythe(m):
    col = clear_collection("T_Scythe")
    bm_w, bm_s, bm_b = bmesh.new(), bmesh.new(), bmesh.new()
    bm_tube_along_points(bm_w, [(0, 0, 0), (0, -0.26, 0.01), (0, -0.52, 0)], [0.022, 0.020, 0.022], segs=12)
    bm_cyl(bm_b, 0.025, 0.025, 0.04, 12, loc=(0, -0.52, 0), rot=(math.pi / 2, 0, 0))
    # Crescent Khmer harvesting sickle blade (kandiev)
    arc = []
    for i in range(11):
        t = i / 10.0
        a = -0.3 + t * 2.15
        arc.append((math.sin(a) * 0.16 - 0.04, -0.54 - (1 - math.cos(a)) * 0.18, 0))
    bm_tube_along_points(bm_s, arc, [(0.004, 0.028 * (1 - i / 14.0)) for i in range(len(arc))], segs=6)
    make_obj("Scythe_Handle", bm_w, m["teak"], col)
    make_obj("Scythe_Ferrule", bm_b, m["brass"], col)
    make_obj("Scythe_Blade", bm_s, m["steel"], col)
    return export_collection_glb("T_Scythe", "tool_scythe.glb")


def build_tool_fishing_rod(m):
    col = clear_collection("T_FishingRod")
    bm_b, bm_br = bmesh.new(), bmesh.new()
    pts = [(0, -t * 1.45, t * t * 0.08 + t * 0.25) for t in [i / 8.0 for i in range(9)]]
    rads = [0.018 * (1 - i / 11.5) for i in range(9)]
    bm_tube_along_points(bm_b, pts, rads, segs=10)
    bm_cyl(bm_br, 0.036, 0.036, 0.035, 14, loc=(0.032, -0.22, 0.02), rot=(0, math.pi / 2, 0))
    make_obj("Rod_Bamboo", bm_b, m["bamboo"], col)
    make_obj("Rod_Reel", bm_br, m["brass"], col)
    return export_collection_glb("T_FishingRod", "tool_fishing_rod.glb")


def build_tool_seed_basket(m):
    col = clear_collection("T_SeedBasket")
    bm_b, bm_r = bmesh.new(), bmesh.new()
    bm_cyl(bm_b, 0.11, 0.16, 0.16, 16, loc=(0, -0.10, -0.04))
    bm_sphere(bm_r, 0.13, u=12, v=8, loc=(0, -0.10, 0.03), scale=(1.0, 1.0, 0.45))
    make_obj("Basket_Bamboo", bm_b, m["bamboo"], col)
    make_obj("Basket_Seeds", bm_r, m["rice_gold"], col)
    return export_collection_glb("T_SeedBasket", "tool_seed_basket.glb")


# ---------------- TREES & CROPS ----------------
def build_sugar_palm(m):
    col = clear_collection("P_SugarPalm")
    bm_tr, bm_lf, bm_fr = bmesh.new(), bmesh.new(), bmesh.new()
    # Tall gently curving ringed Cambodian Sugar Palm (Thnot) trunk
    pts = [(math.sin(t * 2.1) * 0.18, math.cos(t * 1.4) * 0.08, t * 3.15) for t in [i / 9.0 for i in range(10)]]
    rads = [0.22 - 0.11 * t for t in [i / 9.0 for i in range(10)]]
    bm_tube_along_points(bm_tr, pts, rads, segs=12)
    top = Vector(pts[-1])
    # Hanging clusters of dark palm fruit
    for a in (0.4, 2.5, 4.4):
        bm_sphere(bm_fr, 0.11, u=8, v=6, loc=(top.x + math.cos(a) * 0.18, top.y + math.sin(a) * 0.18, top.z - 0.18))
    # Lush crown of 12 arched fan-fronds
    for i in range(12):
        ang = 2 * math.pi * i / 12
        pitch = 0.25 if i % 2 == 0 else -0.18
        ca, sa = math.cos(ang), math.sin(ang)
        stem_pts = [
            (top.x, top.y, top.z),
            (top.x + ca * 0.55, top.y + sa * 0.55, top.z + 0.30 + pitch * 0.35),
            (top.x + ca * 1.15, top.y + sa * 1.15, top.z + 0.10 + pitch * 0.30),
            (top.x + ca * 1.48, top.y + sa * 1.48, top.z - 0.32 + pitch * 0.20),
        ]
        bm_tube_along_points(bm_tr, stem_pts, [0.032, 0.022, 0.015, 0.008], segs=5)
        # Wide fan leaf blade
        bm_sphere(bm_lf, 0.42, u=10, v=6, loc=stem_pts[2], scale=(1.0, 0.65, 0.12), rot=(0, -0.35, ang))
    make_obj("Palm_Trunk", bm_tr, m["palm_bark"], col)
    make_obj("Palm_Fronds", bm_lf, m["palm_leaf"], col)
    make_obj("Palm_Fruit", bm_fr, m["palm_fruit"], col)
    return export_collection_glb("P_SugarPalm", "sugar_palm.glb")


def build_banana_tree(m):
    col = clear_collection("P_BananaTree")
    bm_st, bm_lf, bm_fr = bmesh.new(), bmesh.new(), bmesh.new()
    bm_tube_along_points(bm_st, [(0, 0, 0), (0.04, 0, 0.8), (0.02, 0.02, 1.45)], [0.16, 0.12, 0.09], segs=10)
    for i in range(7):
        ang = 2 * math.pi * i / 7 + 0.2
        ca, sa = math.cos(ang), math.sin(ang)
        bm_sphere(bm_lf, 0.62, u=10, v=6,
                  loc=(ca * 0.62, sa * 0.62, 1.62 + (0.14 if i % 2 == 0 else -0.05)),
                  scale=(1.25, 0.36, 0.06), rot=(0, 0.35 + (i % 2) * 0.18, ang))
    bm_sphere(bm_fr, 0.16, u=10, v=8, loc=(0.24, 0, 1.24), scale=(0.8, 0.8, 1.4))
    make_obj("Banana_Stem", bm_st, m["banana_stem"], col)
    make_obj("Banana_Leaves", bm_lf, m["banana_leaf"], col)
    make_obj("Banana_Fruit", bm_fr, m["rice_gold"], col)
    return export_collection_glb("P_BananaTree", "banana_tree.glb")


def build_rice_crop(m):
    col = clear_collection("P_RiceCrop")
    bm_st, bm_gd = bmesh.new(), bmesh.new()
    for i in range(9):
        ang = 2 * math.pi * i / 9
        r = 0.08 + (i % 3) * 0.05
        bx, by = math.cos(ang) * r, math.sin(ang) * r
        pts = [(bx, by, 0), (bx * 1.4, by * 1.4, 0.34), (bx * 2.1, by * 2.1, 0.56), (bx * 2.5, by * 2.5, 0.48)]
        bm_tube_along_points(bm_st, pts[:3], [0.014, 0.011, 0.007], segs=5)
        bm_sphere(bm_gd, 0.036, u=6, v=5, loc=pts[3], scale=(0.75, 0.75, 2.2), rot=(math.sin(ang) * 0.8, -math.cos(ang) * 0.8, 0))
    make_obj("Rice_Stalks", bm_st, m["banana_leaf"], col)
    make_obj("Rice_Grains", bm_gd, m["rice_gold"], col)
    return export_collection_glb("P_RiceCrop", "rice_crop.glb")


def build_lotus_flower(m):
    col = clear_collection("P_LotusFlower")
    bm_pd, bm_pt, bm_gd = bmesh.new(), bmesh.new(), bmesh.new()
    bm_cyl(bm_pd, 0.28, 0.26, 0.025, 16, loc=(0, 0, 0.03))
    bm_cyl(bm_pd, 0.015, 0.018, 0.28, 6, loc=(0, 0, 0.16))
    for ring, (r, h, tilt) in enumerate(((0.10, 0.32, 0.55), (0.065, 0.35, 0.28))):
        for i in range(8):
            a = 2 * math.pi * i / 8 + ring * 0.4
            bm_sphere(bm_pt, 0.065, u=8, v=6,
                      loc=(math.cos(a) * r, math.sin(a) * r, h),
                      scale=(1.2, 0.55, 0.28), rot=(0, -tilt, a))
    bm_cyl(bm_gd, 0.04, 0.025, 0.05, 10, loc=(0, 0, 0.34))
    make_obj("Lotus_Pad", bm_pd, m["lotus_pad"], col)
    make_obj("Lotus_Petals", bm_pt, m["lotus_pink"], col)
    make_obj("Lotus_Center", bm_gd, m["rice_gold"], col)
    return export_collection_glb("P_LotusFlower", "lotus_flower.glb")


# ---------------- ANIMALS ----------------
def build_cow(m):
    col = clear_collection("An_Cow")
    bm_b, bm_w, bm_h, bm_d = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    # Sculpted body facing -Y (+Z in Three.js)
    bm_tube_along_points(bm_b, [(0, 0.42, 0.56), (0, 0.05, 0.60), (0, -0.34, 0.62)], [(0.23, 0.25), (0.27, 0.28), (0.25, 0.27)], segs=16)
    # Organic white belly/spot patch
    bm_sphere(bm_w, 0.22, u=12, v=10, loc=(0.12, -0.02, 0.58), scale=(0.8, 1.35, 0.95))
    # Neck & head
    bm_tube_along_points(bm_b, [(0, -0.30, 0.62), (0, -0.52, 0.72)], [(0.16, 0.19), (0.12, 0.14)], segs=12)
    bm_sphere(bm_b, 0.14, u=12, v=10, loc=(0, -0.60, 0.74), scale=(0.9, 1.25, 0.95))
    bm_sphere(bm_w, 0.09, u=10, v=8, loc=(0, -0.74, 0.69), scale=(1.1, 0.85, 0.8))  # snout
    for sgn in (1.0, -1.0):
        # Ears & curved Cambodian cow horns
        bm_sphere(bm_b, 0.06, u=8, v=6, loc=(sgn * 0.14, -0.54, 0.79), scale=(1.4, 0.5, 0.45))
        bm_tube_along_points(bm_h, [(sgn * 0.07, -0.55, 0.85), (sgn * 0.16, -0.56, 0.93), (sgn * 0.20, -0.61, 0.98)], [0.024, 0.016, 0.006], segs=8)
        # 4 articulated legs + hooves
        for ly in (-0.28, 0.30):
            bm_tube_along_points(bm_b, [(sgn * 0.14, ly, 0.46), (sgn * 0.14, ly, 0.24), (sgn * 0.14, ly, 0.05)], [0.068, 0.048, 0.038], segs=10)
            bm_cyl(bm_d, 0.044, 0.048, 0.06, 10, loc=(sgn * 0.14, ly, 0.03))
    # Tail
    bm_tube_along_points(bm_b, [(0, 0.42, 0.62), (0, 0.52, 0.44), (0, 0.50, 0.24)], [0.024, 0.016, 0.014], segs=6)
    bm_sphere(bm_d, 0.042, u=8, v=6, loc=(0, 0.50, 0.21), scale=(0.8, 0.8, 1.5))

    make_obj("Cow_Body", bm_b, m["cow_coat"], col)
    make_obj("Cow_Patches", bm_w, m["cow_white"], col)
    make_obj("Cow_Horns", bm_h, m["horn"], col)
    make_obj("Cow_Hooves", bm_d, m["dark_skin"], col)
    return export_collection_glb("An_Cow", "cow.glb")


def build_chicken(m):
    col = clear_collection("An_Chicken")
    bm_w, bm_c, bm_b = bmesh.new(), bmesh.new(), bmesh.new()
    bm_sphere(bm_w, 0.16, u=14, v=10, loc=(0, 0.02, 0.23), scale=(0.88, 1.25, 0.95))
    bm_sphere(bm_w, 0.09, u=10, v=8, loc=(0, -0.14, 0.36))
    bm_sphere(bm_w, 0.08, u=8, v=6, loc=(0, 0.21, 0.31), scale=(0.5, 0.9, 1.3), rot=(-0.4, 0, 0))  # tail
    bm_box(bm_c, (0.025, 0.08, 0.06), loc=(0, -0.14, 0.45), bevel=0.008)
    bm_cyl(bm_b, 0.004, 0.025, 0.065, 8, loc=(0, -0.23, 0.35), rot=(-math.pi / 2, 0, 0))
    for sx in (-0.06, 0.06):
        bm_cyl(bm_b, 0.012, 0.012, 0.13, 6, loc=(sx, 0.02, 0.065))
        bm_box(bm_b, (0.05, 0.08, 0.015), loc=(sx, -0.01, 0.008))
    make_obj("Chicken_Body", bm_w, m["chicken_white"], col)
    make_obj("Chicken_Comb", bm_c, m["comb_red"], col)
    make_obj("Chicken_BeakLegs", bm_b, m["beak"], col)
    return export_collection_glb("An_Chicken", "chicken.glb")


def build_sheep(m):
    col = clear_collection("An_Sheep")
    bm_wl, bm_d = bmesh.new(), bmesh.new()
    bm_sphere(bm_wl, 0.26, u=16, v=12, loc=(0, 0.02, 0.40), scale=(0.92, 1.28, 0.95))
    bm_sphere(bm_wl, 0.12, u=10, v=8, loc=(0, -0.26, 0.50), scale=(0.95, 1.0, 0.85))
    bm_sphere(bm_d, 0.095, u=12, v=8, loc=(0, -0.34, 0.46), scale=(0.82, 1.15, 0.9))
    for sx in (-0.11, 0.11):
        for sy in (-0.16, 0.18):
            bm_cyl(bm_d, 0.032, 0.028, 0.26, 8, loc=(sx, sy, 0.13))
    make_obj("Sheep_Wool", bm_wl, m["wool"], col)
    make_obj("Sheep_FaceLegs", bm_d, m["dark_skin"], col)
    return export_collection_glb("An_Sheep", "sheep.glb")


def build_boat_sampan(m):
    col = clear_collection("P_BoatSampan")
    bm_w, bm_d = bmesh.new(), bmesh.new()
    # Curved wooden Cambodian Mekong river sampan hull
    pts = [(0, -1.25, 0.28), (0, -0.78, 0.08), (0, 0.0, 0.04), (0, 0.78, 0.08), (0, 1.25, 0.28)]
    rads = [(0.05, 0.08), (0.34, 0.16), (0.44, 0.18), (0.34, 0.16), (0.05, 0.08)]
    bm_tube_along_points(bm_w, pts, rads, segs=14)
    for by in (-0.42, 0.0, 0.42):
        bm_box(bm_d, (0.64, 0.20, 0.04), loc=(0, by, 0.22))
    # Wooden paddle resting inside
    bm_cyl(bm_d, 0.018, 0.018, 1.15, 8, loc=(0.14, 0.05, 0.26), rot=(math.pi / 2, 0, 0.18))
    bm_box(bm_d, (0.14, 0.34, 0.02), loc=(0.04, 0.62, 0.26), rot=(0, 0, 0.18))
    make_obj("Boat_Hull", bm_w, m["teak"], col)
    make_obj("Boat_Trim", bm_d, m["darkwood"], col)
    return export_collection_glb("P_BoatSampan", "boat_sampan.glb")


def run():
    m = _mats()
    exported = [
        build_tool_hoe(m),
        build_tool_watering_can(m),
        build_tool_scythe(m),
        build_tool_fishing_rod(m),
        build_tool_seed_basket(m),
        build_sugar_palm(m),
        build_banana_tree(m),
        build_rice_crop(m),
        build_lotus_flower(m),
        build_cow(m),
        build_chicken(m),
        build_sheep(m),
        build_boat_sampan(m),
    ]
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    print(f"Assets exported ({len(exported)}):")
    for p in exported:
        print(" -", os.path.basename(p))


if __name__ == "__main__":
    run()
