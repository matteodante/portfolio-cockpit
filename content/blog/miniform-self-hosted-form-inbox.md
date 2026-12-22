---
title: "I didn’t want a monthly bill for a contact form"
subtitle: "Some of the small websites I build can sit quietly for weeks. The contact form still has to work on the one evening somebody decides to write."
date: 2026-10-20
updated: 2026-12-22
cover: images/miniform.jpg
coverAlt: Conceptual illustration of paper forms arriving in a dark metal inbox in space.
draft: false
---

Name. Email. Message.

That’s the entire list of things I need to ask people on a lot of the small websites I build. Sometimes I can get it down to two.

Everything else on the site can be a few pages of text and pictures. Then I add a Send button and suddenly I’ve got a decision to make about what I’ll be running, maintaining and paying for next year.

## What happens the other 29 days?

Imagine a little site that gets one enquiry a month. I don’t know whether it’ll arrive on a Tuesday afternoon or at eleven on a Sunday night. Whichever it is, **the form spends almost its entire life waiting**.

I could pay someone a subscription to do the waiting. I already have a server, though, and I’m quite happy to look after a small program myself. I wanted something light enough to leave running alongside my other sites, using very little memory while it sat there.

That’s why I wrote Miniform. It’s free, I run it myself, and I can use the same copy again the next time I make a small site.

![Three forms listed separately in the Miniform demo, including a contact form and a feedback form.](images/miniform-endpoints.jpg)

*Each row is a different form. The websites can look completely different and still send their messages to the same place.*

## The one thing I’d miss about a paid service

Suppose somebody phones on Friday to ask if I saw the message they sent on Monday.

I search my email. Nothing. I check spam. Still nothing.

Now I’d quite like to be able to answer a very simple question. **Did the website get the message?**

That’s the part of a form service I wanted to keep. Miniform saves a copy of the message before it tries to email me. I can open the inbox and look for Monday’s enquiry while I’m still on the phone.

## What I learned

I’m comfortable with this arrangement because I already look after the server. I still have to keep it running and back up the messages. If this were the only reason I needed a server, I’d do the maths again.

For my next little website, though, the interesting decision is back to whether I really need to ask for a name.

## Links

- [Miniform on GitHub](https://github.com/matteodante/miniform) and [what it takes to run a copy](https://github.com/matteodante/miniform/blob/main/docs/installation.md).
- [An example of a plain contact form](https://github.com/matteodante/miniform/blob/main/docs/submitting-forms.md).
