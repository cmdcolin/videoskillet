import { AudioglitchPanel } from './audioglitch'
import { CameraPanel, CameraStage } from './camera'
import { ChromakeyPanel } from './chromakey'
import { DirtymixerPanel } from './dirtymixer'
import { EnhancerPanel } from './enhancer'
import { FeedbackPanel } from './feedback'
import { JoystickPanel, JoystickStage } from './joystick'
import { LoosecablePanel } from './loosecable'
import { PinchfontPanel } from './pinchfont'
import { PiratePanel } from './pirate'
import { ScramblerPanel } from './scrambler'
import { SlantrollPanel } from './slantroll'

import type { Story } from '../story'

export const STORIES: readonly Story[] = [
  {
    id: 'feedback',
    name: 'Video feedback',
    group: 'Studio equipment',
    says: 'A vision mixer with its output patched back into its own input. Each frame it adds the last frame to the live picture, so whatever the loop does, it does again on the next lap. The fader sets how much goes back in, and the gain sets its level. Above a round trip of 1 the picture grows every lap, and below it the picture fades.\n\nEach mixer patch has its delay trimmed so every lap returns on the right phase of the colour subcarrier. A lap a quarter turn off would cancel the colour to grey.\n\nThe colour wire takes the separator\u2019s chroma output, so brightness never goes round and the edges stay sharp. The held frame stops the store for 29 frames at a time and lets it back into the dark, so moving things leave ghosts. Two loops adds a camera on its monitor and an oscillator that multiplies the shadows into rainbow fringes. The scrambler suppresses the channel\u2019s sync, so the set tears the picture and loses its colour reference, and the loop stacks the torn lines in the shadows.\n\nComet tails and camera drift film the set with a camera. Its tint knob is off, so every lap turns the hue again and a trail runs through the rainbow. On the comet tails the pot is worn, so the error wanders. Highlight warp sends only the colour round and lets brightness pull the loop delay, so each shade turns through the hues at its own speed.\n\nWhacking the set knocks the patch lead: the colour wire\u2019s gain surges and the other loops open and build again. The button under each pad jolts the rig once, and the loop repeats the jolt until it fades.',
    Panel: FeedbackPanel,
  },
  {
    id: 'joystick',
    name: 'Video synth joystick',
    group: 'Studio equipment',
    says: "A video synth's joystick, with the picture on the set as the joystick's travel. The synth's shape generator builds a disc out of two ramps locked to the set's drive, and a comparator cuts its edge hard. The joystick moves the disc's centre, so the disc goes wherever you drag on the picture. The disc is never shown. It is a control voltage patched into one box on the picture's cable.\n\nOn the delay line the picture inside the disc arrives two microseconds late. It shifts right, and its colour subcarrier slides against the burst, so the set decodes it in other hues. Rings folds the disc's ramp back on itself five times, so the delay rises and falls in rings and each ring turns the hue its own way.\n\nFalse sync subtracts the disc from the cable. The picture inside it drops below the set's sync slicer and arrives as sync, so every line that crosses the disc tears.\n\nThe colour loop under it sends the picture's colour back round the mixer stronger than it left, so the hue the disc turned stays on the screen and keeps turning after the disc moves on. Trails opens the loop, then turns its gain up until the colour spreads over the whole picture. Whacking the set knocks the stick, so the disc jumps and comes back to your hand.",
    Panel: JoystickPanel,
    Stage: JoystickStage,
  },
  {
    id: 'camera',
    name: 'Camera on the monitor',
    group: 'Studio equipment',
    says: "A tube camera on a pan head, pointed at the monitor that shows its own picture. The camera's picture is mixed back into the monitor's, so each frame films the last one and every move of the camera repeats on every lap. The monitor's tint knob is off, so each lap turns the hue again and the trails run through the rainbow.\n\nThe picture is the camera. Drag it to pan the head, and the trails stream the other way. Drag with Shift or two fingers to turn the camera, and scroll or pinch to zoom the lens a little in or out.\n\nThe sprung head pulls the camera back to square with the monitor. Let it go and it swings past the middle and rings down, and the trails keep bending until it stops. A camera let go while it moves is thrown and swings further. The head's friction pad is worn, so it grips and slips and the swing dies away unevenly. Locked, the head stays wherever you leave it, and the trails hold that bend.\n\nKnocking the tripod shakes its legs, so even a locked head rings about where it points. Whacking the set knocks the tripod too.",
    Panel: CameraPanel,
    Stage: CameraStage,
  },
  {
    id: 'dirtymixer',
    name: 'Dirty video mixer',
    group: 'Studio equipment',
    says: "Two decks are clipped straight onto a mixer bus with alligator leads and share one terminator, so each picture arrives at two thirds of its level. A pot clipped into a lead divides that deck's signal further, and a hand on the pot makes it crackle. The decks free-run with their own sync, so the set follows whichever sync is stronger on a line while the other picture tears across it.\n\nCrossing a lead swaps its signal and ground wires, which turns the whole waveform upside down, sync included. The picture goes negative and its sync tip competes with the other deck's sync, so the set can lock onto the wrong pulse and jump. A clip pulled down off its jack makes and breaks contact in bands of lines.\n\nOff play speed, deck B's head crosses several tracks on each sweep, so bars of snow sweep down the picture, and the set locks to A on some strips and to B on others. Genlock times deck B to deck A, which lines the strips up. With genlock on, a crossed lead cancels the other deck, so the screen goes nearly black. The plot shows the sum on the bus with the decks locked.\n\nThe loop lead feeds the program output back onto the bus through a frame synchronizer, which writes fresh sync, so only the colour goes round. The delay in the lead turns its hue on every lap, so every tear and band the decks put on the bus stacks up in colour. The held buttons pull deck B's clip off its jack or cross deck A's lead for as long as they are held.",
    Panel: DirtymixerPanel,
  },
  {
    id: 'chromakey',
    name: 'Chroma key',
    group: 'Studio equipment',
    says: "A ribbon gymnast against a green backing on deck B, keyed over Webb's Cosmic Cliffs in the Carina Nebula. Where B's hue falls inside the wedge on the wheel, the keyer cuts B away and the fill shows through. Inverted keeps the backing and puts the nebula inside her outline.\n\nDeck B can also be another dancer, your video or your camera. On your own picture, cut by person hands the keyer a segmenter's outline of the person, so no backing is needed, and cut by colour takes the backing colour from the edges of the picture.\n\nOn ghosts the mixer's frame store is the fill. Twice a second it records the keyed picture and turns the colour of what it already holds, so the ribbon leaves rings of outlined ghosts. The pad sets how long the store holds each recording and how far the colour turns. Swaying adds a video synth that sweeps a delay line in the nebula's cable, so the nebula sways and turns hue.\n\nStamp holds a frame as the fill and records one more copy of her into it. Smear records every frame while it is held, so she paints a rainbow smear that stays in the fill. Clear empties the store.\n\nDelay by B feeds deck B's level into that delay line, so the brighter B is, the later the nebula arrives and the further its subcarrier slides against the burst, which turns the nebula through the hues in bands where she passes. Ghosts by B mixes that bent nebula into the store fill, so each copy of her carries the bands into the store. Whacking the set slips its colour lock, so the hues spin until it finds the burst again.",
    Panel: ChromakeyPanel,
    backdrop: 'Nebula',
  },
  {
    id: 'audioglitch',
    name: 'Audio-reactive glitches',
    group: 'Studio equipment',
    says: 'A sound wired into one part of the video chain at a time, over the picture you choose. The picture holds between kicks and takes the hit on each one. Play a loop, your own file, or the microphone, which the lab listens to without playing it back. You can also drop a sound file on the page.\n\nCheap sets shared one unregulated supply between the sound amplifier and the scan circuits. The amplifier draws a gulp of current on every kick, so the high-voltage supply sags and the picture collapses, and the hold oscillators drift, so it rolls and tears. Better sets had a regulated supply, and the Regulated switch fits one.\n\nOn the deflection patch, one audio sample moves each scan line, so a kick bends the picture along its waveform and turns the colours with it. On the subcarrier patch, the kick runs the colour oscillator off frequency. The burst puts it back in step at the start of each line, so the colour reference drifts along the line and the hue turns through the rainbow from left to right.\n\nThe scrambler patch uses an envelope follower, a circuit that turns loudness into a control voltage that jumps on each kick and decays with it. It sets how much sync a cable scrambler suppresses, so the picture tears on the kick and the set locks again as it dies away.\n\nOn the colour loop patch, the same follower opens the gain of a mixer loop that feeds the colour back in two lines late, and lengthens its delay, so the colour builds on itself and turns with each kick.\n\nThe browser synthesizes the Techno and Breakbeat loops, and Bass hit plays one kick. Whacking the set plays one kick too.',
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
    says: 'A character generator keys a two-row caption over the picture. A counter walks the page RAM that holds the words, each character code addresses a 2 KiB font ROM, and the ROM sends one row of dots at a time through a shift register to the keyer. The generator starts with page RAM line A1 held high, so the counter reads the wrong cells and the letters come out in repeated pairs.\n\nEach row of page RAM is 32 cells and the picture shows the first 15, so the generator centres the caption in those and writes a second copy past the right edge, so every held line moves the counter onto letters.\n\nHolding a low ROM address line puts a seam through every letter, and holding a high one swaps in another part of the font. A data line held high or low stripes one dot column down every character, and crossing two address lines shuffles the rows inside each letter. Whacking the set jolts the address counter, so the letters run through the font until the counter resets.\n\nThe loop bus fill patches the keyer to the vision mixer\u2019s frame store, with only the colour going round the mixer\u2019s loop. Each letter holds what the store held under it, and every lap turns the hue again, so the type and the picture around it run through the rainbow. Holding Slip the counter makes both address counters lose count, so the letters run through the font and the block walks down the page while the button is down.',
    Panel: PinchfontPanel,
  },
  {
    id: 'enhancer',
    name: 'Circuit-bent enhancer',
    group: 'Between the station and the TV',
    says: 'A picture through a video enhancer with jumpers soldered across it, patched in between the deck and the set. The enhancer sharpens with a resonator tuned to the fine detail and mixes its ringing back into the picture. Each bend is one jumper. The Fault fader runs from the stock box on the left to the full bend on the right, so the bent picture sits next to the clean one.\n\nRinging feeds the resonator back on itself and tunes its coil up near the colour subcarrier, so the set decodes every edge’s ring as colour. With enough regeneration the ring grows by itself, and the sync pulse at each line’s start sets off bars of colour that build across the picture.\n\nSync from picture bends the stabilizer. That half of the box slices the signal for sync and stamps a fresh pulse wherever it finds one. With the slice level up in the picture, every dark shape counts as sync, so the box stamps black pulses through the picture and the dark shapes tear off to the right.\n\nSnapping feeds the output back to the input through two stages that each invert, so the feedback is positive. The picture snaps to black or white wherever it crosses a threshold and holds until the coupling capacitor lets go. At the full bend the loop oscillates by itself, and the picture sets where the bars fall.\n\nA screwdriver across the regeneration jumper drives the resonator past unity on any bend and shorts turns of the coil, tuning it above the subcarrier. The howl lays bars of colour over the picture that sweep through the hues as the short goes on and off.\n\nWhacking the set shakes the regeneration jumper, so the resonator howls for a moment and dies down.',
    Panel: EnhancerPanel,
  },
  {
    id: 'loosecable',
    name: 'Loose cable',
    group: 'Between the station and the TV',
    says: 'A station arrives over a lead whose plug is half out of the jack.\n\nThe S-video lead is plugged into a composite jack with its luma pin half out of its springs. The set receives mostly the chroma wire, with colour and burst at full strength over a picture and sync scaled down by the contact that is left. The colour glows over a dark picture, and the set holds lock until a saturated patch pulls it away. Seat the luma pin and the picture comes back.\n\nPull the chroma pin instead and the colour fades until the picture is black and white. A lead wired as the mirror image of its plug puts the luma through the capacitor the adapter keeps for the chroma wire, which passes only the edges and turns the sync into a spike at each end of the pulse.\n\nThe RCA plug hangs on its own weight, so bands of lines lose contact and come back, a different set every frame. With the centre pin breaking, each band loses the signal and the sync with it, and goes black. Press the shield too and its ground lifts, so mains hum lands on those lines. Press the centre pin to seat it, and only the hum remains while the picture and its sync hold. Push the plug home and the picture settles.\n\nWhacking the set bounces the plug in its jack. The loose pin of the S-video lead seats for a moment or leaves its springs, and the RCA plug loses contact on most lines. A tug on the S-video lead draws the luma pin most of the way out, so the set loses lock and the picture tears under the colour. A tug on the RCA plug works it loose.',
    Panel: LoosecablePanel,
  },
  {
    id: 'pirate',
    name: 'Pirate on your channel',
    group: 'Between the station and the TV',
    says: "A station on channel 2, and a second transmitter on the same channel sending a film. Its carrier sits a few hundred hertz off the station's, so the tuner passes both and the detector adds them. The two carriers fall in and out of step hundreds of times a second, so the picture brightens and darkens in horizontal bars that creep through it, and the film shows through the bars, positive in one bar and negative in the next. At an offset near 15.7 kHz, the line rate, the bars tilt into slants.\n\nThe second transmitter is a cheap one, and its free-running oscillator wanders kilohertz as it warms. The offset swings through zero, so the bars thin out, stop and run back.\n\nThe second transmitter's sync pulses beat through the picture as well. Where the two carriers cancel, the station's sync pulses shrink, so the set loses them on those bars and the picture tears. Closer in, the second carrier is the stronger one. The tuner's AGC turns the gain down to it, the set locks to its sync and colour burst, and the film takes over with the station's picture left as the bars.\n\nThe second tower stands on a different bearing from the station's, and rabbit ears pick up almost nothing from some directions. With the ears turned toward the station and away from the other tower, the second carrier falls by tens of decibels and its picture comes back clear. Turned toward the other tower, the ears hand the channel to the film.\n\nFull power switches in its amplifier while held, and its carrier climbs 20 dB and takes the channel.\n\nYour file and Camera put your own picture on the second transmitter.",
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
    says: 'A premium cable channel, scrambled at the head-end, with a descrambler box between the cable and the set. The box opens on the wrong settings, so the picture arrives scrambled.\n\nSync suppression cuts the carrier by 10 dB through the line and field blanking intervals, so the sync tips come out grey. The set\u2019s sync separator charges to the picture\u2019s shadows, so the lines tear around them, and the frame slips whenever a dark patch triggers the field oscillator. This set\u2019s colour killer is turned down, so the colour stays on with a weak burst and smears into the wrong hues on torn lines.\n\nInverted video is Zenith\u2019s SSAVI. It lifts the sync tips to blanking and sends the picture as a negative. Keyed modes is SSAVI as the head-end ran it, switching suppression and inversion on and off every few seconds.\n\nThe key rides the sound carrier, 4.5 MHz above the picture carrier. A pulse before each line tells the box where to open its gate, and a packet after each vertical interval names the field\u2019s mode. Off the sound carrier the receiver misses pulses, and those lines come through scrambled.\n\nThe gate restores the carrier, or stamps a fresh sync tip, where the head-end changed the line. A gate that opens late restores the wrong stretch, so the picture shifts sideways and its hues turn. The inverter turns back the fields the head-end inverted, and on a system that sends the picture upright it makes a negative.\n\nWiggling the drop cable weakens the channel while you hold it. Snow fills the picture, and the key receiver misses most of its pulses, so even a tuned box lets lines through scrambled. Whacking the set shakes a bad joint in the box, so the gate jumps and comes back.',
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
    says: 'A station on channel 2, on a set whose sync has grown too weak to pull its two oscillators in, so the picture tears and rolls. The receiver draws the picture with two oscillators, one for the lines and one for the fields, and the sync pulses in the broadcast pull each one into step. The shaded range on each rail is as far as the sync can pull its oscillator. Tune the line oscillator inside it and the picture only shifts sideways.\n\nTune it past the edge and every line starts further along than the one above, so the picture shears into slanting bars. The set finds the colour burst with the same timing, so on a torn line it samples the wrong part of the line. The colour killer is off, so each torn line takes its colour from whatever the gate lands on and comes out in hot bands. With the killer on, those lines come out grey.\n\nThe field oscillator works the same way down the screen. Past the edge of its range the picture rolls, faster the further you go, with the black blanking bar passing through it. The pad tunes both oscillators at once.\n\nWith a camera on the set, the camera films the screen and its shot is mixed back into the picture the set receives. The picture rolls further on every lap, so each lap smears down the screen, and a tint error turns its hue.\n\nTwisting the holds runs both oscillators far off while the button is held, and the picture shreds and rolls fast. Whacking the set jolts both oscillators toward their proper rates, so the picture locks for a moment and then drifts out again.',
    Panel: SlantrollPanel,
  },
]
