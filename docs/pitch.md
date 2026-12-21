# Above the Merced — Sunward Flake

1. **Fantasy:** Find a way up a broken sheet of granite, 600 m above the valley floor.
2. **Decision:** Trust an open smear or move weight onto the opposite leg and reach for the split.
3. **Signal:** The leg loads, the free arm reaches, and a scrape, tremor or rope catch follows actual contact.
4. **Recovery:** R restores the original stance, camera, weather and rope immediately; no reload.
5. **Proof:** From the same stance, climb to the upper break, then try a blank patch or let go. Orbit to check contacts, reset, and reach the break again with normal input.

## Scope

Single-player, desktop browser, Vite + Three.js. A short free-climbing problem on an exposed pitch, not the entire 900 m ascent. No authored sequence of grips. Two views of the same mesh: a close rear-quarter camera like the supplied photographs and an eye-level camera. Keep the valley to the left and natural light on the fractured right-hand wall. The normal view has no persistent meters, minimap or floating holds.

All dimensions are in metres. Y is up, X along the face to the climber's right, +Z away from it. The climber faces −Z. The rock is in world coordinates; limb picks, friction, the camera and the rope query its surface. A fixed time step separates motion and forces from drawing. The climber renderer consumes the joint positions. Sound and chalk listen to contact transitions. Separated strand attachments are the seam for future cooperative work; there is no networking.

## Field notes informing the design

- [NPS geologic inventory](https://www.npshistory.com/publications/yose/nrr-2012-560.pdf) and [3D mapping of El Capitan](https://gsa.confex.com/gsa/2014AM/webprogram/Handout/Paper241273/3d.pdf): long steep joints, sheet-like exfoliation, mafic bands, and quieter intact slabs. Use connected breaks with a hierarchy of scales, not a field of protruding grips.
- [Climbing technique](https://www.rei.com/learn/expert-advice/climbing-techniques.html), [balance and contact](https://www.mdpi.com/2411-5142/11/1/103), [force distribution with angle](https://link.springer.com/article/10.1007/s00421-025-06047-y), [edge depth](https://pubmed.ncbi.nlm.nih.gov/22339482/), [rubber on granite](https://link.springer.com/article/10.1007/s12283-024-00474-4) and [recovery](https://pubmed.ncbi.nlm.nih.gov/27491378/): separate reach from support. Short edges, bent arms and a distant centre of mass cost effort. A foothold works best in compression. Unloaded hands recover.
- [Anatomical ranges](https://archive.cdc.gov/www_cdc_gov/ncbddd/jointrom/index.html), [shoulder movement](https://pubmed.ncbi.nlm.nih.gov/9475136/) and [contact constraints for climbing](https://www.cs.mcgill.ca/~kry/pubs/vrst12/climbing.pdf): use fixed limb lengths and articulated shoulder and pelvis frames with contact targets in world coordinates.
- [Big-wall gear](https://www.vdiffclimbing.com/bigwall-gear/), [dynamic rope specifications](https://www.petzl.com/int/en/sport/products/single-ropes/volta-9-2-mm/VOLTA-9-2-mm_SPO_a2m20000000HeFHAA0.html), [instrumented falls](https://www.petzl.com/int/en/sport/tech-tips/product-information-and-specifications/forces-at-work-in-a-real-fall/CORDES-chute-efforts_SPO_a77w0000000KywPAAS.html) and [small-step constraint solvers](https://matthias-research.github.io/pages/publications/smallsteps.pdf): distinguish slack, load, recoil and wall friction. The game approximates mechanics for play; it is not a safety or equipment simulator.
- [USGS view from 2,000 ft up](https://www.usgs.gov/media/images/view-half-dome-approximately-2000-el-capitan-mescalito): preserve atmospheric separation and real vertical distance.

Only local work and freely licensed resources. No media generation purchases, uploads, deployment or credentials.
