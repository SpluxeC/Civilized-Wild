# River valley visual review

The asset sources are the owner's Civilized Wild 10.12 prototype collection. Run `python3 tools/world_assets.py /path/to/extracted-release` from the repository root to regenerate the A1 files. The tool requires the original manifest hierarchy. It verifies the 222 priority records and their file references, exports only the scene dependencies and checks triangle ordering. The archive remains separate from the web payload.

| Pack | A1 use | Origin and rights record |
| --- | --- | --- |
| 10.1 | Meadow soil, stone and fallen branch | Project-generated geometry and generated atlas |
| 10.2 | Oak, pine, berry bush, fiber patch, fern and grass | Original procedural vegetation |
| 10.3 | Clothed prehistoric adult | Project-generated assembly, no external character mesh |
| 10.9 | Walk and idle | Project motion data rebound to the same 22-node hierarchy |
| Runtime | Spring, water, terrain, marker, shadows and footprint | Procedural Babylon.js geometry |

The source notes attribute project geometry and generation to OpenAI ChatGPT for the project owner. No new third-party model downloads or fonts are included. Treat this as a project prototype. The source notes reserve distribution clearance to the owner. No separate external asset license, legal clearance or final art approval is asserted.

The world uses meter-scale Y-up assets and ground anchors. Standard uses source LOD 1 and Light uses LOD 2. Sapling-sized trees reduce occlusion. The enlarged rock and fern mark interaction points. The founder is approximately 1.805 m before horizontal build adjustments. The two motion channels retain the supplied skin, joint order and inverse binds. Asset tests verify file hashes, triangle order, dimensions and clip targets. The generated scene mesh inventory records both levels.

The supplied settlement concept board informed the elevated framing, earthy palette, period clothing and vegetation. Prototype foliage, simplified water, lighting and the founder still need a fidelity pass against the detailed painting. A1 does not load the full appearance catalog or wildlife roster. Approval of the detailed finish and device performance remain open.

## A2 camp

The 25 building and furnishing files use the final detail path for each Prehistoric building from the 10.12 catalog. They retain the architecture and interior material atlases in separate directories. Shared geometry uses the construction definition to distinguish purpose. The deer uses the 10.4 herbivore mesh at LOD 2. These are original project prototypes subject to the same distribution review as the valley. The model is a marker of local wildlife activity. Herd counts and availability are controlled by the simulation.

## A3 settlement

The child and the farmland, pottery kiln, loom and woodworking area use project prototype meshes from the 10.12 catalog. Adult residents reuse the founder model. Characters reflect simulation positions when the worker publishes a new frame.

## A5 Neolithic village

The 27 additional facilities use the final listed model for each matching building from the project's 10.12 catalog. Together with the existing four they cover all 31 Neolithic facilities. The sheep uses the domestic sheep LOD 2 mesh from the project fauna pack. Pen occupants are scaled by maturity and drawn when their pen is visible.

## A6 Bronze settlement

The 36 Bronze facilities use the final listed building models from the project’s 10.12 catalog.

## A7 Iron settlement

All 37 Iron facilities use the final listed model for the matching building in the project’s 10.12 catalog.

## A8 Medieval settlement

All 46 Medieval facilities use the final listed building model for each matching ID in the project’s 10.12 catalog.

## A9 Renaissance settlement

All 37 facilities and upgrades use their final listed building models from the project’s 10.12 catalog. Upgrades replace the visible model and preserve the parent footprint.

## A10 Industrial settlement

All 44 Industrial facilities use their final listed 10.12 models. Track, lines, mains and utility corridors use the same terrain placement checks as other built tiles. The Industry journal shows train locations and condition.

## A11 Mechanized settlement

The 51 Mechanized facilities use their final listed building models from the project’s 10.12 catalog. Garages and hangars hold vehicle records. The Motor journal displays fleet locations and condition.

## A12 Digital settlement

The 62 Digital facilities and upgrades use their final listed building models from the 10.12 catalog. Stable legacy identifiers remain in asset paths. Display names follow the Digital period overlay. Transport is represented by parked fleet records and dispatch controls.
