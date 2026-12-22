# Project flight

The homepage's projects and contact sections share one scroll-driven 3D scene.
The astronaut from the cockpit leaves the title, stops at eight objects (one
for each featured project) and lands on the Moon next to "Work with me".

## How it is put together

- `components/landing/flight/flight-path.ts` turns measured scroll positions
  into a stop between -1 (title) and 9 (landed). Monotone interpolation keeps
  the camera slow while a project's text is pinned and never reverses it on a
  forward scroll. It has unit tests.
- `project-flight.ts` measures the page, fades the text, runs the frame loop and
  lowers the resolution (then the shadows) when frames stay above 24 ms.
- `flight-scene.ts` owns the renderer, the camera legs and the astronaut's path.
  The screen shift comes from `setViewOffset`, so objects sit beside the text on
  wide screens and above it on portrait ones.
- `exhibits/*.ts` are procedural. Screens show real captures from
  `public/blog/images/`: DroneClean's before/after frame, the Video Editor
  timeline, Maestro and GymTree.
- `suit.ts` poses the existing rig by limb direction. `prop` in an exhibit is
  something the astronaut holds, such as the GymTree dumbbell.
- `moon.ts` places the landing where the empty `[data-landing-pad]` box is.

## Rules

- HomeLoader locks scroll and keyboard access to the page during initial
  setup. Progress tracks model loading, textures, shader compilation and
  rendering each stop. The hero also signals readiness when in view.
  The percentage reflects setup stages, not bytes transferred. Screenshots
  have an eight-second budget and can appear later on their displays.
  After five seconds visitors can choose the static page. After 45 seconds
  it opens automatically if setup has stalled. Native scrolling resumes
  when the loader closes. Text, links and focus order are plain HTML.
- The page works without the scene: pause, reduced motion, Save-Data, missing
  WebGL2, a failed download and a lost context all fall back to the list of
  projects with covers and the lunar film.
- Every object is a function of the scroll position plus a small idle motion, so
  scrolling back plays the story in reverse.
- Adding a featured project requires an entry in `builders`; the type checker
  reports a missing one.
