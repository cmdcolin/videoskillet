import { BellowsPanel } from './bellows'
import { BoothPanel } from './booth'
import { ClickerPanel } from './clicker'
import { CrawldialPanel } from './crawldial'
import { DegaussPanel } from './degauss'
import { DirtymixerPanel } from './dirtymixer'
import { EnhancerPanel } from './enhancer'
import { HuewheelPanel } from './huewheel'
import { LatecomerPanel } from './latecomer'
import { LoopPadPanel } from './loopPad'
import { LumaslipPanel } from './lumaslip'
import { OverdrivePanel } from './overdrive'
import { PinchfontPanel } from './pinchfont'
import { SlantrollPanel } from './slantroll'
import { SnowlinePanel } from './snowline'

import type { Story } from '../story'

export const STORIES: readonly Story[] = [
  {
    id: 'clicker',
    name: 'TV with a remote',
    group: 'Watch TV',
    hint: 'Flip channels with the remote, drag the rabbit ears to pull a station in, press CC for captions, and whack the set when it acts up. Channel 3 is a VCR, and channel 13 needs the decoder box.',
    says: 'Twelve channels of public-domain TV from the Internet Archive, each with its own reception: Popeye and Woody Woodpecker on a clear station, 1950s commercials off tired tape, classroom films with UHF ghosts, Fleischer Superman on a fringe signal, Betty Boop through a mixer loop and dating advice on public access. The empty channels between them are snow, and with the sound on the snow hisses, because the picture leaks into the sound.\n\nEach station transmits from its own tower, so the rabbit ears need aiming again on every channel. Off the bearing the signal weakens into snow and hiss, and one side gives a positive ghost and the other an inverted one. A passing plane reflects the signal as well: the picture flutters fast as it approaches, slows to a pulse overhead and speeds up again as it leaves.\n\nChannel 3 is a VCR wired to the aerial input of the set, so the ears do nothing there. Its tape is mistracked until you trim the tracking. Pause holds a frame with one noise bar where the heads cross between tracks, search and review pull more bars through the picture, and the deck keys its own PLAY and PAUSE into the signal.\n\nChannel 6 is the cable guide. The listings roll up a line at a time over the commercials, keyed in by the character generator, so they ride the same snow and ghosts as the picture.\n\nChannels 13 to 16 are premium channels of old films, each behind a different scrambler. Channel 13 gates the carrier down through blanking, 14 also inverts the picture, 15 switches between modes at random, and 16 sends data where the sync pulses were, so the picture rolls. The cheap decoder box raises the carrier on 13 back up inside the gate when the box is on and its gate lines up with the gate at the head end. Its timing drifts and a bad joint jumps it every so often, so the picture holds for a while and then tears again until you trim it. Under snow the box misses key pulses, so the rabbit ears matter here too. The box knows only the carrier system, so the other premium channels stay scrambled.\n\nCars pass outside now and then, and their ignition sparks sweep drifting diagonal lattices of dashes across the off-air channels as they rev past. The lamp beside the set has a triac dimmer. Fully on or off it is quiet, and in between it fires part way through each half cycle of the mains, so its hits bunch into two bands of hash that roll with the hum.\n\nThe set draws its own channel number and volume bar in green after decoding, so they hold still while the picture rolls. The stations send captions on line 21, transcribed with Whisper, and CC switches on the decoder, which reads them off the same weak signal as the picture. Power collapses the scan into one bright line that fades as the gun cuts off. Whacking the set jolts the yoke and knocks loose parts into new places: sometimes it fixes the picture, and sometimes it slants the picture, stains the colour or starts a loose contact crackling.\n\nWhere this differs from a real set: NTSC puts peak carrier at the sync tip, so on a real set an ignition or dimmer hit reads as a dark speck and a big one can knock the line lock. The engine draws most hits bright. The channel line-up, the guide and the cars on their timers are staged for play, and a real cable system would not have carried four scramblers at once.\n\nKeys: digits, arrows for channel and volume, M, C, P, W, and Backspace for the previous channel.',
    reading: [
      {
        title:
          'Television interference: ignition, dimmers and other impulse noise',
        url: 'https://en.wikipedia.org/wiki/Television_interference',
      },
      {
        title: 'Dimmers and the radio interference a triac makes',
        url: 'https://en.wikipedia.org/wiki/Dimmer',
      },
      {
        title: 'Ghosting, including reflections off passing aircraft',
        url: 'https://en.wikipedia.org/wiki/Ghost_(television)',
      },
      {
        title: 'Analog scrambling systems, from Zenith SSAVI to Oak Orion',
        url: 'https://en.wikipedia.org/wiki/Television_encryption',
      },
      {
        title:
          'The VCR repair FAQ on head switching, tracking and still frames',
        url: 'https://www.repairfaq.org/REPAIR/F_vcrfaqa.html',
      },
      {
        title: 'The Prevue Guide and its scrolling listings',
        url: 'https://en.wikipedia.org/wiki/TVGN',
      },
      {
        title: 'Closed captioning on line 21',
        url: 'https://en.wikipedia.org/wiki/Closed_captioning',
      },
    ],
    Panel: ClickerPanel,
    drivesSet: true,
  },
  {
    id: 'booth',
    name: 'Your camera on a TV',
    group: 'Watch TV',
    hint: 'Use your camera or a photo of your own as the source.',
    says: 'Your camera or a photo of your own goes in as the source. Holding the clean button previews the picture with every control at rest, without losing the effect.',
    Panel: BoothPanel,
  },
  {
    id: 'dirtymixer',
    name: 'Dirty video mixer',
    group: 'Studio equipment',
    hint: 'Press the cross on a lead to swap its signal and ground, drag a clip down off its jack, or turn the pot. Try them on both decks.',
    says: "Two decks clipped straight onto a mixer bus with alligator leads and nothing to lock them together, the way a dirty mixer is wired. The decks free-run, so each has its own sync, and the set follows whichever sync is stronger on a line while the other picture tears and slides across it. Crossing a lead swaps the signal and ground wires at the clip. The whole waveform turns upside down, sync pulses included: the picture goes negative and its sync tip becomes a pulse the other deck's sync has to fight, so the set can lock onto the wrong one and the picture jumps. Pull the clip down off its jack and the contact makes and breaks in bands of lines, so bands of snow and wrong-coloured line starts tear through the picture. A pot clipped into a lead divides the signal against the terminator, which takes down the picture, the burst and the sync together. A hand on it sends it crackling. The plot at the right adds the two decks' lines as they would land if the decks were locked, which shows where the sync pulses cancel or stack when one lead is crossed.",
    Panel: DirtymixerPanel,
  },
  {
    id: 'loop',
    file: 'loopPad',
    name: 'Camera aimed at its monitor',
    group: 'Studio equipment',
    hint: 'Drag on the pad to turn and zoom the camera.',
    says: 'A camera pointed at its own monitor, on a set whose colour runs half a microsecond late, so every lap prints the hue a little further right. The pad is the camera on its tripod: sideways turns it and up and down zooms it, so you steer where the trails go while the loop keeps stacking colour.',
    Panel: LoopPadPanel,
  },
  {
    id: 'huewheel',
    name: 'Mixer looped into itself',
    group: 'Studio equipment',
    hint: 'Drag the spoke on the dial to turn the hue of each lap, and drag the peak on the plot above 1× to make the loop ring.',
    says: 'A vision mixer with its frame store patched back into its own input, over a cartoon on channel 2. Each frame the fader mixes the program with the frame before it, so every moving shape leaves a trail of copies that fade a little on each lap. The store reads its frame back a fraction of a microsecond late, and on a composite loop that delay shifts the phase of the colour subcarrier: every 70 ns of delay turns the hue a quarter of the way round. The dial beside the loop shows how far one lap turns the hue, and dragging its spoke sets the delay, so each copy in a trail comes back a step further round the colour wheel. The plot under the loop shows the gain of one lap at each frequency, and a resonance in the return lifts one band to just under 1×. Drag the peak above the line and that band gains more on each lap than it loses, so the loop builds a pattern of its own at that frequency and covers the picture with it. Pull the peak back under the line and the pattern dies away. Slide the peak onto the colour subcarrier and the pattern becomes bands of colour over a picture that still holds.',
    Panel: HuewheelPanel,
  },
  {
    id: 'pinchfont',
    name: 'Character generator faults',
    group: 'Studio equipment',
    hint: 'Press a line to hold it, or the node between two address lines to cross them. Press another bus in the drawing to open its lines.',
    says: 'The character generator that keys the lower third, drawn as the app draws it. A counter walks the page memory that holds the words, the character codes address a 2 KiB font ROM, and the ROM hands one row of dots at a time to a shift register and on to the keyer. Holding a page line reads characters from the wrong cells, so the words repeat and walk. Holding a low address line puts a seam through every letter, and a high one swaps in another part of the font. A data line held high or low stripes one dot column down every character, and crossing two address lines shuffles the rows inside each letter. The text is keyed in at the station, so it rides the same ghost and bloom as the cartoon under it.',
    Panel: PinchfontPanel,
  },
  {
    id: 'latecomer',
    name: 'Ghost from a reflection',
    group: 'Between the station and the TV',
    hint: 'Drag the echo on the left plot: across to make the reflection arrive later, up or down to make it stronger or turn it negative.',
    says: 'A cartoon off an aerial that hears the station twice, once directly and once bounced off a building a few microseconds later. The late copy adds into the picture to the right of the original, as far over as the beam has travelled in that time. It brings its colour subcarrier along, and every 70 ns of extra delay turns the copy’s colour a quarter of the way round the wheel, so the ghost changes colour as you drag it across. Drag it below the middle and the reflection arrives upside down, which draws a dark shadow with the complementary colour.',
    Panel: LatecomerPanel,
  },
  {
    id: 'snowline',
    name: 'VHS tracking error',
    group: 'Between the station and the TV',
    hint: 'Drag the knob on the little picture: down to move the band, right to push the head further off its track.',
    says: 'A cartoon on a tired VHS tape with the tracking set wrong. The tape holds the picture in thin slanted tracks, and the spinning head has to run along the middle of each one. Where it strays onto the neighbouring track the signal fades, so a band of lines turns to snow and tears sideways. The tracking knob on the deck moves that band up and down the picture, and the further off the head is, the wider and worse the band gets. The drawing shows the head’s path across the tape next to the picture it plays back.',
    Panel: SnowlinePanel,
  },
  {
    id: 'overdrive',
    name: 'VHS recording too hot',
    group: 'Between the station and the TV',
    hint: 'Drag the FM ceiling down the white bar to record too hot, and the corner on the response plot to sharpen the playback.',
    says: 'A cartoon dubbed on a VCR whose white clip is set too hot. The deck records brightness as FM, and before it does it boosts every edge, so a step from black to white spikes to more than twice the height of white. The tape can carry only so much deviation. Drag the ceiling down into that spike and the playback discriminator folds back past it: more frequency comes out as less video, so every bright edge drags a black streak to the right while the deemphasis recovers. Colour rides on its own carrier under the FM, so it passes through the fold and glows over the black. The playback filter comes after the discriminator, and dragging its corner up rings the edges of every streak into an outline.',
    Panel: OverdrivePanel,
  },
  {
    id: 'enhancer',
    name: 'Circuit-bent enhancer',
    group: 'Between the station and the TV',
    hint: 'Drag the peak on the left plot to tune and boost the detail, the gate along the line on the right, and the knobs on both rails to feed the box back into itself.',
    says: 'A cartoon through a video enhancer with jumpers soldered across it, patched in between the deck and the set. The enhancer sharpens with a resonator tuned to the fine detail and mixes its ringing back into the picture. Drag the peak across to retune it and up to mix in more. The regeneration rail feeds the resonator back on itself: each edge rings longer, and past 0.75 the ring grows on its own, so the sync pulse at the start of every line sets off bars that build across the picture into the rails. The clamp gate pins one point on each line to black. On the back porch that point is black anyway, and dragged into the picture it pins whatever the picture is there, so every line jumps up or down with the image and the frame breaks into slabs. The loop rail feeds the output back to the input. The two stages each invert, so the feedback is positive: below 1 every edge drags a tail, and near 1 the picture snaps to black or white wherever it crosses a threshold and holds until the coupling capacitor lets go.',
    Panel: EnhancerPanel,
  },
  {
    id: 'lumaslip',
    name: 'Loose S-video pin',
    group: 'Between the station and the TV',
    hint: 'Drag a pin of the S-video lead in or out of its jack, or press the node on the lead to wire it as the mirror of its plug.',
    says: 'A cartoon arrives over an S-video lead plugged into a composite jack, with the luma pin half out of its springs. What reaches the set is mostly the chroma wire: colour and burst at full strength over a picture and sync scaled down by what contact is left, so the colour glows over a dark picture and the set holds lock until a saturated patch pulls it away. Seat the luma pin and the picture comes back. Pull the chroma pin instead and the colour fades, the set turns its colour gain up to find it, and with the pin all the way out the picture is black and white. A lead wired as the mirror image of its plug puts the luma through the capacitor the adapter keeps for the chroma wire, which passes only the picture edges and turns the sync into a spike at each end of the pulse.',
    Panel: LumaslipPanel,
  },
  {
    id: 'crawldial',
    name: 'Fine-tuning knob',
    group: 'Inside the TV',
    hint: 'Drag the picture carrier along the IF curve to turn the fine tuning.',
    says: 'A cartoon on channel 2, with the fine-tuning knob a little off. The drawing plots the IF passband the tuner shapes: the picture carrier sits halfway down its Nyquist slope and the sound carrier sits in its trap 4.5 MHz above. Drag the picture carrier right and the sound carrier climbs out of the trap. The detector then multiplies it against the picture, so fine detail turns to crawling rainbow, a beat pattern rides over everything and the buzz in the sound grows. Drag it left and the picture carrier slides down the slope, which cuts the upper sideband: fine detail softens, and the colour holds while the burst shrinks, because the set turns its colour gain up to match. Then the colour killer trips and the colour drops out all at once.',
    Panel: CrawldialPanel,
  },
  {
    id: 'slantroll',
    name: 'Rolling and tearing picture',
    group: 'Inside the TV',
    hint: 'Drag the knob under either plot to retune that oscillator. Inside the shaded range the set holds the picture.',
    says: 'A cartoon on channel 2, on a set with both hold controls turned low. The receiver draws the picture with two oscillators of its own, one for the lines and one for the fields, and the sync pulses in the broadcast pull each one into step. The hold sets how hard they can pull, which is the shaded range on each rail. Tune the line oscillator inside it and the picture only shifts sideways. Tune it past the edge and every line starts further along than the one above, so the picture shears into slanting bars. The field oscillator does the same thing down the screen: past the edge of its range the picture rolls, faster the further you go, with the black blanking bar passing through it.',
    Panel: SlantrollPanel,
  },
  {
    id: 'bellows',
    name: 'Weak high-voltage supply',
    group: 'Inside the TV',
    hint: 'Drag the sag knob under the left plot to weaken the high-voltage supply, and the limiter knob under the right one to let the set fight back.',
    says: 'A cartoon on a set whose high-voltage supply is too weak for the picture. Bright areas draw more current from the tube, the voltage sags, and the lines being drawn at that moment swing wider and slide sideways, so the picture bulges and bends with whatever is on it. The supply also rings after each hit, which sends a ripple down the lines below. The beam limiter is the circuit that protects the supply by turning the brightness down, and because it reacts late, turning it up makes the picture breathe after every cut to a bright scene.',
    Panel: BellowsPanel,
  },
  {
    id: 'degauss',
    name: 'Degauss',
    group: 'Inside the TV',
    hint: 'A speaker left by the set has stained the colour. Press degauss and the coil rings the stain out.',
    says: 'A speaker left against a colour set magnetises the steel shadow mask behind the glass. A triad is three phosphor dots 120° apart, and the field nudges all three beams the same way, so the dot they move toward is over-excited and the one opposite is starved. The picture gets a soft stain whose hue turns across it instead of a flat tint, and it stays put on the glass while the picture moves.\n\nThe degauss coil in the set is a loop of wire round the tube. Switched on, it carries an alternating current that fades away over a second or two, so it magnetises the mask first one way and then the other with a shrinking field and leaves it demagnetised. While it fires, the stain swings through the opposite hue and back, and the field shakes the raster too. Most colour sets fire the coil by themselves every time they are switched on from cold, which is why the picture shimmers for a moment.\n\nMove the speaker and the stain moves with it. Put the speaker back against the set and it is magnetised again.',
    Panel: DegaussPanel,
  },
]
