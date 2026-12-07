import { useState } from 'react'

import { cx } from '../ui/cx'
import styles from './cam.module.css'
import {
  CaptionIcon,
  MicIcon,
  MoreIcon,
  OpenIcon,
  SideIcon,
  TiltIcon,
} from './icons'
import { Switch, SwitchLink } from './Switch'

// The switches on the set itself, folded under more down the picture's left
// edge with the way to the full app. A switch that is on stays out, so the
// picture never changes for a reason the page is hiding.
export function SetSwitches(props: {
  tilt: { supported: boolean; on: boolean; onToggle: () => void }
  side: { shown: boolean; on: boolean; onToggle: () => void }
  sound: { on: boolean; onToggle: () => void }
  captions: { shown: boolean; on: boolean; onToggle: () => void }
  fullHref: string
}) {
  const { tilt, side, sound, captions } = props
  const [open, setOpen] = useState(false)
  return (
    <div className={cx(styles.switches, styles.left)}>
      <Switch
        on={open}
        label="more"
        title="tilt, on side, sound, captions and the full app"
        onClick={() => setOpen(!open)}
      >
        <MoreIcon />
      </Switch>
      {tilt.supported && (open || tilt.on) ? (
        <Switch
          on={tilt.on}
          label="tilt"
          title="steer the loop by tilting the phone"
          onClick={() => tilt.onToggle()}
        >
          <TiltIcon />
        </Switch>
      ) : null}
      {side.shown && (open || side.on) ? (
        <Switch
          on={side.on}
          label="on side"
          title="stand the set on its side, so the scan runs down the picture"
          onClick={() => side.onToggle()}
        >
          <SideIcon />
        </Switch>
      ) : null}
      {open || sound.on ? (
        <Switch
          on={sound.on}
          label="sound"
          title="let the room's sound shake the set"
          onClick={() => sound.onToggle()}
        >
          <MicIcon />
        </Switch>
      ) : null}
      {captions.shown && (open || captions.on) ? (
        <Switch
          on={captions.on}
          label="captions"
          title="key what people near the phone say into the picture"
          onClick={() => captions.onToggle()}
        >
          <CaptionIcon />
        </Switch>
      ) : null}
      {open ? (
        <SwitchLink
          href={props.fullHref}
          label="full app"
          title="open the whole instrument on this look"
        >
          <OpenIcon />
        </SwitchLink>
      ) : null}
    </div>
  )
}
