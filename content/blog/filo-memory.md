---
title: "I wanted to keep my most personal AI conversations in one place"
subtitle: "I wanted to choose which AI I talked to without handing it the job of keeping my journal. That meant deciding what a useful memory would actually look like."
date: 2026-10-19
updated: 2026-12-22
cover: images/filo-memory.jpg
coverAlt: Conceptual illustration of a linen notebook and memory cards connected by a copper thread in space.
draft: false
---

There are things I’d happily ask any AI. How do I get a stain out of a shirt? What can I cook with what’s left in the fridge?

Then there are things I’d hesitate to type even as an example in this article.

Those were the conversations I was thinking about when I wrote Filo. I wanted **one place on my own computer** where I could talk things through, come back a month later and pick up where I’d left off.

I also wanted to be able to change my mind about which AI I was talking to.

## I wanted to keep the notebook

Imagine keeping a journal and having to start a new one every time you buy a different pen.

That’s how tying years of personal conversations to my choice of model felt to me. I might prefer the way one model responds today and want to try another one next month. I don’t want to have to introduce myself all over again.

So Filo keeps an encrypted copy of the conversations on my computer. I can choose a compatible model to answer me. The part that decides what’s worth bringing up again stays with the journal.

That left me with a much harder question. What do I actually want it to remember?

## A bad week can last a very long time in a notebook

Take a made-up entry.

> I dread going to work on Mondays.

Maybe I’ve felt that way for years. Maybe I have a difficult meeting tomorrow. Or maybe the AI has suggested I hate my job and I’m still trying to work out whether I agree.

Those are three very different things to carry into a conversation six months later.

I built Filo to keep track of **who said what**. If the AI suggests an explanation, it stays the AI’s idea. I can agree with it, change my mind later or ask Filo to stop bringing it up.

## Where the words go

There are two separate decisions I have to make before I write something personal.

- **Where do I keep it?** Filo saves the journal locally. Asking it to forget a detail stops Filo from including that memory in future questions to the model. Deleting the saved conversation is a separate step.
- **Who gets to read it?** If I choose an online model, its provider receives the text it needs to answer. To keep the conversation on my own hardware, I can run a compatible model on my own computer and skip Telegram.

## What I learned

I started out worrying that an AI would forget something important about me. I’m just as interested now in whether it can let me change.

If I write in April that I’m enjoying my new job, I’d like to be able to mention Monday without having to explain January.

## Links

- [Filo on GitHub](https://github.com/matteodante/filo) and [what gets stored and shared](https://github.com/matteodante/filo/blob/main/PRIVACY.md).
- [How I tested the memory with fictional conversations](https://github.com/matteodante/filo/blob/main/docs/evidence/results-2026-10.md).
