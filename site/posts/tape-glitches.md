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

We added two tape effects. Pulled tape splits the picture into strips that slide
sideways, and eaten tape makes slabs of it lean, like a cassette the VCR has
chewed.

## Pulled tape

Pulled tape simulates the tape being pulled while the VCR reads it.

<figure>
<div class="video-frame" style="--video-aspect: 640 / 512">
<video controls playsinline preload="none" aria-label="Girl with a Pearl Earring, broken into horizontal strips that slide apart, curl into each other and settle somewhere new about once a second." poster="/demos/pearl.webp" src="https://myloveydove.com/videoskillet/demos/pearl.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
<figcaption><a href="/app/#set=looseOn:1,loosePull:14,looseAt:0.42,looseUnevenUs:34,chromaGain:1.25,noiseIre:1.5&iurl=https://videoskillet.com/lab/pearl.jpg">Pulled tape</a></figcaption>
</figure>

A VCR records video as diagonal tracks across the tape, and its spinning head
normally follows one track from the top of the picture to the bottom. Pulling
the tape drags the tracks past the head while it reads, so the head crosses
several of them on the way down and gets one strip of the picture from each. In
our version, each track also plays a little early or late. A TV draws a late
line further to the right and an early line further to the left, so the strips
don't line up.

<div class="postPair">
<figure>
<svg viewBox="0 0 372 193" role="img" aria-label="Slanted tracks on a tape. The head follows one track from top to bottom, and the picture comes out whole." style="display:block;width:100%" font-family="system-ui, sans-serif" font-size="14" fill="#a6a6ba">
<clipPath id="tracks-played"><rect x="2" y="26" width="150" height="165"/></clipPath>
<text x="2" y="16">tape tracks</text><text x="180" y="16">picture</text>
<g clip-path="url(#tracks-played)" stroke="#0e0e11" stroke-width="2">
<polygon points="-26,26 -4,26 -34,191 -56,191" fill="#33333f"/>
<polygon points="-4,26 18,26 -12,191 -34,191" fill="#33333f"/>
<polygon points="18,26 40,26 10,191 -12,191" fill="#33333f"/>
<polygon points="40,26 62,26 32,191 10,191" fill="#33333f"/>
<polygon points="62,26 84,26 54,191 32,191" fill="#33333f"/>
<polygon points="84,26 106,26 76,191 54,191" fill="#6fae7f"/>
<polygon points="106,26 128,26 98,191 76,191" fill="#33333f"/>
<polygon points="128,26 150,26 120,191 98,191" fill="#33333f"/>
<polygon points="150,26 172,26 142,191 120,191" fill="#33333f"/>
<polygon points="172,26 194,26 164,191 142,191" fill="#33333f"/>
<polygon points="194,26 216,26 186,191 164,191" fill="#33333f"/>
</g>
<path d="M95 26L66 183" stroke="#fff" stroke-width="3" fill="none"/><circle cx="66" cy="183" r="6" fill="#fff"/>
<rect x="180" y="26" width="190" height="165" fill="#000"/>
<clipPath id="played-0"><rect x="180" y="26" width="190" height="165"/></clipPath><g clip-path="url(#played-0)"><image href="/lab/pearl.jpg" x="157" y="26" width="220" height="165"/></g>
<rect x="168" y="26" width="8" height="165" fill="#6fae7f"/>
</svg>
<figcaption>Normal play: the head (white) stays on one track</figcaption>
</figure>
<figure>
<svg viewBox="0 0 372 193" role="img" aria-label="The same tape, pulled. The head cuts across five tracks, and the picture is five strips, one from each track, pushed left and right of each other." style="display:block;width:100%" font-family="system-ui, sans-serif" font-size="14" fill="#a6a6ba">
<clipPath id="tracks-pulled"><rect x="2" y="26" width="150" height="165"/></clipPath>
<text x="2" y="16">tape tracks</text><text x="180" y="16">picture</text>
<g clip-path="url(#tracks-pulled)" stroke="#0e0e11" stroke-width="2">
<polygon points="-26,26 -4,26 -34,191 -56,191" fill="#33333f"/>
<polygon points="-4,26 18,26 -12,191 -34,191" fill="#33333f"/>
<polygon points="18,26 40,26 10,191 -12,191" fill="#33333f"/>
<polygon points="40,26 62,26 32,191 10,191" fill="#d0704a"/>
<polygon points="62,26 84,26 54,191 32,191" fill="#d6a63f"/>
<polygon points="84,26 106,26 76,191 54,191" fill="#6fae7f"/>
<polygon points="106,26 128,26 98,191 76,191" fill="#4f8fb8"/>
<polygon points="128,26 150,26 120,191 98,191" fill="#9a74bd"/>
<polygon points="150,26 172,26 142,191 120,191" fill="#33333f"/>
<polygon points="172,26 194,26 164,191 142,191" fill="#33333f"/>
<polygon points="194,26 216,26 186,191 164,191" fill="#33333f"/>
</g>
<path d="M40 26L116 183" stroke="#fff" stroke-width="3" fill="none"/><circle cx="116" cy="183" r="6" fill="#fff"/>
<rect x="180" y="26" width="190" height="165" fill="#000"/>
<clipPath id="pulled-0"><rect x="180" y="26" width="190" height="33"/></clipPath><g clip-path="url(#pulled-0)"><image href="/lab/pearl.jpg" x="187" y="26" width="220" height="165"/></g>
<rect x="168" y="26" width="8" height="33" fill="#d0704a"/>
<clipPath id="pulled-1"><rect x="180" y="59" width="190" height="33"/></clipPath><g clip-path="url(#pulled-1)"><image href="/lab/pearl.jpg" x="123" y="26" width="220" height="165"/></g>
<rect x="168" y="59" width="8" height="33" fill="#d6a63f"/>
<clipPath id="pulled-2"><rect x="180" y="92" width="190" height="33"/></clipPath><g clip-path="url(#pulled-2)"><image href="/lab/pearl.jpg" x="157" y="26" width="220" height="165"/></g>
<rect x="168" y="92" width="8" height="33" fill="#6fae7f"/>
<clipPath id="pulled-3"><rect x="180" y="125" width="190" height="33"/></clipPath><g clip-path="url(#pulled-3)"><image href="/lab/pearl.jpg" x="195" y="26" width="220" height="165"/></g>
<rect x="168" y="125" width="8" height="33" fill="#4f8fb8"/>
<clipPath id="pulled-4"><rect x="180" y="158" width="190" height="33"/></clipPath><g clip-path="url(#pulled-4)"><image href="/lab/pearl.jpg" x="131" y="26" width="220" height="165"/></g>
<rect x="168" y="158" width="8" height="33" fill="#9a74bd"/>
</svg>
<figcaption>Pulled: the head crosses five tracks</figcaption>
</figure>
</div>

You can
[open this one in the app](/app/#set=looseOn:1,loosePull:14,looseAt:0.42,looseUnevenUs:34,chromaGain:1.25,noiseIre:1.5&iurl=https://videoskillet.com/lab/pearl.jpg)
and load your own picture under **A**. **Tape pull** sets how thin the strips
are, and **uneven strips** sets how far they slide. The
[lab page](/lab/#story=pulledtape&slip=kick) has a drawing like the one above
that changes as you drag the tape, and it can move the strips on the kick drum
of a song.

### Pulled tape with a bad S-video plug

We also pulled the tape on a picture that already had a bad S-video plug. The
pin that carries brightness barely touches, so the picture is dark and its
colours glow.

<figure>
<div class="video-frame" style="--video-aspect: 640 / 512">
<video controls playsinline preload="none" aria-label="A woman holding a glass orb, in slow motion, in deep red and blue. Her face and hand break into strips that slide apart and come back together." poster="/demos/1-800-s-video.webp" src="https://myloveydove.com/videoskillet/demos/1-800-s-video.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
<figcaption><a href="/app/#preset=sVideoMiswire&set=aChromaPin:0.51,fbMix:0.3,fbZoom:1.004,fbRotateDeg:0.05,fbShiftX:-0.002,chromaGain:3,looseOn:1,looseAt:0.42,loosePull:6,looseUnevenUs:13&vurl=https://myloveydove.com/videoskillet/sources/artifacts-fashion-film-orb.webm">Pulled tape through a bad S-video plug</a></figcaption>
</figure>

## Eaten tape

A chewed tape is creased, and the creases stick to the spinning drum that holds
the heads, then jump free. While the tape sticks, each line is a little more
early or late than the one above it, so that part of the picture leans.

<figure>
<div class="video-frame" style="--video-aspect: 754 / 480">
<video controls playsinline preload="none" aria-label="A woman in a red top in a forest, in slow motion. The picture is sheared into slabs that lean different ways, so her face, hands and top no longer line up." poster="/blog/tape-eaten-poster.webp" src="https://myloveydove.com/videoskillet/blog/tape-eaten.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
<figcaption><a href="/app/#preset=eatenTape&vurl=https://myloveydove.com/videoskillet/sources/forest-red-top.webm">Eaten tape, in slow motion</a></figcaption>
</figure>

Eaten tape is a preset in the app, and you can also
[try it in the lab](/lab/#story=stack&preset=eaten).

_Painting:
[Girl with a Pearl Earring](https://commons.wikimedia.org/wiki/File:1665_Girl_with_a_Pearl_Earring.jpg)
by Johannes Vermeer (public domain). Footage:
[Mila Azul - Forest and Lido](https://commons.wikimedia.org/wiki/File:Mila_Azul_-_Forest_and_Lido.webm)
by Luther Photography and
[ARTIFACTS - Fashion Film](https://commons.wikimedia.org/wiki/File:ARTIFACTS_-_Fashion_Film.webm)
by Tiffany Frances (both CC BY 3.0)._
