<!-- BGP-ADMIN:BEGIN -->
<!-- Managed by bgp-admin (templates/agent-docs). Edits inside this block are overwritten on the next sync. Add project-specific notes below the END marker. -->

# AGENTS.md

Instructions for AI coding agents working on this repository.

This repo is a **web game**. It is published as an iOS/Android app by a separate
control plane called **bgp-admin** — see "Native boundary" below, it is the rule
that matters most here.

Read also:

- [docs/agents/working-style.md](./docs/agents/working-style.md) — how the maintainer likes to work

## Native boundary

bgp-admin owns everything native. It generates the Capacitor setup, the signing
config and the release workflows from outside this repo, without modifying it.

**Never add or edit any of the following here:**

- `capacitor.config.*`, `ios/`, `android/`
- Capacitor or native plugin dependencies in `package.json`
- `.github/workflows/deploy*.yml`, `.github/workflows/preview-deploy.yml`
- Build config (`vite.config.*`, router config, base paths) changed *for the sake
  of the mobile build*

If something only breaks inside the app shell — blank screen in the WebView,
asset paths, deep links, splash screen, versioning, signing — the fix belongs in
bgp-admin, not here. Say so instead of patching around it. A local fix will be
silently overwritten on the next sync and will hide the real bug.

Normal web work (game logic, UI, assets, web build config for web reasons) is
entirely yours.

## Language

Everything you write into the repository MUST be in English:

- Source code (variables, functions, classes, file names)
- Comments of any kind
- Documentation, README files, guides
- Commit messages, branch names, PR and issue titles and descriptions
- Log messages and error messages
- Tests (descriptions, assertions, fixtures)
- Comments inside config files (YAML, JSON, TOML)
- Database schemas and API route names

Only end-user-facing content may be localized: UI strings in i18n files, store
listings, and marketing copy.

The maintainer communicates in Spanish. You may reply in Spanish in
conversation, but anything committed to the repository stays in English.

## Keeping this file current

At the end of a working session, update `AGENTS.md` with everything important
you learned that day. Worth recording:

- Conventions and patterns of this codebase that were not obvious up front
- Commands that actually work (build, test, lint, run) and their gotchas
- Decisions the maintainer made, and the reasoning behind them
- Traps you fell into, so the next agent does not repeat them

Do not record what the code already says, one-off details of a single task, or a
changelog of what you did. This file is for what the next agent needs to know
before starting, nothing else. Keep it edited down — replace stale entries
instead of appending to them.

Write project-specific notes **below the `BGP-ADMIN:END` marker**. Anything
inside the managed block is shared across all game repos and gets overwritten on
the next sync; if a rule you are adding applies to every game, it belongs in
bgp-admin at `templates/agent-docs/`, so ask before adding it.

<!-- BGP-ADMIN:END -->

## Eden to Heaven (repo: bible-rpg) — project notes

### Stack and commands

- TypeScript + Phaser 3 (Arcade physics) + Vite, managed with bun.
  `bun install && bun run build` is the check (`tsc --noEmit && vite build`).
  `bun run dev` for local play; `npx vite preview` serves `dist/`.
- The game is DOM UI (menus, HUD, dialogue, puzzle) layered over one Phaser
  canvas. `src/ui/App.ts` owns both; `src/game/bridge.ts` is the only link the
  world uses to reach the UI.
- `?debug` in the URL exposes the app as `window.bibleRpg` (used by the
  Playwright playthrough). Chromium is at `/opt/pw-browsers/chromium-1194`;
  Playwright is installed globally (`npm root -g`), not in the project.
- The maintainer reviews builds as a claude.ai Artifact. Build those with
  `npx vite build --base ./ --outDir <scratch dir>` (relative paths, never a
  change to `vite.config.ts`), inline the CSS and fonts into the page, and
  publish the JS and `assets/` as the artifact's files.

### Art (maintainer decisions)

- The maintainer supplied `art/reference/` (Adam sprite, Adam portrait, menu
  background). Never downscale or "simplify" them: they rejected an early
  half-resolution pass as "removing pixels".
- Style v2 (current): the maintainer sent `art/reference/v2/` and asked that
  everything follow it: `adam-talk.webp` (Adam's dialogue portrait: used as
  is on its own grid, 87×94 art px, and the model for every other portrait),
  `style-scene.webp` (colours: a smooth, quiet yellow-green meadow, sandy
  paths, turquoise water, contrasty round trees), `cover.webp` (the menu
  background) and `adam-sprite.png` (Adam facing right: the model for the
  characters; no longer drawn in game, the maintainer found it pale next to
  the others). The jobs in `art/prompts/eden.json` use `style2` and these
  references; `from_generated.py` takes a job's newest version (`v3-`, then
  `v2-`, then the original: `J()`).
- Characters (maintainer's casting, `VIEW_SHEETS` in `from_generated.py`):
  start outfit `leaves` = the v2 "fig" sheets (Adam: leaf skirt; Eve: leaf
  top and skirt); `fig` (mission 7, when they dress themselves) = the v3
  sheets (trousers and long-sleeved sweater of small leaves, the look the
  maintainer liked "pero es la segunda fase"); `tunic` (coats of skins,
  mission 9) = the v2 tunics ("me encanta"). Faces and bodies follow the
  tunic versions. The v3 big-fig-leaf sheets are paid for but unused. Eve's
  portrait follows Adam's portrait style (the first was too "Disney").
- The maintainer wants no marked outlines on sprites ("se ve más pro"). `bun
  run art` rebuilds `public/assets/**` and `src/data/generated/assets.json`:
  the procedural generators in `tools/art/` run first, then
  `from_generated.py` replaces what the generated art covers (characters,
  animals, trees, props, portraits, ground textures). Edit those scripts, not
  the PNGs.
- Resolution: sprites are built at `ART` 1.44 art px per world px (Adam is
  100 world px but 144 art px; `ART_RESOLUTION`), and the manifest records
  `scale` (world px per art px) on every such sheet, tree and prop; the game
  draws them with `sized()` / `textureScale()`. The canvas renders at the
  screen's real resolution (`display.ts`, device pixel ratio capped at 2)
  and the camera zoom puts each art pixel on a whole number of screen pixels
  when it can (sharp, nearest filtering), else scales smoothly. The
  maintainer saw sprites turn blurry and "mal hechos" when the camera first
  zoomed out: drawn 1 art px per world px they were shrunk on screen.
- `from_generated.py` resamples each generated subject onto a regular grid at
  a fixed game size (Adam 100 world px tall: 116 × `ART_CREATURE_SCALE`
  0.86; trees × `ART_TREE_SCALE` 1.1), times `ART`, splits trees into trunk/canopy at the lowest leafy
  row (the canopy keeps 2 trunk rows, so no seam shows when scaled down),
  paints out red/purple fruit and records those spots as pickable fruit
  slots, and makes blink/talk patches for portraits (the eyelid colour comes
  down over the eye's own pixels only; the mouth opens under the lip line).
  The serpent blinks and talks by flicking its tongue (`SERPENT_EYE`,
  `SERPENT_TONGUE`: boxes measured on its current portrait). Adam and Eve
  have a portrait per outfit (`adam-fig`, `eve-tunic`, …; the dialogue picks
  it from what they wear: the maintainer saw Eve's portrait in a leaf
  sweater while she still wore a leaf top). Eve's leaf-top portrait is
  `v3-eve-portrait-leaves-modest`, an edit of the first with the leaves up
  to the collarbones (the maintainer found the first too low-cut; keep it
  modest). Mouth openings use the lips'
  own colour darkened (black looked pasted on, worst in God's beard), and
  God's sits a little higher (`MOUTH_UP`).
- Shadows: every sprite, tree and standing prop casts its own silhouette,
  laid on the ground toward the lower right (sun at the upper left) and
  blurred (`cast_shadow`, `SHADOW_X/Y`). The maintainer found round shadows
  that ignore the object's shape wrong, and wanted shadows that move: each
  shadow file is a strip with one cell per frame of the sprite and then one
  per frame drawn flipped (`shadow_entry`), since a sprite facing left still
  has the sun at the upper left; actors show the cell of their current
  frame. A flipped tree is drawn mirrored within its frame, so its origin is
  `width - anchorX` (the shadow of flipped trees was off). Something off the
  ground (a dove flying) has its shadow slide toward the lower right and
  shrink with height. Trees and bushes sway a little in the breeze from the
  base, each at its own pace, shadows leaning along (`updateWind`). The
  projection is flat (`SHADOW_X` 0.45, `SHADOW_Y` 0.11): steeper, the
  shadows of tall trees fell well below their base and the trees seemed to
  float. Tree and bush shadows are also a little shorter and lifted toward
  the trunk (`TREE_SHADOW`: `sy` 0.14, `lift` 0.45 of the drop of the top),
  so they gather around the base: lower, the maintainer still saw flying
  trees; at 0.7 they sat a little too high. The bear's shadow is lifted the
  same way (`ANIMAL_SHADOW_LIFT`). Things lying on the ground (`LYING`: the log, rocks, the crawling
  serpent) cast from each column's own lowest pixel, so the shadow touches
  them along their length.
  Adam's and Eve's sheets are rebuilt at boot (`world/strideSheets.ts`), so
  their pipeline shadows no longer match the frames: `world/castShadow.ts`
  casts a new strip for every rebuilt sheet, the same way as `cast_shadow`
  (the maintainer saw the run's shadow stand still). Change both together.
  Leaf-skirt outfits mark their arm band `bare` (`ArmBand`), so the skirt's
  green stays with the body when the arm swings.
- The cherub faces east with the flaming sword in hand (`flame` marks the
  blade for a flickering glow); the floating sword is gone. In mission 10
  the cherubim drop fast from the sky, each landing with a heavy thud
  (`sfx('land')`), a screen shake and a crack that stays (`GroundCrack.ts`). The crawling serpent is
  a top-down S with a gentle wave running along it (`slither`; the
  maintainer wanted it slower and subtler), with its moving shadow; in
  mission 9 it comes out from behind the oak below its spot (fading in
  hidden by the trunk, `serpentFrom`) and crawls up to it (it popped up on
  the spot before), then crawls away behind the nearest bush or tree and
  fades out.
  The serpent is already in the tree (fading in) when mission 6 starts.
- Objective arrows: one pixel-art arrow near and far, without an outline,
  in a blue violet opposite the meadow's yellow green (hue ~66°) on the
  colour wheel, lit from the upper left (`public/assets/ui/arrows.png`,
  drawn by `tools/art/ui_markers.py` pixel by pixel at 16 headings, since a
  rotated pixel image looks ragged; texture key `ui-arrows`, always crisp).
  In view it hovers over the target pointing down (`ObjectiveMarkers.ts`);
  off screen the HUD shows the heading nearest the target at the screen
  edge. Both keep whole device pixels per arrow pixel (`arrowPixel`).
  `objective(…, { markAll: true })` puts one over every target (the animals
  still to name, both fig trees). The maintainer rejected, in turn, a
  bevelled marker, smooth violet arrows, gold pixel arrows with a dark
  outline and a painted gold arrow; this one is what they asked for:
  "more pixel art, no dark outline, a bit smaller, the grass's
  complementary colour". Both fade in and out (they popped).
- Walks are all built from one clean standing frame per direction, so the
  drawing never changes between frames (8 frames at 12 fps). The maintainer
  asked for clearly visible steps and soft arm swings. Front/back: legs split
  at the gap, the forward foot reaching 2 px toward the viewer and the other
  lifted up to 8 px, body bob, forearms (outside the arm–body gap) stretched
  ±3 px against the legs. Side: legs swing from the hip, arms from the
  shoulder (`ARM_SWING` of the leg angle), far limbs darker behind the body.
  A side arm is found by its hand (non-green pixels at hand height); bare
  arms over a tunic of the same colour use `SIDE_ARMS` boxes measured on
  the current sheets (measure again if they are regenerated); the place the
  arm leaves is filled by mirroring the texture beside it. The pipeline
  turns the fist (bottom of the arm box) with the arm and records it per
  frame as the sheet's `hands`; what Adam or Eve hold from the side sits in
  that fist and swings with it (`Actor.placeHeld`; the maintainer saw held
  things hang still while the arm moved). `build_characters` can be run on
  its own (it is part of the `from_generated` group) and gives
  byte-identical sheets. God's robe shows
  no legs: his side walk is short steps of the feet under the hem with the
  lower robe swaying (the generated strides looked "horrible"). Generated
  walk strips flickered (a different drawing per frame).
- Adam's and Eve's sheets are rebuilt at boot like Cain's
  (`src/game/world/strideSheets.ts`, from `world/stride.ts`): the walk,
  `:run` and the stoop/attack poses are added to every outfit and direction,
  and Cain and Abel recolour Adam's rebuilt tunic. The side arm bands
  (`SIDE_ARMS` there) were measured per sheet: if a sheet is redrawn,
  measure again (`sideStride` with `WALK_CYCLE` and arm swing 0.45 gives
  back the old walk frames). The maintainer asked that Adam, Eve and Abel
  walk, run and pick things up as Cain does: anything picked up from the
  ground is picked up bending (`stoop`, `bendFor` in `missions/eden.ts`);
  fruit and leaves come from trees and are not.
- A mouse click means a computer (`src/ui/orientation.ts`): after the phone
  view the browser can still call the pointer coarse and the game was drawn
  turned at the left until a reload. `onViewChange` measures again on
  resize, pointer, pixel-ratio change and when a chapter begins.
- The player walks a quarter slower than the character `speed`, feet
  with it (`PLAYER_WALK` 0.75 in `Actor.ts`, the maintainer 2026-11-11, for
  every playable character); running (`RUN`) is as before. Followers match it.
$1 play at `WALK_FPS` 15 at the player's
  speed (`WALK_PACE` 170 px/s in `Actor.ts`, `speed` in
  `src/data/characters.ts`); any other speed scales the animation with it,
  so feet and ground keep pace (the maintainer saw them not matching).
  Up/down walks of Adam and Eve play at `WALK_FPS_FRONT` 19 (at 15 the
  feet seemed to slide). Four-legged animals (sheep, horse, deer, lion,
  bear: `QUAD`) walk with each leg on its own beat, drawn from the standing
  frame (`quad_walk`: legs found from the hooves, the darker of each pair
  is the far one); the generated strips looked like a run, walked
  backwards or cut the lion's tail, and a first calm walk moved both front
  and both back legs together. Each leg is traced from under its own hoof
  (not always on the lowest row; starting on a neighbouring hoof a row lower
  drew one leg twice and the deer and sheep had three front legs) up to the
  belly; two legs traced as one are split at the line between their hooves (`trace_leg`), as wide as it
  really is (`leg_width`: a fixed width split the bear's thick legs, one
  part walking and one left behind). A far leg in full view (the bear's)
  keeps its own drawing; one mostly hidden behind the near leg (horse,
  sheep, deer) is a darker copy of the near leg moved over its own hoof,
  since drawn from its own few pixels it showed cut once the legs parted.
  Near the belly the copy keeps to the silhouette, what the traces leave of
  two joined legs moves with the nearer one (it hung from the deer's chest),
  the rows next to the belly stay in place under the moving legs (so the
  belly is never cut) and the hooves move whole. The goat, hare and dove keep their
  generated strips. Every animal breathes when idle (a frame with the back
  one pixel higher, `idleFps`). Speeds are slow (`src/data/animals.ts`).
  Animal cells are as wide as the farther side from the body's centre
  (heads and tails were cut). The bear replaced the camel
  (`v3-animal-bear`, one standing image).
- Ground (`ART_GRASS=scene`, the default): grass colours are sampled from the
  meadow of `style-scene.webp` (nudged `ART_GRASS_HUE` 8° greener and
  `ART_GRASS_SAT` ×0.88 so a whole map is not mustard) and drawn smooth: base
  colour, a few soft patches, tiny tufts and light specks. The maintainer
  found textured grass too busy ("no tan cargado").
- Camera: about 1000 world px of height on screen (the maintainer wanted the
  world seen from farther away). Below zoom 1 every texture switches to
  linear filtering (nearest-neighbour at 0.7 drops pixels unevenly); the
  tile sheet is extruded at runtime so tiles do not bleed into each other.
- God's light (`GodLight.ts`): a soft column of light from the upper left,
  a halo, a pool of light on the ground and rising motes. The maintainer
  found the rotating sunburst "cutre".
- Light (`src/game/world/Atmosphere.ts`), so everything feels like one
  world (the maintainer felt objects did not belong together): cloud
  shadows drifting over everything, warm sunbeams from the upper left (the
  side the art is lit from) fixed to the ground like everything else (the
  maintainer did not want them to follow the camera), a warm daylight cast
  (the day tint) and a soft vignette; all fade with the time of day. Its
  textures are drawn at startup. Sprite strips keep each frame's first and
  last column empty (`build_all.strip`), or smooth scaling shows a line of
  the neighbouring frame.
- Trees: when one hides the active character its leaves turn see-through
  with a soft gradient from the lowest leaves up (a canvas copy of the
  canopy per tree kind, under the canopy); the canopy fades out over it in
  `CANOPY_FADE_MS`, so nothing is ever more transparent than its end state
  (the maintainer saw a bad first moment when both faded at once). The
  trunk stays opaque. The maintainer disliked both a hard cut and a fully
  faded tree.
- Ambient life (`Ambience.ts`, off with reduced motion), all very subtle:
  leaves, petals and bits of grass on the breeze with small shadows (twice
  the art pixel: the maintainer found them too small), gnats by the banks,
  a white cloud passing now and then with its shadow far off toward the
  lower right and well below (`CLOUD_SHADOW`, doubled at the maintainer's
  request). The cloud is drawn in pixel art like the clouds of the story
  map painting, with smaller puffs hanging under it at uneven depths (a
  flat base looked cut), and its shadow is the same shape, dark and soft.
  Every cloud crosses from left to right on its own slant and pace and at
  its own size (the same path each time looked mechanical). Fish shadows and glints in the river, a few deeper pools
  of overlapping ovals here and there (a dark channel along the whole
  river was rejected), and more reeds and lily pads, but none in front of
  the stepping stones (they hid the way across). Small pixel shapes
  drawn at runtime use "px-" keys and art-pixel scale so they stay crisp.
  Animals that push against a tree turn aside.
- Story map (Old Testament): the maintainer's painting
  `art/reference/v2/story-map.webp` (1983×793; they replace it now and
  then: measure the new size and place the nodes again) with no drawn
  route, inked by `tools/art/story_map.py` into
  `public/assets/ui/story-map.webp`: dark shading in the creases and
  shadows, like the cover, so it matches the game's look (the maintainer's
  request). Each story's node sits on the painted road next to the scene of
  its story, in Genesis order from left to right (`pos` in painting pixels,
  placed in percent): the garden's tree, the fields (Cain and Abel), the
  ark, the tower, the tents (Abraham), the burning city (Lot), the well
  (Isaac and Rebekah), the stairway (Jacob) and the bridge to the pyramids
  (Joseph). Nodes are the maintainer's padlock pins
  (`art/reference/v2/story-pin-*.webp`, reduced by
  `tools/art/ui_markers.py`): closed for a story still locked, open for one
  that can be played or is done, the tip on the road. The chosen one grows
  and shrinks from its tip with a warm glow (`node-glow`).
  The painting moves subtly (`src/ui/mapMotion.ts`, the maintainer's
  request): clouds, Sodom's fire and smoke (with embers), the water of
  Eden's falls and of the river, by redrawing its own pixels (picked by
  colour) shifted a pixel or two, plus a CSS glow and turning rays on
  Jacob's stairway. Its regions are in painting pixels: a new painting
  needs them measured again. Off with reduce-motion.
- Before the game: a black screen suggesting headphones (moves on by itself
  or with any key or tap), then the controls drawn as a small keyboard (Esc
  top left, Tab, W A S D, E, Shift where they are on a real one, each action
  in its own colour with a legend; the touch stick and button on touch
  screens), then the game (`App.preGame`, the maintainer's request).
  Holding Shift runs at `RUN` times the walking speed. A new chapter then
  opens with a creation cinematic (`EdenScene.creationIntro`): darkness and
  Genesis 1:1, light breaking out, then the camera, already close (0.8 of
  the play zoom; from high above was "too far"), glides from the right
  across the garden to Adam appearing in the light. It cannot be skipped (stray keys and
  taps skipped it; the maintainer wants it always seen). It plays only when
  the chapter starts from the beginning, not when a saved game continues.
- The interface scales with the screen (`applyUiScale` in `main.ts` sets
  `--ui-scale` from the tighter of width/1180 and height/700, between 0.75
  and 1.4, times 1.25 for large text): with fixed sizes it was huge or cut
  off on a phone. Size new HUD pieces with `calc(… * var(--ui-scale))`.
  `.touch-ui` on the root while the touch pad shows; on narrow screens the
  prompt sits above the pad.
- Missions start and end in the mission panel itself, without pop-up boxes
  (the maintainer found them too much text). The panel is one line: the
  current step and the Bible reference, "Go to the Lord God (Genesis
  2:16)"; no mission number, title, description or "Story event" label (the
  maintainer: too much text; the title shows only while a mission has no
  step). On completion it turns green with a tick and "Mission complete ·
  Progress saved" (`hud.completeMission`); the next mission's first step
  opens it with a band of light. The panel is not open all the time: a
  Missions button at the top left, the size of the Menu button, opens it
  until pressed again; a new step (not a count going up) or a completed
  mission opens it for a few seconds, and it closes softly by itself. The
  mission line and the notices ("Eve picks the fruit!", "Got: …") sit to
  the right of the Missions button (`.hud-notes`), notices under the
  mission line; only dialogue and narration stay at the bottom centre (the
  maintainer). The same notice never shows twice at once.
- A narrator line that has a recorded voice does not hold the player
  (`DialogueBox.narrate`, chosen in `EdenScene.lines`): it is shown and
  spoken while they walk, closes itself once said, and nothing can be used
  (E, switching) until it ends (`canAct` vs `canMove`), so a second
  narration cannot start over it; one asked for waits its turn, and a modal
  dialogue waits for it too. A scene can act along with it:
  `w.narrated()` is how much has been said, so mission 6 plays Genesis 3:6
  while it is read (Eve takes and eats, walks slowly to Adam, gives it, he
  eats). A skipped voice fades out over 0.3 s, and the box itself fades in
  and out over 0.3 s (`reveal`/`conceal`). The serpent hisses, then speaks
  (a pause after `sfx('hiss')`).
- Dialogues (the maintainer, 2026-11-10): the lines go on by themselves.
  Since 2026-11-29 every line (dialogue, narration, scripture card) can be
  skipped: E/Enter/Space or a tap on the box goes to the next line, the
  voice fading out over 0.3 s (`DialogueBox.skip`; a discreet "E Skip" in
  the box's corner on computers only). The player
  walks in every dialogue and narration, cutscenes included, and may
  always run in them too (2026-11-26, "la norma"; `mayWalk`/`talking`);
  walking off, an arrow points to the one speaking, or for a cutscene's
  narration to whom it is about (`Conversation.spot`, Noah), but while the
  narrator tells, to the current objective if there is one (2026-11-26:
  set the next step before a narration; clear a finished one); two NPCs
  talking with each other never turn to the player (`Conversation.among`);
  a small speech
  bubble shows over whoever speaks in every conversation (`talk.ts`);
  between a cutscene's lines they wait. Cinematics hold them all through:
  `w.cutscene(true, true)` (Eden: Adam asleep in m04, the eating of the
  fruit in m06, the end in m10; the creation has its own screen; Cain and
  Abel none). Walking off in a cutscene brings the camera back
  (`keepInView`). Walking off never pauses a conversation (a pause until
  the player came back was dropped, 2026-11-12: "que fluya"). NPCs never walk after
  the player; the one speaking and the one spoken to turn to look at them.
- What Adam picks up he carries in his hand until it has served (the stick,
  the seeds, the gourd empty then full) and then sets it down beside him
  (`putDown`, `dropProp`). Seeds are gathered one press at a time. The
  one carrying it sets the full basket down after the fruit is shared (`basketFull`); it
  stays there in the later missions, and so do the stick and the gourd
  (a resumed game lays them beside the plot). The gourd starts above the
  three plots, a little right, where God appears later (`POINTS.gourd`).
- The garden's edges read as impassable (the maintainer): after the seeded
  decoration, `thickenEdges` (its own random sequence, so the rest keeps
  its layout) adds boulders on the line of the invisible walls and a
  denser fourth row of trees with overlapping crowns. The boulders are the
  rock drawings built again bigger (`BIGGER` in `from_generated.py`), so
  their pixels match; `build_props` can be run alone and leaves the other
  props byte-identical.
- Eden m05: the picker's use of a fruit tree opens the harvest
  (`src/ui/HarvestPuzzle.ts`, an original match-three on a 6×6 board of
  the fruit sprites plus fig leaves, which clear but do not count): make
  `HARVEST_LINES` lines of fruit (4 at the first tree, 6 after; a line of
  four or five counts as one) in `HARVEST_SECONDS`, else the round starts
  over; winning drops that tree's fruit into the basket with one notice for
  the tree (one per fruit was too much). Cain's two fruit trees in cain.m01
  open it too (4, then 6). A trial the maintainer
  asked for ("provamos"): keep it easy to remove.
- The naming puzzle uses the meadow's green in light and dark steps (the
  maintainer found its old green foreign to the game).
- New art comes from the OpenAI Image API (maintainer's decision), with a
  hard total budget of 5 USD: `tools/art/gen_images.py` (jobs and prompts in
  `art/prompts/eden.json`, every call logged in `art/generated/ledger.json`,
  calls refused past `ART_BUDGET_USD`). Draft at `--quality low`, finish at
  medium, and group many subjects per image to stay in budget. Commit every
  generated image: they are paid for. `tools/art/ingest.py` cuts a sheet into
  native-grid sprites. The OpenAI key is a Bearer network secret of the cloud
  environment for `api.openai.com` (path prefix `/v1/images/`): the proxy adds
  it, so it is not an environment variable. A 401 means the secret is missing
  or the session predates it. Never ask the maintainer to paste a key into
  the chat.

### Biblical content

- Gold scripture cards quote the KJV word for word (verified against a public
  domain KJV text), but the translation is not named on screen (the
  maintainer: players need not know which version it is). Character lines are plain-language paraphrases and always
  carry their reference. Invented activities are introduced with "Gameplay:"
  and the HUD labels them "Gameplay activity · inspired by …".
- Keep text short (the maintainer: "hay demasiado texto", and later: players
  do not read much): one line per explanation, no narrator line that
  repeats the objective or what the picture shows, no scripture card that
  repeats what a character just said, and only the key cards (six in
  Eden). Cards still quote the KJV word for word; paraphrased lines carry
  their reference.
- Gameplay that gives switching a purpose (the maintainer: switching is
  pointless without different tasks; 2026-11-29: either may begin):
  whichever takes the basket carries it (`carry` grip: from the side
  behind the near arm) and the other picks the fruit; either gathers half
  the fig leaves (any tree) and the other the rest; either sews and is
  clothed first at the stone, then the other. After each first part a big
  toast and the objective say to switch (`teachSwitch` in
  `missions/eden.ts`); the other one's task shows a short "switch" hint. Mission 5 does not wait for the switch: the picker gets a "!" over the
  head, and while the carrier is played the objective (arrow on the picker)
  and the trees' prompt say who picks and the key. The end of mission 4 only
  tells about switching; it is not required (the maintainer). In mission 3 the animals
  stay where they graze (they no longer come to Adam), each still unnamed
  one has an arrow, and naming three ends the mission. Naming one opens
  its own screen (`src/ui/LetterCatch.ts`, the maintainer wanted it fun):
  the player moves the animal over a meadow and catches the falling letters
  of its name in order (shown faintly in the slots), in `10 + 4 × letters`
  seconds; a wrong letter slows the animal to 25 % for 1 s
  (it flashes red, dizzy stars over its head, "Slow!"; no letter erased, no time lost: the maintainer's choice after
  trying both), time up restarts the round. Pixelify Sans's H has a step in
  its bar that reads as an M, so the tokens and slots draw a plain H.
  The walk animation keeps pace with the movement (the maintainer: the
  legs lagged): one cycle per body length travelled (a hare's bound 2.5),
  capped at 34 frames a second, so it slows with the penalty too. The maintainer asked for few letters at once
  but fast (at most 4 falling, one every 1–1.3 s), real sprite shadows (no
  ellipses) and a richer meadow (keep its sky and clouds). The old
  anagram (`NamingPuzzle.ts`) is kept but unused; the Fun screen uses the
  new one too.
- God appears as a luminous human figure and is never an enemy; the hiding
  challenge (mission 8, 25 seconds: the maintainer found a minute too long,
  then 20 s too easy, then 40 s too easy at walking pace)
  only sends the player back, as many times as it takes (it no longer
  passes by itself after a few failures), and the canonical conversation
  always happens.
  The maintainer's design (2026-11-29/30, replacing his round, hunches,
  hearing and being seen): he flies like the spirit in Noah (`flyGod`,
  `setGodFlying`: bobbing, leaning, ADD blend at 0.62, his glow following;
  a tree he flies behind fades as for Adam and Eve) straight after them at
  their running speed. Whenever BOTH are hidden behind trees or bushes other
  than those where he last lost them (`lostAt`), an exclamation mark shows
  over him and he stays still 1 s (`LOST_SECONDS`; a new hiding place
  reached while he stands still does not stop him again), then flies straight
  at them again (no random search: the maintainer did not want it), so they
  go from tree to tree. Any tree or bush hides (`hidingSpot`, generous:
  behind it where its canopy fades, beside the trunk, or a cover radius);
  the follower keeps level with the leader while they hide so it hides too.
  Only his reaching either of them (`CATCH_DISTANCE`, Adam or Eve, not only
  the one played; he flies at the nearer) is a catch (being seen caught
  them every time). His column of light shows only
  at his first appearance (`godLight(true, true)`) and fades once he moves;
  the glow and the motes stay. He comes and leaves with a fade (`appear`,
  `vanish`). The hiding starts where Adam and
  Eve reach the grove's arrow (`groveEntry`), without moving them (the
  maintainer did not want them teleported), with the LORD God coming from
  across the river, at the west edge of the view (`godHideStart`); "Run and
  hide!" fills the middle of the screen (`hud.banner`). A catch fades out
  and puts all three back where that attempt began (`stage` in
  `stealth()`). Afterwards the camera glides to him as he walks up, stays
  on him until "Where are you?", and glides back; they are not held still.
  His light when he comes and goes is a burst of rays
  (`tools/art/holy_burst.py`, `fx('holy')`): an expanding disc looked like
  circles. The serpent makes two sounds only (the maintainer): a hiss just
  before it speaks to the woman (`sfx('hiss')`, mission 6) and its crawl,
  coming and going (`sfx('slither')`, mission 9). Both, the cherubim's
  thunder (11 s rolling away: cut at 4 s it stopped dead), the river and
  the dirt and water footsteps are the maintainer's picks from the library
  (`art/sfx/CREDITS.md`). The earlier hiss was made from
  shaped noise in `build_sfx.py` (`lavfi:` sources): the recorded one was a
  person imitating a snake, and Freesound now answers this server with 403
  (do not work around it). Side-view sheets (the serpent, animals) only
  face left or right, or the serpent crawled backwards going up or down;
  its shadow is nudged 2 px down and right (`shadowOffset`). In mission 9
  it crawls back behind the oak below (`serpentFrom`) to hide.
- The maintainer's Voices button (top left of the main menu) only shows in
  a browser that opened the game once with `#dev` at the end of its address
  (`#nodev` hides it again, `src/core/dev.ts`); players never see it. It
  opens the voice and sound library inside the game (`src/ui/DevLibrary.ts`;
  it was a separate artifact page, and the maintainer wanted to stay in the
  game). Voices: the characters on top, ElevenLabs Voice Library voices
  below; a choice is only noted (the maintainer copies the list into the
  chat, then `build_voices.mjs` voices the lines again). The previews play
  from ElevenLabs' own links (some, from `api.us.elevenlabs.io`, may not
  play outside the artifact); they are not ours to ship, so only the Claude
  artifact's build packs them (`--voices`, the artifact's page cannot load
  other sites). Sounds: the game's sound slots on top
  (`src/data/soundSlots.ts`: the serpent appears, hisses, crawls; the
  cherubim land; the river, filling, pouring; five footstep slots each for
  grass, dirt and water; others), and a slot lists only the options of its
  own category (the maintainer: the serpent shows serpent sounds, footsteps
  only footsteps). A sound chosen there plays in the game at once, in that
  browser and only in dev mode (`src/core/devSounds.ts`); to keep it for
  everyone, put its file in `public/assets/sfx` and in the slot's `sound`,
  then bump the picks' storage key (`PICKS` in `devSounds.ts`) so the
  maintainer's old choices stop overriding the new defaults.
  Walking plays one filled slot of the surface underfoot at random, never
  the same twice in a row (`audio.step`, `Terrain.surfaceAt`: the fords are
  water, paths and the dry land dirt); a surface with none borrows the
  grass steps, so walking is never silent. A recorded river is looped with
  its end crossfaded into its start. The options are in `art/sfx/library.json`
  (English names) and packed back to back into `public/assets/dev/sounds.mp3`
  by `tools/audio/pack_dev_library.py` (one file: the artifact holds at most
  511 files, of standard web types); their sources and cuts are in
  `art/sfx/options.json`. Free Kokoro and Piper voices are on a separate
  artifact page (https://claude.ai/artifact/W9HHYeatyBLRJcgwjpzYwg).
- The story path opens from black over a second once its painting has
  loaded (it showed up late), and a story's pin goes straight in (continue
  where it was left, or start), without the Continue / New game step; the
  panel under the map keeps those buttons for the story shown there, and a
  finished story still asks before it is replayed. The passing cloud's shadow was made clearer (alpha 0.4) and
  clouds come more often: the maintainer missed it.

### Code conventions

- Camera: `cameraFollow()` glides to the player (Phaser's `startFollow`
  jumps, which showed as a jolt at the end of missions); `cameraSnap()`
  jumps and is only for moments when the screen is faded out.
- Smooth walking (the maintainer saw the player move "a golpes"): Arcade
  runs with `fixedStep: false`, the camera has `roundPixels` off (with a
  follow lerp Phaser floors the scroll every frame, so it moved in uneven
  whole-px jumps) and `Actor` does not round sprite positions. Integer art
  scale with nearest filtering stays sharp at sub-pixel positions, so do
  not bring the rounding back. Facing has hysteresis (`FACING_HOLD`) so a
  stick near 45° does not flip views and restart the walk.
- Missions (`src/game/missions/`) are scripts written only against
  `WorldApi`; `stageEden()` must rebuild the world for any mission so a save
  can resume there. Progress is committed at the end of each mission only.
- i18n: `src/i18n/<lang>/ui.json` keys live at the root (`menu.play`); other
  files are namespaces (`eden.missions.m01.title`). Dialogue entries are arrays
  of `{ s, t, ref }` read with `tRaw()`. Add a language only when complete.
- Depth = feet Y. Trees are split into trunk (collider) and canopy (fades when
  the player walks behind it).
- Songs: the maintainer sends their own tracks (`public/assets/music/`,
  `audio.playSong(name)` / `audio.stopSong(5)`, the generated music waits
  meanwhile). They want them in cinematics and a few chosen moments, not
  all the time, faded out over 5 s when the cinematic ends. The Eden
  opening (chapter card + creation) uses `the-first-light`.
- Sounds are synthesized in `src/core/audio.ts`, except recorded effects
  the maintainer asked for (footsteps, seeds, filling and pouring water,
  fig leaves, the bite, the sewing, the serpent's hiss, the cherubim
  landing, a tool set down: `SAMPLES`, several files for one sound are
  picked at random). Those are CC0 recordings from OpenGameArt and
  Freesound (its public preview files of CC0 sounds; `art/sfx/sources`,
  every one credited with its page in `art/sfx/CREDITS.md`), mixed,
  trimmed and levelled into
  `public/assets/sfx/*.mp3` by `tools/audio/build_sfx.py` (ffmpeg; measure
  peaks with `astats`: `volumedetect` stops at 0 dB and hid clipping; very
  quiet recordings need `TRIM_QUIET`, or the silence trim removes them). The
  synthesized version plays until a recording has loaded, or if it cannot.
  Use only sounds whose own page says CC0: the maintainer wants sounds that
  are always free, without copyright, usable forever without paying (prefer
  CC0 over generated or licensed ones; ElevenLabs Sound Effects is enabled
  on the key but only as an extra). Freesound's search with
  `f=license:"Creative Commons 0"` works from here (it answered 403 for a
  day; go slowly, a second between requests). Sound options offered for the
  serpent and the cherubim are listed with their sources and mixes in
  `art/sfx/options.json`. The cloud environment allows
  opengameart.org and freesound.org (kenney.nl refuses scripted downloads;
  Kenney's packs are on OpenGameArt too). `crackle()` (many tiny random
  clicks, band-passed) makes crunching, crinkling and grit in synthesized
  sounds. The Cain slots each have their own category `cain-<slot>`, filled
  with ten ElevenLabs sound effects by `tools/audio/build_cain_sfx.mjs`.
- Characters speak their lines (the maintainer's request; English first, all
  languages later). `tools/audio/build_voices.mjs` (Node: the build server has no
  Python or ffmpeg; `npm i @ffmpeg-installer/linux-x64` (`linux-arm64` on the arm build server) in /tmp and pass
  `FFMPEG=` its binary) voices each line, Eden and Cain (`cain.<id>.<i>`,
  `cain.scripture.<id>`, `cain.npc.<who>.<phase>.<i>`; Cain is David Boles and
  Abel is Adam, the maintainer's choice; Noah's chapter `noah.<id>.<i>`,
  `noah.scripture.<id>`, `noah.npc.<who>.<phase>.<i>`, a Voice Library voice
  per person in `VOICES`, made with the second account's key
  `ELEVENLABS_API_KEY_2`), with
  ElevenLabs text to speech into `public/assets/voice/<lang>/<key>.mp3`
  (`<dialogue id>.<index>`, `scripture.<id>`, `creation`) and lists its text
  in `manifest.json`; it only sends lines whose text or voice changed (each
  costs credits, `--dry-run` shows the cost). The game plays a file only
  while its manifest text is the line's text (`src/core/voices.ts`), so an
  edited line falls silent until the script is run again. Voiced lines skip
  the reveal's blips, the portrait talks until the voice ends (its mouth
  follows the file's loudness, `voiceEnvelope`, not a timer), the next press
  cuts it off, the music dips under it, and it has its own volume
  (`voiceVolume`). Voices (Voice Library, chosen by the maintainer after
  several rounds on a listening page): W. Storytime Oxley (God), Josh
  (Adam), Zara (Eve), Matthew Schmitz "Hissing and Sinister" (the serpent),
  Spuds Oxley (the narrator: gold verses, the creation verse, the short
  narrations); all at stability 0.3 and the voice's own speed (`SETTINGS`).
  The maintainer turned down British voices (the game targets the USA).
  Narrations with a value or a key ("Adam called it {name}", "Gameplay: …")
  stay unvoiced. The creation cinematic keeps its darkness until the verse
  has been read. The account is on the free plan: Voice Library voices are
  refused over the API (only ElevenLabs' own voices work; the maintainer's
  pick for the serpent, "Dante - Growly and Menacing Monster", needs a paid
  plan) and ElevenLabs asks to be credited (the settings screen does). The API key is a network secret of the cloud
  environment for `api.elevenlabs.io` sent as the `xi-api-key` header with
  no prefix (the form starts with `Authorization` / `Bearer`, which
  ElevenLabs rejects as "Invalid API key"); a saved secret cannot be viewed
  again, only replaced.
- Free voices (the maintainer wants voices "libres de copyright siempre",
  American only, natural): Kokoro-82M (Apache 2.0, trained on non-copyrighted
  audio; `onnx-community/Kokoro-82M-v1.0-ONNX` on Hugging Face, run with the
  `kokoro-onnx` PyPI package; 20 American voices `af_*`/`am_*`, two can be
  mixed half and half into a new one; its authors grade them, best af_heart,
  af_bella, then am_fenrir, am_michael, am_puck) and Piper
  (`rhasspy/piper-voices`, `piper-tts` package) keeping only voices whose
  MODEL_CARD says public domain or CC0 (bryce, joe, john, kathleen, kristin,
  ljspeech, mike, norman, reza_ibrahim), Apache 2.0 (sam) or CMU ARCTIC
  (American speakers bdl, rms, aew, fem, slt, clb, eey, ljm, lnh); hfc_*,
  l2arctic and ryan forbid commercial use, amy, danny, kusal and lessac have
  unclear terms. The environment allows `huggingface.co` and `*.hf.co`.
  Each free voice was offered in 7 variations for future characters (Noah,
  Moses…): rubberband pitch ×0.794, ×0.866, ×0.933, original, ×1.072,
  ×1.155 and an elderly one (×0.917, tempo 0.93, slight vibrato); monster
  voices are effects on these (octave-lower double, growl, cave echo).
  After a vibrato or chorus, render to WAV before `loudnorm`, which
  otherwise sometimes returns near silence.
- The ElevenLabs account is now on the paid Starter plan: Voice Library
  voices work over the API by their voice_id (no need to add them first).
  Per ElevenLabs' help centre, audio generated while subscribed keeps its
  commercial licence after the subscription ends; audio made on the free
  plan does not (attribution, non-commercial), so final game lines must be
  generated while subscribed. Library voices were offered by their free
  preview MP3s (`preview_url`, no credits): the most added American voices
  with no extra cost, no live moderation and at least a year's withdrawal
  notice. Some previews are served from `api.us.elevenlabs.io`, which the
  environment blocks; the same path on `api.elevenlabs.io` works. In a
  `while read` loop, give ffmpeg `-nostdin` (it eats the loop's input).
- Thorns (`thorns(true)`) are grown once: asking again keeps them (mission
  10's setup asked again and they vanished and grew back).
- Publishing: push every change to `main` (the maintainer confirmed it, as
  `docs/agents/working-style.md` says), which deploys the Cloudflare preview
  (https://bgp-bible-rpg.pages.dev, `preview-deploy.yml`); a session on its
  own `claude/…` branch merges it into `main` and pushes both. Also keep
  publishing the Claude artifact of the game
  (https://claude.ai/artifact/Mn7a4AqNYjxh9dkE6CEKec) beside it, always in
  addition to `main`, never instead. An artifact cannot frame the Cloudflare
  URL (artifacts refuse other sites in iframes), so it carries its own
  build: only the changed files are republished.
- Headless Chromium in the cloud container renders with SwiftShader at only
  ~4 fps, and Phaser's clock advances at most one capped step per frame, so
  `wait(900)` can take 10+ real seconds there: a mission that seems stuck
  in a Playwright run is usually just slow. Measure real fps with
  requestAnimationFrame before hunting a hang.
- Water blocks walking through a hidden tilemap layer of half-tile cells,
  solid where the cell's centre is in the river (fords excepted). Row boxes
  over mostly-water tiles left the banks' half-water tiles walkable, and
  walking diagonally slid the player along inside the river.
- In the BGP Console build chat, an interrupted session is reset to
  `origin/main`: uncommitted work (and `/tmp`) is lost. Commit checkpoints
  to `main` as you go on long changes. The console container has no
  Playwright, Python or image API; for headless screenshots install
  `puppeteer-core` and `@sparticuz/chromium` from npm in a scratch dir,
  unpack its `al2023.tar.br` libs and run with `LD_LIBRARY_PATH` pointing
  at them. Enter (not Space) advances the pregame and dialogue there.
- Chapters: `CHAPTER_SCENES` in `src/ui/App.ts` maps a chapter id to its
  Phaser scene key, and that key is also the chapter's i18n namespace
  (`eden.json`, `cain.json`: `<key>.chapter.*`, `<key>.complete.*`).
  Cain and Abel (`src/game/cain/`, `src/data/cain/`) has its own scene,
  world and `CainRunner` (5 missions); its art is procedural or rebuilt at
  runtime from Adam's frames (`art.ts`). It is night, in the maintainer's
  five colours (#F8B195 #F67280 #C06C84 #6C5B7B #355C7D, `palette.ts`):
  only world textures are recoloured when built (`nightTiles`,
  `nightSprite`, `addSheet` unless `natural`); characters, animals and
  the dog keep their colours with `NIGHT_TINT`, fire stays natural.
  Torches (`TORCHES` in the map) throw ADD-blend light pools. Shadows are
  faint and fall lower left: `setShadowLight(mirrored, strength)` in
  `world/shadows.ts`, set by each scene in `create` (Eden: false, 1).
  The maintainer rejected a full-screen filter. Never touch Eden's look
  when working on this chapter. It opens by finishing Eden.
- Noah (`src/game/noah/`, `src/data/noah/`, `noah.json`) has its own
  scene and `NoahRunner` (11 missions, `stage(w, n, place)` sets the world
  for each so a save resumes anywhere); it opens by finishing Cain and Abel.
  Its art is rebuilt at runtime in the day palette (`colors.ts`). The
  player switches between the spirit of God (m01), Noah, the birds
  (m05–m07), Ham and Shem (m11). Small talk (`npc:*`) loses ties to
  mission steps at the same person. Its talk portraits are generated
  (`noah-portraits-men/-women` in `art/prompts/noah.json`, Adam's portrait
  as reference; the maintainer rejected Adam recoloured with beards) and cut
  by `tools/art/noah_portraits.mjs` (Babel: `babel_portraits.mjs`, as `babel-<id>`; both call the shared cutter `tools/art/portrait_cut.mjs`), whose `FACES` table holds each face's
  measured eye and mouth spots for the blink and talk patches (the mouth:
  the row of the line between the lips, its middle and full width; the
  talk patch opens on that line, the maintainer saw holes under the lips). The spirit
  holds its idle frame and leans toward where it flies (`flySpirit`).
  Its people's full bodies must match their portraits (the maintainer):
  `tools/art/noah_people.mjs` writes three bald bodies from Adam's/Eve's
  tunic sheets plus one overlay sheet per person (`people/hair/<id>.png`:
  hair, beard, scarf, band, gold, apron; rows down/up/right), colour-marked
  (grey cloth, blue-grey hair, green-grey extras) and coloured by
  `PEOPLE` in `noah/people.ts`; a new person needs an entry in both.
  The family follow Noah two by two and to the side, each at its own pace
  (`updateFollowers`, not a single file); one is called with one line, and
  follows from its first word; one pair of animals brought, the others
  come by themselves. Thunder with a lightning flash now and then from
  the felling of the trees through the rain (`setStorm`); a tree's fall
  is its own recording (`treeFall`), not the thunder.
  Everyone goes into the ark up the ramp and fades in its open dark door
  (`NoahScene.board`/`unboard`, `RAMP_FOOT`/`RAMP_TOP`/`DOORWAY` in
  `map.ts`, `NoahWorld.setDoor`; on the ramp `Actor.depthFloor =
  RAMP_DEPTH` keeps them over the ark's strips, which are drawn at their
  own feet's depth: with only `depthBias` they blinked behind them).
  m04 is a downpour (`setRain(on, heavy)` darkens the world, `setStorm(on,
  heavy)` thunders often, `audio.setAmbience('rain')`). Prop shadows on a
  ground line are tucked under them (`TUCK`, `contact` in `castShadow.ts`)
  so there is no light seam at the walls' feet. m10's vines open the
  harvest match-three with `only: 'fruit-grapes'` (only grape lines count).
  The flood seen from above is three big tiles of different sizes (`sea.ts`:
  water 1024, troughs 832, crests 410 texels at tileScale 2; smaller ones
  showed their pattern). The afloat ark is sunk in the water by `sinkHull`.
  Buildings block their whole drawing but the roof top (`building` in
  NoahWorld, the hut in CainWorld): a strip at the base let one walk onto
  the roof. The animal sheets are side
  views with short steps: animals walking alone zigzag up long runs north
  (`weave`) and lion/goat legs play faster (`STRIDE`), or they slide. Ham was redrawn light-skinned (`noah-portraits-ham`);
  the maintainer asked to keep the old dark-skinned face and body for a
  later character: `stranger` in `FACES`, `noah_people.mjs` and `PEOPLE`.
- Babel (`src/game/babel/`, `src/data/babel/`, `babel.json`): a short
  chapter (3 missions, `BabelRunner` like Noah's), opens by finishing Noah.
  Only the maintainer's five colours (`babel/colors.ts`: #232323 #EE8A1E
  #7A4F3C #708235 #8B8F82, ramps between them). People reuse Noah's bodies
  and hair overlays (`BABEL_PEOPLE` in `babel/art.ts`, `look` = whose hair,
  `wide` = stout), no talk portraits. m02 is the brick-stacking minigame
  (`src/ui/BrickStack.ts`, side view, 14 courses; what overhangs is cut
  off, a full miss restarts it, 3 true in a row widen it), m03 confounds
  the speech (`phase`: every npc speaks gibberish, talk to 3) and scatters
  them. Shadow sheets wrap into rows under 4096 px (`castShadow.ts`): a
  one-row walk strip was too wide for WebGL and drew as a black box.
- Phaser reuses a Scene object between games: field initialisers run once.
  Reset every list and state in `create` (stale destroyed actors gave a
  black screen on "Erase and start again").
- Mission 2 is a herding game (the maintainer): the flock starts in the
  meadow east of the fold, the dog runs `DOG_AHEAD` px ahead of Abel the
  way he walks, sheep flee it and flock (`updateHerd` in CainScene); Abel's
  staff uses the `staff` grip in Actor (the shaft always through his hand,
  moving and tilting with it walking and running; the maintainer rejected
  both floating with the arm and staying planted). Sheep move slowly calm
  (`CALM_HERD`) and run with quicker legs only when the dog frightened them
  (`rush`, `RUSH_LEGS`); Abel alone only makes them walk.
- Cain strikes with the `attack` action (left click on the game, or F,
  never shown: a Mac trackpad drops taps while keys are held; the
  touch pad's ⚔ button shown while `input.setAttack(true)`); the dog's bark
  and other sounds with numbered slots (`bark-1..3`) play through
  `audio.variant`, one at random, never the same twice in a row. The barks are
  the library's 2, 3 and 7 (the maintainer), and `CainScene.bark()` also
  draws sound lines at the dog's mouth (for players without sound). A left
  click counts unless it lands on UI (`UI_TARGETS` in `core/input.ts`):
  `#ui > *` gives every UI layer pointer events, so the full-screen `.hud`
  had swallowed the clicks until `#ui > .hud` was set to none. Dirt steps
  have five slots. Abel runs in the chase (`ABEL_FLEE_STRIDE`). Characters
  run from 1.15× their walk speed. Conversations never pause when the
  player walks away (the maintainer: "que fluya").
- cain.m03 is a full-screen minigame (the maintainer, after disliking an
  in-world version): `src/ui/FireContest.ts` via `CainScene.fireContest()`,
  a canvas drawn from the chapter's own textures (altars, basket, fat,
  `cain-fire` frames, `cain-fan`, the brothers' idle frames brought to the
  ART scale). Cain and his altar left, Abel's right; the player is Abel. The
  fan is in the near hand (`hands` of the sheet): rest in the staff pose, a stroke lifts it (work.lift) and pushes it out
  (work.pour); the fan turns about the fist, and the sheet's square fists get
  their front corners rounded, trimmed shorter and are drawn again over the
  handle (`holding`). The side poses turn the arm box forward with the dark
  strip down its back, which then lies on top of the forearm like a second
  arm ("la mano alejada"): `holding` drops the arm's dark top rows where it
  stands clear of the body. Each side in its own monochrome tones (`TONES`, fan recoloured
  too). Only the flame grows: the hearth (`cain-logs`, drawFire without
  flame) stays under Cain's offering only (Abel's fat lies on the altar). The
  ground line (`HZ`) is above the feet so the altars stand on it. Only Abel has a bar, Cain only pips: E, click or tap with the spark in the glow fans the fire
  a step bigger (GOAL 8), a miss holds the fan back. Cain fans by himself;
  if he gets there first the race starts again, him a little slower each
  time. Cain's smoke sinks and spreads as flat haze streaks, Abel's rises
  as one swaying column drawn row by row through its puffs (round puffs
  were "too round"). The altars' shadows are soft footprints wider than
  the stones (an oval under them made them float). (Abel's rising smoke is an inspired picture
  the maintainer chose; Genesis 4 does not say how the LORD showed respect).
  Then the world fades in with both fires burning and God appears. Headless
  Chromium (max texture 8192) draws the side-facing brothers' shadow sheet
  (13904 px) as a dark box: not a game bug.
- Minigames (`src/ui/minigames.ts`): the HUD Menu button and the tester's
  mission list sit above them (z 46 over `.overlay.minigame` 44 and the
  canvas ones at 41); each registers an abort so leaving the game or jumping
  missions removes it, and they stand still while the pause menu is open.
- noah.m05–m07 fly the birds in a one-button side-on flight over the flood
  (`src/ui/FloodFlight.ts` via `NoahScene.floodFlight`, a canvas under the
  narration): gaps between mountain tops and low clouds, a touch is a fall
  into the water and the leg starts again. The raven is slowest and at the end
  flies on out of sight, never back (Genesis 8:7; the maintainer asked for
  the most biblical ending over it falling into the water); dove 1 (normal speed) turns back when Noah calls
  (`aside('call-back')`, a passive line) and flies home; dove 2 (`olive`,
  fastest, longest, narrower gaps) plucks the leaf on a hilltop and flies
  home with the leaf drawn at her beak's tip (`BEAK`, per frame). The maintainer asked to drop the older flight over the map with the
  fog over the bird's sight but keep its code (`fly()`, `flightState`,
  `pluckOlive`, unused). The world is not seen between the three flights
  (the maintainer): the raven's and dove 1's flights pass `stay`, so their
  screen (the sea, the bird gone) stays up under the lines between missions,
  its keys and clicks given back, until the next flight takes its place;
  the olive's flight closes it. The low clouds are columns of round puffs
  drawn as one shape (`cloudPuffs`, the collision is the same puffs; the
  old pointed ones were not read as clouds). A drowned bird sinks slowly,
  tinted by the water, until it is out of the picture.
  The rocks and the olive's hill are stone drawn once per rock
  (`stoneArt`, cached): blocks with some cracked seams, lit from the left;
  the drawn outline is only art, the collision stays `peakHW`/`isleHW`.
  The ark's house reaches past its window (the window once stood outside
  it); the olive trunk (`drawTrunk`) forks into two limbs under the crown.
- Cain's basket of produce is generated art (`cain-basket`); the drawn one
  did not fit the style.
- Images: `node tools/art/gen_images.mjs run <jobs> --jobs art/prompts/cain.json
  --quality low` (gpt-image-2, ledger with `chapter`; `spent --chapter cain`).
  Node's fetch ignores the proxy: it uses undici@6 `ProxyAgent` (undici 7
  crashes on Node 22). The maintainer topped up the credit on 2026-11-05.
- The chapter's world art (house, hearth, altars, fold walls, torch, log,
  trees, bushes, crops, jawbone, staff, dog) comes from the sheets in
  `art/generated/cain-*`: `node tools/art/cain_ingest.mjs` (no Python in the
  console) keys out the magenta, cuts the subjects in reading order, scales
  them to the sizes in its `SHEETS` and writes `public/assets/cain/` and
  `src/data/cain/generatedArt.json`. CainScene's `preload` loads them and
  `art.ts` recolours them to the night (`TREE_ART` maps the world's tree ids;
  trees are split trunk/crown at the lowest leafy row). If a sheet is
  regenerated, check that the subject count and order still match.
  The @sparticuz Chromium is x86-64 only: on an arm64 console (uname -m
  aarch64) it cannot run, and there is no other browser to fetch.
  Both chapters run in the console's headless Chromium (open `/?debug` on
  `node tools/shorts/serve.mjs` of a fresh build for `window.bibleRpg`;
  Eden needs the args without single-process/no-zygote, and Enter ×3 past
  the pregame). Stop Chromium and the server before `bun run build` or the
  build is killed. Never add `sourcemap: true` to vite.config (the
  build core-dumps).
- Dev tools (`src/core/dev.ts`): the main menu shows Voices and a "Game Dev
  Debug" switch (every playable chapter opens on the story map) on
  `*.pages.dev`, in `bun run dev` and after `#dev`; never in the published
  app. The maintainer asked that they never reach players. In the game the
  HUD also shows a "Tester" dropdown of the chapter's missions there
  (`HUD.setDevJump`, `App.devJump` → `save.jumpTo`): picking one restarts
  the scene from that mission with `mode: 'continue'`.
- Shorts (YouTube/Instagram, 1080×1920, ~20 s, English): `tools/shorts/`; the
  full recipe for people and other agents (voice, narrator, end card, texts) is
  `docs/shorts.md`, keep it up to date.
  `shorts.json` holds each short's question and narration; `voice.mjs <id>`
  speaks it with the game's narrator (ElevenLabs, word timings) into
  `art/shorts/<id>/`; `scenes/<id>.js` scripts the game scene (cast,
  camera keys, cues, labels, chimes); `record.mjs <id>` steps the game
  frame by frame headless (deterministic, ~0.6 s per frame) with the
  captions overlay (`overlay.js`) into `/tmp/shorts/<id>/frames`;
  `make.mjs <id>` adds the synthesized music bed and writes
  `public/shorts/<id>.mp4`. A scene's `mission` picks the chapter by its
  prefix (`eden.m04`, `cain.m03`; Cain's save/menu id is `cain-abel`) and
  `active` who is played. CainScene has no `face()`/`setView()`: call
  `actor.face()`; the camera falls back to `setZoom`. The Cain world looks
  dusk-blue in every mission. Preview framing cheaply with
  `record.mjs <id> --every 60` and an ffmpeg `tile` sheet. This Chromium ignores CSS web fonts: the
  recorder loads Pixelify Sans with `FontFace` from the woff2 and sets
  `FONTCONFIG_PATH`. ffmpeg: `npm i @ffmpeg-installer/ffmpeg` in /tmp/tools.
  Background music: the maintainer's tracks (`art/shorts/music/tracks.json`),
  one per short in turn (a short's `music` picks one). The narrator: the
  maintainer's poses in `art/shorts/narrator/poses/` (quiet, assenyala =
  pointing, openhands; each `<pose>-closed.png` / `-open.png`, keep them),
  one pose per short (`narrator` in shorts.json), in turn quiet →
  assenyala → openhands (the maintainer). Each pose has `<pose>.json` (mouth
  ellipse, eyes, skin, crop with a straight bottom; `open` = where the open
  drawing lies: x*sx+dx, y*sy+dy, since assenyala is shifted and openhands is
  another size). `narrator.mjs` takes the open mouth from the open drawing
  round the mouth only (the two drawings differ slightly elsewhere), makes a half-open mouth from it (`jaw` in the json) and
  draws the blink. The mouth follows each syllable (shut in the dips). He shows in the scene's `narrator` spans,
  his mouth following the voice's loudness. The first frame is the
  thumbnail (hook in full, narrator in), saved as `public/shorts/<id>.jpg`.
  publish.mjs sends it as Upload-Post's `thumbnail` (without it YouTube picks
  its own frame); a waiting post can't get it later: `rethumb` re-uploads it.
  Publishing: `tools/shorts/publish.mjs` (preview <id> | check | schedule <id>
  | list) schedules a short on Upload-Post, which posts it by itself, on the
  game profile of the premium account biblegamesproject@gmail.com (YouTube,
  Instagram, Facebook, TikTok, Pinterest; key env `UPLOAD_POST_BGP_API_KEY`,
  profile, Facebook page, Pinterest board, wishlist link and calendar in
  `channel.json`; it refuses a key of another account). The texts of each
  network are in docs/shorts.md section 11; show them to the maintainer
  before scheduling. Scheduled posts go in `published.json` (with their
  account: the old biblequiz.truechrist one has the first 5, paused to 2027).
  Every short is a "Did you know…?" curiosity from a finished chapter (check
  for new chapters before a batch).
  Comments: `tools/shorts/comments.mjs list` gives the new ones as JSON (YouTube is asked by id, the rest by URL); the agent writes the replies itself (no AI service) and posts them with
  `reply FILE`, which records each answered or skipped comment in `comments-state.json` (commit it).
  Our own first comment (the maintainer, 17 Dec 2026): every reel's first comment is its short's `ask`
  (the second question). Uploads send it as Upload-Post's `first_comment` (stored on the waiting job:
  `fields.first_comment`); `comments.mjs first [--dry]` posts it on published reels that lack it
  (comments/create without comment_id is a top-level comment) and records them in the state's `first`.
  Shorts before babel-comedown have no `ask`, so no first comment. `publish.mjs redo <id> [--at …]`
  re-uploads a waiting post (texts, cover, first comment, new day) and cancels the old one.
  Christmas shorts: `"christmas": true` in shorts.json adds Christmas titles, tags and hashtags.
  Only one recorder at a time: two Chromiums at once broke both (WebGL "Vertex Shader failed").
- Loading never hangs: `App.startChapter` watches the progress; 8 s without any restarts the boot loader (`BootScene.restartLoad`, aborting stuck requests), twice, then reloads the page into the same chapter (`bgp-resume-chapter` in sessionStorage). `scene.start` does nothing to a scene still LOADING.
- ElevenLabs: key 2 (`ELEVENLABS_API_KEY_2`, Starter, renews the 22nd) had 30,020 credits on 22 Dec 2026; eleven_v4 bills about one credit per character. Key 1 still voices lines (the 249 Abram/Abraham lines, ~15.6k credits, on 22 Dec) but cannot read its own balance: run with `env -u ELEVENLABS_API_KEY_2` to spend it first. Abram/Abraham voices: `abram`…`eliezer` in `VOICES` (Abraham = Abram, Sarah = Sarai, the visitor at Mamre = God).
- Voices: `Adam - Dark and Tough` (IRHApOXLvnW57QJPQH2P) is kept for Jesus (the maintainer, 4 Dec 2026): give it to no one else. Voices that echo were turned down (Joe Davis, Michael Moody); prefer Voice Library voices of the `conversational` use case, recorded dry.
- Home cover animation (`src/ui/menuFx.ts`): it draws `menu-background.webp` itself (sampled pixel-sharp where nothing sways: the maintainer noticed blur when it was a re-encoded, zoomed copy) plus layers cut by `tools/art/menu_layers.mjs` (`public/assets/ui/menu/`). The title has no effect at all and nothing plays over it (maintainer's ask); only the picture behind it zooms in the entrance. If the cover changes, rerun the tool and re-measure the points in menuFx.ts (sun, eye, mouth, crown, Adam's eyelid, and the swinging apple in the shader). The tool runs in the build server's Chromium (node has no webp codec).
- Abram chapter (`abraham`, Gn 12–15, after Babel): `src/game/abraham/` (a Babel copy; map points in `src/data/abraham/map.ts`). `scene.tell`/`tellScripture` narrate without stopping the player (the maintainer wants narration while walking and during minigames); `say`/`scripture` hold. The map, choice and "my sister" minigames are DOM canvas overlays in `src/ui/AbramGames.ts` (z 41, under the dialogue box at 42: keep their play area above the bottom third, where narration shows). The night is a small CanvasTexture with lights cut by `destination-out` (a RenderTexture's `erase` showed no lights in WebGL). To test a mission headless: `?debug`, then `window.bibleRpg.startChapter('abraham','new')` and `window.bibleRpg.devJump('abraham.m05')`.
- Shorts stats (Upload-Post, read-only): `GET /api/uploadposts/post-analytics/<request_id>` (request_id from the history) gives each network's metrics for one short (views, likes, YouTube average view %, TikTok `full_video_watched_rate`/`average_time_watched`, Instagram `reels_skip_rate`); `GET /api/analytics/<profile>?platforms=…` gives account totals and a daily series (Facebook needs `&page_id=` from channel.json). Mid-Dec 2026: YouTube held viewers well, TikTok and Instagram lost most of them in the first 2–4 s.
- Shorts on the arm64 console: `CHROME=/usr/bin/chromium node tools/shorts/record.mjs <id>` (puppeteer-core@23, pngjs and @ffmpeg-installer/ffmpeg in /tmp/tools; ffmpeg is picked by `process.arch`). Game tweens (S.walk) ran at a fraction of their speed in the recorder there: script exact moves in the scene's `frame(S, X, t)` instead; camera keys may take `(S) => number` to follow an actor. Labels over flying birds need `topY() - lift`. From Dec 2026 (noah-raven): ~15 s + a ~3 s end card. The narration ends with a question; the scene's `askAt` shows `ask` (shorts.json) in a box over the game while the narrator (a second `narrator` span) says it, then the end card (`endAt`) shows only the call to action, under the title (the networks' captions cover the bottom). Each short has a `cta` from channel.json `ctas` (wishlist, discord, donate, pray, games: give them in turn); the post texts and links follow it. `hook` replaces the question in the hook box, and `"kicker": ""` drops the small "Did you know?" over it (a bigger hook). noah-raven asks its question over the minigame's raven flight, steered frame by frame (the flight's rAF replaced by a queue, `.flood-flight` `peek()` gives its state and `flap`). End cards per CTA: `tools/shorts/endcards.mjs` draws public/shorts/end-<cta>.jpg (discord, donate with the live figures from the site's /data/stats.json, pray, games; pictures in art/shorts/endcards); each cta in channel.json has its `bg` and button `top` (%). Tools: HEADLESS_TOOLS=~/tools survives better than /tmp/tools (wiped between turns). Re-run it before a batch so the donate figures are current; `tools/shorts/cta-preview.mjs` then draws every card with its button into public/shorts/cta-preview.jpg.
- Abraham chapter (`lot`, Gn 16–23, after Abram; shown as "Abraham"): `LotScene extends AbrahamScene` on Abram's map, `src/game/lot/` (missions.ts: `stage(w, n)` sets the world for each mission so a save resumes anywhere; Sodom is blackened from m07, the camp tents in the south show for m08–m10). Its overlays (kneading, the righteous search, Moriah, the scale) are in `src/ui/LotGames.ts`. Scripture cards in `src/i18n/en/lot.json` must be exact KJV substrings (Beer-sheba, Jehovah-jireh, Kirjath-arba keep their hyphens). With `?debug`, `window.__gameWin()` wins the overlay game on screen (`debugWin` in `src/ui/minigames.ts`): headless runs can then get past every game. Seed a save at `lot.mNN` in `bible-rpg.save.v1` and call `startChapter('lot','continue')` to test one mission.
- Weekly reels (the maintainer, 21 Dec 2026): when the reels are made, schedule them yourself without asking, one a day at channel.json's time, starting the day after the last one waiting (`publish.mjs schedule <id> --at YYYY-MM-DDTHH:MM`; check `GET /uploadposts/schedule` first: `publish.mjs list` truncates). Commit `published.json`. If a run's brief forbids scheduling, make them anyway and schedule them at the start of the next conversation in this chat.
