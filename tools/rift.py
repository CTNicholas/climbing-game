import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pillar import grain, pack, relief, root, save, weather


y_grid, x_grid = np.mgrid[-250:651, -300:301] / 100


def wall():
    x, y = x_grid, y_grid
    chip = weather(relief(x, y))
    grit = weather(grain(x, y))
    u = x + 0.24 * chip - 0.054 * grit
    v = y - 0.18 * chip + 0.037 * weather(grain(y, x))
    fault = u - np.interp(v, [-2, 0.3, 1.58, 2.15, 3.1, 3.68, 4.95, 6],
                         [-0.94, -0.74, -0.525, -0.565, -0.375, -0.416, -0.255, -0.38])
    west = np.minimum.reduce([
        0.121 - 0.071 * (u + 1.24) + 0.028 * v,
        0.226 + 0.396 * (u + 1.41) - 0.041 * v,
        -0.327 - 2.94 * fault,
    ])
    flank = np.minimum.reduce([
        -0.06 + 0.49 * (u + 2.31) + 0.085 * v,
        0.176 - 0.188 * (u + 1.78) - 0.06 * v,
        -1.18 * (u + 1.63 - 0.134 * v),
        1.35 * (v - 0.32 - 0.28 * u),
    ])
    spine = np.interp(v, [-2.5, -0.33, 0.61, 1.76, 2.19, 3.25, 4.29, 4.63, 6.5],
                      [-0.09, 0.071, 0.167, 0.104, 0.162, 0.307, 0.236, 0.315, 0.09])
    east = u - 0.151 * v
    centre = np.minimum.reduce([
        spine + 0.195 * u,
        0.276 - 0.228 * east + 0.048 * v,
        -0.31 + 3.5 * fault,
        0.27 - 1.27 * (east - 0.672),
    ])
    step = np.minimum.reduce([
        0.113 - 0.105 * u,
        0.49 * (u + 0.33) - 0.06 * v,
        0.31 * (v + 0.54 * u - 0.09),
        1.66 * (1.98 - 0.153 * u - v),
    ])
    rail = np.minimum.reduce([
        0.052 + 0.091 * u,
        0.33 * (v - 2.39) - 0.067 * u,
        1.97 * (3.008 + 0.169 * u - v),
        1.01 * (0.825 - u),
    ])
    shoulder = np.minimum.reduce([
        0.037 + 0.144 * (u - 1.58) + 0.026 * v,
        0.245 - 0.365 * (u - 1.99),
        -0.313 + 1.93 * (east - 1.23),
    ])
    buttress = np.minimum.reduce([
        0.186 + 0.081 * v + 0.141 * (u + 2.07),
        -0.81 * (u + 1.86 - 0.042 * v),
        0.8 * (u + 2.74 - 0.069 * v),
        0.48 * (v + 1.12 + 0.37 * u),
    ])
    cap = np.minimum.reduce([
        0.084 - 0.092 * u + 0.18 * (v - 4.67),
        0.79 * (v - 4.59 + 0.29 * u),
        1.36 * (u + 1.9) + chip,
    ])
    plinth = np.minimum.reduce([
        0.053 + 0.13 * u + 0.32 * (0.07 - v),
        0.31 - 0.43 * u,
        0.55 * (v + 2.14 - 0.34 * u),
        1.8 * (0.21 - 0.24 * u - v),
    ])
    foundation = -0.36 + 0.054 * u + 0.079 * np.maximum(0, v - 2.92)
    bed = np.maximum.reduce([west, flank, buttress, centre + np.maximum(step, 0) + np.maximum(rail, 0),
                             shoulder, plinth, foundation, cap])
    fresh = np.clip(0.44 + 0.39 * np.abs(fault) + 0.34 * grit, 0.3, 1)
    depth = bed + (0.21 + 0.37 * fresh) * chip + 0.056 * grit
    fade = np.clip(np.minimum(3 - abs(x), 4.5 - abs(y - 2)), 0, 1)
    return np.rint(4000 * depth * fade ** 2 * (3 - 2 * fade)).astype("<i2")


def polyhedron(skin, points, bevel):
    verts = [skin.verts.new(p) for p in points]
    inner = bmesh.ops.convex_hull(skin, input=verts)["geom_interior"]
    bmesh.ops.delete(skin, geom=inner, context="VERTS")
    edges = dict.fromkeys(e for v in verts if v.is_valid for e in v.link_edges)
    crests = [e for e in edges if e.calc_face_angle() > 0.54]
    bmesh.ops.bevel(skin, geom=crests, affect="EDGES", offset=bevel, segments=1,
                    clamp_overlap=True, profile=0.5)


def wedges():
    skin = bmesh.new()

    def wedge(front, shift, bevel=0.009):
        shape = np.array(front)
        back = shape.copy()
        back[:, :2] = 0.8 * shape[:, :2] + 0.2 * np.mean(shape[:, :2], axis=0) + shift[:2]
        back[:, 2] = shift[2]
        polyhedron(skin, np.vstack((shape, back)), bevel)

    wedge([
        (0.49, -1.48, -0.13), (0.74, -0.42, 0.438), (0.932, -0.11, 0.465),
        (1.07, 0.415, 0.391), (1.432, 0.532, 0.38), (1.68, 0.23, 0.21),
        (1.74, -0.73, 0.088), (1.19, -1.72, -0.06), (1.22, -0.395, 0.49),
    ], (0.02, -0.16, -0.56))
    wedge([
        (0.641, -0.307, 0.282), (0.673, 0.163, 0.376), (0.787, 0.41, 0.459),
        (1.003, 0.36, 0.436), (0.937, -0.061, 0.486), (0.767, -0.621, 0.307),
    ], (-0.058, -0.08, -0.15), 0.005)
    wedge([
        (0.73, 0.591, 0.339), (0.792, 0.458, 0.51), (0.971, 0.506, 0.657),
        (1.227, 0.72, 0.611), (1.19, 1.21, 0.572), (0.856, 1.004, 0.58),
        (0.747, 0.866, 0.511),
    ], (0.17, 0.101, -0.53), 0.006)
    wedge([
        (0.761, 0.981, 0.446), (0.873, 0.821, 0.638), (0.982, 0.78, 0.776),
        (1.127, 0.96, 0.727), (1.304, 1.815, 0.739), (1.429, 2.497, 0.758),
        (1.347, 2.72, 0.822), (1.185, 2.637, 0.844), (1.035, 2.226, 0.74),
        (0.843, 1.79, 0.517), (0.966, 1.509, 0.863), (1.133, 2.145, 0.915),
    ], (0.075, 0.19, -0.533), 0.013)
    wedge([
        (0.722, 1.058, 0.282), (0.775, 1.283, 0.518), (0.863, 1.523, 0.65),
        (0.895, 1.761, 0.647), (0.753, 1.69, 0.357), (0.698, 1.305, 0.288),
    ], (-0.024, 0.08, -0.07), 0.004)
    wedge([
        (0.807, 0.932, 0.513), (0.864, 1.134, 0.731), (0.974, 1.319, 0.864),
        (1.171, 1.26, 0.822), (1.103, 1.078, 0.817), (0.932, 0.987, 0.769),
    ], (0.064, 0.087, 0.33), 0.003)
    wedge([
        (0.906, 1.762, 0.555), (0.976, 1.866, 0.809), (1.046, 2.261, 0.829),
        (1.113, 2.314, 0.888), (1.161, 2.181, 0.929), (1.143, 2.034, 0.926),
        (1.015, 1.772, 0.846),
    ], (-0.072, 0.121, 0.49), 0.003)
    wedge([
        (1.213, 1.627, 0.736), (1.352, 1.807, 0.713), (1.4, 2.004, 0.731),
        (1.286, 2.112, 0.849), (1.173, 2.065, 0.892), (1.166, 1.973, 0.882),
    ], (0.055, -0.048, 0.32), 0.004)
    wedge([
        (1.081, 2.421, 0.309), (1.162, 2.664, 0.704), (1.274, 2.783, 0.842),
        (1.449, 2.623, 0.725), (1.586, 3.315, 0.699), (1.699, 3.943, 0.519),
        (1.409, 4.206, 0.443), (1.258, 3.728, 0.592), (1.184, 3.246, 0.699),
        (1.421, 3.548, 0.744),
    ], (-0.043, 0.174, -0.579))
    wedge([
        (1.315, 3.798, 0.227), (1.49, 4.185, 0.476), (1.651, 4.572, 0.596),
        (1.8, 4.39, 0.493), (1.819, 4.944, 0.385), (1.497, 5.567, -0.18),
        (1.267, 5.021, 0.231), (1.205, 4.59, 0.306),
    ], (-0.02, 0.156, -0.52))
    wedge([
        (1.096, 2.806, 0.529), (1.173, 2.932, 0.717), (1.342, 2.885, 0.811),
        (1.429, 3.194, 0.783), (1.245, 3.578, 0.676), (1.156, 3.249, 0.619),
    ], (0.104, 0.021, 0.01), 0.005)
    wedge([
        (1.136, 0.42, 0.423), (1.22, 0.893, 0.516), (1.324, 1.457, 0.527),
        (1.508, 1.761, 0.563), (1.848, 1.658, 0.384), (2.238, 1.22, 0.185),
        (2.107, 0.126, 0.117), (1.712, -0.281, 0.213), (1.391, 0.46, 0.651),
    ], (0.176, -0.13, -0.39))
    wedge([
        (1.333, 1.673, 0.391), (1.477, 1.882, 0.652), (1.689, 1.801, 0.61),
        (2.025, 1.496, 0.283), (2.387, 2.715, 0.239), (1.951, 3.778, 0.413),
        (1.786, 3.502, 0.54), (1.687, 3.12, 0.6), (1.548, 2.802, 0.598),
    ], (0.147, 0.061, -0.414), 0.015)
    wedge([
        (1.76, 3.422, 0.33), (1.901, 3.761, 0.533), (2.283, 3.347, 0.361),
        (2.48, 4.133, 0.135), (2.018, 5.36, 0.141), (1.876, 4.54, 0.29),
    ], (0.026, 0.126, -0.33))
    wedge([
        (-2.205, -0.76, -0.009), (-1.884, -0.134, 0.261), (-1.732, 0.712, 0.344),
        (-1.472, 1.042, 0.24), (-1.484, 1.423, 0.114), (-1.96, 1.279, 0.261),
        (-2.24, 0.736, 0.047),
    ], (-0.034, -0.12, -0.424))
    wedge([
        (-2.172, 1.316, 0.104), (-1.965, 1.404, 0.34), (-1.719, 1.554, 0.383),
        (-1.574, 1.818, 0.251), (-1.479, 2.432, 0.21), (-1.55, 2.703, 0.177),
        (-1.988, 2.417, 0.329), (-2.173, 2.006, 0.137),
    ], (-0.09, 0.08, -0.433), 0.012)
    wedge([
        (-2.261, 2.409, 0.013), (-1.795, 2.653, 0.26), (-1.588, 2.815, 0.17),
        (-1.548, 3.473, 0.18), (-1.756, 4.426, 0.39), (-1.89, 4.063, 0.466),
        (-2.207, 3.846, 0.322), (-2.311, 3.225, 0.174),
    ], (-0.03, -0.09, -0.539))
    wedge([
        (-2.311, 0.266, -0.17), (-1.983, 0.506, 0.122), (-1.864, 1.375, 0.276),
        (-1.883, 2.176, 0.183), (-2.161, 2.676, 0.202), (-2.398, 1.325, -0.028),
    ], (0.16, -0.27, -0.61))
    wedge([
        (-1.047, -0.046, 0.124), (-0.872, 0.409, 0.153), (-0.689, 0.426, 0.137),
        (-0.644, 0.271, 0.116), (-0.673, -0.376, -0.035), (-0.957, -0.437, 0.093),
    ], (-0.134, -0.11, -0.237), 0.005)
    wedge([
        (-0.774, 0.627, 0.159), (-0.701, 1.003, 0.193), (-0.603, 1.706, 0.215),
        (-0.713, 1.781, 0.161), (-0.828, 1.318, 0.13), (-0.88, 0.941, 0.125),
    ], (-0.154, 0.035, -0.158), 0.004)
    wedge([
        (-0.65, 1.902, 0.069), (-0.529, 2.349, 0.244), (-0.495, 2.605, 0.171),
        (-0.743, 2.763, 0.085), (-1.179, 2.424, 0.085), (-0.967, 2.08, 0.135),
    ], (-0.02, 0.06, -0.294))
    wedge([
        (-0.494, 0.92, -0.02), (-0.433, 0.748, 0.026), (-0.339, 0.686, 0.059),
        (-0.298, 0.893, 0.093), (-0.264, 1.025, 0.079), (-0.394, 0.987, 0.058),
        (-0.468, 0.976, 0.012),
    ], (-0.055, 0.029, -0.145), 0.003)
    wedge([
        (-0.464, 1.096, -0.036), (-0.355, 1.164, 0.054), (-0.284, 1.292, 0.049),
        (-0.291, 1.407, 0.037), (-0.363, 1.381, 0.013), (-0.501, 1.316, -0.142),
        (-0.376, 1.28, 0.032),
    ], (-0.039, -0.066, -0.263), 0.003)
    wedge([
        (-0.257, 1.207, 0.054), (-0.217, 1.047, 0.089), (-0.081, 1.115, 0.156),
        (-0.102, 1.376, 0.126), (-0.157, 1.588, 0.061), (-0.206, 1.491, 0.031),
        (-0.236, 1.335, 0.072), (-0.15, 1.247, 0.143),
    ], (0.057, 0.011, -0.123), 0.004)
    wedge([
        (-0.422, 1.489, -0.059), (-0.379, 1.713, -0.004), (-0.239, 1.787, 0.039),
        (-0.165, 1.72, 0.063), (-0.268, 1.472, 0.012), (-0.351, 1.416, -0.021),
        (-0.273, 1.64, 0.054),
    ], (-0.06, -0.017, -0.191), 0.004)
    wedge([
        (-0.043, 2.041, 0.035), (-0.055, 2.197, 0.108), (-0.013, 2.274, 0.149),
        (0.17, 2.247, 0.115), (0.209, 2.155, 0.052), (0.068, 2.185, 0.139),
    ], (0.057, -0.024, -0.027), 0.003)
    wedge([
        (-0.352, 2.446, 0.031), (-0.218, 2.379, 0.079), (-0.014, 2.302, 0.1),
        (0.059, 2.485, 0.154), (0.027, 2.557, 0.177), (-0.055, 2.563, 0.162),
        (-0.156, 2.577, 0.115), (-0.289, 2.541, 0.06), (-0.083, 2.476, 0.169),
    ], (-0.041, 0.053, -0.06), 0.004)
    wedge([
        (-0.01, 2.652, 0.107), (-0.033, 2.804, 0.167), (-0.078, 2.971, 0.148),
        (0.018, 2.925, 0.18), (0.113, 2.798, 0.195), (0.15, 2.657, 0.096),
    ], (0.071, 0.013, -0.02), 0.0025)
    wedge([
        (0.446, 3.477, 0.197), (0.548, 3.269, 0.315), (0.604, 3.408, 0.332),
        (0.625, 3.554, 0.239), (0.568, 3.625, 0.237), (0.483, 3.582, 0.193),
    ], (0.064, -0.041, 0.076), 0.004)
    wedge([
        (0.221, 3.665, 0.075), (0.344, 3.514, 0.133), (0.429, 3.509, 0.18),
        (0.467, 3.621, 0.222), (0.441, 3.744, 0.179), (0.359, 3.791, 0.163),
        (0.311, 3.787, 0.114), (0.356, 3.673, 0.181),
    ], (-0.073, -0.027, -0.034), 0.003)
    wedge([
        (0.437, 3.822, 0.107), (0.568, 3.684, 0.186), (0.662, 3.753, 0.155),
        (0.509, 3.998, 0.105), (0.371, 4.084, 0.13), (0.332, 4.048, 0.106),
        (0.403, 3.891, 0.141),
    ], (0.056, 0.07, -0.018), 0.0035)
    return skin


def refine(skin, spacing=0.062, hidden=0.16):
    bmesh.ops.triangulate(skin, faces=skin.faces[:])
    for _ in range(8):
        edges = [e for e in skin.edges if e.calc_length() >
                 (spacing if e.verts[0].co.z + e.verts[1].co.z > 0.18 else hidden)]
        if not edges:
            break
        bmesh.ops.subdivide_edges(skin, edges=edges, cuts=1, use_grid_fill=True, use_single_edge=True)
        bmesh.ops.triangulate(skin, faces=[f for f in skin.faces if len(f.verts) > 3])
    assert all(e.is_contiguous for e in skin.edges)
    return np.array([v.co[:] for v in skin.verts])


def fin():
    skin = wedges()
    xyz = refine(skin)
    x, y, z = xyz.T.copy()
    crease = np.interp(y + 0.35 * z, [0, 0.92, 1.24, 1.67, 1.84, 2.03, 2.38, 2.88, 3.2, 4.4],
                       [0, -0.023, 0.039, -0.011, 0.012, -0.031, 0.058, -0.017, 0.032, 0])
    xyz[:, 0] += 0.34 * relief(z, y) + 0.064 * grain(z, y) + np.clip(z * 1.8, 0, 1) * crease
    xyz[:, 1] += 0.25 * relief(x, z) + 0.064 * grain(x + 0.32 * y, z)
    xyz[:, 2] += 0.39 * relief(x, y) + 0.085 * grain(x, y)
    for v, co in zip(skin.verts, np.rint(xyz * 4000) / 4000):
        v.co = co
    bmesh.ops.dissolve_degenerate(skin, dist=0.0001, edges=skin.edges[:])
    bmesh.ops.triangulate(skin, faces=[f for f in skin.faces if len(f.verts) > 3])
    assert all(e.is_contiguous for e in skin.edges)
    assert all(f.calc_area() > 0 for f in skin.faces)
    xyz = np.array([v.co[:] for v in skin.verts])
    return pack(skin, xyz)


def exposed(depth, vertices, faces):
    x, y = x_grid, y_grid
    tree = BVHTree.FromPolygons((vertices[:, :3] / 4000).tolist(), faces.tolist(), all_triangles=True)

    def foremost(u, v):
        hit = tree.ray_cast((u, v, 2), (0, 0, -1), 3)[0]
        return hit.z if hit else -2

    wedge = np.fromiter((foremost(u, v) for u, v in zip(x.flat, y.flat)), float).reshape(x.shape)
    return np.maximum(depth / 4000 - 0.056 * y, wedge)


def deposits(depth, vertices, faces):
    stone = exposed(depth, vertices, faces)
    return weathering(stone, [
        (-1.68, 2.58, 0.19, 0.104), (-1.14, 3.81, 0.21, 0.135), (-0.79, 1.67, 0.135, 0.16),
        (-0.38, 0.57, 0.115, 0.17), (0.04, 3.017, 0.159, 0.13), (0.34, 1.937, 0.143, 0.086),
        (0.58, 1.36, 0.096, 0.125), (0.798, 4.697, 0.18, 0.17), (1.134, 2.102, 0.138, 0.134),
        (1.436, 2.764, 0.22, 0.15), (1.849, 3.62, 0.123, 0.186), (1.737, 0.55, 0.32, 0.13),
    ], minerals)


def weathering(stone, sources, mineral):
    x, y = x_grid, y_grid
    grit = grain(x, y)
    chip = relief(x, y)
    rough = grain(x * 1.48, y * 0.38)
    shield = np.zeros_like(stone)
    for span in (4, 13, 33):
        for axis in (0, 1):
            dip = np.roll(stone, span, axis) + np.roll(stone, -span, axis) - 2 * stone
            shield += np.clip(dip * 50 / span, 0, 1)
    damp = np.clip(0.38 * weather(shield) + 0.14 + 0.35 * rough - 0.51 * grit, 0, 1)
    tilt, cross = np.gradient(stone)
    catch = np.clip(-tilt * 61, 0, 1)
    seams = np.zeros_like(stone)
    for u, v, width, length in sources:
        seams += np.exp(-((x - u + 0.045 * rough) / width) ** 2 - ((y - v) / length) ** 2)
    runnel = grain(5.73 * x + 0.087 * rough + 0.15 * chip, y * 0.319)
    flow = (0.026 + 0.27 * catch + 0.061 * damp) * seams * np.clip(0.62 + 3.6 * rough, 0, 1.5)
    drift = np.clip(-cross * 4 + 0.077 * grit, -0.26, 0.26)
    for j in range(len(flow) - 1, 0, -1):
        left = flow[j] * (0.015 + np.maximum(0, -drift[j]))
        right = flow[j] * (0.015 + np.maximum(0, drift[j]))
        flow[j - 1] += 0.989 * (flow[j] - left - right + np.roll(left, -1) + np.roll(right, 1))
    streak = np.clip(0.73 + 1.89 * runnel + 0.86 * rough + 0.31 * grit, 0.24, 1.18)
    iron = np.clip((1 - np.exp(-1.07 * flow)) * streak, 0, 1)
    return np.stack([iron, mineral(stone, chip, grit, rough), damp], axis=-1)


def minerals(stone, chip, grit, rough):
    x, y = x_grid, y_grid
    fold = x + 0.24 * y - 0.32 * stone
    field = relief(fold * 0.57, y * 0.4) + 0.23 * rough
    band = y - 2.613 - 0.318 * x + 0.16 * stone + 0.33 * chip + 0.047 * grit
    band += np.interp(x, [-3, -1.24, -0.86, -0.52, 0.23, 1.91, 3], [0, 0.11, 0.047, 0.14, -0.016, -0.105, 0])
    vein = np.clip(1.28 - np.abs(band) / np.clip(0.061 + 0.105 * rough, 0.012, 0.11), 0, 1)
    return np.clip(0.49 + 2.42 * field + 0.6 * chip + 0.421 * vein, 0, 1)


def save_deposits(mask, path=root / "public" / "stone" / "rift-weather.webp", name="Copper Rift deposits"):
    h, w = mask.shape[:2]
    image = bpy.data.images.new(name, width=w, height=h, alpha=False)
    image.colorspace_settings.name = "Non-Color"
    pixels = np.ones((h, w, 4), dtype=np.float32)
    pixels[:, :, :3] = mask
    image.pixels.foreach_set(pixels.ravel())
    image.filepath_raw = str(path)
    image.file_format = "WEBP"
    image.save()
    bpy.data.images.remove(image)


if __name__ == "__main__":
    if bpy.data.filepath:
        raise RuntimeError("Bake in a new background Blender process with --factory-startup")
    depth, (vertices, triangles) = wall(), fin()
    save("rift", depth, vertices, triangles)
    save_deposits(deposits(depth, vertices, triangles))
