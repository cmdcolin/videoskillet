---
title: 'Two new tape glitches: pulled tape and eaten tape'
date: 2026-12-28
summary:
  'We added two tape effects. Pulled tape splits the picture into strips that
  slide sideways, and eaten tape looks like a cassette the VCR has chewed.'
image: /demos/pearl.webp
imageAlt:
  'Girl with a Pearl Earring in her own blue and gold, her face and headscarf
  pulled apart into strips that curl into one another.'
look: '#set=looseOn:1,loosePull:14,looseAt:0.42,looseUnevenUs:34,chromaGain:1.25,noiseIre:1.5&iurl=https://videoskillet.com/lab/pearl.jpg'
---

We added two new tape effects. The first is pulled tape, which simulates the
tape being pulled while the VCR reads it.

A VCR records video as diagonal tracks across the tape, and its spinning head
normally follows one track from the top of the picture to the bottom. When the
tape is pulled, the head crosses several tracks on the way down, so the picture
is made of a strip from each one. We also start each track at a different time.
A TV draws a line further to the right when it starts late, so the strips don't
line up.

<figure>
<div class="video-frame" style="--video-aspect: 640 / 512">
<video controls playsinline preload="none" aria-label="Girl with a Pearl Earring, broken into horizontal strips that slide apart, curl into each other and settle somewhere new about once a second." poster="/demos/pearl.webp" src="https://myloveydove.com/videoskillet/demos/pearl.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
<figcaption><a href="/app/#set=looseOn:1,loosePull:14,looseAt:0.42,looseUnevenUs:34,chromaGain:1.25,noiseIre:1.5&iurl=https://videoskillet.com/lab/pearl.jpg">Pulled tape</a></figcaption>
</figure>

You can
[open this one in the app](/app/#set=looseOn:1,loosePull:14,looseAt:0.42,looseUnevenUs:34,chromaGain:1.25,noiseIre:1.5&iurl=https://videoskillet.com/lab/pearl.jpg)
and load your own picture under **A**. **Tape pull** sets how thin the strips
are, and **uneven strips** sets how far they slide. On the
[lab page](/lab/#story=pulledtape&slip=kick) you can also make the strips move
on the kick drum of a song.

## Eaten tape

Eaten tape simulates a cassette that the VCR has chewed. The creases stick to
the spinning drum that holds the heads, then jump free. While the tape sticks,
each line comes in a little further out of time than the one above it, so that
section of the picture leans. It is a preset in the app, and you can also
[try it in the lab](/lab/#story=stack&preset=eaten).

<figure>
<div class="video-frame" style="--video-aspect: 754 / 480">
<video controls playsinline preload="none" aria-label="A woman in a red top in a forest, in slow motion. The picture is sheared into slabs that lean different ways, so her face, hands and top no longer line up." poster="/blog/tape-eaten-poster.webp" src="https://myloveydove.com/videoskillet/blog/tape-eaten.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
<figcaption><a href="/app/#preset=eatenTape&vurl=https://myloveydove.com/videoskillet/sources/forest-red-top.webm">Eaten tape, in slow motion</a></figcaption>
</figure>

_Painting:
[Girl with a Pearl Earring](https://commons.wikimedia.org/wiki/File:1665_Girl_with_a_Pearl_Earring.jpg)
by Johannes Vermeer (public domain). Footage:
[Mila Azul - Forest and Lido](https://commons.wikimedia.org/wiki/File:Mila_Azul_-_Forest_and_Lido.webm)
by Luther Photography (CC BY 3.0)._
