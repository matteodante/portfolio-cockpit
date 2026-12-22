# The film

A 36-second trailer for [matteodante.it](https://www.matteodante.it): the ship
is born from wireframe to render, flies through the game, crashes, and the
astronaut lands on the homepage. It exists in 16:9 and in 4:5, at 60 frames a
second.

The edit was assembled and exported with
[Video Editor](https://github.com/matteodante/video-editor), the open source
desktop editor that is also one of the eight projects in the film, driven from
its command line. Claude Code wrote the scripts and ran the recordings under
Matteo's direction.

![Sixteen pictures from the film.](../preview/film.jpg)

Nothing here is part of the site: the folder is outside the build, the type
check and the linter.

## How it is made

1. **The real site, on a clock of its own.** `lib.mjs` opens the site in
   headless Chromium and replaces `performance.now`, `Date.now` and
   `requestAnimationFrame`. Time moves only when a script says so, so every
   picture is exact however long it takes, and motion blur is the average of
   several moments of the same frame.
2. **A director inside the game.** `hooks.patch` exposes the scene on a local
   copy of the site. `page.js` and `shots.js` then own the camera, the actors
   and the speed of the world. The planets, the black hole, the ship and the
   ragdoll are the game's own.
3. **The birth of the ship.** `path.mjs` writes one camera path. The game and
   Blender (`birth.py`) both follow it, so the edges, the clay, the render and
   the live game line up and `compose.py` can turn one into the next.
4. **The cut.** `cut.py` holds the whole edit in beats of the track: shots,
   transitions and jolts. It draws one clip for each shot.
5. **The sound.** `sfx.py` places the track and synthesises every effect on
   the same list of cuts, then sets the loudness (-14 LUFS).
6. **The edit.** `assemble.mjs` creates the Video Editor project, puts every
   shot and the mix on the timeline and exports the film.
7. **The check.** `check.py` looks for jumps, black or frozen frames, loudness
   and more than three flashes a second.

## Run it

You need Node 24 or later, Python 3, ffmpeg on `PATH`, Blender 5.3 and an
installed [Video Editor](https://github.com/matteodante/video-editor/releases).
It was made on Windows; elsewhere, `assemble.mjs` needs the app's paths
changed.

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

node path.mjs                      # the shared camera
node plain-models.mjs              # the models, readable by Blender
BLENDER=/path/to/blender ./birth.sh
node shoot.mjs clip birth 5.6667 7.5
python compose.py clip             # out/clips/born.mp4

node shoot.mjs clip circles 0 8
node shoot.mjs clip visor 0 1
node shoot.mjs clip giant 0 2
node shoot.mjs clip vast 0 2
node shoot.mjs clip crash 0 4
node shoot.mjs clip drift 0 4
node shoot.mjs clip name 0 4

node scroll.mjs clip 0 3.5 --sub 12
node scroll.mjs clip 3.5 7 --sub 12
node scroll.mjs clip 7 10.3 --sub 12
```

For 4:5, record the three scrolls again with
`--w 864 --h 1080 --scale 1.25 --tall`.

The film. The track is not in the repository: download it from the link below
to `out/music/halcyon.mp3`.

```bash
python cut.py still 0 480 982      # look at any frame first: out/cut-still.png
python cut.py clips
python sfx.py
node assemble.mjs export           # out/film.mp4
python check.py out/film.mp4
```

For 4:5, set `SHAPE=4:5 OUT=out/cut-45 FILM=out/film-45.mp4` on all of them,
and pass `out/cut-45` to `check.py` as the second argument.

## What we learned

- **Choose the track first, then cut on its measured tempo.** `beats.py` finds
  tempo, first beat and energy of each bar. Every shot starts on `B(n)`, so
  changing track is a matter of `BPM` and one entry in `tracks.json`.
- **Measure what can be measured.** An AI critic that watches one frame a
  second cannot judge half-frame transitions, and it contradicts itself on
  sound. Tempo, sync, loudness and flashes have numbers.
- **Dark drones and long silences read as horror,** whatever the picture
  shows. A steady beat made the same shots exciting.
- **A match cut needs one shape in one place.** The opening works because
  every circle has the same radius and centre.
- **Record a second format, do not crop it.** The site has its own tall
  layout, so 4:5 films that. Only the game shots are reframed, each with its
  own path for the centre.
- **Chromium's screenshot ignores `deviceScaleFactor`** unless it is asked
  for a region with a `scale`, in document pixels.
- **The first picture after a camera change still shows the old camera.** Take
  two empty steps before recording.
- **Rebalance the effects when the track changes.** After loudness
  normalisation a denser track buries them.
- **AAC overshoots.** A limiter at -4 dBFS keeps the encoded file's true peak
  below zero.

## Credits

- Music: onte - halcyon, provided by NoCopyrightSounds
  ([ncs.io/o_halcyon](https://ncs.io/o_halcyon)). Keep this credit wherever
  the film is posted.
- The rhythm and the kind of transitions take their cue from
  [a short film by @framesbysalman](https://x.com/framesbysalman/status/2135083892088660008).
  No picture or sound of it is used.
- Ship and astronaut: the site's own models, see their
  [manifest](../public/models/cockpit/origin.json).
