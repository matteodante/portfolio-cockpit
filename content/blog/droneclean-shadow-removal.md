---
title: "Why I built an app that erases a drone's own shadow"
subtitle: "DroneClean started as a question on my own PC in late September and grew into a native Rust video editor. This is what the shadow taught me, and what I changed."
date: 2026-10-23
updated: 2026-12-02
cover: images/droneclean.jpg
coverAlt: "The same patch of wet sand twice, side by side: on the left a drone's shadow, on the right the DroneClean output without it."
draft: false
---

Every drone pilot has this shot. The light is perfect, the sea is doing its thing, and right in the middle of the sand there is a small dark quadcopter, propellers and all. The sun is behind you, the drone is low, and its shadow falls exactly where the camera is looking.

I kept seeing that shot in creators' videos, and I kept seeing it thrown away. So in late September I asked myself a narrow question: could a video go in, the pilot tap the shadow once, and the video come back without it, with everything else untouched?

[DroneClean](https://droneclean.app) is the answer, three weeks later. You open the clip in the browser, tap the shadow on a frame where it shows, and the app follows it through the footage and paints it out. The rest of the picture and the sound come back as they were. It has been online since mid-October, free while the beta lasts.

![The DroneClean landing page in a desktop browser: the title, the two actions and the start of the launch film.](images/droneclean-landing.jpg)

The landing page in October 2026. The cover of this article is the site's own before and after on a beach clip from Pexels; the "after" is a real output.

## The shadow is never where you want it

I started with one real clip and a graphics card on my desk. The first attempts removed the shadow in the sense that it got lighter. At normal speed you still saw it: a pale ghost gliding over the grass, a drone-shaped smudge on the snow. I wrote in my notes that it was not convincing, and that was the kindest word.

That ghost became the whole project. A shadow is not an object you can cut out; it is the ground with less light on it, and the ground under a moving drone is sand, gravel, cracked asphalt, wet grass, road markings. Make it too smooth and the eye notices a patch that does not belong. Leave too much and the drone is still there.

I went through several approaches over a couple of weeks of evenings and nights. Some looked wonderful on one surface and fell apart on the next. What finally worked was giving up on a single trick and letting the results choose: I put the candidates side by side on thirteen real clips, hid which was which, and voted. The one that won most of them is the engine that runs today.

## The decisions that were not about the engine

The engine was half the work. The other half was a list of product decisions I did not expect to care about so much.

You pay only for the seconds where the shadow actually shows. Following it through the clip is free, and so is a short preview on your own footage. It felt wrong to charge for a whole minute because a shadow crossed the frame for four seconds.

You do not upload the whole video to see whether it works. Drone footage is big, and a pilot on a phone in a field should not wait for a two-gigabyte upload before finding out whether the thing even found the shadow. The full upload happens only when you decide to export.

The export must not be worse than the original. Creators shoot ten-bit log footage and ProRes, and the first version quietly turned everything into ordinary eight-bit video. That would have defeated the product. Now the file you get back keeps the format you gave, and only the part that changed is touched.

## What it still gets wrong

Tracking can mistake a real drone in the frame for its shadow, and it can lose the shadow when two shadows cross. In one game capture it took the cracks on an iceberg's shaded face for the shadow itself.

I could add a rule that catches that case, but the same rule would drop a real shadow that grows as the drone descends. So the honest fix lives in the browser app: the highlighted ranges are yours to trim or delete before you export.

The repair is generated detail, and on a very large shadow in 4K it is softer than the sand around it. I say so on the site instead of hoping nobody zooms in.

## Why it moved into a native Rust editor

I fly a DJI Avata 2, and my usual workflow ran through Gyroflow to stabilize the clip and then DaVinci Resolve to cut, grade, and export it. Adding a shadow remover on a website meant another export and another upload. Pilots, including me, wanted one app where stabilization, color, cuts, and cleanup sit in the same timeline.

In November I tried shipping a browser editor forked from FreeCut with Gyroflow compiled inside it. Chrome broke that plan quickly. The browser cannot encode ten-bit HEVC at all, and it hands ten-bit frames to WebGPU as eight bits, which brought back the exact quality loss I wanted to avoid.

So I rebuilt the engine from scratch in Rust, wgpu, and vendored LGPL FFmpeg, packaged inside Electron for macOS and Windows. On an Apple M4 with 16 GB of memory, a five-run median test on a nine-second mixed-codec 4K timeline finishes true ten-bit HEVC in 11.6 seconds and ProRes 422 HQ in 12.0 seconds while staying under 900 MB of memory.

I split the codebase in two so the generic editor can stand on its own. The core Rust engine, desktop app, and MCP server live in the public [video-editor](https://github.com/matteodante/video-editor) repository under AGPL-3.0 or a commercial license. [DroneClean Studio](https://droneclean.app) builds on top of it with native Gyroflow stabilization and cloud shadow removal as its one paid effect.

Most effects people pay extra plugins for ship inside the editor itself: D-Log M color conversion, optical-flow slow motion, and 180-degree GPU vector motion blur run locally with zero temporary files. You can also wire Claude or Cursor straight into your timelines through the built-in MCP server with one click in the menu bar.

The browser app from October is no longer the whole product. Desktop installers for Mac and Windows let your clips stay on disk while only the marked seconds that actually carry a shadow travel to the cloud.

## What I learned

Judge at normal speed, on real footage, with the answer hidden. Every metric I computed agreed with my eyes less than a blind vote did.

The whole path matters more than any single algorithm. Deciding what stays local, what gets uploaded, and how the output file preserves ten-bit color took as many evenings as the engine itself.

Leave room for the architecture to change when a platform says no. Dropping the browser encoder for Rust and native hardware pipelines added real work, and it saved the promise about ten-bit quality.

AI coding agents built much of this codebase alongside me, and I still made every product and visual call by flying my own clips through it. If you shoot aerial video, try [DroneClean Studio](https://droneclean.app) or run the public benchmarks in [video-editor](https://github.com/matteodante/video-editor).

## Links

- [DroneClean Studio](https://droneclean.app): free desktop editor for macOS and Windows, plus optional cloud shadow removal during the free beta.
- [video-editor on GitHub](https://github.com/matteodante/video-editor): open-source Rust, wgpu, and FFmpeg editor core (`AGPL-3.0-or-later` / Commercial) and reproducible 4K benchmarks.
- [How credits work after the beta](https://droneclean.app/#pricing): pricing questions and answers on the site.
