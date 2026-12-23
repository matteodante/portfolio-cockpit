# The film

A 44-second trailer for [matteodante.it](https://www.matteodante.it), in 16:9
at 60 frames a second. Twenty-four subjects share one arc, the ship is born
from wireframe to render, flies and crashes; then a single take follows the
astronaut from the black hole through eight projects to the Moon.

The edit was assembled and exported with
[Video Editor](https://github.com/matteodante/video-editor), the open source
desktop editor that is also one of the eight projects in the film, driven from
its command line. Claude Code wrote the scripts and ran the recordings under
Matteo's direction.

![Twenty pictures from the film.](../preview/film.jpg)

Nothing here is part of the site: the folder is outside the build, the type
check and the linter.

## How it is made

1. **The real site, on a clock of its own.** `lib.mjs` opens the site in
   headless Chromium and replaces `performance.now`, `Date.now` and
   `requestAnimationFrame`. Time moves only when a script says so, so every
   picture is exact however long it takes. Motion blur is the average, in
   linear light, of 10 to 20 moments of the same frame.
2. **A director inside the game.** `hooks.patch` exposes the scene on a local
   copy of the site. `page.js` and `shots.js` then own the camera, the light,
   the actors and the speed of the world. The planets, the black hole, the ship
   and the ragdoll are the game's own.
3. **The opening.** One arc, always at the same place in the picture. Seven of
   its subjects are shot in the game (`arcs.js`), fourteen are modelled in
   Blender (`arcs.py`) and three are drawn (`flat.py`).
4. **The birth of the ship.** `born.py` renders one camera move that goes on
   through lines, clay and the finished ship.
5. **The take.** `hero.mjs` and `join.js` record the turn around the drifting
   astronaut inside the game, and write where he is for the camera with every
   joint of his body. `stage.mjs` takes him over from there on a set of the
   film's own: `stage/make.py` derives it from the site's 3D flight, and
   `stage/stage.ts` places the exhibits, the words and the camera on the beats.
6. **The cut.** `cut.py` holds the whole edit in beats of the track. It grades
   every subject and draws one clip for each shot.
7. **The sound.** `sfx.py` places the track and synthesises every effect on
   the same list of cuts, then sets the loudness (-14 LUFS).
8. **The edit.** `assemble.mjs` creates the Video Editor project, puts every
   shot and the mix on the timeline and exports the film.
9. **The check.** `check.py` looks for jumps, black or frozen frames, loudness
   and more than three flashes a second.

## Run it

You need Node 24 or later, Bun, Python 3, ffmpeg on `PATH`, Blender 5.3 and an
installed [Video Editor](https://github.com/matteodante/video-editor/releases).
It was made on Windows, with the shell scripts in Git Bash; elsewhere,
`assemble.mjs` needs the app's paths changed.

The site, in a separate copy, never in your checkout:

```bash
git worktree add ../portfolio-film 60abda2
cd ../portfolio-film
git apply ../portfolio-cockpit/film/hooks.patch
bun install && bun run build
bunx next start -p 4477 -H 127.0.0.1
```

The pictures, from this folder:

```bash
bun install
python -m venv .venv && . .venv/bin/activate   # Windows: .venv/Scripts/activate
pip install -r requirements.txt

node plain-models.mjs              # the models, readable by Blender
python strip.py                    # the strip of film of the opening
python stage/make.py               # the set, from ../portfolio-film or SITE_COPY
./record.sh                        # or one part: ./record.sh take
BLENDER=/path/to/blender ./blender.sh
python flat.py crt postmark radar
```

The film. The track is not in the repository: download it from the link below
to `out/music/halcyon.mp3`.

```bash
python cut.py still 0 690 1500     # look at any frame first: out/cut-still.jpg
python cut.py clips                # or only some shots: python cut.py clips 36
python sfx.py
node assemble.mjs export           # out/film.mp4
python check.py out/film.mp4
```

Look before recording: `node shoot.mjs still t2 0.6 1`,
`node hero.mjs 42 48.5 --still 1200,1300` and
`node stage.mjs 60 68 --still 60.5,62` take seconds. Some scripts still accept
a 4:5 picture, left from an earlier version; the finished film is 16:9 only.

## What we learned

- **Choose the track first, then cut on its measured tempo.** `beats.py` finds
  tempo, first beat and energy of each bar. Every shot starts on `B(n)`.
- **A match cut needs one shape in one place.** Twenty-four subjects in
  655 frames stay readable because the eye never has to look for the next one.
- **Give each subject its own way of being photographed.** X-ray, night vision,
  thermal, blueprint, lava: the change of light carries the rhythm, not effects
  laid over the cut.
- **One hard key and almost no fill.** Long lenses, black shadows and a real
  aperture did more for the shots of the game than any new asset.
- **To join two worlds, keep the actor and move the camera.** Both sets show the
  same astronaut, in the same place and pose, while the background changes
  behind him. A dissolve of 14 frames in linear light is then invisible.
- **Rebuild a page instead of filming it.** A recorded scroll keeps the page's
  layout and pace. A set made from the same parts can fill 16:9 and stop on the
  beat.
- **Leave time to read.** Each project has four beats, 1.8 seconds, with a name
  and one short line.
- **Measure what can be measured.** Tempo, sync, loudness, frozen frames and
  flashes have numbers. An AI critic that watches one frame a second cannot
  judge a cut.
- **The first picture after a camera change still shows the old camera.** Take
  two empty steps before recording.
- **Rebalance the effects when the track or the pace changes.** Sounds that
  suited fast cuts were too loud under the slower passages between projects.
- **AAC overshoots.** A limiter at -4 dBFS keeps the encoded file's true peak
  below zero.

## Credits

- Music: onte - halcyon, provided by NoCopyrightSounds
  ([ncs.io/o_halcyon](https://ncs.io/o_halcyon)). Keep this credit wherever
  the film is posted.
- The rhythm takes its cue from
  [a short film by @framesbysalman](https://x.com/framesbysalman/status/2135083892088660008)
  and [a trailer by @claudeai](https://x.com/claudeai/status/2135097185549070631).
  No picture or sound of either is used.
- Ship and astronaut: the site's own models, see their
  [manifest](../public/models/cockpit/origin.json).
