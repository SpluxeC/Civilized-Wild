# Civilized Wild

A peaceful civilization survival sandbox for desktop and portrait mobile browsers.

**A0 · Foundation preview** opens a sample camp workbench. Reserve supplies, start a forager pouch, work for 15 minutes, save, cancel and restore. Another 15 minutes finishes one pouch. Drag the model to rotate it. Reset sample refills the demonstration bench. It keeps your saved checkpoint. The playable landscape and founder controls begin in A1.

## Run locally

Use Node 24, npm and Python 3.12 on PATH. From the repository root run

```sh
npm ci
npm test
npm run build
npm run dev
```

For a Linux Chromium smoke test after building, run `node tools/browser.mjs`. It serves the build through Playwright request interception at the repository subpath. The production site uses relative URLs and requires HTTPS or localhost for Web Crypto. The Foundation workflow verifies pull requests and deploys successful main builds when Pages uses GitHub Actions. The client contains no API credentials. Keep secrets out of Vite variables. The build checks for a private probe and common credential markers.

## Milestone evidence

- **A0.1** — npm workspaces, strict TypeScript, Vite and a module worker. Babylon.js and one prototype model load on demand. The menu uses the Phase 10.11 vector identity and compressed valley concept artwork. The pouch comes from the 10.12 character accessory catalog. No full asset archive is shipped.
- **A0.2** — content/inputs.tar.gz contains the nine immutable P6 JSON sources. The original Python compiler emits a candidate bundle, source hashes and 20,697 checks. tools/prepare.py enforces the archived SHA-256. Runtime adapters validate selected nested fields and use exact integer units. Resource quantities, production minutes, workforce skills, final reference prices and visual IDs have distinct owners. A reference price never settles a trade.
- **A0.3** — inspect .generated/slice.json for the Prehistoric slice and .generated/audit.json for source hashes, priorities and deferred IDs. Three station aliases cover hand work, field sites and either location. The eight survival profiles govern biome names. Six slots are valid. Wrap, sandals and head cover map to torso, feet and head. Carrying accessories add no slot. The provisional priority policy assigns shared modules and states to A1 and the 23 mixed-priority structures to A2. Later definitions stay out of the playable data. Digital period labels take precedence over legacy labels while IDs remain stable. All 406 Digital entries await the B08 historical review through 1999. Other eras require their integration audits.
- **A0.4** — the worker serializes commands and returns revisioned receipts. Each explicit minute advances xorshift32 once. Stale revisions and foreign worlds fail. No timer advances a hidden tab or an offline world.
- **A0.5** — the workbench exercises a single P6 recipe. Reserving 800 g removes it from available stock. Starting transfers the reservation to work in progress. Cancellation refunds it once. Completion yields a 300 g pouch and records 500 g residual. The checkpoint uses a SHA-256 corruption check, validates content and version, and migrates the version-zero fixture on a copy. Storage is one local sample slot. The full persistence system belongs to A4.

The demonstration assumes the pouch is unlocked. Its two batches of supplies are test data. The founder initializer starts empty. This build does not implement settlement gameplay, the general crafting UI, physical-device performance qualification or a full historical audit.
