---
title: 'Using videoskillet as a developer: the engine package and a lab'
date: 2026-12-09
summary:
  You can build your own interface around the videoskillet engine, by hand or
  with a coding agent. We made a lab of four small instruments to show how, from
  a pair of rabbit ears you aim to a channel clicker.
image: /blog/lab-channel-clicker.webp
imageAlt:
  Four channels of the lab’s channel clicker, each with its number keyed into
  the top right corner. One is a Woody Woodpecker cartoon with a little snow,
  one a 1950s car commercial off worn tape, one Betty Boop cartoon figures
  stacked into black and white stripes by a feedback loop, and one a scrambled
  channel torn into sideways waves of grey with streaks of colour.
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

**Channel clicker.** We filled seven channels with public-domain TV from the
[Internet Archive](https://archive.org), and gave each one the reception it
would have had: Popeye and Woody Woodpecker on a clear station, 1950s
commercials off tired tape, classroom films like _Duck and Cover_ with UHF
ghosts and a neighbour's beat, Fleischer's Superman on a weak fringe signal,
Betty Boop through a mixer loop that stacks her into negative stripes, and
dating advice on public access with a camera pointed at its own monitor. Channel
13 is a premium movie channel you haven't paid for, so _Reefer Madness_ and
_Night of the Living Dead_ come through the cable company's scrambler. You flip
through channels 2 to 13 with a chunky old remote, and each visit tunes into a
different show partway through. When you change channel, the picture passes
through a weak, mistuned, rolling signal before the set locks onto the new
station, and the empty channels in between are snow. The snow hisses too,
because we let the picture leak into the sound the way a real set's sound
detector does. We made each station key its channel number into its own picture
with a [character generator](https://en.wikipedia.org/wiki/Character_generator),
so the number takes the snow, ghosts and scrambling along with the rest of the
picture. We also gave the set its own green channel number and volume bar, and
we draw them on the set's raster after decoding, so they stay crisp and steady
while the picture under them rolls through snow.

The remote has a few more toys. We transcribed every clip with
[Whisper](https://github.com/openai/whisper) and send the words down line 21 as
roll-up captions, so the CC key switches on the set's caption decoder, which
reads them off the same weak signal as the picture: on the fringe station the
words arrive with holes where parity failed. The power key collapses the scan
into one bright line that fades as the gun cuts off, the way a tube switched off
in the dark. And when the picture acts up, you can whack the set! We made each
whack jolt the yoke and knock a loose part somewhere new, so sometimes it fixes
everything and sometimes it slants the picture, smears the convergence, stains
the colour or starts a bad contact crackling.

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
