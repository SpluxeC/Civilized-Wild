# A13 release record

The Pages channel carries a release candidate. The final sign-off requires recorded physical device results and confirmation of project art distribution rights. Audio remains deferred. No change to version 9 saves, production rates or era requirements.

## Cross-era checks

On Node 24 and Python 3.12 run `npm ci`, `npm test` and `npm run build` from the repository root. The compiler enforces the reviewed input digest and 20,697 content checks. The build also verifies 406 Digital records. In the 82-test suite, the independent prerequisite traversal checks 14, 31, 47, 70, 104, 124, 147 and 173 studies across the eight consecutive gates. Each requires three milestones. Tests exercise migrations from versions 1 through 8, version 9 round trips, interruption, and a 120-day energy simulation. Prepared saves accelerate later eras. This does not prove a continuous unassisted playthrough or final economic balance.

Run the browser suite on Linux after building.

```sh
for test in browser valley release bronze iron medieval renaissance industrial mechanized digital sandbox qualification
do
  node "tools/$test.mjs" || exit 1
done
```

The Foundation workflow records the test output and saves metrics.json in the browser-metrics artifact. The deployment checks the published title, tutorial, icon sheet, index and saved slot in Chromium. Check the Actions run for the exact commit before closing a release issue.

## Asset evidence

The project owner's Civilized Wild 10.12 archive passed its verification script and 6,798 file checks. Its 1,645 registry definitions include state and layout records. They are mapped to source packs in content/art.json, alongside the source checksum manifest digest, 1,218 icon positions and 405 runtime file hashes. The browser ships only the files it uses. Some characters share appearance models. Many source meshes, motions and layouts remain in the authoring collection. The Workforce index is a reference, not a hiring action.

The five interface atlas pages come from the project-generated 10.10 icons in the 10.12 archive. Each was compiled with ImageMagick using `convert pageN.png -resize 768x768 -quality 84 pageN.webp`. After any approved replacement, run `python3 tools/registry.py /path/to/extracted-10.12` from a built checkout with GNU coreutils. Review the changed hashes and icon assignments before committing. Ordinary builds verify the lock without the private source archive. Tests cover GLB containers, buffer ranges, primitives and image paths in all 391 models. Browser tests check every tile for visible pixels and exercise filtering in both layouts. These checks do not certify every pivot, collision shape or period depiction.

See WORLD_ASSETS.md for origin and permissions. The marks, meshes, textures and icons are project assets. Their source notes identify OpenAI ChatGPT generation for the owner. No grant to redistribute those assets separately is made here. The build collects the installed Babylon.js and Zod licenses and notices in [licenses.txt](https://spluxec.github.io/Civilized-Wild/licenses.txt).

## Performance evidence

An initial software-rendered Chromium run used the seed 7 Digital demonstration, four buildings, default zoom and five one-second samples per layout. Results vary with host load. Limits appear after the slash.

| Layout | Median FPS | Peak triangles | Peak draws | Texture estimate in MiB |
| --- | ---: | ---: | ---: | ---: |
| Desktop 1152 × 720 Standard | 5 / 60 | 52,240 / 1,000,000 | 79 / 350 | 18 / 256 |
| Touch 390 × 844 Light | 23 / 30 | 15,740 / 300,000 | 35 / 180 | 18 / 96 |

Triangle, draw and estimated texture limits passed. Frame rates fell short on this host. CI enforces geometry, draws and estimated textures. It reports software FPS separately. Texture estimates assume RGBA8 with mip allowance for scene textures and five decoded icon pages, excluding render targets and other browser overhead.

For sign-off, record hardware, browser version, viewport and detail on a physical desktop and portrait phone. At default zoom measure 30 seconds each at rest, moving, and in a populated settlement. Open Camp → Save after each interval. Record the rolling median and peaks against the limits above, including a dense late-game settlement. Attach the results to the release issue. Do not promote until the required budgets pass.

## Save recovery and rollback

1. In Camp → Save choose Export copy. Keep the original JSON. Saved worlds are specific to the current site and browser profile.
2. Close other tabs for the game. Reopen Saved worlds and check the previous checkpoint if recovery is offered. Use Import copy for an exported world. Verify the era and inventory in the new slot before discarding anything.
3. If a deployed change breaks saves or progression, pause promotion. Restore the verified A12 source at commit `f468b810673231a0d5885fba94f03ee2d794e045` via a reviewed revert of the A13 merge on a new branch. Preserve later unrelated fixes. Merge after CI passes and verify the Pages workflow and a backed-up slot. Avoid rewriting main.
4. For a local drill, build that A12 commit in a separate checkout and run `ROLLBACK_DIST=/absolute/path/to/a12/apps/web/dist node tools/qualification.mjs` from the built A13 tree. Chromium served both builds at the same origin and successfully reopened the same seed 7 Digital slot through A13 → A12 → A13. This drill leaves the live site untouched.

## Issue handling

Use [Game problem](https://github.com/SpluxeC/Civilized-Wild/issues/new?template=game-bug.md). Treat save loss, blocked gates and startup failures as release blockers. Reproduce on a copy, add a failing test, apply the fix, rerun the affected era and full suite, and verify Pages before closing. Record workarounds for lower-impact problems. Dispatch still resolves travel in one command. Production balance remains provisional.
