import bpy
import bmesh
import math
import os
import numpy as np
from mathutils import Vector, Matrix, Euler

ROOT_DIR = r"C:\Users\LY SIVMENG\.gemini\antigravity\scratch\cambodian-farming-game"
MODELS_DIR = os.path.join(ROOT_DIR, "public", "models")
RENDERS_DIR = os.path.join(ROOT_DIR, "blender", "renders")
BLEND_PATH = os.path.join(ROOT_DIR, "blender", "cambodian_farm_assets.blend")

os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(RENDERS_DIR, exist_ok=True)

_IMG_CACHE = {}
_MAT_CACHE = {}


def get_or_create_collection(name, parent=None):
    if name in bpy.data.collections:
        col = bpy.data.collections[name]
    else:
        col = bpy.data.collections.new(name)
        if parent is None:
            bpy.context.scene.collection.children.link(col)
        else:
            parent.children.link(col)
    return col


def link_to_collection(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def clear_collection(name):
    if name not in bpy.data.collections:
        return get_or_create_collection(name)
    col = bpy.data.collections[name]
    for obj in list(col.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    return col


def make_image_from_array(name, arr_rgba):
    """arr_rgba: float32 numpy array (H, W, 4) in [0, 1]. Packed into blend file."""
    if name in bpy.data.images:
        img = bpy.data.images[name]
        bpy.data.images.remove(img)
    h, w, _ = arr_rgba.shape
    img = bpy.data.images.new(name, width=w, height=h, alpha=True)
    img.pixels.foreach_set(np.clip(arr_rgba, 0.0, 1.0).astype(np.float32).ravel())
    img.pack()
    _IMG_CACHE[name] = img
    return img


def get_texture(tex_name):
    if tex_name in _IMG_CACHE and _IMG_CACHE[tex_name].name in bpy.data.images:
        return _IMG_CACHE[tex_name]
    if tex_name in bpy.data.images:
        _IMG_CACHE[tex_name] = bpy.data.images[tex_name]
        return _IMG_CACHE[tex_name]

    rng = np.random.default_rng(abs(hash(tex_name)) % (2**31))
    s = 256
    yy, xx = np.mgrid[0:s, 0:s].astype(np.float32) / s
    arr = np.ones((s, s, 4), dtype=np.float32)

    if tex_name == "krama_red":
        # Authentic Cambodian red & cream checkered woven scarf
        grid_x = np.sin(xx * 2 * math.pi * 8) > 0
        grid_y = np.sin(yy * 2 * math.pi * 8) > 0
        stripe_x = (np.abs((xx * 8) % 1.0 - 0.5) < 0.08)
        stripe_y = (np.abs((yy * 8) % 1.0 - 0.5) < 0.08)
        weave = 0.06 * np.sin((xx + yy) * 2 * math.pi * 64)
        red = np.array([0.68, 0.14, 0.13], dtype=np.float32)
        dark = np.array([0.46, 0.08, 0.09], dtype=np.float32)
        cream = np.array([0.93, 0.89, 0.80], dtype=np.float32)
        rgb = np.zeros((s, s, 3), dtype=np.float32)
        both = grid_x & grid_y
        none = (~grid_x) & (~grid_y)
        mix = grid_x ^ grid_y
        rgb[both] = dark
        rgb[mix] = red * 0.65 + cream * 0.35
        rgb[none] = cream
        rgb[stripe_x | stripe_y] *= 0.90
        arr[..., :3] = rgb + weave[..., None]

    elif tex_name == "teak_wood":
        # Rich weathered Cambodian teak planks
        planks = 6
        pidx = np.floor(yy * planks)
        py = (yy * planks) % 1.0
        seam = (py < 0.04) | (py > 0.96)
        grain = 0.5 + 0.5 * np.sin((xx * 6 + 0.18 * np.sin(yy * 14 + pidx * 2.3) + pidx * 0.7) * 2 * math.pi * 2.5)
        fine = rng.normal(0, 0.03, (s, s)).astype(np.float32)
        tone = 0.82 + 0.22 * (np.sin(pidx * 4.1) * 0.5 + 0.5)
        base = np.array([0.36, 0.21, 0.11], dtype=np.float32)
        light = np.array([0.52, 0.33, 0.18], dtype=np.float32)
        rgb = (base[None, None, :] * (1 - grain[..., None]) + light[None, None, :] * grain[..., None]) * tone[..., None]
        rgb += fine[..., None]
        rgb[seam] *= 0.38
        arr[..., :3] = rgb

    elif tex_name == "dark_wood":
        grain = 0.5 + 0.5 * np.sin((yy * 16 + 0.15 * np.sin(xx * 9)) * math.pi)
        fine = rng.normal(0, 0.025, (s, s)).astype(np.float32)
        base = np.array([0.19, 0.11, 0.06], dtype=np.float32)
        light = np.array([0.30, 0.18, 0.10], dtype=np.float32)
        arr[..., :3] = base + (light - base) * grain[..., None] + fine[..., None]

    elif tex_name == "clay_roof":
        # Scalloped terracotta Cambodian roof tiles
        rows, cols = 10, 12
        ry = (yy * rows) % 1.0
        ridx = np.floor(yy * rows)
        cx = ((xx * cols) + 0.5 * (ridx % 2)) % 1.0
        ridge = np.sin(cx * math.pi)
        overlap = np.clip(ry * 1.4, 0.35, 1.0)
        var = 0.85 + 0.25 * (np.sin(ridx * 3.1 + np.floor(xx * cols) * 1.9) * 0.5 + 0.5)
        moss = np.clip(rng.normal(0, 1, (s, s)) - 1.6, 0, 1) * (1 - ry)
        base = np.array([0.62, 0.24, 0.13], dtype=np.float32)
        hi = np.array([0.78, 0.34, 0.18], dtype=np.float32)
        rgb = (base + (hi - base) * ridge[..., None]) * overlap[..., None] * var[..., None]
        rgb = rgb * (1 - 0.35 * moss[..., None]) + np.array([0.22, 0.32, 0.14]) * (0.35 * moss[..., None])
        arr[..., :3] = rgb

    elif tex_name == "laterite":
        # Porous warm Angkor sandstone / laterite masonry
        rows, cols = 6, 4
        ridx = np.floor(yy * rows)
        ry = (yy * rows) % 1.0
        cx = ((xx * cols) + 0.5 * (ridx % 2)) % 1.0
        mortar = (ry < 0.06) | (cx < 0.04)
        pits = (rng.random((s, s)) > 0.86).astype(np.float32) * 0.18
        noise = rng.normal(0, 0.045, (s, s)).astype(np.float32)
        base = np.array([0.52, 0.39, 0.31], dtype=np.float32)
        var = 0.88 + 0.20 * (np.sin(ridx * 2.7 + np.floor(xx * cols) * 3.3) * 0.5 + 0.5)
        rgb = base * var[..., None] + noise[..., None] - pits[..., None]
        rgb[mortar] = np.array([0.34, 0.28, 0.23])
        arr[..., :3] = rgb

    elif tex_name == "bamboo_weave":
        sx = (xx * 10) % 1.0
        sy = (yy * 10) % 1.0
        ix = np.floor(xx * 10)
        iy = np.floor(yy * 10)
        over = ((ix + iy) % 2) == 0
        shade_x = 0.72 + 0.28 * np.sin(sy * math.pi)
        shade_y = 0.72 + 0.28 * np.sin(sx * math.pi)
        shade = np.where(over, shade_x, shade_y)
        base = np.array([0.72, 0.58, 0.33], dtype=np.float32)
        tint = np.where(over, 1.05, 0.90)
        arr[..., :3] = base * (shade * tint)[..., None] + rng.normal(0, 0.02, (s, s, 1)).astype(np.float32)

    elif tex_name == "straw_hat":
        # Radial palm-leaf woven farmer hat
        dx, dy = xx - 0.5, yy - 0.5
        rad = np.sqrt(dx * dx + dy * dy)
        ang = np.arctan2(dy, dx)
        rings = 0.84 + 0.16 * np.sin(rad * 120)
        rays = 0.90 + 0.10 * np.sin(ang * 36 + rad * 18)
        base = np.array([0.82, 0.69, 0.42], dtype=np.float32)
        arr[..., :3] = base * (rings * rays)[..., None] + rng.normal(0, 0.02, (s, s, 1)).astype(np.float32)

    elif tex_name == "indigo_cloth":
        # Indigo cotton denim/workwear twill
        twill = 0.035 * np.sin((xx * 32 + yy * 32) * 2 * math.pi)
        slub = 0.025 * np.sin(yy * 48 * math.pi) * np.cos(xx * 16 * math.pi)
        base = np.array([0.16, 0.25, 0.38], dtype=np.float32)
        arr[..., :3] = base + twill[..., None] + slub[..., None] + rng.normal(0, 0.015, (s, s, 1)).astype(np.float32)

    elif tex_name == "linen_shirt":
        weave = 0.022 * (np.sin(xx * 90 * math.pi) + np.sin(yy * 90 * math.pi))
        base = np.array([0.88, 0.82, 0.70], dtype=np.float32)
        arr[..., :3] = base + weave[..., None] + rng.normal(0, 0.012, (s, s, 1)).astype(np.float32)

    elif tex_name == "skin_cambodian":
        # Warm natural Southeast Asian skin tone with subtle variation
        base = np.array([0.74, 0.51, 0.35], dtype=np.float32)
        warm = 0.025 * np.sin(xx * 9) * np.cos(yy * 7)
        pores = rng.normal(0, 0.012, (s, s)).astype(np.float32)
        rgb = base + warm[..., None] + pores[..., None]
        rgb[..., 0] += 0.015
        arr[..., :3] = rgb

    elif tex_name == "eye_iris":
        dx, dy = (xx - 0.5) * 2.0, (yy - 0.5) * 2.0
        r = np.sqrt(dx * dx + dy * dy)
        ang = np.arctan2(dy, dx)
        sclera = np.array([0.96, 0.94, 0.91], dtype=np.float32)
        iris_col = np.array([0.24, 0.14, 0.08], dtype=np.float32) * (0.8 + 0.35 * np.sin(ang * 24 + r * 6)[..., None])
        rgb = np.broadcast_to(sclera, (s, s, 3)).copy()
        in_iris = r < 0.44
        in_ring = (r > 0.38) & (r < 0.44)
        in_pupil = r < 0.20
        rgb[in_iris] = iris_col[in_iris]
        rgb[in_ring] *= 0.45
        rgb[in_pupil] = 0.02
        # Specular highlight dot
        spec = np.sqrt((dx - 0.13) ** 2 + (dy - 0.13) ** 2) < 0.075
        rgb[spec] = 1.0
        arr[..., :3] = rgb

    elif tex_name == "solar_panel":
        cells_x, cells_y = 6, 4
        cx = (xx * cells_x) % 1.0
        cy = (yy * cells_y) % 1.0
        grid = (cx < 0.04) | (cy < 0.04)
        bus = (np.abs(cx - 0.33) < 0.012) | (np.abs(cx - 0.67) < 0.012)
        rgb = np.broadcast_to(np.array([0.06, 0.12, 0.28], dtype=np.float32), (s, s, 3)).copy()
        rgb[..., 2] += 0.05 * np.sin(yy * math.pi)
        rgb[bus] = np.array([0.65, 0.72, 0.80])
        rgb[grid] = np.array([0.82, 0.86, 0.90])
        arr[..., :3] = rgb

    elif tex_name == "palm_bark":
        rings = 0.5 + 0.5 * np.sin(yy * 28 * math.pi + 0.4 * np.sin(xx * 6 * math.pi))
        base = np.array([0.25, 0.18, 0.13], dtype=np.float32)
        hi = np.array([0.42, 0.33, 0.25], dtype=np.float32)
        arr[..., :3] = base + (hi - base) * rings[..., None] + rng.normal(0, 0.03, (s, s, 1)).astype(np.float32)

    elif tex_name == "forged_iron":
        hammer = 0.5 + 0.5 * np.sin(xx * 24) * np.cos(yy * 22)
        noise = rng.normal(0, 0.04, (s, s)).astype(np.float32)
        v = 0.22 + 0.12 * hammer + noise
        arr[..., 0] = v * 0.98
        arr[..., 1] = v * 0.99
        arr[..., 2] = v * 1.04

    elif tex_name == "thatch_palm":
        strands = 0.5 + 0.5 * np.sin(xx * 95 + 2.2 * np.sin(yy * 8))
        base = np.array([0.52, 0.41, 0.22], dtype=np.float32)
        hi = np.array([0.74, 0.61, 0.34], dtype=np.float32)
        arr[..., :3] = base + (hi - base) * strands[..., None] + rng.normal(0, 0.03, (s, s, 1)).astype(np.float32)

    return make_image_from_array(tex_name, arr)


def make_mat(name, color=(0.7, 0.7, 0.7, 1.0), roughness=0.72, metallic=0.0,
             texture=None, uv_scale=1.0, alpha=1.0, emission=None, emission_strength=0.0,
             subsurface=0.0, double_sided=False):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (400, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (80, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    if len(color) == 3:
        color = (color[0], color[1], color[2], 1.0)
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if subsurface > 0 and "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = subsurface
    if emission is not None and "Emission Color" in bsdf.inputs:
        ec = emission if len(emission) == 4 else (emission[0], emission[1], emission[2], 1.0)
        bsdf.inputs["Emission Color"].default_value = ec
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if texture:
        img = get_texture(texture)
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.image = img
        tex_node.location = (-280, 80)
        if uv_scale != 1.0:
            tc = nt.nodes.new("ShaderNodeTexCoord")
            mp = nt.nodes.new("ShaderNodeMapping")
            mp.inputs["Scale"].default_value = (uv_scale, uv_scale, uv_scale)
            tc.location = (-720, 80)
            mp.location = (-500, 80)
            nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])
            nt.links.new(mp.outputs["Vector"], tex_node.inputs["Vector"])
        nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])

    if alpha < 0.99:
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "HASHED"
    mat.use_backface_culling = not double_sided
    _MAT_CACHE[name] = mat
    return mat


def auto_box_uv(bm, scale=1.0):
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv_layer].uv = (co.x * scale, co.y * scale)
            elif ax >= ay:
                loop[uv_layer].uv = (co.y * scale, co.z * scale)
            else:
                loop[uv_layer].uv = (co.x * scale, co.z * scale)


def make_obj(name, bm, mat=None, col=None, smooth=True, uv_scale=1.0, compute_uv=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if compute_uv:
        auto_box_uv(bm, scale=uv_scale)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    if mat is not None:
        obj.data.materials.append(mat)
    if col is not None:
        col.objects.link(obj)
    else:
        bpy.context.scene.collection.objects.link(obj)
    return obj


def bm_box(bm, size=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.0):
    m = Matrix.Translation(loc) @ Euler(rot, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    verts = res["verts"]
    if bevel > 0.0:
        edges = list({e for v in verts for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    return verts


def bm_cyl(bm, r1=0.5, r2=0.5, depth=1.0, segs=16, loc=(0, 0, 0), rot=(0, 0, 0), cap=True):
    m = Matrix.Translation(loc) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    res = bmesh.ops.create_cone(
        bm, cap_ends=cap, cap_tris=False, segments=segs,
        radius1=r1, radius2=r2, depth=depth, matrix=m
    )
    return res["verts"]


def bm_sphere(bm, radius=0.5, u=16, v=10, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0)):
    m = (Matrix.Translation(loc)
         @ Euler(rot, 'XYZ').to_matrix().to_4x4()
         @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0)))
    res = bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=radius, matrix=m)
    return res["verts"]


def bm_tube_along_points(bm, points, radii, segs=12, cap_start=True, cap_end=True):
    """Creates a smooth organic lofted tube through 3D points using parallel transport (no twist/pinch)."""
    rings = []
    n = len(points)
    prev_tangent = None
    side = None
    up = None
    for i, pt in enumerate(points):
        p = Vector(pt)
        if i == 0:
            tangent = (Vector(points[1]) - p).normalized()
        elif i == n - 1:
            tangent = (p - Vector(points[i - 1])).normalized()
        else:
            tangent = (Vector(points[i + 1]) - Vector(points[i - 1])).normalized()

        if prev_tangent is None:
            ref = Vector((0, 1, 0)) if abs(tangent.y) < 0.85 else Vector((1, 0, 0))
            side = tangent.cross(ref).normalized()
            up = side.cross(tangent).normalized()
        else:
            # Parallel transport previous frame onto new tangent so cross-sections never flip!
            rot_q = prev_tangent.rotation_difference(tangent)
            side = (rot_q @ side).normalized()
            up = (rot_q @ up).normalized()
        prev_tangent = tangent

        if isinstance(radii, (list, tuple)) and len(radii) == n:
            r = radii[i]
        else:
            r = radii
        rx, ry = r if isinstance(r, (list, tuple)) else (r, r)
        ring = []
        for s in range(segs):
            ang = 2 * math.pi * s / segs
            v = p + side * (math.cos(ang) * rx) + up * (math.sin(ang) * ry)
            ring.append(bm.verts.new(v))
        rings.append(ring)

    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segs):
            s2 = (s + 1) % segs
            try:
                bm.faces.new((r0[s], r0[s2], r1[s2], r1[s]))
            except ValueError:
                pass
    if cap_start:
        try:
            bm.faces.new(list(reversed(rings[0])))
        except ValueError:
            pass
    if cap_end:
        try:
            bm.faces.new(rings[-1])
        except ValueError:
            pass
    return rings


def export_collection_glb(col_name, filename, with_animation=False):
    col = bpy.data.collections.get(col_name)
    if not col or len(col.objects) == 0:
        print(f"[SKIP] Collection '{col_name}' empty.")
        return None
    bpy.ops.object.select_all(action='DESELECT')
    for obj in col.objects:
        obj.hide_viewport = False
        obj.hide_set(False)
        obj.select_set(True)
    bpy.context.view_layer.objects.active = list(col.objects)[0]

    out_path = os.path.join(MODELS_DIR, filename)
    kwargs = dict(
        filepath=out_path,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=False if with_animation else True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_animations=with_animation,
    )
    if with_animation:
        kwargs["export_skins"] = True
        kwargs["export_nla_strips"] = True
        kwargs["export_animation_mode"] = 'NLA_TRACKS'
        kwargs["export_def_bones"] = False
    try:
        bpy.ops.export_scene.gltf(**kwargs)
    except TypeError:
        # Fallback for minor exporter kwarg differences across Blender versions
        kwargs.pop("export_animation_mode", None)
        kwargs.pop("export_def_bones", None)
        bpy.ops.export_scene.gltf(**kwargs)

    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"[EXPORTED] {filename} ({size_kb:.1f} KB)")
    return out_path
