---
title: A more realistic scrambled channel
date: 2026-10-15
summary:
  We reworked the scrambled channel preset so the picture tears like a premium
  channel with no decoder, and the colour floods, bands and drops out.
image: /blog/scramble-phonebox-poster.webp
imageAlt:
  A woman laughing in a phone box, torn into wavy bands of green, magenta and
  blue by the scrambled channel.
look: '#preset=scrambledChannel&set=scramble:0.7,scrambleMode:0,chromaGain:1.8&iurl=https://upload.wikimedia.org/wikipedia/commons/f/f9/%D7%A7%D7%98%D7%9C%D7%95%D7%92_1984_-_1.jpg'
---

We rebuilt the scrambled channel so it looks like a real 1980s premium channel
with no decoder!
[Try it on a phone box](/app/#vurl=https://myloveydove.com/videoskillet/sources/fashion-film-phone-box.webm&preset=scrambledChannel&set=scramble:0.7,scrambleMode:0,chromaGain:1.8,humMod:0.3),
or
[turbo sync loss](/app/#preset=turboSyncLoss&iurl=https://upload.wikimedia.org/wikipedia/commons/f/f9/%D7%A7%D7%98%D7%9C%D7%95%D7%92_1984_-_1.jpg)
for a harder slide.

<figure>
<a href="/app/#vurl=https://myloveydove.com/videoskillet/sources/fashion-film-phone-box.webm&preset=scrambledChannel&set=scramble:0.7,scrambleMode:0,chromaGain:1.8,humMod:0.3"><video autoplay muted loop playsinline aria-label="A woman laughing in a red phone box, the picture torn into wavy slabs that flood green, magenta and blue." poster="/blog/scramble-phonebox-poster.webp" src="https://myloveydove.com/videoskillet/blog/scramble-phonebox.mp4"></video></a>
<figcaption>Scrambled channel</figcaption>
</figure>

We simulated the scrambling that
[Jerrold](https://en.wikipedia.org/wiki/Jerrold_Electronics) and
[General Instrument](https://en.wikipedia.org/wiki/General_Instrument) built
into cable head-ends: they turned the sync pulses down, so the TV loses its
place and its colour reference, and the colour floods in bands.

![The same model with the cape torn into wavy slabs, the cape pink, the wall behind her bright green and a band of red across her legs.](/blog/scramble-colour-loops.webp)

## The box on a weak signal

The descrambler box took its timing from pulses on the channel's weak sound
carrier, so on a weak signal it misses some and leaves those lines scrambled.
Try
[Foghorn](/app/#set=scramble:1,scrambleMode:3,decoderDb:10,rfSnow:0.14,hHold:0.08,syncSlicer:2,agc:1,chromaGain:1.5,crtSat:1.4,noiseIre:2,hDetuneHz:4,hvSagUs:14,hvRing:0.2,afpcLagLines:40,humMod:0.3,scDetuneKHz:0.06,burstLock:0.3,accLagLines:30,matrixClip:1,ghostGain:0.1,ghostDelayUs:1.2&mod=rfSnow:lorenz:0.15:0.12,hDetuneHz:lorenz:0.25:0.0015,hvSagUs:lorenz:0.15:0.05&iurl=https://upload.wikimedia.org/wikipedia/commons/4/40/Pink_sunglasses_on_swimsuit_model_%286080359110%29.jpg).

<figure>
<a href="/app/#set=scramble:1,scrambleMode:3,decoderDb:10,rfSnow:0.14,hHold:0.08,syncSlicer:2,agc:1,chromaGain:1.5,crtSat:1.4,noiseIre:2,hDetuneHz:4,hvSagUs:14,hvRing:0.2,afpcLagLines:40,humMod:0.3,scDetuneKHz:0.06,burstLock:0.3,accLagLines:30,matrixClip:1,ghostGain:0.1,ghostDelayUs:1.2&mod=rfSnow:lorenz:0.15:0.12,hDetuneHz:lorenz:0.25:0.0015,hvSagUs:lorenz:0.15:0.05&iurl=https://upload.wikimedia.org/wikipedia/commons/4/40/Pink_sunglasses_on_swimsuit_model_%286080359110%29.jpg"><video style="aspect-ratio: 754 / 480; object-fit: cover; margin: 0; width: 100%;" autoplay muted loop playsinline aria-label="A smiling woman in sunglasses, her face sweeping through magenta, blue and green, cut by grey streaks, with the right edge of the picture tearing and bending." poster="/blog/descrambler-foghorn-poster.webp" src="https://myloveydove.com/videoskillet/blog/descrambler-foghorn.mp4"></video></a>
</figure>

<figure>
<video style="aspect-ratio: 752 / 480; object-fit: cover; margin: 0; width: 100%;" autoplay muted loop playsinline aria-label="The right half of the sunglasses picture, twice, side by side. On the left the black band at the torn edge is solid and its edge is smooth. On the right the same band is combed with light grey lines and its edge is ragged." poster="/blog/descrambler-missed-pulses-poster.webp" src="https://myloveydove.com/videoskillet/blog/descrambler-missed-pulses.mp4"></video>
<figcaption>The right half of the same Foghorn take, twice. On the left we made the box hear every pulse. On the right it misses them as it does in Foghorn, and the lines it misses comb through the black band.</figcaption>
</figure>

_Photos from Wikimedia Commons:
[Tami Ben Ami in Gottex](<https://commons.wikimedia.org/wiki/File:Flickr_-_Government_Press_Office_(GPO)_-_Tami_Ben_Ami_in_a_Gottex_Bathing_Suit.jpg>)
by Yaakov Saar for the Israeli Government Press Office, 1980 (CC BY-SA 3.0), and
[Pink sunglasses on swimsuit model](<https://commons.wikimedia.org/wiki/File:Pink_sunglasses_on_swimsuit_model_(6080359110).jpg>)
by Michael Dorausch (CC BY-SA 2.0); our stills and clips of them are under the
same licences. The phone box is
[Debora Fantini (Fashion Film)](<https://commons.wikimedia.org/wiki/File:Debora_Fantini_(Fashion_Film).webm>)
by Say Goodnight Films (CC BY 3.0)._
