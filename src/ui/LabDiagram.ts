// The panel's drawings, mounted outside the app over a board of their own. The
// lab reaches the panel through this file alone. A drawing there has no rows
// under it and writes single controls, so everything else a control row would
// ask of the app is inert.

export { Button } from './Button'
export { ChromaKeyBends } from './ChromaKeyBench'
export { ChyronBends } from './ChyronDiagram'
export { hueColour } from './hueKey'
export { ClipLeadsDrawing as ClipLeadsBends } from './ClipLeadsDiagram'
export { CochannelBends } from './CochannelDiagram'
export { DescramblerDiagram as DescramblerBends } from './DescramblerDiagram'
export { FeedContactBends, FeedPlugBends } from './FeedCableDiagram'
export { SyncBends } from './SyncDiagram'
// The app's segmented choice and lone switch, so every toggle in the lab is the
// panel's own.
export { ToggleButton, ToggleButtonGroup } from './ToggleButtonGroup'
export { MenuItem, Popover } from './Popover'
// The panel's names for a routing's two ends.
export { sourceLabel, targetLabel } from './modSlots'
// How the panel tells a finger from a mouse, and lets a swipe past a fader.
export { useMediaQuery } from './useMediaQuery'
export { useTouchTrack } from './useTouchTrack'
// Filming the canvas with its sound, and handing the file or a link on.
export { useCapture } from './useCapture'
export { canShare, copyLink, deliver, shareLink } from './deliver'
export { clockOf } from './format'
export {
  TapeKeys,
  PatchBench,
  LabChoice,
  LabSwitch,
  ResetButton,
  LabDrawing,
} from './LabDrawing'
export type { Jolt, Jolts, LabReset, TapeKey, LabOption } from './LabDrawing'
