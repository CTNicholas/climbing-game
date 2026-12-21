# Merced Valley background

## Credit and provenance

Terrain tiles from Mapzen. Elevation data courtesy of the U.S. Geological Survey (USGS), National Elevation Dataset, 1/3 arc-second, public domain. This is a modified game environment, not a survey or navigation product. No endorsement is implied.

- [AWS Terrain Tiles registry](https://registry.opendata.aws/terrain-tiles/) · [source-specific attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- Terrarium PNGs: [z12 example](https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/687/1583.png), x 685–687, y 1582–1584; [z14 example](https://s3.amazonaws.com/elevation-tiles-prod/terrarium/14/2747/6335.png), x 2745–2748, y 6334–6337. All 25 responses identified `ned13/imgn38w120_13.tif` as their sole imagery source. The bake checks this header and stops if the source changes.
- The forest, crown atlas, rock detail, watercourse, surface colours and lighting are generated locally. No satellite imagery, photographs, third-party plant models or external textures are included.

## Placement and limits

`Valley` loads four local assets through Three's default loading manager (~5.8 MiB combined). Add `group` at the world origin, await `ready` for first render or captures, and pass seconds and wind strength to `update`. The group has no lights, sky or collision geometry. It uses scene fog and renderer tone mapping. Sun shadows are baked for the fixed light at (−0.48, 0.77, 0.42); wind moves only the crowns.

The DEM is sampled relative to 37.72864° N, 119.63746° W. The view is rotated 36° and offset 245 m south to open the river vista. Elevations are shifted by −1,805 m. The apron below the playable wall is lowered, the river is routed through low points by hand, and the crags have synthetic fine relief. The resulting Merced bends and vegetation are illustrative. They are not mapped features.

Keep the camera within ±24 m of the pitch. Sightline tests remove permanently occluded terrain and trees. Crown impostors are selected for this viewpoint, including overhead views. This background is not intended for a flight down to the floor or a moving sun.

## Rebuild and checks

From the project root, `node tools/valley/bake.mjs` fetches the public DEM and regenerates `public/valley/`. Rebuilding is not needed to run the game. `node tools/valley/check.mjs` tests the shipped data, clearance, scene creation with mocked browser loaders, and default-camera frustum submissions. Use a Node version with TypeScript stripping, or the project's local `tsx` runner.

Add `--proof` to the check to regenerate `tools/valley/proof.jpg`. The four CPU projections show the home framing, down-valley, across-valley and downward views. They approximate fog and alpha cutouts but omit the game wall, sky, tone mapping and extra granite shader detail. This is not a WebGL benchmark.
