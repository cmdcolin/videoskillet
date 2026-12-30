import { useState } from 'react'

import styles from './ChangeList.module.css'
import { ControlSlider } from './ControlSlider'
import { groupOf, groupOpens, stageOf } from './placement'
import { Popover } from './Popover'
import { Rack } from './Slider'
import { useStacked } from './useStacked'

import type { Group, SliderDef } from './controls'

// What the look on screen is actually made of: every control sitting off stock,
// in signal-path order, as live rows under the group each came from.
//
// A button in the patch section, opening the list over the panel rather than
// inside it. Laid out in the panel the list grew on its own: every first edit
// of a control added a row above everything you work on, and the row under your
// pointer moved 44px down the screen mid-drag. In the top layer nothing in the
// panel moves.
//
// The rows are the real ones: the thing that made the look is the thing you
// drag, and each row carries its own ↺ for putting one piece back without losing
// the rest. The group captions between them open that module on the map.
//
// On the stacked phone layout the button narrows the panel to the same controls
// instead, since the panel's own scroller already holds rows well.
export function ChangeList(props: {
  sliders: readonly SliderDef[]
  // The stages a caption can jump to right now — see GroupCaption.
  openStages: ReadonlySet<string>
  onOpenGroup: (stage: string, group: string) => void
  showing: boolean
  onToggleShowing: () => void
}) {
  const stacked = useStacked()
  // Membership is sticky: a row leaving the list the instant it reaches its
  // default would unmount the range input mid-drag, which is the ordinary way
  // to turn a fault off. The list only re-syncs when a key arrives that it
  // didn't have — a preset, a mutate, a saved look, a link — or when the board
  // is cleaned outright.
  const [held, setHeld] = useState<readonly SliderDef[]>(props.sliders)
  const stale =
    props.sliders.some(s => !held.includes(s)) ||
    (props.sliders.length === 0 && held.length > 0)
  if (stale) setHeld(props.sliders)
  const list = stale ? props.sliders : held
  const count = props.sliders.length
  const label =
    count === 0 ? 'no changes' : `${count} change${count === 1 ? '' : 's'}`
  if (count === 0 && list.length === 0) return null
  if (stacked)
    return (
      <button
        className={styles.open}
        title="narrow the panel to every control this patch moves off stock"
        onClick={props.onToggleShowing}
      >
        {props.showing ? 'show every control' : label}
      </button>
    )
  return (
    <Popover
      align="start"
      trigger={attrs => (
        <button
          {...attrs}
          className={styles.open}
          title="every control this patch moves off stock, as the rows that move them"
        >
          {label}
        </button>
      )}
    >
      {id => (
        <div className={styles.body}>
          <Rack sliders={list}>
            {list.map((s, i) => {
              const group = groupOf(s.key)
              const prev = i === 0 ? undefined : groupOf(list[i - 1]!.key)
              return (
                <div key={s.key}>
                  {group === prev ? null : (
                    <GroupCaption
                      group={group}
                      closes={id}
                      openStages={props.openStages}
                      onOpen={props.onOpenGroup}
                    />
                  )}
                  <ControlSlider slider={s} />
                </div>
              )
            })}
          </Rack>
        </div>
      )}
    </Popover>
  )
}

// Which module the rows under it came from, and the way back to it on the map.
// Only a button for a group in a stage that will actually open: a branch — the
// sound, input B — and, for B, the mixer it arrives at open onto nothing while
// that branch has no input.
function GroupCaption(props: {
  group: Group | undefined
  closes: string
  openStages: ReadonlySet<string>
  onOpen: (stage: string, group: string) => void
}) {
  const group = props.group
  if (group === undefined) return null
  const stage = stageOf(group)
  return groupOpens(group, props.openStages) ? (
    <button
      className={styles.from}
      title={`open ${group.name} in the ${stage} stage`}
      popoverTarget={props.closes}
      popoverTargetAction="hide"
      onClick={() => props.onOpen(stage, group.name)}
    >
      {group.name}
    </button>
  ) : (
    <div className={styles.from}>{group.name}</div>
  )
}
