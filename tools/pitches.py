import argparse
import json
import math
import sys
from hashlib import sha256
from importlib import import_module
from pathlib import Path
from random import Random

import bmesh
import bpy
import numpy as np

sys.dont_write_bytecode = True
tools = Path(__file__).resolve().parent
sys.path.insert(0, str(tools))
for scan in ("marble_cliff_05", "rock_face_03"):
    path = tools.parent / ".work" / "scans" / f"{scan}_disp_2k.png"
    if not path.is_file():
        raise FileNotFoundError(f"Offline bake requires {path}")
import rift
import seam
import slab
from pillar import grain, pack, relief, weather

output = tools.parent / ".work" / "pitches"
pair = ("sundial.bin", "sundial-weather.webp")
faces = {
    "sundial": "Sundial Arête", "needle": "Needle Gate", "switchback": "Switchback",
    "glass": "Pale Glass", "book": "Black Book", "seam": "Golden Seam",
}
formations = ("prow", "corner", "chimney", "traverse", "open", "seam")
west_rise = 0.654


def chimney(x, y, u, v, chip, grit):
    seam = np.interp(y, [-2.1, -0.14, 0.27, 1.12, 2.19, 2.86, 3.21, 4.28, 5.72],
                     [-0.97, -0.622, -0.531, -0.408, -0.429, -0.364, -0.381, -0.454, -0.323])
    shear = seam - x + 0.18 * chip + 0.016 * grit
    west = np.minimum.reduce([
        6.81 * shear,
        3.76 * shear + 0.187 + 0.075 * (y - 1.87),
        1.63 * shear + 0.436 + 0.15 * abs(v - 1.41),
    ])
    edge = np.interp(y, [-2.1, -0.49, 0.75, 1.56, 2.26, 2.98, 3.35, 4.34, 5.75],
                     [1.46, 1.17, 0.871, 0.817, 0.776, 0.846, 0.901, 1.461, 1.636])
    across = x - edge + 0.29 * chip - 0.02 * grit
    east = np.minimum.reduce([
        4.01 * across,
        1.78 * across + 0.232 + 0.091 * abs(v - 2.07),
        0.58 + 0.067 * (u - 1.18) + 0.051 * (v - 2.18),
        0.686 - 0.193 * (u - 1.12) + 0.038 * (v - 1.82),
        0.512 + 0.31 * abs(v - 1.73 + 0.58 * (u - 1.32)),
    ])
    shoulder = np.minimum.reduce([
        1.27 * (across - 0.18),
        0.783 + 0.17 * (u - 1.43) - 0.05 * v,
        0.647 - 0.28 * (u - 1.71) - 0.031 * v,
        0.61 + 0.57 * (u - 1.69) + 0.055 * v,
        0.5 + 0.82 * (v - 1.75 + 0.52 * (u - 1.36)),
    ])
    return np.maximum(0, np.minimum(west_rise, west)) + np.maximum(0, np.maximum(east, shoulder))


def sheet(x, y):
    strike = x - 0.16 * (y - 2.21)
    dip = y + 0.371 * x
    plane = np.minimum(0.258 - 0.015 * dip, 0.125 - 0.105 * strike + 0.005 * (dip - 2.36))
    lower = np.minimum.reduce([
        0.163 - 0.111 * abs(strike - 0.34) - 0.048 * (dip - 1.07),
        0.206 * (2.685 - dip),
        0.118 * (dip + 1.32) + 0.061 * strike,
        0.132 + 0.054 * strike,
    ])
    upper = np.minimum.reduce([
        0.082 + 0.111 * strike,
        0.198 + 0.09 * (strike - 1.47) - 0.117 * (dip - 4.97),
        0.323 * (dip - 4.211),
    ])
    bank = np.maximum(0, 0.236 * (x - 1.62) + 0.031 * (y - 1.69))
    return plane + 0.47 * np.maximum(0, lower) + np.maximum(0, upper) + bank


def wall(seed, formation="prow"):
    if formation == "seam":
        return seam.wall()
    pick = Random(f"sundial/{seed}/bed").uniform
    x, y = rift.x_grid, rift.y_grid
    chip = weather(relief(x + 0.22 * y, y - 0.22 * x))
    grit = weather(grain(x, y))
    drift = np.interp(y, [-1, 1.2, 2.7, 5.3], [pick(-0.16, 0.16) for _ in range(4)])
    u = x + 0.32 * chip + 0.046 * grit + drift
    v = y - 0.36 * chip + 0.078 * weather(grain(y, x)) + pick(-0.2, 0.2) + pick(-0.09, 0.09) * u
    v += np.interp(u, [-1.19, -0.75, -0.11, 0.19, 0.46, 0.88], [0.094, -0.034, -0.11, 0.025, -0.029, 0.056])
    foundation = 0.089 - 0.35 * np.maximum(0, abs(u + 0.36) - 1.29)
    west = np.minimum.reduce([
        0.174 - 0.074 * (u + 1.13) + 0.013 * v,
        0.186 + 0.154 * (u + 1.22) - 0.023 * v,
        0.148 - 0.28 * (u + 0.76) + 0.027 * v,
    ])
    terrace = np.minimum.reduce([
        0.212 - 0.131 * (u + 1.23) + 0.019 * (v - 3),
        0.204 + 0.213 * (u + 1.04) + 0.052 * (v - 3),
        0.18 + 0.71 * (v - 2.03) + 0.29 * (u + 1.27),
        0.173 + 1.58 * (3.69 - v) - 0.52 * (u + 1.24),
    ])
    keel = u + 0.196 * v
    apron = np.minimum.reduce([
        0.194 + 0.129 * (keel - 0.07),
        0.216 - 0.091 * (keel - 0.07),
        0.21 + 1.18 * (0.914 - v + 0.37 * u),
        0.24 + 0.68 * (v + 1.28 + 0.51 * u),
    ])
    flank = np.minimum.reduce([
        0.143 + 0.067 * u + 0.016 * v,
        0.234 - 0.115 * u - 0.012 * v,
        0.215 + 0.37 * (u + 0.42) - 0.014 * v,
        0.23 - 0.61 * (keel - 1.069) + 0.061 * v,
    ])
    sail = np.minimum.reduce([
        0.221 + 0.118 * (u - 0.1) + 0.047 * (v - 2.11),
        0.239 - 0.161 * (u - 0.19) - 0.018 * (v - 2.36),
        0.22 + 0.52 * (v - 1.55) - 0.19 * u,
        0.217 + 1.04 * (2.481 - v - 0.41 * u),
    ])
    crown = np.minimum.reduce([
        0.228 - 0.134 * (u + 0.26) - 0.043 * (v - 3.77),
        0.201 + 0.247 * (u + 0.22) + 0.057 * (v - 3.76),
        0.15 + 0.57 * (v - 3.031 - 0.52 * u),
        0.21 + 1.42 * (4.091 - v + 0.28 * u),
    ])
    shoulder = np.minimum.reduce([
        0.198 + 0.15 * (keel - 1.154) + 0.021 * (v - 4.25),
        0.182 - 0.24 * (keel - 1.62),
        0.14 + 0.54 * (v - 4.23 + 0.47 * u),
    ])
    toe = np.minimum.reduce([
        0.33 - 0.42 * (u + 1.95) + 0.039 * (v - 1.43),
        0.28 + 0.64 * (u + 1.98) + 0.03 * (v - 1),
        0.152 - 1.45 * (u + 1.574) + 0.027 * v,
        0.58 * (v + 0.74 - 0.36 * (u + 2.1)),
        0.31 + 1.36 * (2.24 - 0.46 * (u + 1.87) - v),
    ])
    shield = np.minimum.reduce([
        0.17 - 0.36 * (u + 1.55) + 0.05 * (v - 2.46),
        0.55 + 0.51 * (u + 1.89) - 0.095 * (v - 2.04),
        0.215 - 1.24 * (u + 1.65) + 0.092 * (v - 3.27),
        0.175 + 0.73 * (v - 2.44 + 0.4 * (u + 1.87)),
        0.28 + 0.84 * (5.18 - 0.25 * u - v),
    ])
    axis = u - 1.55 + 0.16 * (v - 1.56)
    pedestal = np.minimum.reduce([
        0.34 + 0.32 * axis - 0.04 * (v - 1),
        0.35 - 0.46 * (axis - 0.12) + 0.11 * v,
        0.239 + 1.15 * (u - 1.016) + 0.032 * v,
        0.236 + 0.71 * (v + 0.82 - 0.49 * axis),
        0.19 + 0.92 * (2.26 + 0.32 * axis - v),
    ])
    arch = np.minimum.reduce([
        0.26 + 0.49 * (u - 1.14) + 0.061 * (v - 3.1),
        0.427 - 0.223 * (u - 1.44) - 0.042 * (v - 3.42),
        0.24 + 0.77 * (u - 1.1) + 0.066 * (v - 3),
        0.139 + 0.97 * (v - 2.19 - 0.37 * axis),
        0.258 + 0.47 * (5.271 - v - 0.18 * axis),
    ])
    if formation == "traverse":
        toe -= 0.12
        pedestal -= 0.073
        arch -= 0.034
    bed = np.maximum.reduce([foundation, west, terrace, apron, flank, sail, crown, shoulder, toe, shield, pedestal, arch])
    if formation == "chimney":
        pocket = np.minimum.reduce([
            0.067 - 0.039 * abs(u - 0.17 + 0.18 * (v - 2.69)),
            0.24 * (x + 0.57 + 0.074 * (v - 2.78)),
            0.23 * (0.88 - x + 0.093 * (v - 2.62)),
            0.16 * (y - 1.81 + 0.13 * (x - 0.24) + 0.16 * chip),
            0.19 * (3.53 - y + 0.26 * u),
        ])
        bed += chimney(x, y, u, v, chip, grit) - np.maximum(0, pocket)
    elif formation == "traverse":
        plate = np.minimum.reduce([
            0.231 + 0.082 * (y - 3.27) - 0.102 * x + 0.124 * np.maximum(0, y + 0.24 * x - 3.51),
            0.23 + 0.169 * (x + 0.482) + 0.045 * (y - 3.02),
            0.212 + 0.24 * (y - 2.755) + 0.028 * x,
            0.238 - 0.184 * (x - 0.45) + 0.091 * (y - 2.98),
            0.244 + 0.333 * (4.111 - y - 0.263 * x),
        ])
        bed = np.maximum(bed, plate) + sheet(x, y)
    fade = np.clip(np.minimum(3 - abs(x), 4.5 - abs(y - 2)), 0, 1)
    depth = bed + 0.056 * y + 0.32 * chip + 0.045 * grit
    return np.rint(4000 * depth * fade ** 2 * (3 - 2 * fade)).astype("<i2")


def solid(points, bevel):
    return {"points": [[round(v, 4) for v in p] for p in points], "bevel": round(bevel, 4)}


def walls(seed, blocks, formation):
    if formation not in formations:
        raise ValueError(f"Unknown formation {formation}")
    if formation == "prow":
        return
    del blocks["gnomon"]
    if formation == "traverse":
        del blocks["meridian"]
        return
    if formation == "open":
        return
    pick = Random(f"joint/{seed}/east").uniform
    lean, front = pick(-0.038, 0.045), pick(0.89, 1.07)
    blocks["east-wall"] = solid([
        (0.87, 0.15, 0.184), (0.842, 0.731, 0.646), (0.868, 1.072, front - 0.15),
        (0.81, 1.854, 0.68), (0.813, 2.09, 0.162), (0.85 + lean, 3.234, 0.494),
        (0.942 + lean, 3.388, front - 0.042), (1.031, 2.337, front + 0.089),
        (1.267, 1.907, front), (1.59, 0.847, 0.533), (1.525, 2.981, 0.491),
        (1.378, 0.203, -0.14), (0.933, 2.413, -0.108), (1.421, 3.227, -0.137),
    ], 0.009)
    if formation == "corner":
        return
    del blocks["meridian"]
    pick = Random(f"joint/{seed}/west").uniform
    lean, front = pick(-0.026, 0.031), pick(0.83, 0.91)
    blocks["west-wall"] = solid([
        (-0.597, 0.668, 0.106), (-0.568, 0.941, 0.531), (-0.55, 1.148, front - 0.037),
        (-0.452, 1.191, 0.552), (-0.421, 1.941, 0.312), (-0.401, 2.544, 0.65),
        (-0.407 + lean, 3.376, 0.541), (-0.469 + lean, 3.128, front - 0.08),
        (-0.511, 2.654, front + 0.049), (-0.569, 1.437, front + 0.028),
        (-0.579, 1.612, 0.451), (-0.532, 2.807, 0.329), (-0.578, 0.817, -0.12),
        (-0.494, 1.821, -0.149), (-0.519, 3.092, -0.04),
    ], 0.007)


def pieces(seed, edits=None, formation="prow"):
    if formation == "seam":
        return {name: shape for name, shape in (seam.blocks() | (edits or {})).items() if shape is not None}
    blocks = {
        "gnomon": solid([
            (0.81, 1.896, 0.558), (0.933, 1.535, 0.694), (1.572, 1.093, 0.496),
            (1.94, 1.294, 0.201), (1.584, 1.968, 0.471), (1.226, 2.609, 0.523),
            (0.873, 3.304, 0.584), (0.756, 3.192, 0.773), (0.834, 2.914, 0.832),
            (1.041, 2.238, 0.913), (1.241, 1.5, 0.781), (1.11, 2.959, -0.238),
            (1.754, 1.505, -0.3), (1.086, 2.265, -0.19), (1.609, 2.02, -0.24),
        ], 0.013),
        "meridian": solid([
            (-0.684, 0.659, 0.124), (-0.651, 1.417, 0.263), (-0.559, 1.938, 0.388),
            (-0.522, 2.077, 0.413), (-0.425, 1.961, 0.338), (-0.412, 1.803, 0.248),
            (-0.486, 1.174, 0.184), (-0.556, 0.883, 0.223), (-0.527, 1.585, 0.343),
            (-0.67, 1.256, -0.19), (-0.54, 1.884, -0.13), (-0.487, 1.285, -0.09),
        ], 0.006),
    }

    def fan(name, heel, tip, span, back, flakes=0):
        rng = Random(f"sundial/{seed}/{name}")
        pick = rng.uniform
        x, y, z = heel
        dx, dy, dz = (b - a for a, b in zip(heel, tip))
        length = math.hypot(dx, dy)
        shift = span * pick(-0.15, 0.15)
        sweep = span * pick(-0.22, 0.22)
        height = span * pick(-0.107, 0.139)
        slip = pick(-0.093, 0.093) if span > 0.35 else pick(-0.046, 0.046)
        width = span * rng.choice([-1, 1]) * pick(0.74, 1.16)

        def point(t, side, rise):
            offset = (shift + t * sweep + side * width) / length
            u = x + dx * (t + slip) + dy * offset
            v = y + dy * (t + slip) - dx * offset
            return u, v, z + dz * t + height + rise * span

        t = pick(0.27, 0.78)
        front = [
            point(0, pick(-0.12, 0.14), -0.07),
            point(pick(0.04, 0.3), -0.39, -0.22),
            point(t, pick(-0.58, -0.36), -0.17),
            point(pick(0.76, 0.99), -0.16, -0.03),
            point(1, pick(0.04, 0.22), 0.03),
            point(pick(0.57, 0.9), 0.36, pick(-0.32, -0.04)),
            point(pick(0.1, 0.53), 0.51, -0.23),
            point(t, 0, pick(0.066, 0.187)),
        ]
        if span > 0.35:
            grade = pick(-0.164, 0.124)
            front[0] = point(0, -0.28, -0.09)
            front[6] = point(grade + 0.047, 0.412, -0.153)
            front[3] = point(0.935 - grade, -0.383, -0.102)
            front.append(point(1 + grade, 0.336, pick(-0.215, -0.01)))
        root = [(*point(u, side, 0)[:2], back) for u, side in
                [(0.12, -0.09), (0.42, 0.33), (0.91, 0.05), (0.54, -0.29)]]
        blocks[name] = solid(front + root, min(0.013, 0.022 * span))
        for i in range(rng.randint(1, flakes) if flakes else 0):
            start = t + pick(-0.27, 0.07)
            end = start + pick(0.085, 0.323)
            side = pick(-0.28, 0.27)
            a = point(start, side, 0.116 - 0.55 * abs(side))
            b = point(end, side + pick(-0.27, 0.26), pick(0.103, 0.241) - 0.33 * abs(side))
            fan(f"{name}-{i + 1}", a, b, span * pick(0.101, 0.31), back)

    if formation not in ("chimney", "traverse"):
        fan("plinth", (1.885, -1.61, -0.096), (0.914, 0.696, 0.336), 1.04, -0.34, 2)
        fan("heel", (1.847, -0.46, 0.236), (1.491, 1.065, 0.423), 0.672, -0.32, 3)
        fan("east", (2.471, -0.044, 0.034), (1.449, 2.427, 0.547), 1.104, -0.39, 2)
        if formation != "corner":
            fan("mantle", (2.024, 1.939, 0.341), (1.177, 3.186, 0.742), 0.69, -0.231, 3)
        fan("eave", (2.645, 1.136, -0.19), (1.927, 4.684, 0.504), 1.117, -0.37, 2)
        fan("gouge", (1.38, 3.016, 0.698), (0.925, 4.829, 0.288), 0.51, -0.24, 2)
        fan("crown", (1.24, 3.423, 0.518), (1.599, 5.815, 0.058), 0.878, -0.47)
        fan("scarp", (-2.487, -1.327, -0.259), (-1.781, 1.324, 0.423), 0.867, -0.62, 3)
        fan("west", (-1.75, 0.17, 0.283), (-2.105, 2.93, 0.51), 0.765, -0.6, 2)
        fan("spur", (-2.503, 1.157, -0.112), (-1.766, 2.29, 0.47), 0.687, -0.69, 4)
        fan("spire", (-2.314, 2.016, 0.255), (-1.686, 4.275, 0.401), 0.81, -0.58, 2)
        fan("horn", (-1.878, 3.103, 0.388), (-2.282, 5.637, 0.09), 0.957, -0.65)
        fan("notch", (-0.66, 2.138, 0.238), (-0.384, 3.147, 0.384), 0.258, -0.16, 2)
        fan("needle", (-0.529, 2.957, 0.334), (-0.243, 3.889, 0.269), 0.232, -0.13)
        fan("lintel", (-0.339, 3.861, 0.266), (-0.734, 5.322, 0.064), 0.396, -0.215, 2)
        fan("wing", (-0.517, 3.33, 0.323), (-0.928, 3.74, 0.173), 0.213, 0.024)
    fan("talon", (1.056, 0.52, 0.297), (0.37, 0.948, 0.148), 0.262, 0.012)

    def socket(name, x, y, z, angle, length, rake):
        c, s = math.cos(angle), math.sin(angle)
        pick = Random(f"sundial/{seed}/{name}").uniform
        for side, suffix in [(-1, "foot"), (1, "cap")]:
            def lip(t, across, drop):
                u, v = t * length, across * side
                return x + c * u - s * v, y + s * u + c * v, z - drop

            width = pick(0.166, 0.268)
            tail = rake * pick(0.62, 1.2)
            blocks[f"{name}-{suffix}"] = solid([
                lip(-0.47, 0.014, 0.023), lip(-0.09, 0.016, -0.004), lip(0.33, 0.024, 0.008),
                lip(0.64, 0.066, 0.083), lip(0.19 + tail * 0.43, 0.078, pick(0.006, 0.033)),
                lip(tail, width, 0.103), lip(0.49 * tail - 0.38, width * 0.67, 0.051),
                lip(-0.867, width * 0.39, 0.092), lip(-0.33, 0.004, 0.247), lip(0.42, 0.008, 0.237),
                lip(0.47 * tail, width * 0.8, 0.255),
            ], 0.003)

    rise = west_rise if formation == "chimney" else 0
    socket("key", 0.39, 1.347, 0.309, -0.226, 0.341, -0.72)
    socket("split", -0.853, 1.52, 0.235 + rise, 1.29, 0.342, -1.22)
    socket("shutter", -0.307, 2.435, 0.287, -0.341, 0.416, 0.74)
    socket("sill", -1.371, 3.632, 0.287 + rise, 0.262, 0.389, -1.13)
    walls(seed, blocks, formation)
    blocks.update(edits or {})
    return {name: shape for name, shape in blocks.items() if shape is not None}


def snap(skin, xyz):
    skin.verts.index_update()
    faces = np.array([[v.index for v in f.verts] for f in skin.faces])
    target = xyz * 4000
    grid = np.rint(target).astype(np.int64)
    for step in range(1, 6):
        a, b, c = grid[faces].transpose(1, 0, 2)
        flat = ~np.any(np.cross(b - a, c - a), axis=1)
        if not flat.any():
            return grid / 4000
        for indices in faces[flat]:
            tri = grid[indices]
            opposite = tri[[1, 2, 0]] - tri[[2, 0, 1]]
            if np.any(np.cross(opposite[0], opposite[1])):
                continue
            i = np.argmax(np.sum(opposite ** 2, axis=1))
            vertex, axis = indices[i], np.argmin(abs(opposite[i]))
            grid[vertex, axis] += step if grid[vertex, axis] < target[vertex, axis] else -step
    raise ValueError("Cannot resolve a bevel on the quarter-millimetre grid")


def mesh(blocks, formation="prow"):
    skin = bmesh.new()
    shells = [shape for _, shape in sorted(blocks.items()) if "faces" in shape]
    for name, shape in sorted(blocks.items()):
        points = np.array(shape["points"])
        if not np.isfinite(points).all() or np.abs(points).max() > 8 or np.linalg.matrix_rank(points - points[0]) != 3:
            raise ValueError(f"{name}: expected a volume of 3D points in metres")
        if "faces" not in shape:
            rift.polyhedron(skin, points, shape["bevel"])
    xyz = rift.refine(skin, 0.089, 0.235)
    x, y, z = xyz.T.copy()
    broad, fine = (seam.broad, seam.fine) if formation == "seam" else (0.32, 0.061)
    wear = broad / 0.32 * np.clip(0.35 + (z - 0.22) * 2, 0.35, 1)
    xyz[:, 0] += wear * (0.29 * relief(z + 0.24 * x, y) + 0.059 * grain(z, y))
    xyz[:, 1] += wear * (0.24 * relief(x, z - 0.42 * y) + 0.057 * grain(x + 0.39 * y, z))
    xyz[:, 2] += broad * relief(x + 0.22 * y, y - 0.22 * x) + fine * grain(x, y)
    if formation == "traverse":
        xyz[:, 2] += sheet(xyz[:, 0], xyz[:, 1])
    elif formation in slab.wear:
        xyz = slab.weathered(formation, x, y, z)
    if shells:
        xyz = slab.join(skin, xyz, shells)
    vertices, faces = pack(skin, snap(skin, xyz))
    if shells:
        shade = np.concatenate([shape["shade"] for shape in shells])
        vertices[-len(shade):, 3] = np.rint(4000 * shade)
    if len(faces) != 2 * len(vertices) - 4 * len(blocks):
        raise ValueError("Open Sundial shell after packing")
    order = np.lexsort(vertices[:, [3, 2, 0, 1]].T)
    faces = np.argsort(order).astype("<u2")[faces]
    start = np.argmin(faces, axis=1)[:, None]
    faces = np.take_along_axis(faces, (start + np.arange(3)) % 3, axis=1)
    return vertices[order], faces[np.lexsort(faces.T[::-1])]


def minerals(stone, chip, grit, rough):
    x, y = rift.x_grid, rift.y_grid
    quartz = relief(0.64 * x + 0.23 * y, 0.44 * y - 0.25 * stone)
    field = 0.502 + 1.93 * quartz + 0.76 * rough + 0.37 * grit + 0.68 * chip
    return np.clip(field + 0.19 * stone, 0, 1)


def deposits(stone, blocks):
    springs = []
    for name, shape in blocks.items():
        if shape["bevel"] < 0.005 and not name.endswith("-foot"):
            continue
        x, y, _ = max(shape["points"], key=lambda p: p[2] + 0.16 * p[1])
        span = min(0.214, 0.072 + 9 * shape["bevel"])
        springs.append((x, y, span, span * 0.68))
    return rift.weathering(stone, springs, minerals)


def binary(depth, vertices, faces):
    return depth.tobytes() + len(vertices).to_bytes(2, "little") + vertices.tobytes() + faces.tobytes()


def sunlight(stone, mask):
    iron, quartz, damp = np.moveaxis(mask, -1, 0)
    tilt, cross = np.gradient(stone, 0.01)
    sun = np.clip((0.55 + 0.63 * cross - 0.55 * tilt) / np.sqrt(1 + cross ** 2 + tilt ** 2), 0, 1)
    horizon = stone.copy()
    for step in range(2, 89, 2):
        offset = round(1.145 * step)
        target = horizon[:-step, offset:]
        np.maximum(target, stone[step:, :-offset] - step * 0.01, out=target)
    shade = np.clip(1 - 26 * (horizon - stone), 0, 1)
    light = (0.26 + sun * shade) * (0.61 + 0.48 * quartz - 0.33 * damp)
    return np.stack([light * (1 + 0.09 * iron), light * (0.95 - 0.19 * iron), light * (0.91 - 0.28 * iron)], axis=-1)


def write(folder, seed, blocks, depth, vertices, faces, edits=None, proof=False, formation="prow", game=0, springs=None):
    if formation == "seam":
        game, springs = 4000 * seam.game(rift.x_grid, rift.y_grid), seam.springs
    stone = rift.exposed(depth + game, vertices, faces)
    mask = rift.weathering(stone, springs, minerals) if springs else deposits(stone, blocks)
    bed = (depth + game) / 4000 - 0.056 * rift.y_grid
    routes = {}
    for name, start, end in [("west", 152, 229), ("east", 256, 368)]:
        area = np.s_[230:706, start:end]
        z = stone[area]
        routes[name] = {
            "bedrock": round(float(np.mean(z == bed[area])), 3),
            "depth_p05_p50_p95": np.percentile(z, [5, 50, 95]).round(3).tolist(),
        }
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "sundial.bin").write_bytes(binary(depth, vertices, faces))
    rift.save_deposits(mask, folder / "sundial-weather.webp", "Sundial Arête deposits")
    manifest = {
        "seed": seed, "formation": formation, "vertices": len(vertices), "triangles": len(faces),
        "sha256": {name: sha256((folder / name).read_bytes()).hexdigest() for name in pair},
        "routes": routes, "pieces": {name: shape for name, shape in (blocks | (edits or {})).items() if not shape or "faces" not in shape},
    }
    (folder / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    if proof:
        rift.save_deposits(sunlight(stone, mask), folder / "proof.webp", "Relief study")
    print(folder, len(blocks), "solids,", len(vertices), "vertices,", len(faces), "triangles", routes)


def install(folder, seed, destination, face="sundial"):
    if face not in faces:
        raise ValueError(f"Unknown pitch {face}")
    manifest = json.loads((folder / "manifest.json").read_text())
    if manifest["seed"] != seed:
        raise ValueError(f"{folder}: expected seed {seed}")
    assets = {name: (folder / name).read_bytes() for name in pair}
    for name, data in assets.items():
        if sha256(data).hexdigest() != manifest["sha256"][name]:
            raise ValueError(f"{name} does not match seed {seed}; rebake before installing")
    for name, data in assets.items():
        (destination / name.replace("sundial", face)).write_bytes(data)
    print(f"Installed {faces[face]} seed {seed} in {destination}")


def main():
    if bpy.data.filepath:
        raise RuntimeError("Bake in a new background Blender process with --factory-startup")
    parser = argparse.ArgumentParser(description="Bake pitch candidates into .work/pitches/<seed>")
    parser.add_argument("seeds", nargs="*", type=int)
    parser.add_argument("--formation", choices=formations, help="Change the main rock formation before sculpting")
    parser.add_argument("--edits", type=Path, help='JSON: copy named entries from manifest.json under "pieces", '
                        'edit their XYZ points in metres, or set an entry to null to omit it')
    parser.add_argument("--proof", action="store_true", help="Include a CPU sunlight study of each relief")
    parser.add_argument("--self-test", action="store_true", help="Check the packed surfaces and Copper compatibility")
    parser.add_argument("--install", type=int, metavar="SEED", help="Install one verified candidate pair in public/stone")
    parser.add_argument("--face", choices=list(faces), help="Destination of --install (default: sundial)")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    if args.install is not None:
        if args.seeds or args.edits or args.proof or args.self_test or args.formation:
            parser.error("use --install SEED on its own, after baking and inspecting that seed")
        install(output / str(args.install), args.install, tools.parent / "public" / "stone", args.face or "sundial")
        return
    if args.face:
        parser.error("--face requires --install SEED")
    if args.self_test:
        import test_pitches
        test_pitches.run()
    elif not args.seeds:
        parser.error("supply integer seeds after -- or use --self-test")
    recipe = json.loads(args.edits.read_text()) if args.edits else {}
    edits = recipe.get("pieces", {})
    formation = args.formation or recipe.get("formation", "prow")
    for seed in args.seeds:
        if "shape" in recipe:
            shape = recipe["shape"]
            blocks, depth, *finish = import_module(shape).carve()
            shell = mesh(blocks, shape if shape in slab.wear else formation)
            write(output / str(seed), seed, blocks, depth, *shell, None, args.proof, formation, *finish)
            continue
        blocks = pieces(seed, edits, formation)
        write(output / str(seed), seed, blocks, wall(seed, formation), *mesh(blocks, formation), edits, args.proof, formation)


if __name__ == "__main__":
    main()
