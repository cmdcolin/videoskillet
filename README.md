# videoskillet <img src="public/favicon.svg" alt="videoskillet logo" height="48" />

Tasty WebGPU signal-level analog video emulation. It literally emulates and
glitches NTSC signal data, so the results are quite realistic.

### Live app!

TLDR go here! https://videoskillet.com/

and it works on mobile! tested on Google Pixel with Chrome

## The signal path

**This is the thing to click.** The map sits in the sidebar under the presets,
and nearly every control in the app is behind one of its boxes — click a stage
and that stage's controls open underneath it.

![The app window with the signal path map boxed in red in the sidebar and enlarged over the picture: SOURCE A and SOURCE B into MIX, then CHANNEL, RECEIVER and SCREEN, with camera and mixer returns arching back over the trunk, and AUDIO and VIEW hanging below](docs/img/signal-path-callout.jpg)

## Features

- True composite signal emulation in WebGPU compute shaders. This is the
  headline feature!
- Dirty video mix or genlocked (clean) video mixing of two sources
- Video feedback effects including hardware mixer, camera-pointed-at-tv style
  feedback
- Lots of 'faults' like loose cable, bad receiver, inverted polarity, bad ground
- All settings can be modulated (e.g. with LFO or audio / bass hit reactivity)
- [MIDI](docs/MIDI.md) controller support via WebMIDI — map different knobs to
  settings
- Easy-to-use "randomize" buttons, and settings 'morph' over N seconds for
  smooth transitions
- Has the spirit of [video toaster](https://en.wikipedia.org/wiki/Video_Toaster)
  inside of it, being related to kitchen appliances
- Mix your own videos, webcam, static, NTSC color bars, or random
  archive.org/wiki commons videos
- Supports live youtube mixing, but you have to download our
  [command line](docs/CLI.md) tool with yt-dlp
- Also renders videos entirely offline via [command line](docs/CLI.md)
- Claude Code can interact with the webapp e.g.
  [Automate it with an agent](https://videoskillet.com/blog/ai-agents-and-developers/)

## Docs

Using videoskillet:

- [Blog](https://videoskillet.com/blog/)
- [Main docs website](https://videoskillet.com/guide/)
- [Comparison with other tools](docs/COMPARISON.md)
- [URL params](public/llms.txt)

The UI is quite complex but agent's can use it effectively. Try just telling
your claude code to launch videoskill.com/app and make some glitches, it'll do
stuff for you

## Offline rendering/CLI:

The app is primarily this sort of realtime live VJ style webapp, but the CLI
allows you to record videos statically. Also it has the `videoskillet serve`
subcommand, which hosts the app on your own machine instead of from website, and
has yt-dlp integration to let you paste youtube on the fly (live webapp doesn't
have yt-dlp concept...running pnpm dev server also has yt-dlp integration) See
[CLI](docs/CLI.md)

## Gallery

Each tile opens that preset in the app.

<table>
  <tr>
    <td align="center"><a href="https://videoskillet.com/app/#set=looseOn:1,loosePull:14,looseAt:0.42,looseUnevenUs:34,chromaGain:1.25,noiseIre:1.5&amp;iurl=https://videoskillet.com/lab/pearl.jpg"><img src="public/demos/pearl.webp" alt="The tape pulled past the heads on a deck, so one sweep crosses fourteen tracks and each strip of the picture comes off a different one. Every track starts at a place of its own, holds it for about a second and slips to another, and the deck takes a few lines to swing from one to the next, so Vermeer's Girl with a Pearl Earring comes apart into strips that curl into each other. They move by whole cycles of the colour signal, so her colours hold. Painting by Johannes Vermeer (public domain)." width="200" /><br />Pearl</a></td>
    <td align="center"><a href="https://videoskillet.com/app/#set=chromaGain:2.2,killThresh:0,accLagLines:30,afpcLagLines:40,hHold:0.08,syncSlicer:2,hvSagUs:20,abl:0.6,noiseIre:2,agc:0.7,crtSat:1.4,aConnector:0.85,aConnectorMode:1&amp;iurl=https://videoskillet.com/lab/pictures/mucha.jpg"><img src="public/demos/mucha.webp" alt="A composite plug loose in its jack, with the outer shell losing contact. The shell is the signal's ground, so bands of lines pick up mains hum each time it lets go and their brightness jumps. The set's weak high-voltage supply gives under each jump and drags those lines sideways. Poster for F. Champenois by Alphonse Mucha (public domain)." width="200" /><br />Mucha</a></td>
    <td align="center"><a href="https://videoskillet.com/app/#preset=flipChain&amp;set=cfbServoUs:4,cfbLines:2,cfbGain:-1.3,chromaGain:1.6,clipHz:1.8,clipPoint:2,clipBite:1,clipDwellMs:250,clipChatter:0.6&amp;mod=cfbServoUs:triangle:0.75:0.035&amp;vurl=https://myloveydove.com/videoskillet/sources/jellyfish-genoa.webm"><img src="public/demos/zebrabell.webp" alt="The mixer loop keyed on brightness and run below zero, so each lap of the lit jellyfish comes back inverted against the one before it. The loop's delay is pulled by the video it carries, and the amount of pull sweeps up and down, so the striped copies break into fine static and re-form. A paperclip touching the picture tube's high-voltage supply at irregular moments rings the picture into zigzags. Clip from Jellyfish at the Aquarium of Genoa by Superchilum (CC BY-SA 4.0)." width="200" /><br />Zebrabell</a></td>
    <td align="center"><a href="https://videoskillet.com/app/#iurl=https://thumb.wikimedia.org/wikipedia/commons/thumb/d/de/Abandoned_grand_piano_-_Abandoned_Ballroom_%286%29.jpg/1280px-Abandoned_grand_piano_-_Abandoned_Ballroom_%286%29.jpg&amp;vurlb=https://upload.wikimedia.org/wikipedia/commons/transcoded/1/14/HD_video_of_a_Chicken_fillet_roll_-_rotating_green_screen_alan_butler.webm/HD_video_of_a_Chicken_fillet_roll_-_rotating_green_screen_alan_butler.webm.480p.vp9.webm&amp;set=chromaGain:1.3,crtSat:1.2,bGain:1,bGenlock:1,bKey:1,bKeyAcceptDeg:45,bKeyClip:0.05,bKeySpill:0.6,bKeyFill:2,cfbHold:5,bKeyFillHueDeg:30"><img src="public/demos/sandwich-seance.webp" alt="A chicken fillet roll turning on a green screen, keyed over an abandoned ballroom. The keyer fills the green from the mixer's frame store, which records every fifth frame, and a hue trim on the store's output turns each generation of copies 30° further round the colour wheel, so a disc of rainbow copies spreads behind the roll. Clip from HD video of a Chicken fillet roll by Alan Butler (CC0). Photograph Abandoned grand piano by Jan Bommes (CC BY 2.0)." width="200" /><br />Sandwich séance</a></td>
  </tr>
  <tr>
    <td align="center"><a href="https://videoskillet.com/app/?p=zD.GNADE4QCRYQDAJgfANYEAvAlAOQBFNwBAdAFL0AIBCKcvgE&amp;mod=&amp;srcb=none"><img src="public/demos/rainborb.webp" alt="A camera loop just over unity, turned 1.5° a lap, with the iris hunting." width="200" /><br />Rainborb</a></td>
    <td align="center"><a href="https://videoskillet.com/app/#preset=sVideoMiswire&amp;set=aChromaPin:0.51,fbMix:0.3,fbZoom:1.004,fbRotateDeg:0.05,fbShiftX:-0.002,chromaGain:3,looseOn:1,looseAt:0.42,loosePull:6,looseUnevenUs:13&amp;vurl=https://myloveydove.com/videoskillet/sources/artifacts-fashion-film-orb.webm"><img src="public/demos/1-800-s-video.webp" alt="An S-video lead pushed into a composite jack, with the chroma pin making good contact and the luma pin a poor one, watched by a camera pointed at the screen. Less than half of the luma and the sync arrive, so the picture is dark and the colour, turned up at the set, glows over it. The sync tips that arrive are shallow but still deep enough for the set to find the field sync, so the picture stays upright. The clip is on a tape pulled past the heads by hand, so the woman holding the glass orb breaks into strips that start at different places along the line. Slowed down from ARTIFACTS by Tiffany Frances (CC BY 3.0)." width="200" /><br />1-800-s-video</a></td>
    <td align="center"><a href="https://videoskillet.com/app/#set=chromaGain:2.62,noiseIre:5.9,rfMistuneMHz:0.39,fbMix:0.34,fbZoom:1.028,fbGain:1.096,fbBlack:0.045,cfbMix:1,cfbGain:-1.22,cfbDelayUs:5,cfbLines:60,cfbKey:1,cfbKeyLevel:53,cfbKeySoft:10,cfbKeyExt:1,cfbRing:1,cfbGenlock:1,phosphor:0.1603,timeScale:0.45&amp;mod=&amp;iurl=https://videoskillet.com/lab/pictures/christus-wide.jpg"><img src="public/demos/petrus-christus.webp" alt="The mixer's output fed back into itself upside down, 60 lines on, and keyed on the brightness of the live picture. Only her pale skin is bright enough to open the key, so the loop cancels it and leaves the eyes, nose and lips, while the dark hood and the wall stay as they were. Portrait of a Young Girl by Petrus Christus (public domain)." width="200" /><br />Petrus Christus</a></td>
    <td align="center"><a href="https://videoskillet.com/app/?p=ne.KsgBFDQOGAGgAQDgAwJ4BvABIaQBBYAKAbAJOHgsgJMC5QGQAw&amp;mod=&amp;srcb=ia-random&amp;iurl=https:%2F%2Fthumb.wikimedia.org%2Fwikipedia%2Fcommons%2Fthumb%2Fb%2Fb4%2F20250724_mallard_duckling_wethersfield_cove_PD201227.jpg%2F1280px-20250724_mallard_duckling_wethersfield_cove_PD201227.jpg%3Futm_source%3Dcommons.wikimedia.org%26utm_campaign%3Dimageinfo%26utm_content%3Dthumbnail"><img src="public/demos/laser-duck.webp" alt="Arcs striking the picture at 120 IRE while the supply sags 5µs." width="200" /><br />Laser duck</a></td>
  </tr>
  <tr>
    <td align="center"><a href="https://videoskillet.com/app/?p=Nj.FJADAMACAuQDNVAImAIAUALIARaQAwoUAIABANQDApQBAHgARAniAQECCVQk5gMAqAEAqAYAgJ9JA8gB&amp;mod=&amp;srcb=tv+static"><img src="public/demos/chaos-black-and-white-feedback.webp" alt="The mixer loop run at negative gain and inverted, on a channel tuned 0.2 MHz off its carrier." width="200" /><br />Chaos black and white feedback</a></td>
    <td align="center"><a href="https://videoskillet.com/app/?p=A7.BGgTjAk1NCPEAQCQIACkBgBMAZwhAVwAkAEAHADMARCQAwDQAwDAWwAMAJADANgDAIABAkAA0AEAiAEAwIkBAJADJEAIBCKgnAEfBACgAwCcAQmQAw&amp;mod=&amp;vurl=https://upload.wikimedia.org/wikipedia/commons/6/6b/Gillette_Super-Speed_TV_commercial_with_Pee_Wee_Reese_circa_1956.webm&amp;srcb=tv+static&amp;speeda=0.39"><img src="public/demos/wonkitize-me.webp" alt="A composite loop 2.9µs long, ringing at 0.8 MHz, closed over an archive film." width="200" /><br />Wonkitize me</a></td>
    <td align="center"><a href="https://videoskillet.com/app/?p=3t.GKwxE4gDRYQDAMQfANADAqwiFZADALgDAJg1AAwAkAMAtAQAfAXQbwC0AiRACAQirGwroAE&amp;mod=&amp;srcb=none"><img src="public/demos/i-can-t-believe-it-s-not-analog-butter.webp" alt="Chroma gain at sixteen times, the loop delayed 1.7µs and pulled off its timebase." width="200" /><br />I can't believe it's not analog butter</a></td>
    <td align="center"><a href="https://videoskillet.com/app/?p=je.CoDoBwEEAbAEAKwCAfABAKCZAgXgAw2IIwSIAyFYBrAKEjwGmAEEuB4ZVADsBgr4OiSMCQDEAQDgAgAkAUQEBAAQA9wCAMXBAgCJngIAlf4DAI3tAw&amp;mod=bendUs:lorenz:0.390279:0.27759,hvRing:sine:0.037599:0.090209&amp;srcb=synth&amp;src=sweep"><img src="public/demos/wiggity.webp" alt="A 32 kHz oscillator laid over the picture, with the deflection bent by a Lorenz attractor." width="200" /><br />Wiggity</a></td>
  </tr>
  <tr>
    <td align="center"><a href="https://videoskillet.com/app/#set=demodMHz:0.45,chromaGain:3,killThresh:0,hHold:0.25,syncSlicer:1,hvSagUs:14,hvRing:0.6,abl:0.6,lumaMHz:2.6,dishOn:1,dishOffMHz:3.6,dishSnow:0.3,noiseIre:3,agc:0.25,colorUnderMix:1,chromaNoiseIre:7,underJitterDeg:5,dropoutRate:8,dropoutLenUs:9,headSwitchNoise:0.8,headSwitchShiftUs:1.5,tbWowNs:500,tbStickNs:4500,fbMix:0.72,fbZoom:1.02,fbRotateDeg:3,fbGain:1.12,fbFocus:0.3,fbVign:0.4,fbBlack:0.05,fbKnee:0.6,fbLag:0.5,fbComet:0.5,fbHalo:1.6,fbHaloPx:18,crtSat:1.3,crtBloom:0.5,crtHalation:0.4,aGain:0.25,bGain:1.3,bGenlock:1,bKey:1,bKeyHueDeg:252,bKeySpill:0.8,bKeyEdge:1,bKeyEdgeY:0.7,bKeyEdgeHueDeg:167,bKeyEdgeSat:0.6,scanBloom:0.4&amp;iurl=https://myloveydove.com/videoskillet/lab/cosmic-cliffs.jpg&amp;vurlb=https://myloveydove.com/videoskillet/lab/skater-green-screen.h264.mp4"><img src="public/demos/skater-in-static.webp" alt="A figure skater keyed over a nebula and received off a satellite dish that is tuned well to one side of its channel. The nebula comes through as static, and she is the dark shape in it. Skater from Nina Pinzarrone's short program spins at the 2025 World Championships by FloweringDagwood (CC BY 4.0), nebula by NASA, ESA, CSA and STScI." width="200" /><br />Skater in static</a></td>
    <td align="center"><a href="https://videoskillet.com/app/?p=T2.GKAEE4QCRYQDAMQfAJ8FAowfFYwDAfAMAWAA8AIARAZgJEAIBCKcvgErYA&amp;mod=&amp;srcb=none"><img src="public/demos/ridiculous-rainbow.webp" alt="A composite loop keyed on itself, 0.4µs of delay turning the hue every lap." width="200" /><br />Ridiculous rainbow</a></td>
    <td align="center"><a href="https://videoskillet.com/app/?p=MZ.GIgFEVQA9AEAYA6AAhHAAQBkDEgEkAMIGAKgAgC0AQToAgGMAQA4AfghAfABAIwBACAAkAMFXGioFAe5vgMAocQB&amp;mod=vFreqHz:smooth:0.08:0.0049,fbGain:smooth:0.18:0.06&amp;src=vhs+static"><img src="public/demos/messed-up-clouds.webp" alt="A feedback loop over VHS static, its gain breathing past unity while the colour-under path runs 1.6 times hot." width="200" /><br />Messed up clouds</a></td>
    <td align="center"><a href="https://videoskillet.com/app/#src=cat&amp;set=chromaGain:2.62,cc:1,ccBox:0.85,ccRomAddr:1,ccRomData:-3,cgMix:0.48,cgY:0.28,cgScale:2.5,cgRomAddr:5,noiseIre:5.9,rfMistuneMHz:0.39,fbMix:0.61,fbZoom:1.028,fbGain:1.096,fbBlack:0.045,cfbMix:1,cfbGain:-1.22,cfbDelayUs:2.357,cfbLines:60,cfbKey:1,cfbKeyLevel:53,cfbKeySoft:10,cfbKeyExt:1,cfbRing:1,cfbGenlock:1,phosphor:0.1603,timeScale:0.45&amp;mod="><img src="public/demos/my-lord.webp" alt="A caption decoder with two pins held on its font ROM, reading line 21 through an inverting mixer loop keyed on the live picture." width="200" /><br />My lord</a></td>
  </tr>
  <tr>
    <td align="center"><a href="https://videoskillet.com/app/#set=capLumaMHz:4.2,demodMHz:3.43,chromaGain:13.62,vir:0.86,lumaMHz:6,noiseIre:9.2,colorUnderMix:0.38,underJitterDeg:1.5,headSwitchNoise:0.15,headSwitchShiftUs:0.3,diffGain:1,diffPhaseDeg:49,tbJitterNs:300,tbWowNs:110,dubGens:3,cfbMix:1,cfbGain:-1.08,cfbDelayUs:2.233,cfbLines:59,cfbKey:0.98,cfbKeyLevel:48,cfbServoUs:0.07,cfbRing:0.89,cfbGenlock:1&amp;mod=&amp;iurlb=https:%2F%2Fthumb.wikimedia.org%2Fwikipedia%2Fcommons%2Fthumb%2Fa%2Fa5%2FMinho_for_Marie_Claire_Magazine_August_Issue_2021_02.png%2F1280px-Minho_for_Marie_Claire_Magazine_August_Issue_2021_02.png%3Futm_source%3Dcommons.wikimedia.org%26utm_campaign%3Dimageinfo%26utm_content%3Dthumbnail&amp;iurl=https:%2F%2Fupload.wikimedia.org%2Fwikipedia%2Fcommons%2Ff%2Ff1%2FJill_St._John_-_Tony_Rome%252C_1967.jpg%3Futm_source%3Dcommons.wikimedia.org%26utm_campaign%3Dimageinfo%26utm_content%3Dthumbnail_unscaled"><img src="public/demos/purplady.webp" alt="Three dubbing generations of chroma feedback ringing at -1.08 gain over 59 lines, keyed on a servo held under time-base jitter and wow." width="200" /><br />Purplady</a></td>
    <td align="center"><a href="https://videoskillet.com/app/#mod=fbGain:smooth:0.02:0.64&amp;src=vhs+static&amp;set=chromaGain:1.62,hvSagUs:2.1,hvRing:0.61,abl:0.24,lumaMHz:3.2,lumaPeak:2.4,noiseIre:2.5,agc:0.18,colorUnderMix:1,ycDelayNs:420,fmOverdev:0.72,fmStreakUs:0.45,fbMix:0.93,fbRotateDeg:0.11,fbShiftX:-0.003,fbShiftY:0.035,fbIris:0.43,fbVign:0.188604,fbBlack:0.035,fbKnee:1,crtBloom:0.23,cfbMix:0.9,cfbGain:0.56,cfbDelayUs:0.027,cfbKeySoft:16.5,cfbFilterMHz:1,cfbFilterBoost:2.35,cfbRing:1,cfbRingSrc:1,cfbCarrierKHz:0.09,cfbClockPct:-0.02328,cfbGenlock:1,aGain:0.99,phosphor:0.065,crtZoomX:0.7143,crtZoomY:0.314"><img src="public/demos/rainbow-snakes.webp" alt="A chroma feedback loop ring-modulated by its own oscillator, detuned 0.09 kHz, while the mixer loop's gain wanders and the picture turns a tenth of a degree a lap." width="200" /><br />Rainbow snakes</a></td>
    <td align="center"><a href="https://videoskillet.com/app/#set=lumaMHz:2.8,osd:1,osdHoldS:5,osdBlueS:1.5,lumaPeak:0.9,noiseIre:2,colorUnderMix:1,underJitterDeg:4,headSwitchNoise:0.4,headSwitchShiftUs:0.8,tbJitterNs:200,trackAmt:0.1,trackHunt:0.75,trackKick:0.9&amp;mod="><img src="public/demos/tape-in.webp" alt="The deck's blue background with PLAY drawn over it, then the picture arriving while the tracking servo hunts for the track." width="200" /><br />Tape in</a></td>
    <td align="center"><a href="https://videoskillet.com/app/#preset=videoCipher&amp;set=polarityFlip:1,humMod:0.3&amp;iurl=https://upload.wikimedia.org/wikipedia/commons/f/f9/%D7%A7%D7%98%D7%9C%D7%95%D7%92_1984_-_1.jpg"><img src="public/demos/spicey.webp" alt="A satellite feed in VideoCipher II with no descrambler, on a receiver with its video-polarity switch flipped. VideoCipher fills the sync of every line with sound and addressing data and sends the picture as a negative. The flipped switch turns the picture positive again with its colours on the opposite side of the wheel, and it makes the data the deepest thing on most lines, so the set locks to the data and keeps it at the left edge. On the lines through the black swimsuits the set locks to them instead and tears the picture, and hum on the set's supply keeps the tears moving." width="200" /><br />Spicey</a></td>
  </tr>
  <tr>
    <td align="center"><a href="https://videoskillet.com/app/#preset=driftingBox&amp;set=humMod:0.3,chromaGain:1.5,crtSat:1.4,ghostGain:0.1,ghostDelayUs:1.2&amp;iurl=https://upload.wikimedia.org/wikipedia/commons/c/ce/Toni_Frissell%2C_Dovima_in_Montego_Bay_3g04324u.jpg"><img src="public/demos/jitterbug.webp" alt="A premium channel through a 10 dB descrambler box whose gate timing wanders, on a set with an AC-coupled sync separator. The strip of picture the gate raises is the deepest thing on the line, so the separator and the AGC follow the picture there, the frame darkens in slabs and the colour swings with the burst the gate leaves behind. Hum on the set's supply keeps reshaping the torn edge, and a faint cable reflection echoes it. Photograph of Dovima in Montego Bay by Toni Frissell (Library of Congress, public domain)." width="200" /><br />Jitterbug</a></td>
    <td align="center"><a href="https://videoskillet.com/app/#vurl=https://myloveydove.com/videoskillet/sources/paris-night-portrait.webm&amp;vurlb=https://myloveydove.com/videoskillet/sources/forest-red-top.webm&amp;set=synthCvSrc:2,synthSyncIre:55,synthDelayUs:4,syncSlicer:2,hHold:0.2,bGain:0,chromaGain:1.5,crtSat:1.3,killThresh:0,accLagLines:30,afpcLagLines:40,matrixClip:1"><img src="public/demos/phaseyhaze.webp" alt="A clip of a woman in a red top patched into the sync pull and the delay line on input A's cable, so it steers the picture without ever reaching the screen. Wherever the red-top clip is bright it pulls A's signal down past black, the set's AC-coupled separator takes that as extra sync, and the portrait of a woman in Paris at night tears and runs through the colour wheel along the other clip's shapes. Clips from Gloria Sol in Paris by night by Fred's Angels and Mila Azul by Luther Photography (both CC BY 3.0)." width="200" /><br />Phaseyhaze</a></td>
  </tr>
</table>

## About

Note: this project is extensively vibecoded. The initial signal-path design was
one-shotted by [Fable](https://claude.com/), which nailed the "signal level"
idea behind the glitches.

## License

The code is [MIT](LICENSE). Footage and photos keep their own licences, listed
in [THIRD_PARTY.md](THIRD_PARTY.md).

If you use videoskillet in your own project, I'd appreciate a credit, though the
MIT License does not ask for one beyond keeping its copyright notice.
