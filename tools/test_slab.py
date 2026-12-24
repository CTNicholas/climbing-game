import json
import sys
import unittest
from importlib import import_module
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np

import pitches
import slab


class Slabs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.walls = {}
        for name in slab.wear:
            shape = import_module(name)
            blocks, depth, game, springs = shape.carve()
            vertices, faces = pitches.mesh(blocks, name)
            stone = pitches.rift.exposed(depth + game, vertices, faces)
            cls.walls[name] = SimpleNamespace(shape=shape, blocks=blocks, depth=depth, game=game, springs=springs,
                                              vertices=vertices, faces=faces, stone=stone)

    def test_both_walls_are_carved_by_hand_and_repeat_exactly(self):
        for name, wall in self.walls.items():
            blocks, depth, *_ = wall.shape.carve()
            self.assertEqual(blocks, wall.blocks, name)
            np.testing.assert_array_equal(depth, wall.depth)
            self.assertLess(len(blocks), 12, name)

    def test_shells_are_closed_and_within_the_shared_vertex_budget(self):
        for name, wall in self.walls.items():
            self.assertLess(len(wall.vertices), 48000, name)
            self.assertEqual(len(wall.faces), 2 * len(wall.vertices) - 4 * len(wall.blocks), name)
            i = wall.faces.astype(np.int64)
            j = np.roll(i, 1, axis=1)
            np.testing.assert_array_equal(np.sort((i * 65536 + j).ravel()), np.sort((j * 65536 + i).ravel()))

    def test_the_relief_meets_the_surrounding_cliff(self):
        for wall in self.walls.values():
            self.assertEqual((wall.depth.shape, wall.depth.dtype), ((901, 601), "<i2"))
            self.assertFalse(wall.depth[[0, -1], :].any() or wall.depth[:, [0, -1]].any())

    def test_only_the_carved_edges_can_be_gripped(self):
        for name, wall in self.walls.items():
            grip = lambda x, y: slab.bite(slab.falls(wall.stone, x, y))
            for x, y, _, _, hold, _ in wall.shape.holds + wall.shape.footholds:
                self.assertGreater(grip(x, y), hold - 0.0016, (name, x, y))
            for left, right in [(-1.52, -0.66), (-0.36, 0.72)]:
                samples = [grip(x, y) for x in np.arange(left, right, 0.031) for y in np.arange(0.16, 4.55, 0.029)]
                self.assertLess(np.mean(np.array(samples) > 0.0109), 0.06, (name, left))

    def test_the_two_walls_weather_differently(self):
        glass, book = (slab.worn(name)[230:706, 130:480].ravel() for name in ("glass", "book"))
        self.assertLess(abs(np.corrcoef(glass, book)[0, 1]), 0.3)

    def test_a_shape_recipe_bakes_the_carved_wall_in_its_own_or_its_formations_weathering(self):
        for shape, formation, skin in [("glass", "open", "glass"), ("book", "corner", "book"), ("ledges", "traverse", "traverse")]:
            with TemporaryDirectory(dir=pitches.output) as temp:
                recipe = Path(temp) / "recipe.json"
                recipe.write_text(json.dumps({"formation": formation, "shape": shape}))
                carved = SimpleNamespace(carve=lambda: ("blocks", "depth"))
                with patch.object(pitches, "import_module", return_value=carved) as load, \
                        patch.object(pitches, "mesh", return_value=("vertices", "faces")) as mesh, \
                        patch.object(pitches, "write") as write, \
                        patch.object(sys, "argv", ["blender", "--", "7", "--edits", str(recipe)]):
                    pitches.main()
            load.assert_called_once_with(shape)
            mesh.assert_called_once_with("blocks", skin)
            self.assertEqual(write.call_args.args[1:6], (7, "blocks", "depth", "vertices", "faces"))
