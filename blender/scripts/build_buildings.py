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
        "teak": make_mat("Khmer_Teak", (0.42, 0.25, 0.13, 1), roughness=0.78, texture="teak_wood"),
        "darkwood": make_mat("Khmer_DarkWood", (0.22, 0.13, 0.07, 1), roughness=0.80, texture="dark_wood"),
        "clay": make_mat("Khmer_ClayRoof", (0.68, 0.27, 0.14, 1), roughness=0.72, texture="clay_roof", double_sided=True),
        "laterite": make_mat("Khmer_Laterite", (0.52, 0.39, 0.30, 1), roughness=0.90, texture="laterite"),
        "bamboo": make_mat("Khmer_Bamboo", (0.74, 0.59, 0.33, 1), roughness=0.76, texture="bamboo_weave"),
        "thatch": make_mat("Khmer_Thatch", (0.64, 0.51, 0.26, 1), roughness=0.92, texture="thatch_palm", double_sided=True),
        "krama": make_mat("Khmer_Awning", (0.70, 0.16, 0.14, 1), roughness=0.86, texture="krama_red", double_sided=True),
        "gold": make_mat("Khmer_Gold", (0.85, 0.65, 0.22, 1), roughness=0.28, metallic=0.88),
        "brass": make_mat("Khmer_Brass", (0.74, 0.55, 0.22, 1), roughness=0.30, metallic=0.85),
        "iron": make_mat("Khmer_Iron", (0.22, 0.24, 0.26, 1), roughness=0.45, metallic=0.82, texture="forged_iron"),
        "copper": make_mat("Khmer_Copper", (0.72, 0.38, 0.22, 1), roughness=0.32, metallic=0.86),
        "solar": make_mat("Khmer_Solar", (0.06, 0.12, 0.28, 1), roughness=0.14, metallic=0.35, texture="solar_panel"),
        "glass": make_mat("Khmer_Glass", (0.78, 0.93, 0.96, 1), roughness=0.06, alpha=0.28, double_sided=True),
        "glow": make_mat("Khmer_LanternGlow", (1.0, 0.78, 0.36, 1), roughness=0.3, emission=(1.0, 0.68, 0.24, 1), emission_strength=3.5),
        "ember": make_mat("Khmer_Ember", (1.0, 0.35, 0.08, 1), roughness=0.6, emission=(1.0, 0.30, 0.05, 1), emission_strength=4.2),
        "ceramic": make_mat("Khmer_Ceramic", (0.36, 0.22, 0.15, 1), roughness=0.32),
        "compost": make_mat("Khmer_Compost", (0.15, 0.09, 0.05, 1), roughness=0.95),
        "leaf": make_mat("Khmer_Leaf", (0.18, 0.45, 0.16, 1), roughness=0.72),
        "nectar": make_mat("Khmer_PalmNectar", (0.74, 0.44, 0.10, 1), roughness=0.18),
        "lotus": make_mat("Khmer_LotusPink", (0.92, 0.44, 0.58, 1), roughness=0.55),
        "linen": make_mat("Khmer_Linen", (0.90, 0.85, 0.74, 1), roughness=0.88, double_sided=True),
        "sack": make_mat("Khmer_Burlap", (0.64, 0.50, 0.30, 1), roughness=0.94),
        "hive": make_mat("Khmer_HiveWood", (0.78, 0.58, 0.26, 1), roughness=0.76),
    }


def _add_pitched_roof(bm, width, depth, ridge_h, eave_z, overhang=0.32, thick=0.06):
    """Creates a realistic sloped Cambodian clay-tile gable roof with eaves & ridge cap."""
    hw = width * 0.5 + overhang
    hd = depth * 0.5 + overhang
    slope_len = math.hypot(hd, ridge_h)
    ang = math.atan2(ridge_h, hd)
    for sgn in (1.0, -1.0):
        cy = sgn * (hd * 0.5)
        cz = eave_z + ridge_h * 0.5
        bm_box(bm, (hw * 2, slope_len + 0.05, thick), loc=(0, cy, cz), rot=(-sgn * ang, 0, 0), bevel=0.01)
    # Ridge beam
    bm_cyl(bm, 0.065, 0.065, hw * 2 + 0.08, 10, loc=(0, 0, eave_z + ridge_h + 0.03), rot=(0, math.pi / 2, 0))


def build_khmer_stilt_house(m):
    col = clear_collection("B_KhmerStiltHouse")
    bm_lat, bm_dw, bm_tk, bm_rf, bm_gd, bm_bm, bm_gl, bm_cr = (bmesh.new() for _ in range(8))

    # Concrete / laterite plinth footings & 9 stilts
    xs, ys = (-1.15, 0.0, 1.15), (-0.82, 0.0, 0.82)
    for x in xs:
        for y in ys:
            bm_box(bm_lat, (0.28, 0.28, 0.14), loc=(x, y, 0.07), bevel=0.015)
            bm_cyl(bm_dw, 0.075, 0.068, 1.06, 10, loc=(x, y, 0.64))

    # Lower cross-beams under raised floor
    for y in ys:
        bm_box(bm_dw, (2.56, 0.10, 0.12), loc=(0, y, 1.12))
    for x in xs:
        bm_box(bm_dw, (0.10, 1.88, 0.12), loc=(x, 0, 1.10))

    # Shaded bamboo mat & water jars (peang) beneath house
    bm_box(bm_bm, (1.40, 1.05, 0.03), loc=(-0.25, 0.05, 0.03), bevel=0.008)
    for jx, jy, sc in ((0.82, -0.45, 1.0), (1.02, -0.18, 0.78)):
        bm_sphere(bm_cr, 0.17 * sc, u=12, v=10, loc=(jx, jy, 0.19 * sc), scale=(1.0, 1.0, 1.2))
        bm_cyl(bm_cr, 0.11 * sc, 0.10 * sc, 0.08 * sc, 12, loc=(jx, jy, 0.38 * sc))

    # Raised wooden deck + front porch veranda
    bm_box(bm_tk, (2.78, 2.02, 0.09), loc=(0, -0.08, 1.19), bevel=0.015)

    # Main teak house body (set back to leave covered porch in front at -Y!)
    bm_box(bm_tk, (2.40, 1.38, 1.06), loc=(0, 0.18, 1.76), bevel=0.015)
    # Decorative vertical wall corner trims & baseboard
    for sx in (-1.20, 1.20):
        for sy in (-0.51, 0.87):
            bm_box(bm_dw, (0.11, 0.11, 1.08), loc=(sx, sy, 1.76))
    # Shuttered glowing windows (front, sides)
    for wx in (-0.72, 0.72):
        bm_box(bm_gl, (0.38, 0.04, 0.42), loc=(wx, -0.52, 1.82))
        bm_box(bm_dw, (0.44, 0.07, 0.05), loc=(wx, -0.53, 1.60))
        bm_box(bm_dw, (0.44, 0.07, 0.05), loc=(wx, -0.53, 2.04))
        bm_box(bm_tk, (0.16, 0.03, 0.42), loc=(wx - 0.25, -0.56, 1.82), rot=(0, 0, -0.35))
        bm_box(bm_tk, (0.16, 0.03, 0.42), loc=(wx + 0.25, -0.56, 1.82), rot=(0, 0, 0.35))
    # Wooden front door
    bm_box(bm_dw, (0.48, 0.06, 0.78), loc=(0, -0.52, 1.63))
    bm_box(bm_gl, (0.18, 0.05, 0.22), loc=(0, -0.53, 1.84))
    # Porch columns & railings
    for px in (-1.24, -0.45, 0.45, 1.24):
        bm_cyl(bm_dw, 0.048, 0.045, 1.02, 8, loc=(px, -0.96, 1.72))
    bm_box(bm_dw, (0.78, 0.05, 0.06), loc=(-0.84, -0.96, 1.62))
    bm_box(bm_dw, (0.78, 0.05, 0.06), loc=(0.84, -0.96, 1.62))
    # Wooden front staircase leading from ground up to porch
    for i in range(6):
        t = i / 5.0
        bm_box(bm_tk, (0.68, 0.18, 0.05), loc=(0, -1.78 + t * 0.74, 0.18 + t * 0.94))
    for sx in (-0.34, 0.34):
        bm_box(bm_dw, (0.06, 1.28, 0.08), loc=(sx, -1.42, 0.65), rot=(0.86, 0, 0))
        bm_box(bm_dw, (0.04, 1.28, 0.05), loc=(sx, -1.42, 1.12), rot=(0.86, 0, 0))
        bm_box(bm_dw, (0.05, 0.05, 0.56), loc=(sx, -1.86, 0.34))

    # Gable walls & Steep Khmer Clay-Tile Roof
    for sx in (-1.18, 1.18):
        verts = [bm_bm.verts.new(p) for p in ((sx, -0.52, 2.28), (sx, 0.88, 2.28), (sx, 0.18, 3.12))]
        bm_bm.faces.new(verts if sx > 0 else list(reversed(verts)))
    _add_pitched_roof(bm_rf, 2.75, 2.08, 0.96, 2.22, overhang=0.38, thick=0.07)
    # Iconic golden Khmer gable finials (chofah)
    for sx in (-1.68, 1.68):
        pts = [(sx, 0.18, 3.18), (sx + (0.08 if sx > 0 else -0.08), 0.18, 3.36), (sx + (0.14 if sx > 0 else -0.14), 0.18, 3.60)]
        bm_tube_along_points(bm_gd, pts, [0.045, 0.032, 0.010], segs=8)

    # Warm porch lantern
    bm_cyl(bm_gl, 0.08, 0.08, 0.16, 8, loc=(-0.45, -0.96, 2.06))

    make_obj("House_Laterite", bm_lat, m["laterite"], col, smooth=False)
    make_obj("House_DarkWood", bm_dw, m["darkwood"], col, uv_scale=1.2)
    make_obj("House_Teak", bm_tk, m["teak"], col, uv_scale=1.0)
    make_obj("House_ClayRoof", bm_rf, m["clay"], col, uv_scale=1.2)
    make_obj("House_GoldFinials", bm_gd, m["gold"], col)
    make_obj("House_Bamboo", bm_bm, m["bamboo"], col, uv_scale=2.0)
    make_obj("House_LanternGlow", bm_gl, m["glow"], col)
    make_obj("House_WaterJars", bm_cr, m["ceramic"], col)
    return export_collection_glb("B_KhmerStiltHouse", "khmer_stilt_house.glb")


def build_village_market(m):
    col = clear_collection("B_VillageMarket")
    bm_lat, bm_dw, bm_tk, bm_rf, bm_aw, bm_gl, bm_gd, bm_bs, bm_lt = (bmesh.new() for _ in range(9))

    # Laterite plinth deck
    bm_box(bm_lat, (2.95, 1.92, 0.22), loc=(0, 0, 0.11), bevel=0.02)
    # 6 turned timber columns
    for px in (-1.28, 0.0, 1.28):
        for py in (-0.76, 0.76):
            bm_cyl(bm_dw, 0.072, 0.064, 1.65, 10, loc=(px, py, 1.04))
    # Rear bamboo privacy lattice wall
    bm_box(bm_tk, (2.68, 0.09, 1.48), loc=(0, 0.76, 0.96))
    # Market wooden display counter
    bm_box(bm_tk, (2.38, 0.62, 0.64), loc=(0, -0.34, 0.54), bevel=0.015)
    bm_box(bm_dw, (2.52, 0.72, 0.07), loc=(0, -0.34, 0.88), bevel=0.01)

    # Baskets filled with lotus & golden rice on counter
    for bx, col_bm in ((-0.75, bm_lt), (-0.25, bm_gd), (0.28, bm_lt), (0.78, bm_gd)):
        bm_cyl(bm_bs, 0.17, 0.13, 0.16, 12, loc=(bx, -0.34, 0.99))
        bm_sphere(col_bm, 0.13, u=10, v=8, loc=(bx, -0.34, 1.07), scale=(1.0, 1.0, 0.62))

    # Striped Krama awning sloping forward over counter
    bm_box(bm_aw, (2.78, 0.88, 0.04), loc=(0, -1.06, 1.62), rot=(0.38, 0, 0))
    # Tiered Khmer clay-tile pavilion roof
    _add_pitched_roof(bm_rf, 2.86, 1.82, 0.68, 1.82, overhang=0.35)
    _add_pitched_roof(bm_rf, 1.65, 0.92, 0.45, 2.38, overhang=0.22)
    for sx in (-0.98, 0.98):
        bm_cyl(bm_gd, 0.03, 0.008, 0.30, 8, loc=(sx, 0, 2.94))
    # Hanging glowing market lanterns
    for lx in (-0.92, 0.0, 0.92):
        bm_sphere(bm_gl, 0.105, u=10, v=8, loc=(lx, -1.24, 1.38), scale=(0.95, 0.95, 1.2))
        bm_cyl(bm_dw, 0.012, 0.012, 0.22, 6, loc=(lx, -1.24, 1.56))

    make_obj("Market_Laterite", bm_lat, m["laterite"], col, smooth=False)
    make_obj("Market_DarkWood", bm_dw, m["darkwood"], col)
    make_obj("Market_Teak", bm_tk, m["teak"], col)
    make_obj("Market_ClayRoof", bm_rf, m["clay"], col)
    make_obj("Market_Awning", bm_aw, m["krama"], col)
    make_obj("Market_Lanterns", bm_gl, m["glow"], col)
    make_obj("Market_Gold", bm_gd, m["gold"], col)
    make_obj("Market_Baskets", bm_bs, m["bamboo"], col)
    make_obj("Market_Lotus", bm_lt, m["lotus"], col)
    return export_collection_glb("B_VillageMarket", "village_market.glb")


def build_rice_mill_windmill(m):
    col = clear_collection("B_RiceMillWindmill")
    bm_lat, bm_tk, bm_rf, bm_dw, bm_ln, bm_sk, bm_ir = (bmesh.new() for _ in range(7))

    # Octagonal laterite masonry foundation
    bm_cyl(bm_lat, 0.54, 0.48, 0.55, 8, loc=(0, 0, 0.275))
    # Tapered timber tower body
    bm_cyl(bm_tk, 0.46, 0.32, 1.18, 8, loc=(0, 0, 1.12))
    # Wooden arched door
    bm_box(bm_dw, (0.28, 0.12, 0.48), loc=(0, -0.46, 0.28), bevel=0.01)
    # Conical clay-tile cupola cap
    bm_cyl(bm_rf, 0.46, 0.04, 0.46, 8, loc=(0, 0, 1.92))
    # Burlap rice sacks resting beside mill
    bm_sphere(bm_sk, 0.16, u=10, v=8, loc=(0.48, -0.26, 0.16), scale=(1.0, 0.85, 1.2))
    bm_sphere(bm_sk, 0.13, u=10, v=8, loc=(0.38, -0.42, 0.13), scale=(1.1, 0.9, 1.0))

    # Hub shaft facing -Y (+Z in Three.js)
    bm_cyl(bm_ir, 0.06, 0.06, 0.32, 10, loc=(0, -0.40, 1.54), rot=(math.pi / 2, 0, 0))

    make_obj("Mill_Laterite", bm_lat, m["laterite"], col, smooth=False)
    make_obj("Mill_Teak", bm_tk, m["teak"], col)
    make_obj("Mill_ClayRoof", bm_rf, m["clay"], col)
    make_obj("Mill_Door", bm_dw, m["darkwood"], col)
    make_obj("Mill_Sacks", bm_sk, m["sack"], col)
    make_obj("Mill_IronHub", bm_ir, m["iron"], col)

    # Separate rotating 'Sails' parent object centered right at the hub (0, -0.52, 1.54)!
    sails_pivot = bpy.data.objects.new("Sails", None)
    sails_pivot.location = (0, -0.52, 1.54)
    col.objects.link(sails_pivot)

    bm_sw = bmesh.new()
    bm_sc = bmesh.new()
    bm_cyl(bm_sw, 0.09, 0.07, 0.10, 12, loc=(0, 0, 0), rot=(math.pi / 2, 0, 0))
    for i in range(4):
        ang = i * math.pi / 2
        bm_box(bm_sw, (0.045, 0.035, 0.94), loc=(math.cos(ang) * 0.46, 0, math.sin(ang) * 0.46), rot=(0, -ang + math.pi / 2, 0))
        # Canvas sail cloth attached along spar
        cx = math.cos(ang) * 0.56 - math.sin(ang) * 0.11
        cz = math.sin(ang) * 0.56 + math.cos(ang) * 0.11
        bm_box(bm_sc, (0.68, 0.018, 0.19), loc=(cx, -0.02, cz), rot=(0, -ang, 0))
    o_sw = make_obj("Sails_Wood", bm_sw, m["darkwood"], col)
    o_sc = make_obj("Sails_Cloth", bm_sc, m["linen"], col)
    o_sw.parent = sails_pivot
    o_sc.parent = sails_pivot

    return export_collection_glb("B_RiceMillWindmill", "rice_mill_windmill.glb")


def build_preserve_vat(m):
    col = clear_collection("B_PreserveVat")
    bm_lat, bm_ir, bm_nc, bm_em, bm_cp, bm_dw = (bmesh.new() for _ in range(6))

    # Laterite stove base with arched firebox
    bm_cyl(bm_lat, 0.44, 0.40, 0.42, 14, loc=(0, 0, 0.21))
    bm_box(bm_em, (0.20, 0.16, 0.16), loc=(0, -0.34, 0.14))
    # Forged iron cauldron/wok brimming with golden palm nectar
    bm_cyl(bm_ir, 0.34, 0.40, 0.30, 16, loc=(0, 0, 0.52))
    bm_cyl(bm_nc, 0.35, 0.35, 0.05, 16, loc=(0, 0, 0.64))
    # Copper steam riser pipe & bamboo hood ring
    bm_cyl(bm_cp, 0.045, 0.045, 0.52, 10, loc=(0.24, 0.18, 0.84))
    bm_cyl(bm_cp, 0.075, 0.055, 0.10, 10, loc=(0.24, 0.18, 1.12))
    # Stacked firewood logs beside stove
    for i, lx in enumerate((0.40, 0.48, 0.44)):
        bm_cyl(bm_dw, 0.045, 0.042, 0.36, 8, loc=(lx, -0.05, 0.05 + (0.07 if i == 2 else 0)), rot=(math.pi / 2, 0, 0.15))

    make_obj("Vat_Laterite", bm_lat, m["laterite"], col)
    make_obj("Vat_Iron", bm_ir, m["iron"], col)
    make_obj("Vat_Nectar", bm_nc, m["nectar"], col)
    make_obj("Vat_Embers", bm_em, m["ember"], col)
    make_obj("Vat_Copper", bm_cp, m["copper"], col)
    make_obj("Vat_Firewood", bm_dw, m["darkwood"], col)
    return export_collection_glb("B_PreserveVat", "preserve_vat.glb")


def build_cheese_press(m):
    col = clear_collection("B_CheesePress")
    bm_tk, bm_dw, bm_ir, bm_bm, bm_gd = (bmesh.new() for _ in range(5))

    bm_box(bm_dw, (0.76, 0.62, 0.10), loc=(0, 0, 0.05), bevel=0.01)
    for sx in (-0.30, 0.30):
        bm_box(bm_tk, (0.08, 0.08, 0.88), loc=(sx, 0, 0.50))
    bm_box(bm_tk, (0.72, 0.10, 0.09), loc=(0, 0, 0.94))
    bm_cyl(bm_ir, 0.032, 0.032, 0.46, 10, loc=(0, 0, 0.86))
    bm_box(bm_dw, (0.44, 0.04, 0.04), loc=(0, 0, 1.09))
    bm_cyl(bm_bm, 0.24, 0.24, 0.06, 16, loc=(0, 0, 0.14))
    bm_cyl(bm_gd, 0.19, 0.19, 0.18, 16, loc=(0, 0, 0.26))
    bm_box(bm_dw, (0.46, 0.40, 0.05), loc=(0, 0, 0.38))

    make_obj("Press_Teak", bm_tk, m["teak"], col)
    make_obj("Press_DarkWood", bm_dw, m["darkwood"], col)
    make_obj("Press_Iron", bm_ir, m["iron"], col)
    make_obj("Press_Tray", bm_bm, m["bamboo"], col)
    make_obj("Press_Block", bm_gd, m["gold"], col)
    return export_collection_glb("B_CheesePress", "cheese_press.glb")


def build_composter(m):
    col = clear_collection("B_Composter")
    bm_dw, bm_bm, bm_cp, bm_lf = (bmesh.new() for _ in range(4))

    for sx in (-0.34, 0.34):
        for sy in (-0.30, 0.30):
            bm_box(bm_dw, (0.07, 0.07, 0.62), loc=(sx, sy, 0.31))
    for sz in (0.14, 0.32, 0.50):
        bm_box(bm_bm, (0.74, 0.035, 0.13), loc=(0, -0.32, sz))
        bm_box(bm_bm, (0.74, 0.035, 0.13), loc=(0, 0.32, sz))
        bm_box(bm_bm, (0.035, 0.64, 0.13), loc=(-0.36, 0, sz))
        bm_box(bm_bm, (0.035, 0.64, 0.13), loc=(0.36, 0, sz))
    bm_sphere(bm_cp, 0.32, u=14, v=10, loc=(0, 0, 0.48), scale=(1.05, 0.92, 0.42))
    for lx, ly in ((-0.12, -0.08), (0.14, 0.06), (0.02, -0.14)):
        bm_sphere(bm_lf, 0.09, u=8, v=6, loc=(lx, ly, 0.58), scale=(1.3, 0.7, 0.25), rot=(0.2, 0.1, lx * 4))

    make_obj("Composter_Posts", bm_dw, m["darkwood"], col)
    make_obj("Composter_Bamboo", bm_bm, m["bamboo"], col)
    make_obj("Composter_Soil", bm_cp, m["compost"], col)
    make_obj("Composter_Leaves", bm_lf, m["leaf"], col)
    return export_collection_glb("B_Composter", "composter.glb")


def build_solar_array(m):
    col = clear_collection("B_SolarArray")
    bm_ir, bm_sl, bm_lat = (bmesh.new() for _ in range(3))

    bm_box(bm_lat, (0.72, 0.56, 0.08), loc=(0, 0, 0.04))
    bm_cyl(bm_ir, 0.042, 0.052, 0.56, 10, loc=(0, 0.08, 0.32))
    bm_box(bm_ir, (0.94, 0.66, 0.04), loc=(0, 0.02, 0.62), rot=(0.52, 0, 0), bevel=0.008)
    bm_box(bm_sl, (0.88, 0.60, 0.022), loc=(0, 0.005, 0.642), rot=(0.52, 0, 0))

    make_obj("Solar_Base", bm_lat, m["laterite"], col)
    make_obj("Solar_Frame", bm_ir, m["iron"], col)
    make_obj("Solar_Panel", bm_sl, m["solar"], col, uv_scale=1.2)
    return export_collection_glb("B_SolarArray", "solar_array.glb")


def build_greenhouse(m):
    col = clear_collection("B_Greenhouse")
    bm_bm, bm_gl = bmesh.new(), bmesh.new()
    bm_box(bm_bm, (0.98, 0.08, 0.06), loc=(0, -0.47, 0.03))
    bm_box(bm_bm, (0.98, 0.08, 0.06), loc=(0, 0.47, 0.03))
    bm_box(bm_bm, (0.08, 0.98, 0.06), loc=(-0.47, 0, 0.03))
    bm_box(bm_bm, (0.08, 0.98, 0.06), loc=(0.47, 0, 0.03))
    # Corner bamboo frame posts & arched roof ribs
    for sx in (-0.46, 0.46):
        for sy in (-0.46, 0.46):
            bm_cyl(bm_bm, 0.022, 0.022, 0.72, 8, loc=(sx, sy, 0.36))
    bm_box(bm_bm, (0.96, 0.03, 0.03), loc=(0, -0.46, 0.72))
    bm_box(bm_bm, (0.96, 0.03, 0.03), loc=(0, 0.46, 0.72))
    bm_box(bm_bm, (0.03, 0.96, 0.03), loc=(-0.46, 0, 0.72))
    bm_box(bm_bm, (0.03, 0.96, 0.03), loc=(0.46, 0, 0.72))
    # Arch ribs
    for sx in (-0.46, 0.0, 0.46):
        pts = [(sx, math.cos(a) * 0.46, 0.72 + math.sin(a) * 0.28) for a in [i * math.pi / 10 for i in range(11)]]
        bm_tube_along_points(bm_bm, pts, 0.018, segs=6)
    bm_box(bm_gl, (0.92, 0.92, 0.74), loc=(0, 0, 0.40))

    make_obj("GH_Frame", bm_bm, m["bamboo"], col)
    make_obj("GH_Glass", bm_gl, m["glass"], col)
    return export_collection_glb("B_Greenhouse", "greenhouse.glb")


def build_scarecrow(m):
    col = clear_collection("B_Scarecrow")
    bm_bm, bm_kr, bm_th, bm_sk = (bmesh.new() for _ in range(4))

    bm_cyl(bm_bm, 0.034, 0.040, 1.38, 8, loc=(0, 0, 0.69))
    bm_cyl(bm_bm, 0.024, 0.024, 0.96, 8, loc=(0, 0, 0.98), rot=(0, math.pi / 2, 0))
    # Krama cloth shirt body & draped arms
    bm_cyl(bm_kr, 0.14, 0.20, 0.46, 10, loc=(0, 0, 0.86))
    bm_cyl(bm_kr, 0.07, 0.09, 0.30, 8, loc=(-0.28, 0, 0.96), rot=(0, math.pi / 2, 0))
    bm_cyl(bm_kr, 0.07, 0.09, 0.30, 8, loc=(0.28, 0, 0.96), rot=(0, math.pi / 2, 0))
    # Burlap head + woven straw hat
    bm_sphere(bm_sk, 0.135, u=12, v=10, loc=(0, 0, 1.24))
    bm_cyl(bm_th, 0.30, 0.02, 0.17, 16, loc=(0, 0, 1.40))
    # Straw tufts at hands
    for sx in (-0.45, 0.45):
        bm_cyl(bm_th, 0.015, 0.065, 0.14, 8, loc=(sx, 0, 0.96), rot=(0, math.pi / 2 if sx > 0 else -math.pi / 2, 0))

    make_obj("Scare_Bamboo", bm_bm, m["bamboo"], col)
    make_obj("Scare_Krama", bm_kr, m["krama"], col)
    make_obj("Scare_Head", bm_sk, m["sack"], col)
    make_obj("Scare_Straw", bm_th, m["thatch"], col)
    return export_collection_glb("B_Scarecrow", "scarecrow.glb")


def build_apiary_hive(m):
    col = clear_collection("B_ApiaryHive")
    bm_hv, bm_dw, bm_rf, bm_br = (bmesh.new() for _ in range(4))

    for sx in (-0.22, 0.22):
        for sy in (-0.22, 0.22):
            bm_box(bm_dw, (0.05, 0.05, 0.26), loc=(sx, sy, 0.13))
    bm_box(bm_hv, (0.56, 0.56, 0.28), loc=(0, 0, 0.40), bevel=0.01)
    bm_box(bm_hv, (0.52, 0.52, 0.24), loc=(0, 0, 0.68), bevel=0.01)
    bm_box(bm_dw, (0.28, 0.12, 0.04), loc=(0, -0.32, 0.28))  # landing board
    bm_box(bm_rf, (0.64, 0.64, 0.08), loc=(0, 0, 0.85), bevel=0.01)
    bm_box(bm_br, (0.14, 0.03, 0.03), loc=(0, -0.28, 0.68))

    make_obj("Hive_Boxes", bm_hv, m["hive"], col)
    make_obj("Hive_Legs", bm_dw, m["darkwood"], col)
    make_obj("Hive_Roof", bm_rf, m["clay"], col)
    make_obj("Hive_Handle", bm_br, m["brass"], col)
    return export_collection_glb("B_ApiaryHive", "apiary_hive.glb")


def build_sprinkler(m):
    col = clear_collection("B_Sprinkler")
    bm_ir, bm_br, bm_sl = (bmesh.new() for _ in range(3))
    bm_cyl(bm_ir, 0.14, 0.18, 0.12, 12, loc=(0, 0, 0.06))
    bm_cyl(bm_br, 0.032, 0.036, 0.34, 10, loc=(0, 0, 0.26))
    bm_cyl(bm_sl, 0.095, 0.095, 0.025, 16, loc=(0, 0, 0.49))

    make_obj("Sprinkler_Base", bm_ir, m["iron"], col)
    make_obj("Sprinkler_Pipe", bm_br, m["brass"], col)
    make_obj("Sprinkler_Solar", bm_sl, m["solar"], col)

    # Rotating spray head named 'Head'
    bm_hd = bmesh.new()
    bm_cyl(bm_hd, 0.045, 0.045, 0.06, 12, loc=(0, 0, 0))
    bm_cyl(bm_hd, 0.015, 0.022, 0.24, 8, loc=(0, 0, 0), rot=(0, math.pi / 2, 0))
    hd = make_obj("Head", bm_hd, m["brass"], col)
    hd.location = (0, 0, 0.44)
    return export_collection_glb("B_Sprinkler", "sprinkler.glb")


def build_spirit_house(m):
    col = clear_collection("B_SpiritHouse")
    bm_lat, bm_gd, bm_gl, bm_lt = (bmesh.new() for _ in range(4))

    bm_box(bm_lat, (0.58, 0.58, 0.12), loc=(0, 0, 0.06), bevel=0.01)
    bm_cyl(bm_lat, 0.11, 0.14, 0.72, 8, loc=(0, 0, 0.46))
    bm_box(bm_lat, (0.52, 0.52, 0.08), loc=(0, 0, 0.86), bevel=0.01)
    bm_box(bm_gd, (0.34, 0.34, 0.30), loc=(0, 0, 1.05), bevel=0.01)
    bm_cyl(bm_gd, 0.30, 0.06, 0.28, 4, loc=(0, 0, 1.34), rot=(0, 0, math.pi / 4))
    bm_cyl(bm_gd, 0.03, 0.008, 0.22, 8, loc=(0, 0, 1.56))
    bm_cyl(bm_gl, 0.045, 0.045, 0.10, 8, loc=(0, -0.18, 0.96))
    bm_sphere(bm_lt, 0.06, u=8, v=6, loc=(0.14, -0.18, 0.94), scale=(1.0, 1.0, 0.7))

    make_obj("Spirit_Pedestal", bm_lat, m["laterite"], col)
    make_obj("Spirit_Gold", bm_gd, m["gold"], col)
    make_obj("Spirit_Candle", bm_gl, m["glow"], col)
    make_obj("Spirit_Lotus", bm_lt, m["lotus"], col)
    return export_collection_glb("B_SpiritHouse", "spirit_house.glb")


def build_village_well(m):
    col = clear_collection("B_VillageWell")
    bm_lat, bm_dw, bm_rf, bm_tk = (bmesh.new() for _ in range(4))

    bm_cyl(bm_lat, 0.58, 0.62, 0.48, 16, loc=(0, 0, 0.24))
    for sx in (-0.48, 0.48):
        bm_cyl(bm_dw, 0.055, 0.050, 1.02, 8, loc=(sx, 0, 0.96))
    bm_cyl(bm_tk, 0.06, 0.06, 0.98, 10, loc=(0, 0, 0.96), rot=(0, math.pi / 2, 0))
    _add_pitched_roof(bm_rf, 1.24, 0.88, 0.42, 1.42, overhang=0.18)

    make_obj("Well_Laterite", bm_lat, m["laterite"], col)
    make_obj("Well_Posts", bm_dw, m["darkwood"], col)
    make_obj("Well_Roller", bm_tk, m["teak"], col)
    make_obj("Well_Roof", bm_rf, m["clay"], col)
    return export_collection_glb("B_VillageWell", "village_well.glb")


def run():
    m = _mats()
    exported = [
        build_khmer_stilt_house(m),
        build_village_market(m),
        build_rice_mill_windmill(m),
        build_preserve_vat(m),
        build_cheese_press(m),
        build_composter(m),
        build_solar_array(m),
        build_greenhouse(m),
        build_scarecrow(m),
        build_apiary_hive(m),
        build_sprinkler(m),
        build_spirit_house(m),
        build_village_well(m),
    ]
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    print(f"Buildings exported ({len(exported)}):")
    for p in exported:
        print(" -", os.path.basename(p))


if __name__ == "__main__":
    run()
