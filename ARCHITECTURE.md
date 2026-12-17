# Architecture

Tour of the codebase for contributors. Pairs with `AGENTS.md`, the
shared instructions for coding agents. `CLAUDE.md` imports that file.

## Shape

```
matteodante.it
├── /[lang]           → LandingPage (SSR) + LandingMotion
│   └── #play         → HomeCockpitHero ──► HomeCockpitStage (dynamic) ──► CockpitApp (embedded)
└── /[lang]/cockpit   → CockpitApp (standalone)
    ├── CockpitScene  (React shell) ──► build-world.ts (imperative Three.js)
    ├── chrome/*      (HUD panels + interactive consoles)
    └── DockOverlay   (modal shell) ──► DockContent (section switch)
                                  │
                                  └── comm-chat ──► /api/chat (streaming)
```

No CMS, no database. The freelance landing at `/` opens with `#play`
(`HomeCockpitHero`), which renders a priority static astronaut poster on initial
paint (zero Three.js/GLB initial payload) and defers loading `CockpitApp` in
embedded standby mode until after page load plus first human interaction while
at the top of the page (or immediately on Play hover/focus/click), crossfading
into live WebGPU without blocking native scroll to `#intro` (whose
`HeroIdentity` WebGL also defers until `#intro` intersects the viewport) and the
rest of the server-rendered showcase. Offscreen, paused, reduced-motion,
Save-Data and no-JS states stop RAF and fall back to static imagery and normal
flow. A client shell (`LandingMotion`) adds Canvas 2D stars and GSAP
ScrollTrigger depth transitions on desktop and mobile. The standalone `/cockpit`
route mounts the same `CockpitApp` directly for deep-linking and progressive
fallback.

Both routes share Unbounded / Space Grotesk fonts from the locale layout,
JetBrains Mono for instrumentation, color tokens and `brand.css` controls.
The landing retains scoped
`components/landing/landing.css`. Its optimized portrait and localized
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

- `build-world.ts` (~450 lines) — the world build + the RAF loop
- `three/*` — renderer, planets, asteroids, lights, god rays,
  backdrop text, explosion, textures, dispose helpers
- `player/*` — astronaut, thrusters, input controller, physics
- `camera/*` — follow camera + constants
- `blackhole/*` — simulation, shader, config

`buildWorld`:

- boots the `WebGPURenderer` world asynchronously on mount (falling back to WebGL2 automatically) and tears it down idempotently on unmount or device loss
- owns a `requestAnimationFrame` loop independent from React
- runs physics, rendering, and `RenderPipeline` post-processing every frame
- pushes state back to React via callbacks and the Zustand HUD store

Why not R3F: the imperative loop bypasses React's reconciler, which
keeps the 60fps budget intact for the disc/lensing shader. React only
re-renders on phase / near / dock transitions, where chrome updates
are fine.

#### Per-frame work

```
loop(now):
  1. dt = min(0.05, now - last)         # tab-background guard
  2. world.update(dt)                   # planets, asteroids,
                                        # explosion, backdrop
  3. player physics                     # dispatched on phase:
                                        # flying / landed /
                                        # transitioning / dead
  4. astronaut.setTransform(...)        # visual sync
  5. thrusters.update(dt, ...)          # particle emitters
  6. lights.setDiskGlow(glowPulse)      # disc/ring pulse
  7. updateFollowCamera(...)            # lerps from intro pose
  8. blackHole.update(dt)               # TSL shader time uniform
  9. cubemap render (if enabled)        # for lensing
 10. rendererBundle.render()            # RenderPipeline: bloom + god rays
 11. FPS sampler                        # may downgrade quality
```

#### React bridge

Two channels:

1. **Callbacks** — `onNearChange`, `onDockRequest`, `onUnavailable`. Used for
   transitions (rare).
2. **Zustand `useHud`** — `speed`, `coords`, `gravity`, `landed`,
   `phase`, `nearestId`, `orbitAngle` (quantized; the mini radar
   rotates the static blip positions by it so they track the orbiting
   meshes). Used for per-frame gauges. Writes go through
   `setHud`, which diffs before calling `setState`, so 60 Hz calls
   produce React renders only on actual changes.

#### Player physics (`scene/player/`)

Pure functions over a `PlayerState` value:

- `stepFlight(state, input, dt, planets)` — thrust, BH gravity (1/d²
  inside `BH_GRAV_RADIUS`), drag, terminal velocity, hard-collision
  fallback to landing.
- `stepLanded(state, input, dt, nearest)` — tracks the planet as a
  rigid body (rotates the local offset by planet self-spin, translates
  by orbital delta), then applies walk velocity and clamps to surface.
- `stepTransition(state, now)` — ease-in-out-cubic lerp for land /
  takeoff. Tracks the moving planet so the target stays aligned.
- `tryLand` / `tryTakeoff` — gated on distance and radial velocity.
- `updateNearestLocked(state, planets)` — nearest planet by center +
  currently locked section (within `LOCK_SURFACE_DIST` of surface).

Tuning lives in `scene/player/player-constants.ts`.

#### Adaptive quality (`lib/utils/scene-quality.ts`)

Three presets: `low`, `mid`, `high`. Knobs: DPR cap, black hole
ray-marching steps, bloom on/off, god-rays on/off, cubemap on/off and
resolution.

The scene starts at the best preset and steps down when the rolling
1-second FPS average drops below `FPS_THRESHOLD` (40). A 3s grace
window absorbs warmup jitter and a 2s cooldown prevents oscillation.

Forceable via `?quality=low|mid|high`.

### 2. The chrome (`components/cockpit/chrome/`)

Two kinds of panel:

- **Read-only gauges** — top bar, left/right consoles, mini radar, the
  cockpit frame bezel. They subscribe to `useHud` and re-render only
  when their slice changes. They never write back.
- **Interactive controls** — `bottom-console/*` (DOCK / COMM /
  actions), `intro-overlay` (access code + start), `language-switcher`,
  `music-toggle`, `mobile-actions`, `mobile-game-controls`,
  `death-overlay`. They call back into `cockpit-app.tsx` or dispatch
  player events; none of them mutate the Three.js world directly.

### 3. The dock (`components/cockpit/dock/`)

`dock-overlay.tsx` is the full-screen modal shell shown when
`docked !== null` (focus trap + focus return). It delegates the
per-section switch to `dock-content.tsx`, which picks a body from
`dock/sections/`:

- `about`, `experience`, `projects`, `skills`, `contact` — static
  content driven by translations
- `comm-chat/` — a directory, not a file: `index.tsx` (shell),
  `use-chat-stream.ts` (POST + stream reader + history trimming),
  `message-list.tsx`, `message-bubble.tsx` (`react-markdown`),
  `chat-header.tsx`, `chat-composer.tsx`

`COMM_SECTION` is dock-only: not a 3D planet. It's reached via the
COMM button in the bottom console.

## State ownership

| State | Owner | Why |
| --- | --- | --- |
| `near` (PlanetSection \| null) | `cockpit-app.tsx` (React) | Drives banner/dock-button enabling |
| `docked` (CockpitSection \| null) | `cockpit-app.tsx` (React) | Drives overlay mount |
| `started` (boolean) | `cockpit-app.tsx` (React) | Camera framing + input gating |
| HUD gauges | `lib/hooks/cockpit-store.ts` (Zustand) | Updated 60 Hz from the scene, read by chrome |
| Player physics state | `build-world.ts` (closure inside the effect) | Mutated every frame, never crosses React |

## Routing & locale

- `app/[lang]/page.tsx` → visible server-rendered `LandingPage` plus
  JSON-LD, opening with `#play` (`HomeCockpitHero`, owning the page's single
  `<h1>`) above `#intro` (`<h2>`). `LandingMotion` adds stars and scroll depth
  as progressive enhancement, while `HomeCockpitStage` lazily mounts the
  embedded 3D cockpit only when motion is allowed or Play is clicked.
- `app/[lang]/cockpit/page.tsx` → `CockpitLauncher` → `CockpitApp`
  (standalone, client-only, `ssr: false`), wrapped in `<div data-viewport-lock>`
  so `global.css` locks body scroll via `body:has([data-viewport-lock])` (also
  used by embedded Play while active).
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
- Model id `gpt-5.4-nano` is intentional and real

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

- `components/cockpit/chrome/intro-overlay.tsx` has an access-code
  input that POSTs `/api/unlock`. On success it calls
  `applyUnlock()` from the i18n provider.
- `lib/i18n/index.tsx` provider fetches `/api/translations/[locale]`
  once, and only on `/cockpit` — every private override key is a
  cockpit key, and the route is `force-dynamic`, so mounting the fetch
  on the landing burned an invocation per pageview on a guaranteed
  401. 200 → store overrides and set `unlocked: true`. 401 → stay in
  public mode.
- `lib/constants/site.ts:cvPdfPath(locale, unlocked)` picks
  `/api/cv/pdf/<locale>` when unlocked (Vercel decrypts on the fly)
  or falls back to the static skeletal `/resume/cv-<locale>.pdf`
  when not.
- Consumers: `chrome/bottom-console/actions-panel.tsx` (Download CV
  button), `chrome/intro-overlay.tsx`, `chrome/mobile-actions.tsx`.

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
2. Add `cockpit.sections.<id>.{label,title,sub}` to both translation
   files
3. Add a case to the switch in
   `components/cockpit/dock/dock-content.tsx` returning a section body

The scene picks up the new entry automatically.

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
