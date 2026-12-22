---
title: "What happens when an old Windows game asks a browser to draw?"
subtitle: "I wanted to play a game from my childhood again. First I had to teach a browser what the game meant when it asked Windows to put something on screen."
date: 2026-10-19
updated: 2026-12-22
cover: images/portico-direct3d9-webgl2.jpg
coverAlt: Conceptual illustration of a retro CRT and a glass browser window linked by a ribbon of colored 3D triangles in space.
draft: false
---

The public demo of my attempt to bring a game from my childhood back to life is a yellow cylinder.

![A yellow cylinder with a pattern wrapped around it, drawn in a browser against a blue background.](images/portico-tutorial5-webgl2.png)

That’s a sample from an old Microsoft programming lesson. There’s nothing from the game in the picture. **Both programs ask Windows to draw things the same way.**

## The game still speaks Windows

The game I grew up playing was written for Windows in the 2000s. I wanted to get it running in a browser. One fairly big obstacle was a set of drawing tools Microsoft shipped as part of DirectX 9.

Back then, a programmer could hand Windows a flat picture, describe a shape and ask it to wrap the picture around the shape. Think of putting a paper label on a tin.

The game still gives those instructions today. A browser has its own way of drawing the tin, and the instructions it expects are quite different.

I needed something in the middle. That became **Portico**, a small library of code I used to bring the game across. The old program asks for the same thing it always did. Portico works out how to ask the browser for it.

## Why I put a spinning tin on my website

I can’t share the game. I can share the part I wrote to help it draw, and Microsoft’s old lessons give me a way to show what it does.

The fifth lesson draws the cylinder above. I can run the original lesson on Windows and the very same lesson in a browser. Then I can put the pictures side by side.

There’s a catch. The cylinder turns. Take one picture even a little late and a piece of the pattern has gone round the back. So I stop time at the same instant in both versions.

## What I learned

One of the differences I found was way out at the edges of the picture. Windows had rounded the corners of the window.

I’d gone looking for mistakes in the way I drew a spinning object. Some of what I was measuring was the shape of the frame around it.

If you open the demo, the fifth example is the one to watch. Look at the pattern as it disappears around the back.

## Links

- [The five examples in a browser](https://www.matteodante.it/portico-demo/index.html) and [Portico on GitHub](https://github.com/matteodante/portico).
- [Getting back into the game I played as a kid](porting-a-windows-mmo-client-to-the-browser.md).
