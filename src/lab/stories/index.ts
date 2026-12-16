import { AudioglitchPanel } from './audioglitch'
import { ChromakeyPanel } from './chromakey'
import { ClickerPanel } from './clicker'
import { DirtymixerPanel } from './dirtymixer'
import { EnhancerPanel } from './enhancer'
import { FeedbackPanel } from './feedback'
import { LoosecablePanel } from './loosecable'
import { PinchfontPanel } from './pinchfont'
import { PiratePanel } from './pirate'
import { ScramblerPanel } from './scrambler'
import { SlantrollPanel } from './slantroll'

import type { Story } from '../story'

export const STORIES: readonly Story[] = [
  {
    id: 'clicker',
    name: 'TV with a remote',
    group: 'Watch TV',
    says: 'Twelve stations of public-domain television from the Internet Archive, with reception ranging from clear to tired tape, UHF ghosts, fringe snow and scrambling. With the sound on, the empty channels hiss, because the sound detector has no carrier and plays the noise that also appears on screen as snow.\n\nEach station transmits from its own tower, so the ears need aiming again on every channel. Off the bearing the signal weakens into snow, and one side gives a positive ghost and the other an inverted one, and a passing plane makes the ghost flutter.\n\nChannel 3 is a VCR on the aerial input, so the ears do nothing there. ADJUST on the remote trims its tracking, and the tape keys pull noise bars through the picture. Channel 6 is a cable guide keyed in by the character generator, so its listings ride the snow. Channels 13 to 16 are scrambled by four different systems, and the decoder box unscrambles only 13. Click its knob on, then turn it to trim the gate.\n\nCars outside throw ignition sparks across the off-air channels, and the lamp beside the set has a triac dimmer that bunches its hash into two bands rolling with the mains hum. CC turns on the line-21 captions the stations send. Whacking the set jolts the yoke and knocks parts loose, which can fix the picture or make it worse.\n\nWhere this differs from a real set: NTSC puts peak carrier at the sync tip, so a real ignition hit reads as a dark speck, and a big one can knock the line lock, but the engine draws them bright. A real cable system would use a single scrambling system.\n\nKeys: digits, arrows for channel and volume, M, C, P, W, and Backspace for the previous channel.',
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
    id: 'feedback',
    name: 'Video feedback',
    group: 'Studio equipment',
    says: 'A vision mixer with its output patched back into its own input. Each frame the mixer adds the last frame to the live picture, so whatever the loop does, it does again on the next lap. The T-bar sets how much of the last frame goes back in, and the GAIN knob sets the level of the return. Their product is the round trip. Above 1, the colour grows every lap until it hits the rails. Below 1, it fades.\n\nEvery patch has its delay trimmed so each lap returns on the right phase of the colour subcarrier. A lap a quarter turn off would cancel the colour to grey within a few frames.\n\nThe colour wire takes the separator\u2019s chroma output, so brightness never goes round and the edges stay sharp. The held frame stops the store for 29 frames at a time and lets it back where the live picture is dark, so moving things leave ghosts that jump on each grab. Two loops adds a camera turned a quarter of a degree on its monitor, and an oscillator multiplies the shadows, so they tear sideways in rainbow fringes.\n\nThe scrambler is an SSAVI head-end that inverts some lines and switches the inversion on and off with its key. The loop is keyed to the shadows, so the inverted lines stack into stripes there and fade when the key switches off.\n\nWhacking the set knocks the patch lead, so the colour wire\u2019s gain surges and the other loops open and build again. The GAIN knob slams the colour wire\u2019s gain, so the colour reaches the rails in a few laps and drains back. On the other loops, the button under the pad jolts the rig once, and the loop repeats the jolt until it fades.',
    Panel: FeedbackPanel,
  },
  {
    id: 'dirtymixer',
    name: 'Dirty video mixer',
    group: 'Studio equipment',
    says: "Two decks are clipped straight onto a mixer bus with alligator leads and share one terminator, so each picture arrives at two thirds of its level. A pot clipped into a lead divides that deck's signal further, and a hand on the pot makes it crackle. The decks free-run with their own sync, so the set follows whichever sync is stronger on a line while the other picture tears across it.\n\nCrossing a lead swaps its signal and ground wires, which turns the whole waveform upside down, sync included. The picture goes negative and its sync tip becomes a pulse that competes with the other deck's sync, so the set can lock onto the wrong pulse and jump. A clip pulled down off its jack makes and breaks contact in bands of lines, which tear snow and wrong-coloured line starts through the picture.\n\nOff play speed, deck B's head crosses several tracks on each sweep, so bars of snow sweep down the picture. Each strip between two bars starts its lines at a different time, so the set locks to A on some strips and to B on others. Genlock times deck B to deck A, which lines the strips up and leaves only the bars. With genlock on, a crossed lead cancels the other deck's picture and sync, so the screen goes nearly black. The plot shows the sum on the bus with the decks locked.",
    Panel: DirtymixerPanel,
  },
  {
    id: 'chromakey',
    name: 'Chroma key',
    group: 'Studio equipment',
    says: "A ribbon gymnast against a green backing on deck B, keyed over Webb's Cosmic Cliffs in the Carina Nebula. Where B's hue falls inside the wedge on the wheel, the keyer cuts B away and the fill shows through. Inverted keeps the backing and puts the nebula inside her outline.\n\nDeck B can also be another dancer, your video or your camera. On your own picture, cut by person hands the keyer a segmenter's outline of the person, so no backing is needed, and cut by colour takes the backing colour from the edges of the picture.\n\nOn ghosts the mixer's frame store is the fill. Twice a second it records the keyed picture and turns the colour of what it already holds, so the ribbon leaves rings of outlined ghosts. Swaying adds a video synth that sweeps a delay line in the nebula's cable, so the nebula sways and turns hue. Stamp holds a frame as the fill and records another copy of her into it each time, and Clear empties the store.\n\nDelay by B feeds deck B's level into that delay line, so the brighter B is, the later the nebula arrives and the further its subcarrier slides against the burst, which turns the nebula through the hues in bands where she passes. The colour loop sends the keyed picture's colour back round the mixer stronger than it left, so it piles up lap after lap. Whacking the set slips its colour lock, so the hues spin until it finds the burst again.",
    Panel: ChromakeyPanel,
  },
  {
    id: 'audioglitch',
    name: 'Audio-reactive glitches',
    group: 'Studio equipment',
    says: 'A sound wired into one part of the video chain at a time, over a cartoon on channel 2. The picture holds between kicks and takes the hit on each one. Play a loop, your own file, or the microphone, which the lab listens to without playing it back. You can also drop a sound file on the page.\n\nCheap sets shared one unregulated supply between the sound amplifier and the scan circuits. The amplifier draws a gulp of current on every kick, so the high-voltage supply sags and the picture collapses, and the hold oscillators drift, so it rolls and tears. Better sets had a regulated supply, and the Regulated switch fits one.\n\nOn the deflection patch, one audio sample moves each scan line, so a kick bends the picture along its waveform and turns the colours with it. On the subcarrier patch, the kick runs the colour oscillator off frequency. The burst puts it back in step at the start of each line, so the colour reference drifts along the line and the hue turns through the rainbow from left to right.\n\nThe scrambler patch uses an envelope follower, a circuit that turns loudness into a control voltage that jumps on each kick and decays with it. It sets how much sync a cable scrambler suppresses, so the picture tears on the kick and the set locks again as it dies away.\n\nThe browser synthesizes the Techno and Breakbeat loops, and Bass hit plays one kick. Whacking the set plays one kick too.',
    reading: [
      {
        title: 'Audio-reactive glitches, the post these patches come from',
        url: '/blog/audio-reactive-glitches/',
      },
      {
        title: 'Voltage regulators and why a supply needs one',
        url: 'https://en.wikipedia.org/wiki/Voltage_regulator',
      },
      {
        title: 'Sam\u2019s television repair FAQ',
        url: 'https://www.repairfaq.org/sam/tvfaq.htm',
      },
    ],
    Panel: AudioglitchPanel,
  },
  {
    id: 'pinchfont',
    name: 'Character generator faults',
    group: 'Studio equipment',
    says: 'A character generator keys a two-row caption over the cartoon. A counter walks the page RAM that holds the words, each character code addresses a 2 KiB font ROM, and the ROM sends one row of dots at a time through a shift register to the keyer. The generator starts with page RAM line A1 held high, so the counter reads the wrong cells and the letters come out in repeated pairs.\n\nEach row of page RAM is 32 cells and the picture shows the first 15, so the generator centres the caption in those and writes a second copy past the right edge, so every held line moves the counter onto letters.\n\nHolding a low ROM address line puts a seam through every letter, and holding a high one swaps in another part of the font. A data line held high or low stripes one dot column down every character, and crossing two address lines shuffles the rows inside each letter. Whacking the set jolts the address counter, so the letters run through the font until the counter resets.',
    Panel: PinchfontPanel,
  },
  {
    id: 'enhancer',
    name: 'Circuit-bent enhancer',
    group: 'Between the station and the TV',
    says: 'A cartoon through a video enhancer with jumpers soldered across it, patched in between the deck and the set. The enhancer sharpens with a resonator tuned to the fine detail and mixes its ringing back into the picture. Each bend is one jumper. The Fault fader runs from the stock box on the left to the full bend on the right, so the bent picture sits next to the clean one.\n\nRinging feeds the resonator back on itself, so every edge rings for longer. With enough regeneration the ring grows by itself, and the sync pulse at the start of each line sets off bars that build across the picture from the left.\n\nSync from picture bends the stabilizer. That half of the box slices the signal for sync and stamps a fresh pulse wherever it finds one. With the slice level up in the picture, every dark shape counts as sync, so the box stamps black pulses through the picture and the dark shapes tear off to the right.\n\nSnapping feeds the output back to the input through two stages that each invert, so the feedback is positive. The picture snaps to black or white wherever it crosses a threshold and holds until the coupling capacitor lets go. At the full bend the loop oscillates by itself, and the picture sets where the bars fall.\n\nWhacking the set shakes the regeneration jumper, so the resonator howls for a moment and dies down.',
    Panel: EnhancerPanel,
  },
  {
    id: 'loosecable',
    name: 'Loose cable',
    group: 'Between the station and the TV',
    says: 'A cartoon arrives over a lead whose plug is half out of the jack.\n\nThe S-video lead is plugged into a composite jack with its luma pin half out of its springs. The set receives mostly the chroma wire, with colour and burst at full strength over a picture and sync scaled down by the contact that is left. The colour glows over a dark picture, and the set holds lock until a saturated patch pulls it away. Seat the luma pin and the picture comes back.\n\nPull the chroma pin instead and the colour fades until the picture is black and white. A lead wired as the mirror image of its plug puts the luma through the capacitor the adapter keeps for the chroma wire, which passes only the edges and turns the sync into a spike at each end of the pulse.\n\nThe RCA plug hangs on its own weight, so bands of lines lose contact and come back, a different set every frame. With the centre pin breaking, each band loses the signal and the sync with it, and goes black. Press the shield too and its ground lifts, so mains hum lands on those lines. Press the centre pin to seat it, and only the hum remains while the picture and its sync hold. Push the plug home and the picture settles.\n\nWhacking the set bounces the plug in its jack. The loose pin of the S-video lead seats for a moment or leaves its springs, and the RCA plug loses contact on most lines.',
    Panel: LoosecablePanel,
  },
  {
    id: 'pirate',
    name: 'Pirate on your channel',
    group: 'Between the station and the TV',
    says: "A cartoon on channel 2, and a second transmitter on the same channel sending a film. Its carrier sits a few hundred hertz off the station's, so the tuner passes both and the detector adds them. The two carriers fall in and out of step hundreds of times a second, so the picture brightens and darkens in horizontal bars that creep through it, and the film shows through the bars, positive in one bar and negative in the next. At an offset near 15.7 kHz, the line rate, the bars tilt into slants.\n\nThe second transmitter's sync pulses beat through the picture as well. Where the two carriers cancel, the station's sync pulses shrink, so the set loses them on those bars and the picture tears. Closer in, the second carrier is the stronger one. The tuner's AGC turns the gain down to it, the set locks to its sync and colour burst, and the film takes over with the cartoon left as the bars.\n\nThe second tower stands on a different bearing from the station's, and rabbit ears pick up almost nothing from some directions. With the ears turned toward the station and away from the other tower, the second carrier falls by tens of decibels and the cartoon comes back clear. Turned toward the other tower, the ears hand the channel to the film.\n\nYour file and Camera put your own picture on the second transmitter.",
    reading: [
      {
        title: 'Co-channel interference',
        url: 'https://en.wikipedia.org/wiki/Co-channel_interference',
      },
      {
        title: 'Rabbit ears and their directional pattern',
        url: 'https://en.wikipedia.org/wiki/Rabbit_ears',
      },
    ],
    Panel: PiratePanel,
    aerial: true,
    ownOnB: true,
  },
  {
    id: 'scrambler',
    name: 'Cable scrambler',
    group: 'Between the station and the TV',
    says: 'A premium channel on a cable system, scrambled at the head-end, with a descrambler box between the cable and the set. The box opens on the wrong settings, so the picture arrives scrambled.\n\nSync suppression cuts the carrier through each line\u2019s blanking interval and through the vertical interval, so the sync tips come out grey. The set\u2019s sync separator charges to the darkest thing on the line, which is now the picture\u2019s shadows, so the lines tear around them and the frame slips whenever a dark patch triggers the field oscillator. The burst comes through weak, and the set\u2019s colour killer turns the colour off.\n\nInverted video is Zenith\u2019s SSAVI. It lifts the sync tips to blanking and sends the picture as a negative. Keyed modes is SSAVI as the head-end ran it, switching between suppressed or not and inverted or not every few seconds.\n\nThe key rides the sound carrier, 4.5 MHz above the picture carrier. A pulse before each line tells the box where to open its gate, and a packet after each vertical interval names the field\u2019s mode. Off the sound carrier the receiver misses pulses, and those lines come through scrambled.\n\nThe gate restores the carrier, or stamps a fresh sync tip, over the stretch of line the head-end changed. A gate that opens late restores the wrong stretch, so the set locks to the box\u2019s pulse and the picture shifts sideways and loses its colour. The inverter turns the picture back over on the fields the head-end inverted, and on a system that sends the picture upright it makes a negative.\n\nWhacking the set shakes a bad joint in the box, so the gate jumps and comes back.',
    reading: [
      {
        title: 'Analog scrambling systems, from Zenith SSAVI to Oak Orion',
        url: 'https://en.wikipedia.org/wiki/Television_encryption',
      },
      {
        title: 'The General Instrument gated scrambler, as hacktv documents it',
        url: 'https://www.philpem.me.uk/hacktv/analogcable/gi_scrambling',
      },
    ],
    Panel: ScramblerPanel,
  },
  {
    id: 'slantroll',
    name: 'Rolling and tearing picture',
    group: 'Inside the TV',
    says: 'A cartoon on channel 2, on a set whose sync has grown too weak to pull its two oscillators in, so the picture tears and rolls. The receiver draws the picture with two oscillators, one for the lines and one for the fields, and the sync pulses in the broadcast pull each one into step. The shaded range on each rail is as far as the sync can pull its oscillator. Tune the line oscillator inside it and the picture only shifts sideways.\n\nTune it past the edge and every line starts further along than the one above, so the picture shears into slanting bars. The set finds the colour burst with the same timing, so on a torn line it samples the wrong part of the line and the colour comes out banded or grey. The field oscillator works the same way down the screen. Past the edge of its range the picture rolls, faster the further you go, with the black blanking bar passing through it.\n\nWhacking the set jolts both oscillators toward their proper rates, so the picture locks for a moment and then drifts out again.',
    Panel: SlantrollPanel,
  },
]
