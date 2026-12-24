import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np

import pitches
import seam


class GoldenSeam(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.blocks = pitches.pieces(1759, formation="seam")
        cls.vertices, cls.faces = pitches.mesh(cls.blocks, "seam")
        cls.depth = pitches.wall(1759, "seam")
        game = 4000 * seam.game(pitches.rift.x_grid, pitches.rift.y_grid)
        cls.stone = pitches.rift.exposed(cls.depth + game, cls.vertices, cls.faces)

    def across(self, y, left, right):
        row = round((y + 2.5) * 100)
        edge = seam.rim(y)
        a, b = (round((edge + d + 3) * 100) for d in (left, right))
        return self.stone[row - 1:row + 2, a:b + 1].mean(axis=0)

    def test_every_rock_is_placed_by_hand_so_the_seed_changes_nothing(self):
        self.assertEqual(self.blocks, pitches.pieces(137, formation="seam"))
        np.testing.assert_array_equal(self.depth, pitches.wall(137, "seam"))
        self.assertLess(len(self.blocks), 26)
        pinned = {"prow": None}
        self.assertNotIn("prow", pitches.pieces(1759, pinned, "seam"))

    def test_shells_are_closed_and_within_the_shared_vertex_budget(self):
        self.assertLess(len(self.vertices), 48000)
        self.assertEqual(len(self.faces), 2 * len(self.vertices) - 4 * len(self.blocks))
        i = self.faces.astype(np.int64)
        j = np.roll(i, 1, axis=1)
        np.testing.assert_array_equal(np.sort((i * 65536 + j).ravel()), np.sort((j * 65536 + i).ravel()))

    def test_the_relief_meets_the_surrounding_cliff(self):
        self.assertEqual((self.depth.shape, self.depth.dtype), ((901, 601), "<i2"))
        self.assertFalse(self.depth[[0, -1], :].any() or self.depth[:, [0, -1]].any())

    def test_one_crack_tapers_from_a_deep_cleft_to_a_closed_seam(self):
        def recess(y, reach=0.3):
            sections = [self.across(y + k * 0.03, -0.06, reach) for k in range(-5, 6)]
            return np.median([min(s[:7].max(), s[-7:].max()) - s.min() for s in sections])

        low, middle, high, closed = recess(0.05), recess(1.7), recess(2.6), recess(3.08, 0.08)
        self.assertGreater(low, 0.13)
        self.assertGreater(middle, 0.07)
        self.assertGreater(low, middle)
        self.assertGreater(middle, high)
        self.assertLess(closed, 0.02)

    def test_the_left_side_of_the_crack_stands_above_a_receding_right_bank(self):
        for y in np.arange(0.1, 2.3, 0.1):
            left = np.median(self.across(y, -0.16, -0.05))
            right = np.median(self.across(y, 0.17, 0.27))
            self.assertGreater(left - right, 0.045, y)

    def test_the_bare_panel_is_one_gently_curved_sheet(self):
        for left, right, bottom, top in seam.bare:
            area = np.s_[round((bottom + 2.5) * 100):round((top + 2.5) * 100), round((left + 3) * 100):round((right + 3) * 100)]
            x, y, z = (values[area].ravel() for values in (pitches.rift.x_grid, pitches.rift.y_grid, self.stone))
            plane = np.column_stack((x, y, np.ones_like(x)))
            error = z - plane @ np.linalg.lstsq(plane, z, rcond=None)[0]
            self.assertLess(np.sqrt(np.mean(error ** 2)), 0.012, (left, bottom))

    def test_the_pair_installs_as_golden_seam(self):
        with TemporaryDirectory(dir=pitches.output) as temp:
            folder = Path(temp)
            target = folder / "stone"
            target.mkdir()
            pitches.write(folder, 1759, self.blocks, self.depth, self.vertices, self.faces, formation="seam")
            pitches.install(folder, 1759, target, "seam")
            self.assertEqual(sorted(p.name for p in target.iterdir()), ["seam-weather.webp", "seam.bin"])
            self.assertEqual((target / "seam.bin").read_bytes(), (folder / "sundial.bin").read_bytes())
