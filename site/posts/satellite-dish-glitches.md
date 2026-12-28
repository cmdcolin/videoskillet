---
title: Satellite dish glitches
date: 2026-12-28
draft: true
summary:
  'We built a satellite dish you can knock off its satellite, and it breaks up
  the brightest parts of the picture into coloured static.'
image: /blog/dish-earth-poster.webp
imageAlt:
  'An astronaut floats over a bright cyan Earth that is breaking up into short
  dashes of coloured static, and so is his white suit.'
look: '#set=dishOn:1,hHold:0.25,hvRing:0.6,hvSagUs:5,abl:0.6,agc:0.6,dishOffMHz:2.6,dishSnow:0.2,chromaGain:1.3&mod=dishOffMHz:sine:0.2:0.055&iurl=https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/Bruce_McCandless_II_during_EVA_in_1984.jpg/1280px-Bruce_McCandless_II_during_EVA_in_1984.jpg'
---

We built a satellite dish you can [knock off its satellite](/lab/#story=dish),
so the brightest parts of the picture break up into coloured static! We tried it
on two astronauts first.

<figure>
<div class="video-frame" style="--video-aspect: 754 / 480">
<video controls playsinline preload="none" aria-label="An astronaut floats over the Earth. The Earth turns from violet to cyan and breaks up into dashes of coloured static along with his white suit, then clears." poster="/blog/dish-earth-poster.webp" src="https://myloveydove.com/videoskillet/blog/dish-earth.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
<figcaption><a href="/app/#set=dishOn:1,hHold:0.25,hvRing:0.6,hvSagUs:5,abl:0.6,agc:0.6,dishOffMHz:2.6,dishSnow:0.2,chromaGain:1.3&mod=dishOffMHz:sine:0.2:0.055&iurl=https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/Bruce_McCandless_II_during_EVA_in_1984.jpg/1280px-Bruce_McCandless_II_during_EVA_in_1984.jpg">Bruce McCandless floats free in 1984, and the static goes for his suit and the Earth</a></figcaption>
</figure>

<figure>
<div class="video-frame" style="--video-aspect: 754 / 480">
<video controls playsinline preload="none" aria-label="Buzz Aldrin stands on the Moon. The bright ground around him breaks up into coloured static while his long shadow stays dark and clean, then the ground comes back." poster="/blog/dish-moon-poster.webp" src="https://myloveydove.com/videoskillet/blog/dish-moon.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
<figcaption><a href="/app/#set=dishOn:1,hHold:0.25,hvRing:0.6,hvSagUs:5,abl:0.6,agc:0.6,dishOffMHz:2.3,dishSnow:0.25,chromaGain:1.4&mod=dishOffMHz:sine:0.2:0.055&iurl=https://videoskillet.com/blog/aldrin-moon.jpg">Buzz Aldrin on the Moon in 1969: the ground boils, and his shadow stays clean</a></figcaption>
</figure>

Analog satellite TV came down as FM, like a radio station. Tune a little to one
side and you lose the bright parts. Tune to the other and you lose the dark
parts, along with the pulses that hold the picture still, so
[the picture rolls](/app/#set=dishOn:1,hHold:0.25,hvRing:0.6,hvSagUs:5,abl:0.6,agc:0.6,dishOffMHz:-3,dishSnow:0.3,timeScale:0.2&iurl=https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/Bruce_McCandless_II_during_EVA_in_1984.jpg/1280px-Bruce_McCandless_II_during_EVA_in_1984.jpg).

_Pictures:
[Bruce McCandless II during EVA in 1984](https://commons.wikimedia.org/wiki/File:Bruce_McCandless_II_during_EVA_in_1984.jpg)
by NASA and
[Aldrin Apollo 11](https://commons.wikimedia.org/wiki/File:Aldrin_Apollo_11.jpg)
by Neil Armstrong, NASA (both public domain)._
