---
title: Audio-reactive glitches
date: 2026-12-12
summary:
  We wired sound into our simulated TV. Play a track, talk into the mic or share
  a tab, and every kick drum slams the picture, then it snaps back.
image: /blog/audio-smack-carousel-poster.webp
imageAlt:
  A woman on a night carousel in hot red and gold, the edge of the frame torn
  into a wavy black band by a kick drum.
look: '#vurl=https://myloveydove.com/videoskillet/sources/paris-carousel.webm&preset=bassSmack&set=chromaGain:1.7,crtSat:1.4'
---

We wired sound into our simulated TV, so every kick drum slams the picture and
it snaps back between beats!
[Try bass smack on a night carousel](/app/#vurl=https://myloveydove.com/videoskillet/sources/paris-carousel.webm&preset=bassSmack&set=chromaGain:1.7,crtSat:1.4),
then pick a sound under **♪** on the **Audio** stage.

Press play on the clips below to hear what drives them. We made three loops for
this post, and you can download them and play them into the app with **File…**:
[techno](https://myloveydove.com/videoskillet/blog/audio-track-techno.mp3),
[breakbeat](https://myloveydove.com/videoskillet/blog/audio-track-breaks.mp3)
and
[sub drops](https://myloveydove.com/videoskillet/blog/audio-track-subdrops.mp3).

## The kick hits the power supply

We let the bass load the picture tube's high-voltage supply, the way a circuit
bender clips a wire from an amplifier onto a TV's board. On each kick the supply
dips, the scan shrinks and the picture folds inward, and the same kick knocks
the vertical and horizontal hold loose, so the frame lurches and tears. Between
kicks the tube sits nearly still, which is what makes the hit land. The **bass
smack** preset sets **bass → HV sag**, **audio into HV tank**, **bass → vertical
hold** and **level → horizontal hold** together.

<div class="postPair">
<figure>
<div class="video-frame" style="--video-aspect: 754 / 480">
<video controls playsinline preload="none" aria-label="A woman on a night carousel in red and gold. She holds still between kicks, and on each kick the frame folds into wavy ribbons and rolls, then snaps back." poster="/blog/audio-smack-carousel-poster.webp" src="https://myloveydove.com/videoskillet/blog/audio-smack-carousel.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
<figcaption><a href="/app/#vurl=https://myloveydove.com/videoskillet/sources/paris-carousel.webm&preset=bassSmack&set=chromaGain:1.7,crtSat:1.4">Bass smack, techno</a></figcaption>
</figure>
<figure>
<div class="video-frame" style="--video-aspect: 754 / 480">
<video controls playsinline preload="none" aria-label="A woman laughing in a red phone box. Each breakbeat hit bends the box into curves and rolls the frame, and she snaps back between hits." poster="/blog/audio-smack-phonebox-poster.webp" src="https://myloveydove.com/videoskillet/blog/audio-smack-phonebox.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
<figcaption><a href="/app/#vurl=https://myloveydove.com/videoskillet/sources/fashion-film-phone-box.webm&preset=bassSmack&set=chromaGain:1.6,crtSat:1.3">Bass smack, breakbeat</a></figcaption>
</figure>
</div>

## The kick in a feedback loop

We gave the modulation bay a sound source called **audio hit**, which jumps on
each kick and dies away in about a fifth of a second. Patch it onto any slider
and that control punches on the beat. We put it on the
[ring modulator](https://en.wikipedia.org/wiki/Ring_modulation) in a camera
loop, so each kick turns the echoes of a woman walking by the Seine into hot
ring-mod colour while the frame lurches. We also put it on the hue of the
keyer's frame store, so every copy of the gymnast's ribbon that the store keeps
takes the colour of the kick it landed on.

<div class="postPair">
<figure>
<div class="video-frame" style="--video-aspect: 754 / 480">
<video controls playsinline preload="none" aria-label="A woman walking along the Seine at night, trailing warm echoes. On each kick the echoes flare into ring-modulated colour and the frame folds sideways." poster="/blog/audio-beatring-hot-poster.webp" src="https://myloveydove.com/videoskillet/blog/audio-beatring-hot.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
<figcaption><a href="/app/#vurl=https://myloveydove.com/videoskillet/sources/paris-night-portrait.webm&set=cfbMix:0.72,cfbGain:1.02,cfbDelayUs:0.419,cfbFraming:1,cfbLines:3,cfbTrail:0.6,chromaGain:2,crtSat:1.4,cfbGenlock:1,audioRoll:5,audioSagUs:24,hvRing:0.5&mod=cfbRing:hit:1:0.8">Kick → camera loop ring mod</a></figcaption>
</figure>
<figure>
<div class="video-frame" style="--video-aspect: 754 / 480">
<video controls playsinline preload="none" aria-label="A ribbon gymnast over a carousel, her ribbon leaving a pile of fading copies, each a different colour, the colour jumping on every kick." poster="/blog/audio-zebratrain-kick-poster.webp" src="https://myloveydove.com/videoskillet/blog/audio-zebratrain-kick.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
<figcaption><a href="/app/#vurl=https://myloveydove.com/videoskillet/sources/paris-carousel.webm&vurlb=https://myloveydove.com/videoskillet/sources/ribbon-gymnast-alpha.webm&set=bGain:1,bGenlock:1,bKey:1,bKeySource:1,bKeyFill:2,bKeyFillFraming:1,bKeyFillMixA:0.05,bKeyFillHueDeg:30,cfbHold:3,chromaGain:1.5,crtSat:1.3,noiseIre:2,audioSagUs:30,hvRing:0.6&mod=bKeyFillHueDeg:hit:1:0.8">Kick → keyer store hue</a></figcaption>
</figure>
</div>

## The kick on a video synth

We patched audio hit onto our video synth's sync output, which subtracts a
drifting circle from the phone box's video signal. Between kicks the circle
stays shallow and the TV holds lock. On each kick the circle pushes the picture
down into the sync level, the TV reads it as sync pulses, and the picture tears
into a zigzag before it recovers.

<figure>
<div class="video-frame" style="--video-aspect: 754 / 480">
<video controls playsinline preload="none" aria-label="A woman on the phone in a phone box, steady between kicks. On each kick the picture tears into bright zigzags and snaps back." poster="/blog/audio-iris-hard-poster.webp" src="https://myloveydove.com/videoskillet/blog/audio-iris-hard.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
<figcaption><a href="/app/#vurl=https://myloveydove.com/videoskillet/sources/fashion-film-phone-box.webm&set=synthAHz:0.4,synthDriftPct:6,synthJitterUs:3,synthBSrc:2,synthShapeSize:1.4,synthDirt:1,synthSyncIre:4,synthShape:0,synthMix:3,chromaGain:2.2,syncSlicer:2,noiseIre:1.2,crtSat:1.3,cfbMix:0.88,cfbGain:1.02,cfbDelayUs:0.419,cfbLines:2,cfbReturn:1,cfbGenlock:1&mod=cfbDelayUs:lorenz:0.3:0.0006,synthSyncIre:hit:1:0.9">Kick → synth sync</a></figcaption>
</figure>

## Every way in

These are the other routings on the **Audio** stage, each one a point in the
receiver that the sound gets into:

- **waveform into deflection** pushes each scan line sideways by its audio
  sample, so
  [the phone box bends into the shape of each kick](/app/#vurl=https://myloveydove.com/videoskillet/sources/fashion-film-phone-box.webm&set=audioBendUs:20).
- **waveform into hue** drives the
  [colour reference oscillator](https://en.wikipedia.org/wiki/Colorburst), the
  crystal the set compares the colour signal against, so
  [the colours wash round the wheel](/app/#vurl=https://myloveydove.com/videoskillet/sources/paris-carousel.webm&set=audioHueDeg:180,chromaGain:1.5).
- **audio into video in** works like a sound cable plugged into a yellow video
  jack, so
  [the loudest hits land on the sync pulses and black out bands of jellyfish](/app/#vurl=https://myloveydove.com/videoskillet/sources/jellyfish-genoa.webm&set=audioIre:90).
- **audio level** in the modulation bay follows how loud the sound is, for
  slower swells than audio hit.

## Getting sound in

Pick the source under **♪** on the **Audio** stage: **Microphone** for the room,
**File…** for a track, **Video** for the clip's own soundtrack, or **System
audio** for a tab or a whole screen in Chrome and Edge. Firefox and Safari share
no sound with a page, so in those browsers you make a loopback device that turns
what your computer plays into a microphone.
[Our FAQ shows how](/guide/faq/#how-do-i-drive-it-with-sound-from-youtube-or-another-tab)
on Linux, macOS and Windows. Pick the loopback from the **input device** menu
under **♪**, and YouTube in another tab drives the picture. Whatever drives the
picture goes into your recording too, so a take keeps its soundtrack.

We also built a story in [the lab](/lab/#story=warble) about a cheap TV whose
sound amplifier shares its power supply with the scan circuits. Turn up a techno
loop and its kick drums make the picture swell and bend. Switch to a regulated
supply and the picture holds still.

_We made the three music loops ourselves. Footage:
[Gloria Sol in Paris by night](https://commons.wikimedia.org/wiki/File:Gloria_Sol_in_Paris_by_night.webm)
by Fred's Angels (CC BY 3.0),
[Debora Fantini (Fashion Film)](<https://commons.wikimedia.org/wiki/File:Debora_Fantini_(Fashion_Film).webm>)
by Say Goodnight Films (CC BY 3.0),
[Varvara FILIOU (GRE) ribbon - 2016 Thiais trainings](<https://commons.wikimedia.org/wiki/File:Varvara_FILIOU_(GRE)_ribbon_-_2016_Thiais_trainings.webm>)
by thelegendofNeshka (CC BY 3.0) and
[Jellyfish at the Aquarium of Genoa](https://commons.wikimedia.org/wiki/File:Jellyfish_at_the_Aquarium_of_Genoa.ogv)
by Superchilum (CC BY-SA 4.0). We cut the gymnast out of her background._
