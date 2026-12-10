---
title: 'Using videoskillet as a developer: the engine package and a lab'
date: 2026-12-09
summary:
  You can build your own interface around the videoskillet engine, by hand or
  with a coding agent. We made a lab of four small instruments to show how, from
  a pair of rabbit ears you aim to a channel clicker.
image: /blog/lab-channel-clicker.webp
imageAlt:
  Four frames of the same 1951 portrait of a woman in front of a lighthouse,
  each on a different channel with its number in the top right corner. One is a
  magenta wash with yellow trails, one a red and yellow smear, one washed out in
  snow, and one a green negative cut by black stripes.
---

You can build your own interface around the videoskillet engine! We publish the
engine as a package, and to show what you can make with it we built a lab of
four small instruments with their own controls. You can aim a pair of rabbit
ears, flip channels, steer a feedback loop with a pad, or put your own camera
through the set. Try it at [videoskillet.com/lab](/lab/).

## The instruments

**Rabbit ears.** You drag the picture to aim an antenna. We put a sweet spot in
one corner of the room, and the further you aim from it, the more noise we feed
into the set's detector, so the whites boil into snow first. The direction you
aim sets a [multipath](https://en.wikipedia.org/wiki/Multipath_propagation)
ghost, a second copy of the picture that bounced off a building and arrives a
few microseconds late. On one side of the room the ghost comes back as a
negative.

**Channel clicker.** We gave each channel a different look. When you change
channel, we detune the tuner and drop the signal, then bring both back over most
of a second, so the picture dissolves into snow and comes back on the next
station. We made each station key its channel number into its own picture with a
[character generator](https://en.wikipedia.org/wiki/Character_generator), so the
number takes the snow, smears and stripes along with the rest of the picture.

**Loop pad.** We pointed a camera at its own monitor, on a set whose colour runs
half a microsecond behind its brightness, so every lap prints the colour a
little further to the right. The pad turns and zooms the camera, and you steer
where the rainbow trails go.

**Photo booth.** You put your webcam or a photo of your own through the set,
pick one of three looks, and hold a button to see the picture clean.

## Build your own

We built every instrument on the same engine package we publish on
[JSR](https://jsr.io/@videoskillet/videoskillet), with nothing from the app
around it. Each instrument is a short React component in
[`src/lab/stories/`](https://github.com/cmdcolin/videoskillet/tree/main/src/lab/stories),
so you can read one and write your own. [Build on the engine](/guide/engine/) in
the guide covers installing the package and keeping an engine running when the
GPU resets.

## Build one with an agent

We wrote all four instruments with
[Claude Code](https://claude.com/claude-code), a coding agent, in one session.
You can do the same with your own agent. Point it at
[Build on the engine](/guide/engine/) and at [`llms-full.txt`](/llms-full.txt),
which lists every control with its range, and describe the instrument you want,
such as a box of MIDI knobs, a TV that reacts to the music in the room, or a
game where you have to tune in the picture. For an agent that plays the app
itself, turning its knobs in a browser tab, see [Agentic AI usage](/guide/ai/).

The portrait is a 1951 photograph by
[Toni Frissell](https://en.wikipedia.org/wiki/Toni_Frissell) from the Library of
Congress.
