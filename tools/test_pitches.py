import json
import sys
import unittest
from contextlib import redirect_stderr
from hashlib import sha256
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import pitches


def scratch():
    pitches.output.mkdir(parents=True, exist_ok=True)
    return TemporaryDirectory(dir=pitches.output)


class Sundial(unittest.TestCase):
    def test_install_requires_a_separate_selection_after_generation(self):
        with patch.object(pitches, "install") as install:
            for extra in (["137"], ["--proof"], ["--edits", "edits.json"], ["--self-test"]):
                args = ["blender", "--", "--install", "911", *extra]
                with self.subTest(args=extra), patch.object(sys, "argv", args), redirect_stderr(StringIO()) as error:
                    with self.assertRaises(SystemExit):
                        pitches.main()
                    self.assertIn("--install SEED on its own", error.getvalue())
            install.assert_not_called()

    def test_reroll_preserves_the_prow_but_moves_whole_planes(self):
        a, b = pitches.pieces(137), pitches.pieces(509)
        self.assertEqual(a, pitches.pieces(137))
        self.assertEqual(a["gnomon"], b["gnomon"])
        moved = 0
        for name in a.keys() & b.keys():
            centre = np.mean(a[name]["points"], axis=0)
            other = np.mean(b[name]["points"], axis=0)
            moved += np.linalg.norm(centre - other) > 0.085
        self.assertGreater(moved, 10)

    def test_pin_sculpt_or_remove_a_piece_without_rerolling_its_neighbours(self):
        donor = pitches.pieces(137)
        donor["gnomon"]["points"][0][2] += 0.052
        pinned = {"spire": donor["spire"], "gnomon": donor["gnomon"], "heel-1": None}
        expected = pitches.pieces(509)
        expected.update(pinned)
        del expected["heel-1"]
        self.assertEqual(expected, pitches.pieces(509, pinned))


class Geometry(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.blocks = pitches.pieces(137)
        cls.vertices, cls.faces = pitches.mesh(cls.blocks)
        cls.depth = pitches.wall(137)
        cls.stone = pitches.rift.exposed(cls.depth, cls.vertices, cls.faces)

    def test_rebaking_the_seed_repeats_the_binary(self):
        vertices, faces = pitches.mesh(pitches.pieces(137))
        np.testing.assert_array_equal(vertices, self.vertices)
        np.testing.assert_array_equal(faces, self.faces)

    def test_blender_index_order_does_not_change_a_named_sculpt(self):
        sculpt = {key: self.blocks[key] for key in ("gnomon", "meridian")}
        vertices, faces = pitches.mesh(sculpt)
        reordered = pitches.mesh(dict(reversed(sculpt.items())))
        np.testing.assert_array_equal(reordered[0], vertices)
        np.testing.assert_array_equal(reordered[1], faces)

    def test_packed_shells_are_closed_and_not_collapsed(self):
        for seed in (137, 509, 911):
            with self.subTest(seed=seed):
                blocks = pitches.pieces(seed)
                vertices, faces = (self.vertices, self.faces) if seed == 137 else pitches.mesh(blocks)
                self.assertLessEqual(len(vertices), 48000)
                self.assertEqual(len(faces), 2 * len(vertices) - 4 * len(blocks))
                a, b, c = vertices[faces, :3].astype(np.int64).transpose(1, 0, 2)
                collapsed = ~np.any(np.cross(b - a, c - a), axis=1)
                self.assertFalse(collapsed.any(), vertices[faces[collapsed], :3])
                i = faces.astype(np.int64)
                j = np.roll(i, 1, axis=1)
                np.testing.assert_array_equal(np.sort((i * 65536 + j).ravel()), np.sort((j * 65536 + i).ravel()))

    def test_a_broad_open_underside_catches_rays_from_below(self):
        tree = BVHTree.FromPolygons((self.vertices[:, :3] / 4000).tolist(), self.faces.tolist(), all_triangles=True)
        roof = 0
        for x in np.arange(0.76, 1.62, 0.025):
            for z in np.arange(0.53, 0.9, 0.025):
                p, normal, _, distance = tree.ray_cast((x, 0.92, z), (0, 1, 0), 1.72)
                if p and distance > 0.16 and normal.y < -0.25:
                    roof += 1
        self.assertGreater(roof, 85)

    def test_the_bed_changes_with_the_seed_and_meets_the_surrounding_cliff(self):
        self.assertEqual(self.depth.shape, (901, 601))
        self.assertEqual(self.depth.dtype, "<i2")
        self.assertFalse(self.depth[[0, -1], :].any() or self.depth[:, [0, -1]].any())
        delta = np.abs(self.depth.astype(float) - pitches.wall(509)) / 4000
        self.assertGreater(np.mean(delta[230:706, 152:368] > 0.025), 0.09)

    def test_both_routes_leave_bedrock_and_the_small_runtime_shelves_exposed(self):
        for left, right in [(152, 229), (256, 368)]:
            for start in [230, 388, 546]:
                area = np.s_[start:start + 158, left:right]
                surface = self.stone[area]
                bed = self.depth[area] / 4000 - 0.056 * pitches.rift.y_grid[area]
                self.assertGreater(np.mean((surface >= 0.06) & (surface <= 0.32)), 0.86)
                self.assertGreater(np.mean(surface == bed), 0.62)

    def test_both_outer_banks_have_folded_shoulders_beneath_the_detached_planes(self):
        bed = self.depth / 4000 - 0.056 * pitches.rift.y_grid
        for bank in (bed[212:727, 96:133], bed[212:727, 424:518]):
            self.assertGreater(np.mean(bank > 0.185), 0.33)
            self.assertGreater(np.ptp(bank), 0.24)

    def test_flaring_opposed_lips_above_both_lower_starts(self):
        for row, col, axis in [(385, 339, 0), (402, 215, 1)]:
            field = self.stone[row - 10:row + 11, col - 10:col + 11]
            across = np.moveaxis(field, axis, 0)
            recess = np.minimum(across[0:13], across[8:21]) - across[4:17]
            slots = np.minimum.reduce([recess[:, j:j + 15] for j in (2, 3, 4)]) > 0.026
            self.assertGreater(slots.sum(), 8)

    def test_candidate_pair_and_editable_manifest_come_from_the_same_shells(self):
        with scratch() as temp:
            folder = Path(temp)
            pitches.write(folder, 137, self.blocks, self.depth, self.vertices, self.faces, proof=True)
            recipe = json.loads((folder / "manifest.json").read_text())
            self.assertEqual(recipe["seed"], 137)
            self.assertEqual(recipe["pieces"], self.blocks)
            for name in ("sundial.bin", "sundial-weather.webp"):
                self.assertEqual(recipe["sha256"][name], sha256((folder / name).read_bytes()).hexdigest())
            geometry = (folder / "sundial.bin").read_bytes()
            self.assertEqual(int.from_bytes(geometry[self.depth.nbytes:self.depth.nbytes + 2], "little"), len(self.vertices))
            self.assertTrue(geometry.endswith(self.vertices.tobytes() + self.faces.tobytes()))
            image = bpy.data.images.load(str(folder / "sundial-weather.webp"))
            self.assertEqual(tuple(image.size), (601, 901))
            bpy.data.images.remove(image)
            self.assertTrue((folder / "proof.webp").is_file())
            sheltered = pitches.deposits(self.stone, self.blocks)
            bare = pitches.deposits(self.depth / 4000 - 0.056 * pitches.rift.y_grid, self.blocks)
            self.assertGreater(np.mean(abs(sheltered[..., 2] - bare[..., 2])), 0.025)

    def test_install_checks_the_seed_and_both_files_before_replacing_either(self):
        with scratch() as temp:
            folder = Path(temp)
            selected = folder / "137"
            target = folder / "stone"
            target.mkdir()
            pitches.write(selected, 137, self.blocks, self.depth, self.vertices, self.faces, proof=True)
            with self.assertRaisesRegex(ValueError, "seed"):
                pitches.install(selected, 509, target)
            self.assertFalse(list(target.iterdir()))
            pitches.install(selected, 137, target)
            self.assertEqual(sorted(p.name for p in target.iterdir()), ["sundial-weather.webp", "sundial.bin"])
            for file in target.iterdir():
                self.assertEqual(file.read_bytes(), (selected / file.name).read_bytes())
            (target / "sundial.bin").write_bytes(b"previous")
            (selected / "sundial-weather.webp").write_bytes(b"other seed")
            with self.assertRaisesRegex(ValueError, "sundial-weather.webp"):
                pitches.install(selected, 137, target)
            self.assertEqual((target / "sundial.bin").read_bytes(), b"previous")


class Copper(unittest.TestCase):
    def test_shared_bake_helpers_preserve_the_existing_copper_pair(self):
        def triangles(points, cells):
            data = points.view("<u8").ravel()[cells]
            order = (np.argmin(data, axis=1)[:, None] + np.arange(3)) % 3
            oriented = np.take_along_axis(data, order, axis=1)
            return oriented[np.lexsort(oriented.T)]

        rift = pitches.rift
        stone = rift.root / "public" / "stone"
        depth = rift.wall()
        vertices, faces = rift.fin()
        data = (stone / "rift.bin").read_bytes()
        n = depth.nbytes
        self.assertTrue(depth.tobytes() == data[:n], "Copper relief changed")
        self.assertEqual(len(vertices), int.from_bytes(data[n:n + 2], "little"))
        points = np.frombuffer(data, "<i2", vertices.size, n + 2).reshape(-1, 4)
        cells = np.frombuffer(data, "<u2", -1, n + 2 + vertices.nbytes).reshape(-1, 3)
        np.testing.assert_array_equal(triangles(vertices, faces), triangles(points, cells))
        with scratch() as temp:
            path = Path(temp) / "copper.webp"
            rift.save_deposits(rift.deposits(depth, vertices, faces), path)
            self.assertTrue(path.read_bytes() == (stone / "rift-weather.webp").read_bytes(), "Copper weather changed")


def run():
    result = unittest.main(module=__name__, argv=[__file__], exit=False)
    if not result.result.wasSuccessful():
        raise RuntimeError("Sundial self-test failed")


if __name__ == "__main__":
    run()
