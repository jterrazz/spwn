package presenter

import (
	"strconv"
	"strings"

	"spwn.sh/app/cli/presentation/ui"
	"spwn.sh/core/kernel/page"
)

// value: the tone of the command line each tone of a page is drawn in.
var tones = map[page.Tone]ui.Tone{page.Bad: ui.Error, page.Warn: ui.Warn, page.OK: ui.OK, page.Busy: ui.Strong, page.New: ui.Strong}

// invariant: any document of blocks is drawn here, block by block in its order, with what each block holds and
// nothing more: the sentence of the page first, then each block, and the words the page says while it holds none.
func Blocks(document page.Document) ui.View {
	view := ui.View{Blocks: []ui.Block{ui.Heading{Text: ui.Plain(document.Says)}}}
	for _, block := range document.Blocks {
		view.Blocks = append(view.Blocks, drawn(block)...)
	}
	if none(document.Blocks) && document.None != "" {
		view.Blocks = append(view.Blocks, quiet(document.None))
	}
	return view
}

func drawn(block page.Block) []ui.Block {
	switch b := block.(type) {
	case page.Notice:
		return []ui.Block{ui.Lines{Lines: []ui.Cell{{Text: b.Title, Tone: tones[b.Tone]}, ui.Plain(b.Detail)}}}
	case page.Tiles:
		fields := ui.Fields{}
		for _, tile := range b.Tiles {
			fields.Fields = append(fields.Fields, ui.Field{Label: tile.Title, Value: ui.Plain(reading(tile.Reads))})
		}
		return []ui.Block{fields}
	case page.Briefs:
		if none(b.Briefs) {
			return []ui.Block{quiet(b.None)}
		}
		fields := ui.Fields{}
		for _, brief := range b.Briefs {
			fields.Fields = append(fields.Fields, ui.Field{Label: brief.Title, Value: ui.Plain(brief.Says)})
		}
		return []ui.Block{fields}
	case page.Table:
		return titled(b.Title, table(b))
	case page.Cards:
		rows := ui.Table{}
		for _, card := range b.Cards {
			row := []ui.Cell{{Text: card.Label, Tone: ui.Strong}, ui.Plain(card.Line)}
			if card.Badge != nil {
				row = append(row, ui.Cell{Text: card.Badge.Text, Tone: tones[card.Badge.Tone]})
			}
			rows.Rows = append(rows.Rows, row)
		}
		return titled(b.Title, rows)
	case page.Code:
		lines := ui.Lines{}
		for _, line := range b.Lines {
			lines.Lines = append(lines.Lines, ui.Cell{Text: line.Text, Tone: changed[line.Change]})
		}
		return titled(b.Title, lines)
	case page.Holds:
		fields := ui.Fields{}
		for _, row := range b.Rows {
			fields.Fields = append(fields.Fields, ui.Field{Label: row.Label, Value: ui.Plain(parts(row.Parts))})
		}
		return titled(b.Title, fields)
	case page.Words:
		return titled(b.Title, ui.Lines{Lines: []ui.Cell{ui.Plain(b.Text)}})
	case page.Browser:
		lines := ui.Lines{}
		for _, row := range b.Rows {
			lines.Lines = append(lines.Lines, ui.Cell{Text: strings.Repeat("  ", row.Deep) + row.Label, Tone: current[row.Current]})
		}
		if none(b.Rows) {
			lines.Lines = append(lines.Lines, ui.Cell{Text: b.None, Tone: ui.Muted})
		}
		return []ui.Block{lines}
	case page.Facts:
		fields := ui.Fields{}
		for _, fact := range b.Facts {
			fields.Fields = append(fields.Fields, ui.Field{Label: fact.Label, Value: cell(fact.Value)})
		}
		return titled(b.Title, fields)
	case page.Split:
		var blocks []ui.Block
		for _, inner := range append(append([]page.Block{}, b.Main...), b.Side...) {
			blocks = append(blocks, drawn(inner)...)
		}
		return blocks
	}
	return nil
}

var (
	changed = map[string]ui.Tone{page.LineAdded: ui.OK, page.LineChanged: ui.Warn}
	current = map[bool]ui.Tone{true: ui.Strong}
)

func titled(title string, block ui.Block) []ui.Block {
	if title == "" {
		return []ui.Block{block}
	}
	return []ui.Block{ui.Heading{Text: ui.Plain(title)}, block}
}

func quiet(said string) ui.Block { return ui.Lines{Lines: []ui.Cell{{Text: said, Tone: ui.Muted}}} }

func table(b page.Table) ui.Block {
	if none(b.Rows) {
		return quiet(b.None)
	}
	drawnTable := ui.Table{Columns: b.Columns}
	for _, row := range b.Rows {
		cells := make([]ui.Cell, 0, cap(row))
		for _, c := range row {
			cells = append(cells, cell(c))
		}
		drawnTable.Rows = append(drawnTable.Rows, cells)
	}
	return drawnTable
}

func cell(c page.Cell) ui.Cell {
	switch v := c.(type) {
	case page.Text:
		return ui.Cell{Text: v.Text, Tone: quietly[v.Quiet]}
	case page.Named:
		return ui.Cell{Text: v.Label, Tone: ui.Strong}
	case page.Badge:
		return ui.Cell{Text: v.Text, Tone: tones[v.Tone]}
	case page.Amount:
		return ui.Plain(quantity(v.Amount))
	case page.Meter:
		return ui.Plain(quantity(v.Amount))
	case page.Spark:
		return ui.Plain(quantity(v.Amount))
	case page.Instant:
		return ui.Plain(v.At)
	case page.Duration:
		return ui.Plain(strconv.Itoa(v.Seconds) + " s")
	case page.Pressed:
		return ui.Cell{Text: label(v.Action), Tone: ui.Muted}
	}
	return ui.Cell{}
}

var quietly = map[bool]ui.Tone{true: ui.Muted}

func label(action page.Button) string {
	switch a := action.(type) {
	case page.Ask:
		return a.Label
	case page.Open:
		return a.Label
	}
	return ""
}

func reading(r page.Reading) string {
	switch v := r.(type) {
	case page.Measured:
		return quantity(v.Amount)
	case page.Said:
		return strings.TrimSpace(v.Figure + " " + v.Words)
	}
	return ""
}

func quantity(q page.Quantity) string {
	said := strconv.FormatFloat(q.Value, 'f', -1, 64)
	if q.Of != nil {
		said += " / " + strconv.FormatFloat(*q.Of, 'f', -1, 64)
	}
	return strings.TrimSpace(said + " " + string(q.Unit) + " " + q.Things)
}

func parts(held []page.Part) string {
	said := make([]string, 0, cap(held))
	for _, part := range held {
		switch p := part.(type) {
		case page.Chip:
			said = append(said, p.Label)
		case page.Word:
			said = append(said, p.Text)
		}
	}
	return strings.Join(said, " ")
}

// value: whether a list holds nothing; a presenter counts nothing, and only asks this.
func none[T any](items []T) bool {
	for range items {
		return false
	}
	return true
}
