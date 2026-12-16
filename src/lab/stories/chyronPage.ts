import { wrapText } from '../../core/signal/captionwrap'

// Twelve cells of six-sample dots fill most of the active line, so the caption
// goes up as a two-row lower third.
const ROW_CELLS = 12
// Column line A3 is worth eight cells, so a row centred on cell 8 has letters
// on both sides of it, and holding A3 moves the right-hand letters over the
// left-hand ones.
const MIDDLE_CELL = 8
// Column line A4 is worth sixteen cells. The picture shows the first fifteen
// and a half cells of each row, so the generator keeps a second copy of the
// row one cell into the second half, past the right edge, where only a held A4
// reads it. The cell's margin keeps the copy clear of the edge of the tube.
const HIDDEN_COPY = 17

// Each row of the page as the generator writes it: centred on MIDDLE_CELL in
// the part of the row that shows, and again from HIDDEN_COPY.
export const pageRows = (words: string) =>
  wrapText(words, ROW_CELLS).map(row => {
    const shown = Math.max(
      0,
      MIDDLE_CELL - Math.ceil(Array.from(row).length / 2),
    )
    return `${' '.repeat(shown)}${row}`.padEnd(HIDDEN_COPY) + row
  })
