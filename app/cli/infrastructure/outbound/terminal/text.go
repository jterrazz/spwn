package terminal

import (
	"strings"
	"unicode"

	"spwn.sh/app/cli/presentation/ui"
)

// invariant: what a view says reaches the terminal as text alone, whoever wrote it: every control character and every
// bidi control is dropped, so no answer moves the cursor, colours the screen, rings, or reorders a line. A label, a
// heading and a cell are one record each, so a tab, a newline or a carriage return in one is one blank; a line block
// and the sentence and repair of a refusal are said as written, so they keep their newlines and their tabs.
func cleaned(view ui.View) ui.View {
	blocks := make([]ui.Block, len(view.Blocks))
	for i, block := range view.Blocks {
		switch v := block.(type) {
		case ui.Heading:
			v.Text.Text = printable(v.Text.Text, false)
			blocks[i] = v
		case ui.Fields:
			fields := make([]ui.Field, len(v.Fields))
			for j, field := range v.Fields {
				field.Label, field.Value.Text = printable(field.Label, false), printable(field.Value.Text, false)
				fields[j] = field
			}
			blocks[i] = ui.Fields{Fields: fields}
		case ui.Table:
			columns := make([]string, len(v.Columns))
			for j, column := range v.Columns {
				columns[j] = printable(column, false)
			}
			rows := make([][]ui.Cell, len(v.Rows))
			for j, row := range v.Rows {
				rows[j] = make([]ui.Cell, len(row))
				for k, c := range row {
					c.Text = printable(c.Text, false)
					rows[j][k] = c
				}
			}
			blocks[i] = ui.Table{Columns: columns, Rows: rows}
		case ui.Lines:
			lines := make([]ui.Cell, len(v.Lines))
			for j, line := range v.Lines {
				line.Text = printable(line.Text, true)
				lines[j] = line
			}
			blocks[i] = ui.Lines{Lines: lines}
		case ui.Refusal:
			v.Says, v.Leads, v.Repair = printable(v.Says, true), printable(v.Leads, false), printable(v.Repair, true)
			blocks[i] = v
		default:
			blocks[i] = block
		}
	}
	return ui.View{Blocks: blocks}
}

func printable(text string, lines bool) string {
	return strings.Map(func(r rune) rune {
		switch {
		case lines && (r == '\n' || r == '\t'):
			return r
		case r == '\n' || r == '\t' || r == '\r':
			return ' '
		case unicode.IsControl(r) || unicode.Is(unicode.Bidi_Control, r):
			return -1
		}
		return r
	}, text)
}

// invariant: a column is as wide as its text on the screen, never as its count of runes: a wide letter (a Chinese,
// Japanese or Korean one, a full-width form, an emoji) takes two cells, a combining mark or a zero-width format
// character none, any other one.
func cells(text string) int {
	n := 0
	for _, r := range text {
		switch {
		case unicode.In(r, unicode.Mn, unicode.Me, unicode.Cf):
		case wide(r):
			n += 2
		default:
			n++
		}
	}
	return n
}

// value: the blocks of the East Asian wide and full-width letters, and of the emoji a terminal draws two cells wide.
var wides = [][2]rune{
	{0x1100, 0x115F}, {0x231A, 0x231B}, {0x2329, 0x232A}, {0x23E9, 0x23EC}, {0x23F0, 0x23F0}, {0x23F3, 0x23F3},
	{0x25FD, 0x25FE}, {0x2614, 0x2615}, {0x2648, 0x2653}, {0x267F, 0x267F}, {0x2693, 0x2693}, {0x26A1, 0x26A1},
	{0x26AA, 0x26AB}, {0x26BD, 0x26BE}, {0x26C4, 0x26C5}, {0x26CE, 0x26CE}, {0x26D4, 0x26D4}, {0x26EA, 0x26EA},
	{0x26F2, 0x26F3}, {0x26F5, 0x26F5}, {0x26FA, 0x26FA}, {0x26FD, 0x26FD}, {0x2705, 0x2705}, {0x270A, 0x270B},
	{0x2728, 0x2728}, {0x274C, 0x274C}, {0x274E, 0x274E}, {0x2753, 0x2755}, {0x2757, 0x2757}, {0x2795, 0x2797},
	{0x27B0, 0x27B0}, {0x27BF, 0x27BF}, {0x2B1B, 0x2B1C}, {0x2B50, 0x2B50}, {0x2B55, 0x2B55}, {0x2E80, 0x303E},
	{0x3041, 0x33FF}, {0x3400, 0x4DBF}, {0x4E00, 0x9FFF}, {0xA000, 0xA4CF}, {0xA960, 0xA97F}, {0xAC00, 0xD7A3},
	{0xF900, 0xFAFF}, {0xFE10, 0xFE19}, {0xFE30, 0xFE6F}, {0xFF00, 0xFF60}, {0xFFE0, 0xFFE6}, {0x16FE0, 0x18CFF},
	{0x1B000, 0x1B2FF}, {0x1F004, 0x1F004}, {0x1F0CF, 0x1F0CF}, {0x1F18E, 0x1F18E}, {0x1F191, 0x1F19A},
	{0x1F200, 0x1F251}, {0x1F300, 0x1F64F}, {0x1F680, 0x1F6FF}, {0x1F7E0, 0x1F7EB}, {0x1F90C, 0x1F9FF},
	{0x1FA70, 0x1FAFF}, {0x20000, 0x3FFFD},
}

func wide(r rune) bool {
	for _, block := range wides {
		if r >= block[0] && r <= block[1] {
			return true
		}
	}
	return false
}
