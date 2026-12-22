---
title: "I brought a game from my childhood back to life in a browser"
subtitle: "I could get the old world on screen. The moment I cared about was when another player could walk into it."
date: 2026-10-16
updated: 2026-12-22
cover: images/porting-a-windows-mmo-client-to-the-browser.jpg
coverAlt: A beige early-2000s desktop computer and CRT monitor drifting in deep space, the screen showing a fantasy landscape in a browser window.
---

When I was a kid, I played an online role-playing game on Windows. Years later, I wanted to go back. I also wanted to try something that would have sounded a bit strange to me back then.

**Could I open that world in a browser tab?**

There’s a peculiar problem with revisiting an online game. Suppose I get everything looking exactly as I remember it. I can walk around, the music plays, the buildings are all there. If I’m the only person who can ever turn up, how much of the game have I really brought back?

So I gave myself a finish line. I wanted two characters to meet and be able to talk to each other.

## A world on my own PC

An online game has a version of events on your screen and another one on the computer that keeps track of the world for everyone. If I give you an item, both of us have to agree about who has it now. The world has to remember tomorrow, too.

For this experiment I ran that world privately on my own PC. I made test accounts and worked on getting the original Windows game to join it from a browser.

There were about 400,000 lines of code in the game on the player’s side alone. I directed a team of AI coding agents that wrote most of the new code. We split up the work and tested it in the game.

## The door closed just as I walked in

One particularly odd bug turned up between signing in and arriving on the map.

The game finishes with the computer that checks your login and opens a new connection to the world. In our version, we sometimes gave the new connection the number we’d just freed up.

Then a message arrived saying the old connection had closed.

**We’d hung up on the world we’d just joined.**

We stopped handing the number straight back out. It’s a lot easier to get into a game when the front door stays open.

## Two tabs, two players

We got both characters onto the same map. Each player could see the other. We sent a line of chat in each direction and checked that it arrived on the other screen.

Then we went a step further. One player ran the original Windows version. The other joined from a browser. **They could share the same world.**

That’s the bit I’d have liked to show my younger self.

## What I learned

I’d expected to spend a lot of time getting the pictures right, and I did. That work became [Portico](portico-direct3d9-webgl2.md).

But my favourite way to check whether the world worked was to trade an item, shut everything down and start it up again. Who had the item now?

> **About this project.** A personal, non-commercial research project on porting legacy software, written up to describe the engineering. The game is not named and is **not distributed in any form**: no source code, no WebAssembly build, no game assets, no installer.
>
> Every server in this article is a **private test instance** of the game's server software running on my own PC, with test accounts only: not the official servers, not connected to them and not open to the public. I am not affiliated with the game's developer or publisher, and all rights to the game belong to their owners.

## Links

- [How the browser learnt to draw the game](portico-direct3d9-webgl2.md).
- [Portico’s source code](https://github.com/matteodante/portico) and [the public demo](https://www.matteodante.it/portico-demo/index.html), which uses Microsoft’s examples.
