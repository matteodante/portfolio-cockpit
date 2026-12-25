# Architecture

Tour of the codebase for contributors. Pairs with `AGENTS.md`, the
shared instructions for coding agents. `CLAUDE.md` imports that file.

## Shape

```
matteodante.it
/[lang]               → LandingPage (SSR) + LandingMotion
└── #play             → HomeCockpitHero ──► CockpitApp (dynamic)
    ├── CockpitScene  (React shell) ──► build-world.ts (imperative Three.js)
    ├── chrome/*      (HUD panels + interactive consoles)
    └── DockOverlay   (modal shell) ──► DockContent (section switch)
                                  │
                                  └── comm-chat ──► /api/chat (streaming)
```

No CMS, no database. The freelance landing at `/` opens with `#play`
(`HomeCockpitHero`), which renders a responsive first frame from
`public/landing-v2/play/` on initial paint. On supported visits,
`HomeLoader` covers the page while LandingMotion prepares the project
flight and the hero mounts CockpitApp in standby. The shared Zustand
store in components/landing/home-loading.ts tracks both scenes. A fragment
link or restored scroll position can bypass the wait for the hero.
Once the loader closes, scrolling is native. The intro portrait loads
when it enters the viewport. See [project flight](docs/design/project-flight.md)
for progress, timeouts and the static fallback.

In standby a separate camera layer draws
only the floating, spring-guided ragdoll and a procedural aurora. Play blends
the suit into its flight pose over 0.96 seconds, yielding immediately to input
or reduced motion. Offscreen, paused, reduced-motion,
Save-Data and no-JS states stop RAF and fall back to static imagery and normal
flow. A client shell (`LandingMotion`) adds Canvas 2D stars and GSAP
ScrollTrigger depth transitions on desktop and mobile. Old game links redirect
to the localized `#play` section. The loading view keeps the HUD and audio
inactive until both models are available and the first flight frame has
rendered. Escape cancels launch. While an optional CV code is checked,
the play button becomes Cancel. Cancelling or scrolling past the hero
aborts the request and ignores late responses. A failed scene import,
model load or frame draw restores the poster with a retry action and a
direct CV download. Without JavaScript, the hero offers the public PDF
and the portfolio remains navigable.

The project flight requests both GLBs alongside the Three.js chunk.
Standby uses the astronaut. Play reuses the shared downloads and requests
any missing models when the opening flight was skipped. Both models use Meshopt compression
with the decoder bundled in Three.js. The [delivery manifest](public/models/cockpit/origin.json)
records the packing options. Preserve the material slots, animation names,
named joints and sockets when re-exporting. The shader uses floating-point
rest positions for the fabric grain. Run `bun test components/cockpit/scene/player/ejection.test.ts`
against both real GLBs after a change.

The intro landscape and second astronaut portrait load on first scroll or
scroll restoration. Without JavaScript the same images are in `noscript`.
The website and game share Unbounded and Space Grotesk from the locale layout,
JetBrains Mono for instrumentation, color tokens and `brand.css` controls.
The shared `components/landing/landing.css` imports the common layout and
the section styles. The homepage alone imports `play-hero.css`.
Its optimized portrait and localized
App Store captures live in `public/landing-v2/`, alongside a transparent
Image Gen astronaut based on a render of the cockpit model, an original
generated lunar background, and a circular avatar from the same personal
portrait. The hero includes a localized link to the playable CV. See `docs/design/brand-media.md`.
Contact destinations
are centralized in `lib/constants/contact.ts`.

## Stack

- **Next.js 16** App Router (Turbopack)
- **React 19.3** with React Compiler enabled
- **TypeScript 7** strict native compiler (`exactOptionalPropertyTypes`,
  `noUncheckedIndexedAccess`, `verbatimModuleSyntax`)
- **Three.js 0.187** vanilla (`three/webgpu` `WebGPURenderer` + `RenderPipeline` + TSL, automatic WebGL2 fallback, NOT React Three Fiber)
- **Tailwind v4** with a generated CSS layer
- **Zustand** for the HUD store
- **OpenAI Responses API** for the chat endpoint (streaming)
- **Bun 1.4** as package manager and test runner
- **Biome 2.6** for lint + format

Node 26 LTS (`.nvmrc`). Bilingual EN/IT.

## Three layers

### 1. The scene (`components/cockpit/scene/`)

`cockpit-scene.tsx` is a thin React shell: it holds the refs,
mounts the canvas div, and calls `buildWorld` once inside a single
`useEffect`. All the Three.js lives below it:

- `build-world.ts` — the world build + the RAF loop
- `three/*` — renderer, planets, asteroids, lights, instanced plasma,
  backdrop text, explosion, textures, dispose helpers
- `player/*` — pilot and ship, suit rig, ragdoll solver, thrusters, input and physics
- `camera/*` — follow and orbit camera, boarding prompt projection
- `blackhole/*` — star field, volumetric accretion disk and vertex lens

`buildWorld`:

- boots the `WebGPURenderer` world asynchronously on mount (falling back to WebGL2 automatically) and tears it down idempotently on unmount or device loss
- owns a `requestAnimationFrame` loop independent from React
- runs physics, rendering, and `RenderPipeline` post-processing every frame
- pushes state back to React via callbacks and the Zustand HUD store

Standby builds the sky, lighting, environment, pilot and aurora. The ship
loads on demand. Planets, text meshes, HDR targets, plasma volumes and the
orbit table are created for flight. Once both models are ready, the scene
pass compiles its pipelines in parallel with the flight camera and layers
in place. Frame requests pause until compilation settles. The loader
reports model loading, shader compilation and recovery. If renderer
initialization takes over four seconds or shader compilation takes over
seven, the scene retries once on a fresh WebGL2 canvas at low quality.
The retry reuses downloaded models and compiles without polling the
parallel shader extension. Three.js yields between programs. Neither GPU
deadline includes model downloads. Only the first actual draw clears
the loading screen. The loop also sleeps while hidden,
offscreen in standby and behind menus or docks. The visible
disk updates asteroid wakes at up to 30 Hz and responds to nearby player
motion each frame. Clearing the density texture touches its dirty region.

#### Standby astronaut

`home-gesture.ts` listens for primary pointer events on the hero. A press
selects the nearest projected joint within reach. Touch drags start sideways
and reuse the hero bounds from the press. Vertical pan and pinch stay native.
Pointer cancellation, blur, suspension and game launch release the grip.

`home-drift.ts` uses the same Verlet ragdoll and joint limits as flight
impacts. A spring pulls one joint while a tap spreads its impulse over six
physics ticks. The rest of the suit follows the constraints. The solver runs
at 60 Hz and the renderer interpolates the torso and limbs together between
ticks. No additional animation loop is needed. The poster and reduced-motion
paths keep the page usable without the interaction.

#### Per-frame work

```
loop(now):
  1. dt = min(0.05, now - last)         # tab-background guard
  2. world.update(dt)                   # planets, asteroids,
                                        # explosion, backdrop
  3. player physics                     # dispatched on phase:
                                        # flying / landed /
                                        # transitioning / stunned / dead
  4. astronaut.update(...)              # pilot, rig and ship
  5. thrusters.update(dt, ...)          # particle emitters
  6. lights.setDiskGlow(glowPulse)      # disc/ring pulse
  7. updateFollowCamera(...)            # track position and smooth heading
  8. rendererBundle.render(dt)          # HDR scene and tone mapping
  9. FPS sampler                        # may downgrade quality
```

#### React bridge

Two channels:

1. **Callbacks** — `onNearChange`, `onDockRequest`, `onUnavailable`. Used for
   transitions (rare).
2. **Zustand `useHud`** — `speed`, `coords`, `gravity`, `landed`,
   `phase`, `vehicle`, `shipBearing`, `shipDistance`, `ejected`, `hitHull`, `canLand`,
   `nearestId`, `orbitAngle` (quantized, the mini radar
   rotates the static blip positions by it so they track the orbiting
   meshes). Used by the instruments. Writes go through
   `setHud`, which diffs before calling `setState`, with 10 Hz telemetry and
   immediate updates on phase or target changes.

#### Player physics (`scene/player/`)

Pure functions over a `PlayerState` value:

- `stepFlight(state, input, dt, planets)` — thrust, BH gravity (1/d²
  inside `BH_GRAV_RADIUS`), drag, terminal velocity and surface contact.
- WASD, arrows and the two touch button pairs control drive and steering.
  The canvas stick starts in neutral. Horizontal drag turns in place,
  vertical drag applies proportional forward or reverse thrust. Releasing
  the drive brakes to a full stop outside 80 world units. Inside this
  radius the inward acceleration is `1280 × (1/d² − 1/80²)`, with distance
  clamped at the capture radius. The field begins continuously at the edge.
  Right-drag orbits the follow camera. A drive or steering command returns
  it behind the pilot along an arc. Gravity alone keeps the chosen view.
  A stunned pilot keeps the impact momentum until recovery. The landing
  button and Space share the same range and approach-speed check.
- Q or the prompt above the roof scanner boards a ship within `BOARD_RANGE`.
  The scene projects the scanner each frame for mouse and touch. Q or the
  exit button leaves via the side hatch. The parked ship keeps its own position and heading.
  A planet carrying the ship after landing or sweeping it up translates
  the ship by its orbital delta. The HUD points toward the ship when
  it moves out of view or boarding range.
- The suit collides with a capsule along the hull. The contact impulse
  moves both bodies and turns the ship on off-center strikes. A hard
  hit briefly stuns the astronaut. Parking to the side of the landing
  site leaves the takeoff path open.
- An asteroid impact or a ship hitting a planet above `CRASH_SPEED`
  along the surface normal ejects the pilot through the canopy. A gentle
  approach parks the ship. Suit impacts cause a shorter rebound.
- `stepStunned` handles drift, deflection and recovery. The 120 Hz
  ragdoll starts from the animated limb directions. The camera follows
  the pilot's arc without inheriting the tumble. Only horizon capture
  triggers respawn.
- `stepLanded(state, input, dt, nearest)` — tracks the planet as a
  rigid body (rotates the local offset by planet self-spin, translates
  by orbital delta), then applies walk velocity and clamps to surface.
  The rig and footstep cues share a stride phase driven by walking speed.
- `stepTransition(state, dt)` — ease-in-out-cubic lerp for land /
  takeoff. Tracks the moving planet so the target stays aligned.
- `tryLand` / `tryTakeoff` — gated on distance and radial velocity.
- `updateNearestLocked(state, planets)` — nearest planet by center +
  currently locked section (within `LOCK_SURFACE_DIST` of surface).

Tuning lives in `scene/player/player-constants.ts`.

#### Procedural audio

`useCockpitAudio` opens one Web Audio context after launch and the first
ready scene frame. The existing `cockpit:music-muted` preference controls the
entire mix. The context sleeps in hidden tabs and after the menu or section
cue, and closes on mute, game exit or scene failure.

`scene/audio/flight-sound.ts` reads physics edges each simulation step and
updates continuous voices at up to 30 Hz, with immediate changes on thrust
and phase transitions. The collision scan supplies the closest asteroid for
stereo flybys. `cues.ts` holds the five planet voices, impacts and short
signals. `synth.ts` generates the oscillators, noise and stereo reverb
impulse locally. World and interface signals share a high-pass filter,
high-frequency shelf and compressor before the final gain stage.
A quiet bass tone, a tuned overtone and filtered noise swell toward
Gargantua. The effect fades to silence outside the gravitational field.
All sound comes from the same Web Audio graph.

#### Procedural worlds and gravitational lens

`three/planet-noise.ts` builds a periodic 3D noise volume shared by the
planets, asteroids, suit and ship. TSL materials sample local coordinates
for terrain, weather and physically based shading. Coarse displacement
changes rocky silhouettes. Height derivatives add fine relief aligned with
craters and seams. Ice and water have separate clear coats. The Blender
models sample the lattice in their rest pose and approximate reflection
of the extended disk in glossy surfaces. The gas giant casts a shadow on
its rings. The cockpit loads no planet photographs.

One HDR scene pass shares depth across flight geometry and the two
branches of the ray. `blackhole/gravity.ts` projects world vertices through a
finite-distance thin lens before camera projection. A softened primary
image keeps meshes connected at alignment. Planets and asteroids also
use the negative root to draw a second, reversed image. Lensed bodies can
contribute from outside the straight-view frustum. Their simulation
coordinates remain unchanged. The effect tapers near the pilot to keep
steering and close encounters readable. The jet trails and capture burst
use pools of oriented, emissive 3D ellipsoids.

The accretion disk uses a separate Schwarzschild ray model. At scene
creation, `blackhole/orbits.ts` integrates null orbits with RK4 and stores
inverse radius and the inbound orbital angle in one RG16F texture. The
angle lookup uses local ray inclination to stay accurate at tangency.
An observer inside the disk can also see gas along outgoing rays by
traversing the same table in reverse. Sampling is denser at the critical
impact parameter. Escaping rays sample the sky at their outgoing direction.
A single front-to-back integral traces both incoming and outgoing
branches, clipped to the first opaque surface using scene depth. The
shadow terminates light from behind it. Foreground gas remains visible.
A 3D texture stores plasma density and its gradient. A second, smaller
volume stores the local compression and wakes of the ship, pilot and
asteroids based on their speed relative to the rotating flow. The same
disk envelope adds slight drag during flight. Steps are denser near the
hot core and filter thin layers by their vertical span. Higher orders
share a filtered thin rim. This approximates a non-rotating
spacetime with a rotating disk. See [Bruneton (2020)](https://arxiv.org/abs/2010.08735)
for the light-path equation and the precomputation approach.
In development, `?lensDebug=1` shows direct emission in red, the folded
image in blue and the escaping background in green. The visible shadow
extends beyond the unchanged player capture radius.

#### Adaptive quality (`lib/utils/scene-quality.ts`)

Preset | Pixel budget | Gas samples per branch
--- | ---: | ---:
Low | 925,000 | 13
Mid | 1,150,000 | 17
High | 3,000,000 | 33

Touch devices, CPUs reporting up to four cores and the WebGL2 fallback
start at most at medium quality. Save-Data and devices reporting at most
3 GB of RAM start at low. Other desktops start at high. All tiers keep
the light paths and depth tests. The renderer caps the device pixel ratio
and scales to the budget with a 0.75 minimum.

Flight timing starts after the first render, excluding downloads and initial
compilation. Slow frames lower the preset. Severe drops can skip the middle
tier. Below 28 FPS on low, a final reduction limits 3D rendering to
0.8× and targets 450,000 pixels with a 0.5× floor. It leaves the DOM controls
and gas samples unchanged. For fixed comparisons, use `?quality=low&benchmark=1` on the homepage.
Test with a cold cache, measure time to the playable frame separately from
the first poster paint and compare sustained frame time at the same viewport,
pixel ratio, input sequence and backend.

### 2. The chrome (`components/cockpit/chrome/`)

The left console subscribes to the flight phase, speed and coordinates.
The radar and coordinate readout unmount when hidden on compact screens.
The top bar and menu provide site navigation, sound and language controls.
The bottom console provides the target action, ship bearing and chat.
Touch controls send player events through the same controller as keyboard
and pointer input.

### 3. The dock (`components/cockpit/dock/`)

`dock-overlay.tsx` mounts a native modal dialog while `docked !== null`.
The browser handles focus containment and return. The desktop navigation
and compact section picker change the active section inside the dialog.
`dock-cover.tsx` renders its media, title and optional CV download.

- `dock-content.tsx` switches between the translated `about`, `experience`,
  `projects`, `skills` and `contact` views in `dock/sections/`.
- `dock/sections/comm-chat/` stays mounted across section changes so the
  draft and messages survive until the dialog closes. It includes `index.tsx`,
  `use-chat-stream.ts` (POST + stream reader + history trimming),
  `message-list.tsx`, `message-bubble.tsx` (`react-markdown`),
  and `chat-composer.tsx`.

`COMM_SECTION` is dock-only: not a 3D planet. It's reached via the
COMM button in the bottom console.

## State ownership

| State | Owner | Why |
| --- | --- | --- |
| `near` (PlanetSection \| null) | `cockpit-app.tsx` (React) | Drives banner/dock-button enabling |
| `docked` (CockpitSection \| null) | `cockpit-app.tsx` (React) | Drives overlay mount |
| `playing`, `flightReady` | `home-cockpit-hero.tsx` | Loading view, camera, HUD and input |
| HUD gauges | `lib/hooks/cockpit-store.ts` (Zustand) | 10 Hz telemetry plus phase and target changes |
| Player physics state | `build-world.ts` (closure inside the effect) | Mutated every frame, never crosses React |

## Routing & locale

- `app/[lang]/page.tsx` → visible server-rendered `LandingPage` plus
  JSON-LD, opening with `#play` (`HomeCockpitHero`, owning the page's single
  `<h1>`) above `#intro` (`<h2>`). `LandingMotion` adds stars and scroll depth
  as progressive enhancement. The hero loads the client-only cockpit on
  demand and uses `data-viewport-lock` while launching or playing.
- `app/[lang]/[...rest]/page.tsx` calls `notFound()` so unknown paths
  under a valid locale render `app/[lang]/not-found.tsx` instead of
  the root `/_not-found`, which sits outside the locale layout (no
  fonts, no theme).
- `proxy.ts` at the repo root is Next 16's middleware (renamed from
  `middleware.ts`). It uses `@formatjs/intl-localematcher` and
  `negotiator` to pick a locale from `Accept-Language` and redirects
  `/foo` → `/{locale}/foo`.
- `lib/i18n/config.ts` declares the union `'en' | 'it'`. Invalid
  locales `notFound()`.
- `lib/i18n/index.tsx` is a flat-key React context. Keys are dotted
  strings (`cockpit.sections.about.label`). `useT()` falls back to the
  key if missing.

Translation parity (every key exists in both `en` and `it`) is
enforced by tests in `lib/i18n/translations.test.ts`.

## Chat API (`app/api/chat/route.ts`)

The chat backend.

- `runtime = 'nodejs'` and `dynamic = 'force-dynamic'`, both declared
  explicitly (the cookie read alone would already opt the route into
  dynamic rendering)
- Caps via Zod: 8 messages, 500 chars per message, 4000 chars total.
  The numbers live in `lib/ai/limits.ts` (`CHAT_MAX_MESSAGES`,
  `CHAT_MAX_MESSAGE_LENGTH`, `CHAT_MAX_TOTAL_INPUT_CHARS`) and are
  imported by the client too, so history trimming and the composer
  counter can never drift from the server. The message cap is
  intentionally tight: a shorter history is a smaller surface for
  forged-assistant-turn injection
- Roles validated against `['user', 'assistant']` (no system
  injection); content NFKC-normalized and stripped of invisibles
  before the length check
- Rate-limiting is handled by `lib/api/rate-limit.ts`
  (`createRateLimiter`). The chat limiter is 10 req / 60s / IP
  (prefix `portfolio:chat`); the unlock limiter is 5 req / 60s / IP.
  Uses Upstash Redis when `UPSTASH_REDIS_REST_URL` /
  `UPSTASH_REDIS_REST_TOKEN` are set, in-memory sliding window
  otherwise. `getClientIp` reads `x-real-ip` (written by Railway's edge);
  `x-vercel-forwarded-for` is trusted only on Vercel
- Moderates the latest user message via `omni-moderation-latest`.
  Fails open on moderation errors (network/timeout)
- Calls `openai.responses.create({ stream: true })` and pipes
  `response.output_text.delta` to a `ReadableStream<Uint8Array>` as
  plain text. No SSE framing
- Model id `gpt-6-luna` is intentional and real, with reasoning effort
  `none` so `temperature` and the output cap stay valid

The system prompt is built from three pieces:
`INSTRUCTIONS_HEAD` + (`PROFILE_PUBLIC` | decrypted private profile)
+ `INSTRUCTIONS_TAIL`. The route calls `hasAccess()` per request; on
unlocked, it lazy-loads `lib/ai/chat-profile.enc` via
`loadDecryptedText` (cached per function instance), and builds a
per-language Map of full instructions. `{{LOCALE_LANGUAGE}}` is
templated from the request body. If that load throws (missing blob,
bad key) the request degrades to the public profile instead of 500,
and the memoized in-flight promise is dropped so the next request
retries.

Failure modes, none of them cookie-related: 400 (bad JSON, bad body,
or moderation block), 413 (over the total-chars cap), 429 (rate
limit), 503 (upstream OpenAI error).

## CV access gate

The detailed CV, full chat profile, and private translations are
gated behind a shared access code.

### Authentication

- `POST /api/unlock` validates a password (env `CV_ACCESS_PASSWORD`)
  with constant-time compare and sets an HMAC-signed cookie
  `cv_access` (env `CV_ACCESS_SECRET`, 30 days, httpOnly, secure in
  prod, sameSite=lax).
- `DELETE /api/unlock` clears the cookie.
- `lib/auth/cv-access.ts` exposes `hasAccess(): Promise<boolean>`
  which reads the cookie via Next's `cookies()` and verifies the
  HMAC + expiry. Cookie write/clear via `writeAccessCookie(res)` /
  `clearAccessCookie(res)` on `NextResponse`.

### Encryption at rest

The repo is public, so "private" content must not exist as plaintext
in the git tree. The gated content lives as AES-256-GCM-encrypted
`.enc` blobs that decrypt at runtime with `CV_DECRYPT_KEY`
(32-byte base64).

- `lib/auth/secret-box.ts` — `encryptBlob` / `decryptBlob` (random
  12-byte IV, 16-byte auth tag, format `iv|ciphertext|tag`).
  Key sourced from `CV_DECRYPT_KEY` (32-byte base64), memoized once
  per worker.
- `lib/auth/load-encrypted.ts` — `loadDecrypted` /
  `loadDecryptedText` / `loadDecryptedJson` with a module-scope Map
  cache (per function instance lifetime).
- `lib/auth/encrypted-paths.ts` — single source of truth for `.enc`
  paths. Exports `CHAT_PROFILE_ENC`, `PRIVATE_TRANSLATIONS_ENC`
  (record by locale), `cvMdEnc(locale)`, `cvPdfEnc(locale)`.
  Imported by both runtime routes AND the encrypt script.
- `scripts/encrypt-private.ts` — `bun run encrypt:private` reads the
  plaintext sources from `/private-src/` (gitignored) and rewrites
  the `.enc` blobs in `private/resume/`, `lib/i18n/translations/`,
  and `lib/ai/`.
- `next.config.ts` declares `outputFileTracingIncludes` for the gated
  routes so the serverless bundles ship the `.enc` blobs. When adding
  a new encrypted asset under a new route, add a matching tracing
  entry — otherwise decryption fails at runtime with a missing-file
  error.

### Gated endpoints

All call `await hasAccess()` and 401 on failure:

- `GET /api/cv/md/[locale]` — full CV markdown.
- `GET /api/cv/pdf/[locale]` — full CV PDF (attachment).
- `GET /api/translations/[locale]` — private translations JSON,
  merged into the i18n context client-side.

Routes that branch on the cookie (never 401; only the content varies):

- `POST /api/chat` — public vs private system prompt.

`GET /llms.txt` is intentionally not gated. It is
`dynamic = 'force-static'` so Next prerenders it at build time.
CDN cache: `public, max-age=300, s-maxage=3600,
stale-while-revalidate=86400`. Serves only `LLMS_PUBLIC` from
`lib/seo/llms-content.ts`. The URL is meant for LLM crawlers and
CDN edges — keeping it cookie-free guarantees the full content
never leaks via a cached private response.

### UI flow

The optional home field and the Experience dock use `unlock` from
`lib/i18n/index.tsx`. Submitting a code makes one POST to `/api/unlock`.
A valid response must also load `/api/translations/[locale]` before the
full profile is shown. Invalid codes and rate limits leave the form usable.
The code never enters URLs, browser storage or analytics.

A launch without a code checks for a previous session in the background.
Reading the homepage alone never calls the private translations endpoint.
Changing languages mounts a fresh provider. Download controls use
`cvPdfPath(locale, unlocked)` to select the public PDF or authenticated
endpoint. API handlers check access independently of client state.

### Updating private content

1. Edit a file in `/private-src/` (e.g. `cv-en.md`,
   `chat-profile.md`).
2. Run `bun run encrypt:private` (uses `CV_DECRYPT_KEY` from env).
3. Commit the regenerated `.enc` blobs.

For the PDFs, recompile from the `.tex` sources (`tectonic
private-src/cv-en.tex`) before encrypting.

## Blog (`app/[lang]/blog/`, `lib/blog/`)

- Articles are Markdown files with YAML frontmatter (`title`, `subtitle`,
  `date`, optional `cover`, `coverAlt`, `draft`) in `content/blog/`, with
  their images in `public/blog/images/`. Articles refer to images as
  `images/<file>` and to each other as `<slug>.md`; `lib/blog/source.ts`
  maps them to `/blog/images/<file>` and `/en/blog/<slug>`.
- The build reads the folder and renders the list, every article, the
  feed and the sitemap as static files, so a change reaches readers with
  the next deploy. `next.config.ts` traces the folder into the server so an
  unknown slug still answers 404. `BLOG_LOCAL_DIR=<folder>` reads another
  folder (the tests' fixtures).
- English only: `/it/blog/...` redirects to the English page. The
  subtitle is the page description and the link preview text.
- The header's Blog link (`landing-blog-link`) is the one header link
  kept on phones. Below 430px the home header shows only the avatar,
  since it also holds the language switcher.
- `lib/blog/markdown.ts`: GFM, heading slugs, highlighted code; ```` ```mermaid ````
  blocks become figures drawn in the browser (`MermaidDiagrams`).
- Image-only Markdown paragraphs become screenshot figures. Put images on
  consecutive lines in the same paragraph to group them; galleries wrap
  on narrow screens and preserve complete screenshots without cropping.
- `app/feed.xml/route.ts` is the RSS 2.0 feed, announced on the blog pages
  through `alternates.types`; `app/sitemap.ts` lists every published article
  with its date. An optional `updated` frontmatter date, set only after a
  substantial revision, becomes `dateModified`, `article:modified_time` and the
  sitemap's lastmod.
- Keep the slug when an article is renamed, since shared links point to
  it. After a change to the title, description or cover, re-scrape the
  URL in LinkedIn's Post Inspector to refresh the preview.

## SEO

- `app/[lang]/layout.tsx` injects JSON-LD from `lib/seo/schemas.ts`
  via `dangerouslySetInnerHTML` (Next docs pattern; the
  `// biome-ignore` is intentional)
- Shared fonts via `next/font/google` (Unbounded, Space Grotesk, JetBrains Mono)
  → CSS variables
- `app/sitemap.ts`, `robots.ts`, `manifest.ts`, plus per-locale OG /
  Twitter image generators
- CV: **skeletal** `.md` and `.pdf` in `/public/resume/` (public,
  alongside the `cv-en.tex` / `cv-it.tex` sources). The full versions
  are gated `.enc` blobs (see CV access gate).

## Styles pipeline

- Edit `lib/styles/config.ts` (and the modules it re-exports:
  `colors.ts`, `typography.ts`, `easings.ts`, `layout.mjs`)
- `bun run setup:styles` regenerates
  `lib/styles/css/{tailwind,root}.css`
- This runs automatically before every `dev` and `build`
- The generated CSS files carry a "DO NOT EDIT" banner — they will be
  overwritten

## Adding a planet

1. Add an entry to `SECTIONS` in `lib/data/cockpit-sections.ts`
   (position, radius, color, ring/earth flags, `i18nKey`)
2. Add `cockpit.sections.<id>.{label,title,sub}` and `cockpit.dock.nav.<id>`
   to both translation files
3. Add a case to the switch in
   `components/cockpit/dock/dock-content.tsx` returning a section body
4. Choose the surface treatment and atmospheric tint in
   `components/cockpit/scene/three/planet-materials.ts`.
5. Register the audio profile in `scene/audio/cues.ts` and the cover
   in `dock/dock-cover.tsx` under `components/cockpit/`.

## The film (`film/`)

The scripts of the site's trailer. They run by hand against a patched copy of
the site in another worktree, and nothing in the app imports them. Biome, `tsc`
and the Docker image leave the folder out. How the recordings, the cut, the
sound and the Video Editor project fit together is in
[`film/README.md`](film/README.md).

## Tests

`bun test`. No Jest or Vitest layer — Bun runs `.test.ts` files
directly. Tests cover translation parity, the data layer, pure physics/camera
utilities, and scene lifecycle/particle pools. Live WebGPU and WebGL2 visual
regression is verified in Chrome.

Single test: `bun test path/to/file.test.ts -t "test name"`.

## CI

`.github/workflows/ci.yml` runs `bun run check` (biome + tsc + bun
test) and `bun run build` on every push and PR. `OPENAI_API_KEY` is
set to a placeholder in CI — the build doesn't call the API.
