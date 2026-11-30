package terminal

import (
	"strings"
	"unicode/utf8"

	"spwn.sh/app/cli/presentation/ui"
)

// value: the escape each tone is written with for a person, and each mark's glyph. A pipe gets neither.
var (
	escapes = map[ui.Tone]string{ui.OK: "\x1b[32m", ui.Warn: "\x1b[33m", ui.Error: "\x1b[31m", ui.Muted: "\x1b[2m", ui.Strong: "\x1b[1m", ui.Accent: "\x1b[34m"}
	glyphs  = map[ui.Mark]string{ui.Fine: "●", ui.Degraded: "◐", ui.Absent: "○", ui.Broken: "✕"}
	marked  = map[ui.Mark]ui.Tone{ui.Fine: ui.OK, ui.Degraded: ui.Warn, ui.Broken: ui.Error, ui.Absent: ui.Muted}
)

const reset = "\x1b[0m"

// value: a view for the reader it has.
func Write(reader Reader, view ui.View) string {
	if reader == Person {
		return Human(view)
	}
	return Plain(view)
}

// invariant: the plain form is one record per line, its fields apart by one tab, with no escape, no glyph and no
// padding, so that `grep` and `cut` read it; it may change between versions, and `--json` is the contract.
func Plain(view ui.View) string {
	var b strings.Builder
	for _, block := range view.Blocks {
		switch v := block.(type) {
		case ui.Heading:
			b.WriteString(v.Text.Text + "\n")
		case ui.Fields:
			for _, field := range v.Fields {
				b.WriteString(field.Label + "\t" + field.Value.Text + "\n")
			}
		case ui.Table:
			for _, row := range v.Rows {
				b.WriteString(joined(row, "\t", func(c ui.Cell) string { return c.Text }) + "\n")
			}
		case ui.Lines:
			for _, line := range v.Lines {
				b.WriteString(line.Text + "\n")
			}
		case ui.Refusal:
			b.WriteString(refused(v))
		}
	}
	return b.String()
}

// invariant: the human form is the same records, aligned, each cell in its tone and after the glyph of its mark, a
// table under the names of its columns.
func Human(view ui.View) string {
	var b strings.Builder
	for _, block := range view.Blocks {
		switch v := block.(type) {
		case ui.Heading:
			b.WriteString(toned(ui.Cell{Text: v.Text.Text, Tone: ui.Strong, Mark: v.Text.Mark}) + "\n")
		case ui.Fields:
			width := 0
			for _, field := range v.Fields {
				width = max(width, utf8.RuneCountInString(field.Label))
			}
			for _, field := range v.Fields {
				b.WriteString(toned(ui.Cell{Text: padded(field.Label, width), Tone: ui.Muted}) + "  " + toned(field.Value) + "\n")
			}
		case ui.Table:
			b.WriteString(table(v))
		case ui.Lines:
			for _, line := range v.Lines {
				b.WriteString(toned(line) + "\n")
			}
		case ui.Refusal:
			b.WriteString(toned(ui.Cell{Text: v.Says, Tone: ui.Error}) + "\n")
			if v.Repair != "" {
				b.WriteString("  " + v.Leads + ": " + v.Repair + "\n")
			}
		}
	}
	return b.String()
}

func refused(v ui.Refusal) string {
	said := v.Says + "\n"
	if v.Repair != "" {
		said += "  " + v.Leads + ": " + v.Repair + "\n"
	}
	return said
}

func table(v ui.Table) string {
	widths := make([]int, len(v.Columns))
	for i, column := range v.Columns {
		widths[i] = utf8.RuneCountInString(column)
	}
	for _, row := range v.Rows {
		for i, c := range row {
			if i == len(widths) {
				widths = append(widths, 0)
			}
			widths[i] = max(widths[i], width(c))
		}
	}
	var b strings.Builder
	if len(v.Columns) > 0 {
		names := make([]ui.Cell, len(v.Columns))
		for i, column := range v.Columns {
			names[i] = ui.Cell{Text: column, Tone: ui.Muted}
		}
		b.WriteString(aligned(names, widths) + "\n")
	}
	for _, row := range v.Rows {
		b.WriteString(aligned(row, widths) + "\n")
	}
	return b.String()
}

func aligned(row []ui.Cell, widths []int) string {
	cells := make([]string, len(row))
	for i, c := range row {
		cells[i] = toned(c)
		if i < len(row)-1 {
			cells[i] += strings.Repeat(" ", widths[i]-width(c))
		}
	}
	return strings.Join(cells, "  ")
}

func width(c ui.Cell) int {
	if glyph, has := glyphs[c.Mark]; has {
		return utf8.RuneCountInString(glyph) + 1 + utf8.RuneCountInString(c.Text)
	}
	return utf8.RuneCountInString(c.Text)
}

func toned(c ui.Cell) string {
	text := c.Text
	if glyph, has := glyphs[c.Mark]; has {
		text = escapes[marked[c.Mark]] + glyph + reset + " " + text
	}
	if escape, has := escapes[c.Tone]; has {
		return escape + text + reset
	}
	return text
}

func padded(text string, width int) string {
	return text + strings.Repeat(" ", width-utf8.RuneCountInString(text))
}

func joined(cells []ui.Cell, by string, text func(ui.Cell) string) string {
	said := make([]string, len(cells))
	for i, c := range cells {
		said[i] = text(c)
	}
	return strings.Join(said, by)
}
