# AGENTS.md

Shared instructions for Codex and Claude Code in this repo.

## Public repository and local artifacts

- This repository is open source. Agent research, audits, review reports,
  proposals, CV/career assessments, session notes, screenshots, QA logs and
  other working artifacts are local material, not public project documentation.
- Store these artifacts under the hidden, gitignored `/.private-notes/`
  directory. Keep private CV sources and exports under the existing ignored
  `/private-src/`; existing ignored Impeccable session directories are also
  valid. Never put working artifacts under `public/` or tracked `docs/` paths.
- Redirect skill/tool output to those local directories even when a generic
  workflow suggests saving a report in `docs/`. Verify the destination with
  `git check-ignore` before writing a new artifact. Do not force-add ignored
  files or expose local artifacts through public deployment assets or public
  attachments.
- Do not commit or push working artifacts unless Matteo explicitly asks to
  publish the specific artifact. A general instruction to release changes
  does not authorize publishing research, drafts or verification reports.
- Keep intentional public maintainer documentation, source code, approved
  product/design specifications and required asset provenance versioned.
  Document how the project works without copying private assessments or
  conversation history into public docs.
- Everything committed is public and stays in the history. For hosting,
  DNS and accounts, document how the setup works and which variables exist,
  never values: no secrets or access codes, no account or admin email
  addresses, no provider IDs or tokens, no note of where a secret came from
  or which other project shares it, and no detail that only helps an
  attacker. Those stay in the provider's dashboard or `/.private-notes/`.
- Before committing or pushing, inspect the staged file list and diff for
  local artifacts, private plaintext and secrets. If a working artifact is
  already tracked, preserve a local copy and remove the versioned copy;
  removal does not erase earlier commits. Do not rewrite Git history without
  an explicit request.

## Freelance business context

- This is Matteo's public showcase, matteodante.it. The sibling
  `../freelance/` owns strategy, CRM, drafts, proposals and client delivery.
  Read its `STRATEGIA.md` for decisions and `GOAL.md` for the operating phase;
  do not duplicate pipeline or price tables here.
- Confirmed 2026-09-09: this is a second job. Initial commercial focus is
  restaurants and venues in Italy, with Rome, Milan and Como as candidate
  areas. The chosen model is an initially paid website plus monthly
  management. No first city, price, term or support allowance is approved.
- Matteo reports strong AI skills, around three hours/day and more time
  on weekends, with brief calls possible. Do not keep asking for an hourly
  budget or constrain the plan using conventional development estimates.
- Current phase is setup: inspect documentation, research comparable
  business models and configure the workflow. Do not discover prospects,
  contact businesses or produce their demos until Matteo requests that phase.
- Matteo wants reasoned recommendations and final choice on commercial
  decisions. Keep facts, proposals and approved decisions separate.
- Public pricing is on request for websites, apps/software and AI; scope
  and price are agreed per project. The homepage remains a
  general showcase for websites, apps/software and AI; no restaurant-only
  public repositioning has been approved. Existing IT/EN content and identity
  decisions in PRODUCT.md remain authoritative.
- Clarified workflow: create one niche website base, then reuse it with very
  few changes for a selected batch (roughly 20 in the example). Each preview
  includes its own `/offerta` page in matteodante.it's visual identity, with
  Matteo's complete offer, distinct from the restaurant's theme. "Sushi in
  Lugano" is an example, not an approved Swiss campaign. The assistant performs
  the operational work; commercial choices remain Matteo's.
- The sibling freelance repo owns preview/client code and hosting configuration.
  Its deployment stays separate from this portfolio; a matteodante.it subdomain
  is the proposed connection. Provider, name, cost and publication remain open.
  Do not migrate the portfolio or change DNS to finish setup.
- Preserve ongoing work in both repos. Business setup does not authorize
  sending messages, publishing, committing or pushing unrelated changes.

Prefer the simplest working solution. Avoid speculative abstractions,
unnecessary layers and hypothetical edge cases. Preserve existing user
work; implement the requested scope.

## Design and conversion work

- Use the global Impeccable skill at `~/.agents/skills/impeccable`
  (Claude Code reads its copy at `~/.claude/skills/impeccable`), installed
  and updated with Impeccable's own CLI (`npx impeccable install|update
  --global`), which also installs its engine and its design hooks. Do not
  install a second copy in this repo.
- Read `PRODUCT.md` for confirmed product truth, `DESIGN.md` for the
  existing visual system, and the target's `.impeccable/surfaces/`
  brief for its purpose. Do not turn proposals into confirmed facts.
- Landing (`app/[lang]/page.tsx`): help visitors understand the offer,
  inspect real work, and contact Matteo. Commercial pages
  (`app/[lang]/[section]/[slug]/`): explain each service and show its evidence.
  Cockpit (`components/cockpit/` in the homepage `#play` section):
  the playable CV, with accessible routes to sections, contact and CV.
- Space, the toy astronaut, the playful technical voice and EN/IT are
  confirmed identity commitments. Existing fonts, palette, scroll
  lengths and CTA treatment are implementation choices; a redesign
  can replace them according to the brief.
- Show shipped work as evidence. Never invent clients, testimonials,
  conversion improvements, revenue, availability or delivery promises.
- Keep meaningful copy, project links and contact usable without
  animation. Support keyboard, touch and reduced motion. The landing
  must not require WebGL or completing the cockpit to make contact.
- For visual changes, inspect desktop and mobile in one batch, fix
  the findings together, then confirm once. Run relevant static
  design checks as well as `bun run check` and `bun run build`.
- Follow `docs/design-workflow.md`; priorities and proposed measurement
  live in `docs/redesign-roadmap.md`; commercial SEO and GA activation
  boundaries live in `docs/seo/measurement-plan.md`. A click on email is intent, not
  a confirmed lead. No conversion uplift is established without data.

## Stack

Next.js 16 (App Router), React 19.3 + React Compiler, TypeScript 7 strict
(native Go compiler `tsc`), Three.js 0.187 vanilla (`WebGPURenderer` +
`RenderPipeline` + TSL, automatic WebGL2 fallback, NOT R3F), Tailwind v4,
Zustand, OpenAI Responses API. Bun 1.4 (pkg manager + test runner). Biome 2.6.
Node 26 LTS. EN/IT. Hosting: Railway
(`Dockerfile`, `.railway/railway.ts`, `docs/railway.md`), site on
`www.matteodante.it` (the bare domain redirects there through a small
Vercel project); changes to Railway, DNS or Vercel need the owner's
go-ahead.

## Commands

```bash
bun run dev              # setup:styles + next dev (Turbopack)
bun run build            # setup:styles + next build
bun run check            # biome + tsc + bun test (CI-equivalent)
bun run lint:fix         # biome lint --write --unsafe
bun run typecheck        # tsc --noEmit (TypeScript 7 native compiler)
bun run setup:styles     # regen tailwind.css + root.css from TS config
bun run encrypt:private  # re-encrypt private-src/ → .enc blobs in repo
bun run analyze          # ANALYZE=true bun run build
bun run design:context   # global Impeccable: landing context (once/session)
bun run design:doctor    # Impeccable artifact/schema checks
bun run design:check     # landing static design detector
bun run design:update    # npx impeccable@latest update --global --yes
```

Single test: `bun test path/to/file.test.ts -t "name"`. Bun runs tests
directly. No Jest, no Vitest layer.

`setup:styles` runs before every dev/build and overwrites
`lib/styles/css/{tailwind,root}.css`. Banner says do not edit. Edit
`lib/styles/config.ts` (and re-exported modules: `colors.ts`,
`typography.ts`, `easings.ts`, `layout.mjs`).

## What this is

A space-inspired freelance landing at `/` opening with a playable 3D cockpit
hero (`#play`) above the main showcase, three service pages and one PiùUDITO
case in EN/IT. The homepage hosts the Three.js game (the playable CV). Chat + unlock + gated CV / translations APIs. No CMS or
application database.

## Routing

- `app/[lang]/page.tsx` → server-rendered `LandingPage` with five
  sections: play, intro, personal projects, contact and brands. The header
  shows Blog, also on phones. `HomeCockpitHero` dynamically imports
  `CockpitApp` and uses responsive WebP posters from `public/landing-v2/play/` on
  initial paint. On motion-enabled visits, HomeLoader waits for the live
  hero and project flight before releasing native scroll. Reduced motion
  and Save-Data keep the poster. Offscreen or paused states stop RAF cleanly; reduced-motion,
  no-JS and WebGPU/WebGL failure retain the static poster. **Gioca / Play**
  accepts an optional CV code. Cancel, Escape or leaving the hero aborts
  pending code verification. Escape also cancels loading. Flight requires
  both models and a rendered gameplay frame. Import, model or rendering
  failures restore the poster with a direct CV link and a retry action.
  `Torna al sito` and `Escape` return to standby. Scrolling leads into `#intro`
  (demoted to `<h2>` while `#play` owns the page's single `<h1>`, with
  `HeroIdentity` WebGL/plates deferred until `#intro` enters the viewport). Both `#play`
  and the active cockpit HUD share `#intro`'s outlined+solid `Unbounded` display
  typography, tracked uppercase micro-labels and `#14161c`/`#f2ede333` flat
  controls. All surfaces share
  Unbounded and Space Grotesk; `components/landing/landing.css` imports the shared layout and section
  styles. The homepage alone imports `play-hero.css`. `LandingMotion` progressively adds
  a subtle Canvas 2D star field and GSAP ScrollTrigger driving photographic
  depth layers. The portrait scrolls in normal flow with subtle parallax. Work and
  contact share one WebGL flight (`components/landing/flight/`): a fixed canvas
  behind native, sticky HTML. Scroll moves the camera past eight procedural
  objects, one per featured project, visited by the cockpit's own astronaut
  GLB, then lands on the Moon in the contact section. `flight-path.ts` maps
  scroll to stops, `project-flight.ts` owns DOM measuring, lifecycle and
  adaptive resolution, `flight-scene.ts` the camera and the astronaut, and
  `exhibits/` one file per object. A new featured project needs an exhibit
  there; the `builders` record fails to compile without it. Three.js, models
  and screenshots load during the opening screen. `data-flight` on the landing root
  selects the pinned layout. Pause, reduced motion, Save-Data, no JavaScript,
  no WebGL2 and a lost context show the same content as a list with covers.
  Rendering stops outside the section and in hidden tabs. See
  `docs/design/project-flight.md`. The brands
  section is a compact wall in normal flow: three slow automatic CSS rows
  move right/left/right over 130/140/125s. Repeated runs make seamless loops;
  all 40 visual copies are aria-hidden and a canonical list exposes ten
  real names and relationship captions. An observer pauses CSS offscreen
  or hidden. Passive native scroll adds a gentle speed impulse using short
  existing-GSAP rate tweens and native Animation playback-rate updates,
  capped at 2.25× and returning to 1×. Offscreen/hidden/cleanup cancels
  tweens and resets the rate. Brands has no ScrollTrigger, custom frame
  loop or sticky stage.
  It has no horizontal bar; the global progress indicator hides while
  Brands is active. Pause, reduced motion and no JavaScript show the
  complete four-/two-column static grid. See `docs/design/brand-wall.md`; other
  sections stay in normal flow. The “It’s me” introduction leads to the
  project flight and contact. The brand wall closes the page, above the footer links. Service links now share the
  lunar “Work with me” contact section. Existing #services anchors still
  reach it. The website service page retains the PiùUDITO case, portfolio
  captures and team experience. Header, hero and contact booking links go
  directly to Cal.com.
  The intro landscape and portrait are deferred until scroll, with static
  markup inside `noscript`. Hero input and lifecycle live in `hero-interaction.ts`: one pointer model
  and frame clock drive the photo plus decorative DOM layers in `hero-ui.ts`.
  Title slices, a short period echo and CTA border/arrow scans preserve the
  real heading, focus and link hit areas. UI input initializes independently
  of WebGL/photos; pause/reduced motion resets it. Hero buttons are 52/48px,
  the mobile role is 11px, the header booking label is shortened, and the
  header links to #work and #contact. The motion toggle lives in the section
  menu. All links remain native.
  Without the flight, `contact-film-motion.ts` loads the silent 7s original
  MiniMax H3 lunar loop only when the contact scene is visible, pausing offscreen/hidden
  and on cleanup. Poster fallback covers no-JS, reduced/pause and failure.
  See `docs/design/depth-release.md` for current geometry and local QA.
  `HeroIdentity` progressively adds one native WebGL quad with two photographic
  plates. `public/landing-v2/identity/matteo-polo-v1.webp` is the approved
  natural standing hero: black polo, glasses and smile, based on the man on
  the right in the owner's sunset family photo. Its crop excludes shorts.
  Hero and Person schema share `PERSON_IMAGE_PATH`. The existing folded-arm
  `identity/astronaut.webp` remains unchanged. Both plates are 960×1200 with
  near-black backgrounds; their poses differ. The previous service close-up is retained as a source asset.
  The owner rejected the suit portrait. Asset replacement preserves the
  renderer, timing and pointer behavior; exact source prompts are in
  `assets/portrait-options/polo-preview.json` and adjacent origin manifests.
  Image-derived refraction, tears and chromatic
  displacement alternate Matteo/astronaut every five seconds, starting
  on first load. Cursor movement, tap and passive touch drag add a short local refractive
  wake that distorts the visible identity; touch is stronger and wider than
  mouse drag, and dragging is stronger than hover
  and never reveals the other identity. Native scroll is not intercepted.
  GPU drawing stops outside
  transitions/input decay and offscreen/hidden. The new input behavior
  still needs browser visual validation after the owner unlocks the Mac;
  see `docs/design/identity-glitch.md`.
  A static poster remains when motion is disabled or WebGL fails; the
  landing never requires WebGL for copy or contact. No custom scroll interception. Pause,
  reduced motion and no JavaScript use static imagery and normal flow.
  Content and email links work without JavaScript. Assets in
  `public/landing-v2/` include the approved photographic portrait, localized App Store
  captures, an Image Gen astronaut based on the cockpit GLB render, a
  generated lunar landscape and `matteo-avatar-v5.webp`, a 200px square
  CSS rendering of the approved color close-up, shared through
  `BrandAvatar` across landing, commercial pages and cockpit. Current static assets
  and social cards have local image verification; both homepage portraits
  and the identity cycle were inspected at desktop and mobile sizes.
  The owner explicitly requires the old CV photograph: public/protected PDFs
  and `public/images/profile-pic.jpeg` stay unchanged. The other profile image
  uses the approved close-up. Localized project covers use the actual social
  renderer; the mobile gameplay screenshots show the current touch controls in both languages. The hero has a
  secondary localized link to the playable CV. Provenance is stored alongside each raster; source notes in
  `docs/design/brand-media.md`. The launch and Saturn films in
  `public/landing-v2/work-video/` opened the Work section before the flight.
  The homepage no longer loads them; the cockpit dock still uses their posters.
  See `docs/design/original-work-video.md` for provenance.
  Booking links use `CAL_BOOKING_URL` in `lib/constants/contact.ts`;
  the owner confirmed `https://cal.com/matteo-dante`. Keep this exact URL.
- `app/[lang]/[section]/[slug]/page.tsx` → `MarketingPageContent`:
  eight static localized URLs for websites, app/software, AI automation
  and the PiùUDITO case. `lib/seo/marketing-pages.ts` owns paths, metadata
  and schemas; unknown combinations call `notFound()`. Content and normal-flow
  layouts live in `components/marketing/`, sharing landing controls and
  typography. Split introductions, real captures, native FAQs with orange
  open/closed disclosure markers, and cross-service footer links stack on
  mobile. FAQ CSS locally restores markers hidden by the global reset.
  Header/hero Cal links are direct; the final orange CTA uses `BookingPopup`
  with its native dialog, lazy Cal.com embed and direct-link fallback.
  PiùUDITO is one client with three sites: piuudito.it, piuuditogroup.it
  and fabiotomassetti.it. Four actual captures in `public/landing-v2/piuudito/`
  carry embedded origins plus `origin.json`. Maestro/GymTree are labeled
  personal products; the AI page also links to personal `claude-local-docs`.
  These pages do not import the homepage WebGL or cinematic video scenes.
- The only game entry is `/{locale}#play`. Legacy localized cockpit URLs
  redirect there with 308. Bare `/cockpit` follows language negotiation.
  Only loading and gameplay use `data-viewport-lock`. Shared controls live
  in `lib/styles/css/brand.css` and game layouts in `components/cockpit/cockpit.css`.
- `proxy.ts` (root) — Next 16 middleware. Detects locale from
  `Accept-Language` via `@formatjs/intl-localematcher` + `negotiator`
  and redirects `/foo` → `/{locale}/foo`. Matcher excludes `_next`,
  `api`, paths with extensions.
- `app/[lang]/[...rest]/page.tsx` — calls `notFound()`. Without it an
  unknown path under a valid locale falls through to Next's root
  `/_not-found`, which renders outside `app/[lang]/layout.tsx` (no
  fonts, no theme). This routes it to `app/[lang]/not-found.tsx`.
- `lib/i18n/config.ts` — `'en' | 'it'`. Invalid locale → `notFound()`.
- `lib/i18n/index.tsx` — flat-key React context. `useT()` falls back
  to the key. Dotted keys: `cockpit.sections.about.label`.

## Cockpit

The homepage hero owns `playing` and `flightReady`. `CockpitApp` owns
`near`, `docked` and `menuOpen`. Standby renders the animated pilot and
aurora. The ship, planets and lensing pipeline are built for flight.
In standby, `home-gesture.ts` handles pointer input and `home-drift.ts`
interpolates the flight ragdoll for display. Keep vertical scrolling and
pinch zoom native on touchscreens. Test both a sideways drag and a vertical
swipe starting on the astronaut, then launch and exit the game.
Loading, offscreen standby, hidden tabs and open menus or docks can
suspend RAF. GLB callbacks, resize and resume wake the loop. Failed
initialization returns to the hero with a download link and retry.

Composition (single `position: relative` container, `100vw` ×
`100dvh`, `overflow: hidden`):

- `scene/cockpit-scene.tsx` — thin React shell. Holds the refs,
  mounts the canvas div, calls `buildWorld` once in a `useEffect`, and
  re-applies labels on language change. No Three.js logic.
- `scene/build-world.ts` — async WebGPU boot (`await renderer.init()` with
  automatic WebGL2 fallback and StrictMode-safe abort), the RAF loop,
  HDR rendering (`RenderPipeline` and depth-aware gas integration),
  parallel scene pass compilation, adaptive quality and idempotent teardown.
  Pushes to React via
  `onNearChange` / `onDockRequest` / `onUnavailable` callbacks AND via the
  Zustand HUD store (`setHud`).
- `scene/three/*` — `WebGPURenderer` + `RenderPipeline`, planets, TSL
  atmosphere/ring node materials, asteroids, lights, aurora,
  backdrop text (`PMREMGenerator`), instanced sprite explosion, textures,
  dispose helpers.
- `scene/player/*` — Meshopt-compressed pilot and ship GLBs, planar motion, ejection,
  articulated ragdoll, thrusters and collisions.
- `scene/camera/*` — follow camera, orbit and boarding prompt.
- `scene/audio/*` — procedural Web Audio synth, proximity sound and cues.
- `scene/blackhole/*` — orbit table, lensing, plasma and local wakes.
- `chrome/*` — compact shared desktop/touch HUD. Top bar carries identity,
  direct desktop links, language, music and the native menu in `mobile-actions`.
  Bottom console combines radar/telemetry, contextual target action and chat.
  `mobile-game-controls` adds touch turn buttons; the contextual target retains
  information and takeoff actions. Telemetry subscribes to `useHud`; the loop
  publishes at 10 Hz with immediate phase/target changes. Older frame/right
  console files are no longer part of the active composition.
- `dock/dock-overlay.tsx` — full-screen modal shell (focus trap, focus
  return). The per-section switch lives in `dock/dock-content.tsx`;
  bodies in `dock/sections/*`.
- `COMM_SECTION` — dock-only. Not a planet. Reached via the
  bottom-console COMM button.

`Escape` undocks. Owned by `cockpit-app.tsx`, not the scene.

## State

- React state (`near`, `docked`, `menuOpen`) lives in `cockpit-app.tsx`.
- `lib/hooks/cockpit-store.ts` — `useHud` (Zustand) for HUD gauges
  (`speed`, `coords`, `gravity`, `landed`, `phase`, `nearestId`,
  `orbitAngle`). `setHud` diffs before `setState` so the RAF loop in
  `build-world.ts` can call it every frame without renders. Use
  `setHud(patch)`, not `useHud.setState`.

## Sections data

`lib/data/cockpit-sections.ts` — single source of truth for planet
layout (position, radius, color, emissive, ring/earth flags) and the
`CockpitSectionId` union.

To add a planet:

1. Add an entry to `SECTIONS`.
2. Add `cockpit.sections.<id>.*` keys to both translation files.
3. Add a case to the switch in `dock/dock-content.tsx`.

## Chat API

`app/api/chat/route.ts` is the only chat backend.

- `runtime = 'nodejs'` and `dynamic = 'force-dynamic'`, both explicit
  (the cookie read alone would already opt the route into dynamic
  rendering).
- Zod caps: 8 messages, 500 chars each, 4000 chars total — all three
  from `lib/ai/limits.ts` (`CHAT_MAX_*`), shared with the client for
  history trimming and the composer counter. The tight message cap is
  deliberate: less room for forged-assistant-turn injection.
- Rate limit via `lib/api/rate-limit.ts` (`createRateLimiter`):
  chat 10/60s/IP, unlock 5/60s/IP. Uses Upstash Redis when
  `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` are set,
  in-memory sliding window otherwise (one Railway instance). `getClientIp`
  reads `x-real-ip`, which Railway's edge writes and overwrites;
  `x-vercel-forwarded-for` is trusted only when running on Vercel.
- Moderates the latest user message via `omni-moderation-latest`.
  Fails open if moderation itself errors.
- `openai.responses.create({ stream: true })` → pipes
  `response.output_text.delta` into a `ReadableStream<Uint8Array>` as
  plain text. No SSE framing.
- `INSTRUCTIONS_HEAD` + `PROFILE_PUBLIC` + `INSTRUCTIONS_TAIL` is the
  public system prompt. When `hasAccess()` (cv_access cookie) returns
  true, the private profile is loaded from `lib/ai/chat-profile.enc`
  (AES-GCM, lazy-cached) and replaces `PROFILE_PUBLIC`.
  `{{LOCALE_LANGUAGE}}` is templated per request.
- Model `gpt-6-luna` is real and intentional. Do not "fix" it to any
  variant. It replaced `gpt-5.4-nano`, which OpenAI shuts down on
  2027-04-01. Keep `reasoning: { effort: 'none' }` with it: Luna reasons by
  default, which rejects `temperature` and uses up `max_output_tokens`.

Client: `dock/sections/comm-chat/` — `index.tsx` (shell),
`use-chat-stream.ts` (POST + stream reader + history trimming),
`message-list.tsx`, `message-bubble.tsx` (markdown via
`react-markdown`), `chat-header.tsx`, `chat-composer.tsx`.

## CV access gate

Detailed CV, private translations, and the full chat profile are
gated behind a shared access code. `/llms.txt` is always public.

- `POST /api/unlock` validates a password (`CV_ACCESS_PASSWORD` env)
  and sets an HMAC-signed cookie `cv_access` (`CV_ACCESS_SECRET` env,
  30 days, httpOnly, secure in prod, sameSite=lax).
- `DELETE /api/unlock` clears the cookie.
- `lib/auth/cv-access.ts` — `hasAccess()` reads cookie via Next's
  `cookies()`, verifies HMAC + expiry. `checkPassword` is constant-
  time. Cookie writes via `writeAccessCookie(res)` /
  `clearAccessCookie(res)`.

`/llms.txt` is intentionally **always public** — only the summary
content lives in `lib/seo/llms-content.ts`. No cookie check, no
decrypt, public CDN-cacheable. Robots/LLMs should never see gated
content via this URL.

Gated content is AES-256-GCM **encrypted at rest in the repo**
(`.enc` blobs). The plaintext sources are gitignored under
`/private-src/`. Decryption uses `CV_DECRYPT_KEY` env var
(32-byte base64).

- `lib/auth/secret-box.ts` — `encryptBlob` / `decryptBlob`, memoized
  key.
- `lib/auth/load-encrypted.ts` — `loadDecrypted` /
  `loadDecryptedText` / `loadDecryptedJson` with module-scope Map
  cache (per function instance lifetime).
- `lib/auth/encrypted-paths.ts` — single source of truth for `.enc`
  paths. Imported by both runtime and the encrypt script.
- `scripts/encrypt-private.ts` — `bun run encrypt:private` regen all
  `.enc` blobs from `/private-src/`. Reads `CV_DECRYPT_KEY` from env.

Gated endpoints (all return 401 without a valid cookie):

- `GET /api/cv/md/[locale]` — full CV markdown.
- `GET /api/cv/pdf/[locale]` — full CV PDF.
- `GET /api/translations/[locale]` — private translations JSON,
  merged into the i18n context client-side.
- `POST /api/chat` — not gated by the cookie: it answers either way,
  only the system prompt swaps (`PROFILE_PUBLIC` inline vs. decrypted
  `lib/ai/chat-profile.enc`, per `await hasAccess()`). It still fails
  on its own terms: 400 (bad JSON / bad body / moderation block),
  413 (input over the total-chars cap), 429 (rate limit), 503
  (upstream OpenAI error). A missing private profile degrades to the
  public one instead of erroring.

The optional field next to Play and the Experience panel share the
i18n provider's `unlock` action. A code is checked on submit. Full mode
requires a successful private translation fetch. A launch without a code
can restore the signed cookie. Passive visits never call this endpoint.
The `cvPdfPath(locale, unlocked)` helper picks
`/api/cv/pdf/<locale>` (gated) or `/resume/cv-<locale>.pdf` (static
skeletal) for the Download CV button.

To update private content: edit files in `private-src/`, run
`bun run encrypt:private`, commit the new `.enc` blobs.

## Homepage project updates

When launching a public project, check the profile README in
matteodante/matteodante and the homepage together. Run
`bun run projects:check` to compare public original repositories and
the profile's Selected work links with `lib/data/home-projects.ts`.
Update the index, both home.projects translations, analytics allowlist,
public assistant context and llms.txt as applicable. Keep app links localized.
Keep new work out of public surfaces until it is approved for release.
The check is manual and uses public GitHub data only. Builds and visitor
requests do not fetch GitHub. Never publish private repositories or drafts.

## Blog

- Articles are Markdown files in `content/blog/`, their images in
  `public/blog/images/` (moved here from the profile repository
  `matteodante/matteodante` on 2026-10-23, whose README keeps only the
  links). `lib/blog/source.ts` reads them from disk at build time: no GitHub
  call, no token. Publishing or fixing an article is a commit here and a
  deploy. Writing rules and history: `content/blog/AGENTS.md`.
- Preview with `bun run dev`, or import `getArticles`/`getArticle` from
  `@/lib/blog/source` in a script under the ignored `.private-notes/` (the
  `@/` alias only resolves inside the repository). Inspect each page at
  390px and 1440px.
- `app/feed.xml/route.ts` is the RSS feed and `app/sitemap.ts` lists every
  published article; both read the same source. The optional `updated`
  frontmatter date drives `dateModified`, `article:modified_time` and lastmod.
  Details in `ARCHITECTURE.md`, Blog.
- When an article is added, renamed or retitled, update in the same change
  `lib/seo/llms-content.ts` (every published article must be listed: the
  discovery test builds its sitemap fixture from those links),
  `lib/ai/landing-context.ts` and the public profile in `app/api/chat/route.ts`.
  Selected projects in that profile are Matteo's choice.
- Analytics reports blog pages by their own path (`safePageLocation`); a
  page_view is a visit, not a read. Mermaid diagrams keep their natural width
  on phones and scroll inside their figure by design.
- Merging to `main` deploys production: blog-related site changes go through
  a draft PR for Matteo.

## Film

- `film/` holds the scripts of the 44-second trailer (16:9): frozen-clock
  recordings of the game, Blender subjects, a set derived from the homepage's 3D
  flight (`stage/`), the cut on the beats of the track, the sound, and the edit
  made with Video Editor. Read
  `film/README.md` before changing it. It is excluded from Biome, `tsc` and the
  Docker image. Python is formatted with `ruff format --line-length 110`.
- `film/hooks.patch` applies to the commit named in the README, in a separate
  worktree. Never apply it to this checkout: it must not reach production.
- `film/stage/make.py` patches `flight-scene.ts` of that copy by exact text; it
  stops when a line it replaces has changed. Its output is ignored.
- Pictures, clips, music and finished films stay in the ignored `film/out/`.
  Never commit the track. Wherever the film is posted, credit the music with the
  line in the README.

## SEO

- `lib/seo/page-metadata.ts` owns shared page metadata construction and
  language alternatives. Canonical, title and social fields belong to each
  page; the layout owns common defaults. Only the homepage declares a public
  CV Markdown alternative. Every page links the public `/llms.txt` guide.
- JSON-LD describes public identity and visible services/projects. Keep
  detailed employer scope and private CV information out of the shared
  graph. All services are quoted on request, with no numeric price offers.
  Public APIs and standalone JSON records have noindex headers; images
  remain indexable. See `docs/seo/technical-metadata.md` and discovery tests.
- Commercial pages have localized canonical/hreflang, Open Graph,
  WebPage + Service/CreativeWork + breadcrumb JSON-LD, sitemap entries
  and public llms.txt links. This describes content, not measured SEO results.
- `lib/seo/social.ts` owns EN/IT sharing copy, image URLs and descriptors.
  `lib/seo/social-image.tsx` renders the shared 1200×630 Matteo portrait
  composition from `public/social/hero-portrait-v5.jpg` and `lunar-background.jpg`,
  with the exact approved natural smile, glasses and black polo. CSS
  frame-edge masks blend the photo into the lunar background. Locally bundled
  Unbounded 900 and Space Grotesk 500 keep the existing typography and copy.
  `/social/{en|it}/{home|websites|apps|ai|piuudito}.png` prerenders
  all ten previews at build time. Homepage metadata explicitly sets
  page images so Next's file defaults do not override them; the existing
  localized OG/Twitter endpoints also render the new homepage image.
  `socialImageUrl` adds `?v=portrait-5`. Schemas use matching social images;
  Person uses `PERSON_IMAGE_PATH`. Favicon, Apple and manifest icons derive
  from the same approved close-up as `matteo-avatar-v5.webp`; manifest paths are
  `/social/avatar-v5-{192,512}.png`. Local build and HTTP verification are recorded
  in `docs/design/identity-release.md`;
  public deployment and platform cache refresh are not verified for this
  replacement. See `docs/design/social-metadata.md` and the image
  and font origin manifests for provenance and local verification limits.
- `components/analytics/marketing-analytics.tsx` mounts from the locale
  layout. A valid `NEXT_PUBLIC_GA_MEASUREMENT_ID` enables the optional
  consent UI; Google loads only after positive consent. With no ID there
  is no Google tag or consent UI. The fixed choice panel gives both
  buttons equal treatment; preferences remain in normal footer flow.
  Gameplay does not trigger a separate page view. PostHog (EU, `NEXT_PUBLIC_POSTHOG_KEY`, via the
  cookie-free `/ingest` proxy in `app/ingest/`) follows the same consent
  and replaces Vercel Analytics/Speed Insights, which were removed.
  Live Google activation still needs owner login and real IDs. Keep click
  intent, embed booking creation and confirmed outcomes distinct; consult
  `docs/seo/measurement-plan.md` for event definitions and activation checks.
- `app/[lang]/layout.tsx` injects JSON-LD from `lib/seo/schemas.ts`
  via `dangerouslySetInnerHTML`. Keep the `// biome-ignore`.
- Fonts via `next/font/google` in the shared locale layout: Unbounded
  (`--font-unbounded`), Space Grotesk (`--font-body`) and JetBrains Mono
  (`--font-jetbrains-mono`). `lib/styles/typography.ts` maps display/mono/alt
  aliases. Never give a loaded font the same variable as its generated
  Tailwind alias: that creates a circular custom property.
- `app/sitemap.ts`, `robots.ts`, `manifest.ts`, plus per-locale OG /
  Twitter image generators.
- CV: **public skeletal** versions in `/public/resume/` (cv.md,
  cv.it.md, cv-en.pdf, cv-it.pdf, plus the cv-en.tex / cv-it.tex
  sources). The full / gated versions live as `.enc` blobs under
  `/private/resume/` — see the CV access gate section.

## Conventions

Repository conventions for new and changed code (the import and link
preferences are not currently enforced by a Biome plugin):

- `@/*` imports only. No relative imports in new code.
- Use `next/link`, never introduce `<a>` elements. Existing mailto and
  noscript anchors predate this rule; do not expand scope to rewrite them.
- No `forwardRef`. React 19 + React Compiler accept `ref` as a prop.

Enforced by tooling (Biome + tsconfig):

- No `<img>` (`noImgElement` is `error`). Use `next/image`.
- Type imports/exports: `useImportType` / `useExportType` are
  `error` in the `.ts`/`.tsx` override.
- Filenames: kebab-case or camelCase.
- No nested ternaries. Extract to IIFE or helper.
- TS strict + `exactOptionalPropertyTypes`,
  `noUncheckedIndexedAccess`, `verbatimModuleSyntax`,
  `noUnusedLocals/Parameters`. Biome's `noExplicitAny` is `error`.
- Format: single quotes, no semicolons, trailing commas `es5`,
  2-space, 80 cols, LF.
- Tailwind: `useTailwindSortedClasses` is `error` with auto-fix. Don't
  hand-sort.

## Looks weird, is intentional

- `tailwind.css` and `root.css` are generated. Banner says so. Edit
  `lib/styles/config.ts`.
- `proxy.ts` at root is Next 16's middleware convention.
- Scene is vanilla Three.js, not R3F. Don't convert it. The
  imperative loop bypasses React's render cycle for 60fps stability
  and notifies React only on phase / near / dock transitions.
- `setHud` diffs before writing. Load-bearing for performance.
- `next.config.ts` has `typedRoutes: true`. Some `router.replace`
  literals get cast to `` `/${string}` `` (see `lib/i18n/index.tsx`).
- `COMM_SECTION` exists in `cockpit-sections.ts` but is excluded
  from `SECTIONS` on purpose — dock-only, reached via COMM button.
- `next.config.ts` `outputFileTracingIncludes` is load-bearing: it
  ships the `.enc` blobs into the serverless bundles for
  `/api/cv/**`, `/api/translations/**` and `/api/chat`. Drop it and
  those routes ENOENT in production while working fine locally. Add
  an entry for every new encrypted asset.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
