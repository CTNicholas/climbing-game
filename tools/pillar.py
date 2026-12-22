import math
import subprocess
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parents[1]
cache = root / ".work" / "scans"
cache.mkdir(parents=True, exist_ok=True)


def weather(values):
    for step in (1, 2):
        for axis in (0, 1):
            values = (np.roll(values, step, axis) + 2 * values + np.roll(values, -step, axis)) / 4
    return values


def scan(name):
    path = cache / f"{name}_disp_2k.png"
    if not path.exists():
        url = f"https://dl.polyhaven.org/file/ph-assets/Textures/png/2k/{name}/{path.name}"
        result = subprocess.run(["curl", "-fsSL", "--max-time", "90", url], check=True, capture_output=True)
        path.write_bytes(result.stdout)
    image = bpy.data.images.load(str(path))
    image.colorspace_settings.name = "Non-Color"
    pixels = np.empty(len(image.pixels), dtype=np.float32)
    image.pixels.foreach_get(pixels)
    values = pixels.reshape(2048, 2048, -1)[:, :, 0].copy()
    bpy.data.images.remove(image)
    values = weather(values)
    print(name, "depth range", np.percentile(values, [5, 50, 95]))

    def sample(u, v):
        i = np.rint(u * 2048 - 0.5).astype(int) % 2048
        j = np.rint(v * 2048 - 0.5).astype(int) % 2048
        return values[j, i]

    return sample


def relief(x, y):
    return cliff(x * 0.174 + 0.51, y * 0.174 + 0.26) - 0.827


def grain(x, y):
    return rock(x * 0.367 + 0.52, y * 0.367 + 0.22) - 0.566


def wall():
    y, x = np.mgrid[-250:651, -300:301] / 100
    chip = weather(relief(x, y))
    grit = weather(grain(x, y))
    u = x + 0.37 * chip + 0.056 * grit
    v = y - 0.27 * chip + 0.048 * weather(grain(y, x))
    split = np.interp(v, [-1, 0.5, 1.65, 2.4, 3.51, 4.39, 6], [-0.96, -0.59, -0.48, -0.53, -0.34, -0.48, -0.23])
    seam = u - split
    west = np.minimum.reduce([
        -0.013 - 0.16 * (u + 0.96) + 0.037 * v,
        -0.33 - 2.34 * seam,
        0.26 + 0.73 * (u + 1.53) - 0.052 * v,
    ])
    corner = 0.065 + 0.186 * v - u
    nose = np.minimum.reduce([
        0.235 - 0.19 * corner,
        0.155 + 0.29 * corner + 0.047 * u,
        -0.36 + 3.82 * seam,
        0.25 - 0.58 * (u - 0.62) - 0.033 * v,
    ])
    plate = np.minimum.reduce([
        0.117 - 0.08 * u + 0.016 * v,
        1.28 * (v - 0.34 + 0.39 * u),
        1.7 * (1.94 - 0.29 * u - v),
        0.78 * (u + 0.31) - 0.055 * v,
        0.33 - 0.34 * u,
    ])
    shoulder = np.minimum.reduce([
        0.13 - 0.063 * (v - 2.68),
        0.58 * (u + 0.24) + 0.096 * (v - 2.68),
        0.57 * (v - 2.72) + 0.31 * u,
        1.76 * (3.65 + 0.33 * u - v),
    ])
    arete = np.minimum.reduce([
        0.43 + 0.32 * (u + 1.8),
        -1.41 * (u + 1.63 - 0.11 * v),
        0.65 * (v - 0.31 * u) + 0.15,
        1.11 * (3.21 + 0.49 * (u + 1.7) - v),
    ])
    back = -0.31 + 0.06 * u + 0.072 * np.maximum(0, v - 3.1)
    face = np.maximum.reduce([nose + np.maximum(plate, 0) + np.maximum(shoulder, 0), west, arete, back])
    weight = np.clip(np.minimum(3 - abs(x), 4.5 - abs(y - 2)), 0, 1)
    depth = (face + 0.61 * chip + 0.084 * grit) * weight ** 2 * (3 - 2 * weight)
    return np.rint(4000 * depth).astype("<i2")


def block(mesh, rings):
    verts = [mesh.verts.new((x, y + grade * (x - 1.3) + pitch * z, z))
             for y, grade, pitch, points in rings for x, z in points]
    interior = bmesh.ops.convex_hull(mesh, input=verts)["geom_interior"]
    bmesh.ops.delete(mesh, geom=interior, context="VERTS")


splits = [
    ((1.39, -0.44, 0.54), (-0.34, 1, 0.14), 0.96, 0.089),
    ((1.12, 0.94, 0.72), (-0.33, 1, 0.31), 0.85, 0.095),
    ((1.72, 1.27, 0.72), (0.46, 1, 0.13), 0.41, 0.048),
    ((1.28, 1.29, 0.81), (1, -0.41, 0.48), 0.54, 0.061),
    ((1.19, 1.7, 0.72), (0.18, 1, -0.31), 0.63, 0.134),
    ((1.08, 1.94, 0.52), (-0.47, 1, 0.03), 0.52, 0.043),
    ((1.49, 2.93, 0.49), (-0.21, 1, -0.36), 0.83, 0.14),
    ((1.37, 3.48, 0.41), (1, 0.52, 0.39), 0.76, 0.077),
]
profile = [-4, -1, -0.63, -0.53, 0.05, 0.49, 0.75, 0.87, 1.7]


def cleave(skin):
    for origin, normal, _, depth in splits:
        n = Vector(normal).normalized()
        for t in profile:
            bmesh.ops.bisect_plane(skin, geom=skin.verts[:] + skin.edges[:] + skin.faces[:],
                                   plane_co=Vector(origin) + n * (t * depth * 0.19), plane_no=n, dist=0.0001)
    bmesh.ops.triangulate(skin, faces=skin.faces[:])
    coords = np.array([v.co[:] for v in skin.verts])
    xyz = coords.copy()
    for origin, normal, radius, depth in splits:
        n = normal / np.linalg.norm(normal)
        inward = np.array([0.43, 0, -1.])
        inward -= np.dot(inward, n) * n
        delta = coords - origin
        d = np.sum(delta * n, axis=1) / (depth * 0.19)
        weight = np.clip(1.5 - np.sum(delta ** 2, axis=1) * 1.5 / radius ** 2, 0, 1)
        amount = np.interp(d, profile, [-0.19, -0.42, -0.43, -0.41, 0.94, 1, 0.19, 0.16, 0.065], left=0, right=0)
        xyz += (depth * amount * weight)[:, None] * inward
    return xyz


def blade():
    mesh = bmesh.new()
    block(mesh, [
        (-1.55, 0.27, 0.58, [(0.93, -0.57), (1.36, 0.51), (1.74, 0.39), (2.19, -0.45)]),
        (-0.53, 0, 0, [(0.69, 0.03), (1.24, 0.66), (1.71, 0.61), (2.1, 0.24)]),
        (0.21, -0.41, -0.17, [(0.78, -0.39), (1.11, 0.33), (1.57, 0.48), (2.28, -0.51)]),
    ])
    block(mesh, [
        (0.25, -0.39, 0.12, [(0.91, -0.51), (1.03, 0.29), (1.51, 0.45), (2.26, -0.55)]),
        (0.48, -0.32, 0.18, [(1.09, 0.76), (1.39, 0.89), (1.74, 0.75), (2.04, 0.22)]),
        (1.63, 0.36, 0, [(0.81, 0.035), (0.91, 0.55), (1.21, 0.91), (1.41, 0.88), (1.79, 0.65)]),
        (2.41, 0.31, -0.24, [(0.94, -0.41), (1.02, 0.42), (1.28, 0.67), (1.55, 0.71), (1.98, -0.42)]),
    ])
    block(mesh, [
        (2.51, 0.28, -0.22, [(0.82, -0.56), (0.94, 0.25), (1.34, 0.52), (1.63, 0.4), (2.07, -0.51)]),
        (3.42, 0, 0, [(1.02, 0.07), (1.25, 0.53), (1.65, 0.45), (1.91, -0.08)]),
        (4.45, -0.27, -0.29, [(1.14, -0.61), (1.31, 0.11), (1.68, 0.38), (2.03, 0.23), (2.24, -0.47)]),
    ])
    data = bpy.data.meshes.new("Split Pillar")
    mesh.to_mesh(data)
    mesh.free()
    obj = bpy.data.objects.new(data.name, data)
    bpy.context.scene.collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    data.remesh_voxel_size = 0.0125
    bpy.ops.object.voxel_remesh()
    relax = obj.modifiers.new("Worn corners", "SMOOTH")
    relax.factor, relax.iterations = 0.68, 2
    simplify = obj.modifiers.new("Preserve crests", "DECIMATE")
    simplify.ratio = 0.097
    skin = bmesh.new()
    skin.from_object(obj, bpy.context.evaluated_depsgraph_get())
    xyz = cleave(skin)
    x, y, z = xyz.T.copy()
    xyz[:, 0] += 0.52 * relief(z, y) + 0.057 * grain(z, y)
    xyz[:, 1] += 0.52 * relief(x, z) + 0.048 * grain(x, z)
    xyz[:, 2] += 0.69 * relief(x, y) + 0.096 * grain(x, y)
    return pack(skin, xyz)


def pack(skin, xyz):
    assert len(xyz) < 65536, len(xyz)
    for vertex, co in zip(skin.verts, xyz):
        vertex.co = co
    skin.normal_update()
    skin.verts.index_update()
    tree = BVHTree.FromBMesh(skin)
    rays = [Vector((math.cos(i * 2.4), math.sin(i * 2.4), (i + 0.5) / 16 - 1)).normalized() for i in range(32)]
    shade = []
    for v in skin.verts:
        origin = v.co + 0.003 * v.normal
        blocked = sum(max(0, v.normal.dot(r)) for r in rays if v.normal.dot(r) > 0 and tree.ray_cast(origin, r, 0.5)[0])
        shade.append(max(0.12, min(1, v.co.z + 0.82) - 0.105 * blocked))
    vertices = np.rint(4000 * np.column_stack((xyz, shade))).astype("<i2")
    faces = np.array([[v.index for v in f.verts] for f in skin.faces], dtype="<u2")
    skin.free()
    return vertices, faces


def save(name, depth, vertices, faces):
    print(name, depth.shape, len(vertices), "vertices,", len(faces), "triangles")
    with (root / "public" / "stone" / f"{name}.bin").open("wb") as output:
        depth.tofile(output)
        np.array([len(vertices)], dtype="<u2").tofile(output)
        vertices.tofile(output)
        faces.tofile(output)


if not bpy.app.background or (__name__ == "__main__" and bpy.data.filepath):
    raise RuntimeError("Bake with blender --background --factory-startup --python-exit-code 1 --python tools/pillar.py")
cliff = scan("marble_cliff_05")
rock = scan("rock_face_03")
if __name__ == "__main__":
    save("pillar", wall(), *blade())
