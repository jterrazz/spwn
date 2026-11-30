package page

import (
	"encoding/json"
	"math"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/activity/contract"
)

// value: the label each span is picked by, in the order the page offers them.
var spans = []extension.Option{{ID: "6m", Label: "6 min"}, {ID: "1h", Label: "1 h"}, {ID: "24h", Label: "24 h"}}

// value: how a machine is marked and said in its row: this Mac by its system, at the top of the tree; a machine the
// released Spwn runs on it by its system, nested under it.
type kind struct {
	mark, says, state string
	nested            bool
}

var (
	here  = kind{mark: "mac", says: "This Mac · macOS", state: "Online"}
	kinds = map[string]kind{
		"linux": {mark: "blue", says: "Linux workspace · on This Mac", state: "Running", nested: true},
		"macos": {mark: "purple", says: "macOS workspace · on This Mac", state: "Running", nested: true},
	}
)

// invariant: the presenter is pure: it folds what `activity.show` answered into the document of the page, in the shape
// the desktop's Activity page draws, and says nothing the answer did not give. What was not read reads as words,
// never a zero; a series is drawn from two points read, the gaps left out; the disk and the network read how fast they
// moved, in megabytes a second; and what no meter reads yet, the busiest processes, is a table that lists none.
func Activity(answer json.RawMessage) (extension.Document, error) {
	var read contract.Activity
	if err := json.Unmarshal(answer, &read); err != nil {
		return extension.Document{}, err
	}
	picked := spanOf(read.Span)
	says := "last " + picked.Label
	if read.Machine != "" {
		says = read.Machine + " · " + says
	}
	document := extension.Document{
		Says: says,
		None: "What a machine reports appears here as soon as it does.",
		Span: &extension.Pick{Options: spans, Picked: picked.ID},
	}
	if len(read.Samples) == 0 {
		return document, nil
	}
	tiles, row := measured(read)
	document.Blocks = blocks(tiles, [][]extension.Cell{row})
	return document, nil
}

// value: the option of the span read, six minutes when none of them is.
func spanOf(id string) extension.Option {
	for _, span := range spans {
		if span.ID == id {
			return span
		}
	}
	return spans[0]
}

// value: the words of the scope that holds every machine, as the page offers it.
const everyLabel = "All machines"

// invariant: the presenter of every machine folds each row of the scope into a row of "By machine", in the order of
// the scope: a machine read is its own row; one that was never sampled says so; one that could not be read says why,
// marked "Not read", and holds no figure. The tiles are the figures of the first machine read, the one the tree lists
// first, which the page says, and no tile adds machines together.
func Every(scoped json.RawMessage) (extension.Document, error) {
	var read extension.Scoped[contract.Activity]
	if err := json.Unmarshal(scoped, &read); err != nil {
		return extension.Document{}, err
	}
	picked := spans[0]
	options := []extension.Option{{ID: extension.Everywhere, Label: everyLabel}}
	rows := [][]extension.Cell{}
	var tiles []extension.Tile
	var first string
	for _, scopedRow := range read.Rows {
		options = append(options, extension.Option{ID: scopedRow.Target, Label: scopedRow.Target})
		answer := scopedRow.Answer
		switch {
		case answer == nil:
			why := "not read"
			if scopedRow.Missed != nil {
				why = scopedRow.Missed.Why
			}
			rows = append(rows, unread(scopedRow.Target, why))
		case len(answer.Samples) == 0:
			picked = spanOf(answer.Span)
			rows = append(rows, unread(scopedRow.Target, "never sampled"))
		default:
			picked = spanOf(answer.Span)
			measuredTiles, row := measured(*answer)
			rows = append(rows, row)
			if tiles == nil {
				tiles, first = measuredTiles, scopedRow.Target
			}
		}
	}
	says := everyLabel + " · last " + picked.Label
	if read.Scope != extension.Everywhere {
		says = read.Scope + " · last " + picked.Label
	} else if first != "" {
		says = everyLabel + " · the figures of " + first + " · last " + picked.Label
	}
	document := extension.Document{
		Says:  says,
		None:  "What a machine reports appears here as soon as it does.",
		Span:  &extension.Pick{Options: spans, Picked: picked.ID},
		Scope: &extension.Pick{Options: options, Picked: read.Scope},
	}
	if len(read.Rows) == 0 {
		return document, nil
	}
	document.Blocks = blocks(tiles, rows)
	return document, nil
}

func unread(machine, why string) []extension.Cell {
	return []extension.Cell{
		extension.Named{Label: machine, Mark: "blue", Opens: extension.MachinePlace(machine)},
		extension.Text{Quiet: true, Text: why},
		extension.Text{Quiet: true, Text: "no point"},
		extension.Text{Quiet: true, Text: "not read"},
		extension.Badge{Tone: extension.Warn, Text: "Not read"},
	}
}

// invariant: with no machine read, the four tiles are said "Not read", never a zero.
func blocks(tiles []extension.Tile, rows [][]extension.Cell) []extension.Block {
	if tiles == nil {
		notRead := extension.Said{Words: "Not read"}
		tiles = []extension.Tile{{Title: "CPU", Reads: notRead}, {Title: "Memory", Reads: notRead}, {Title: "Disk", Reads: notRead}, {Title: "Network", Reads: notRead}}
	}
	return []extension.Block{
		extension.Tiles{Tiles: tiles},
		extension.Table{Title: "By machine", Columns: []string{"Machine", "Kind", "CPU", "Memory", "State"}, None: "No Mac is listed.", Rows: rows},
		extension.Table{Title: "Busiest", Columns: []string{"Process", "Machine", "CPU", "Memory"}, None: "No process is listed.", Rows: [][]extension.Cell{}},
	}
}

// value: the four tiles and the row of one machine read, sampled at least once.
func measured(read contract.Activity) ([]extension.Tile, []extension.Cell) {
	var busy, memory, written, received []float64
	for _, sample := range read.Samples {
		if sample.Busy != nil && sample.Memory != nil {
			busy = append(busy, float64(*sample.Busy))
			memory = append(memory, gigabytes(sample.Memory.Used))
		}
	}
	for _, rate := range read.Rates {
		written = append(written, rate.Written)
		received = append(received, rate.Received)
	}
	notRead := extension.Said{Words: "Not read"}
	cpu, mem := extension.Tile{Title: "CPU", Reads: notRead}, extension.Tile{Title: "Memory", Reads: notRead}
	disk, network := extension.Tile{Title: "Disk", Reads: notRead}, extension.Tile{Title: "Network", Reads: notRead}
	shown, known := kinds[read.System]
	if read.Machine == extension.ThisMac {
		shown, known = here, true
	}
	says := shown.says
	if !known {
		says = "not read"
	}
	row := []extension.Cell{
		extension.Named{Label: read.Machine, Mark: shown.mark, Nested: shown.nested, Opens: extension.MachinePlace(read.Machine)},
		extension.Text{Quiet: true, Text: says},
		extension.Text{Quiet: true, Text: "no point"},
		extension.Text{Quiet: true, Text: "not read"},
		extension.Badge{Tone: extension.Warn, Text: "Not read"},
	}
	if read.Now != nil && read.Memory != nil {
		cpu.Reads = extension.Measured{Amount: percent(*read.Now)}
		cpu.Series = drawn(100, 1, busy)
		mem.Reads = extension.Measured{Amount: of(read.Memory)}
		mem.Series = drawn(gigabytes(read.Memory.Total), 2, memory)
		row[2] = extension.Amount{Amount: percent(*read.Now)}
		if len(busy) > 1 {
			row[2] = extension.Spark{Amount: percent(*read.Now), Series: extension.Series{Ceiling: 100, Measure: 1, Points: busy}}
		}
		whole := gigabytes(read.Memory.Total)
		row[3] = extension.Meter{Amount: extension.Quantity{Unit: extension.Gigabytes, Value: gigabytes(read.Memory.Used), Of: &whole}, Measure: 2}
	}
	if read.Written != nil && read.Received != nil {
		disk.Reads = extension.Measured{Amount: extension.Quantity{Unit: extension.MegabytesASec, Value: *read.Written, Note: "written"}}
		disk.Series = drawn(ceiling(written), 3, written)
		network.Reads = extension.Measured{Amount: extension.Quantity{Unit: extension.MegabytesASec, Value: *read.Received, Note: "in"}}
		network.Series = drawn(ceiling(received), 4, received)
	}
	if last := read.Samples[len(read.Samples)-1]; last.Busy != nil {
		row[4] = extension.Badge{Tone: extension.OK, Text: shown.state}
	}
	return []extension.Tile{cpu, mem, disk, network}, row
}

func percent(value int) extension.Quantity {
	return extension.Quantity{Unit: extension.Percent, Value: float64(value)}
}

// invariant: a size is said in gigabytes of 2^30 bytes, as a Mac says its memory, to a tenth.
func gigabytes(bytes int64) float64 {
	return math.Round(float64(bytes)/(1<<30)*10) / 10
}

func of(size *contract.Size) extension.Quantity {
	whole := gigabytes(size.Total)
	return extension.Quantity{Unit: extension.Gigabytes, Value: gigabytes(size.Used), Of: &whole}
}

// invariant: a rate is drawn under the highest of its points, rounded up to a whole megabyte a second, never under one.
func ceiling(points []float64) float64 {
	highest := 1.0
	for _, point := range points {
		highest = max(highest, math.Ceil(point))
	}
	return highest
}

// invariant: a series is drawn from two points or more; one point is no line.
func drawn(ceiling float64, measure int, points []float64) *extension.Series {
	if len(points) < 2 {
		return nil
	}
	return &extension.Series{Ceiling: ceiling, Measure: measure, Points: points}
}
