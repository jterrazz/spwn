package page

import (
	"encoding/json"
	"math"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/activity/contract"
)

// value: the label each span is picked by, in the order the page offers them.
var spans = []extension.Option{{ID: "6m", Label: "6 min"}, {ID: "1h", Label: "1 h"}, {ID: "24h", Label: "24 h"}}

// value: how a machine of each system is marked and said in its row.
var kinds = map[string]struct{ mark, says string }{
	"linux": {"blue", "Linux workspace"},
	"macos": {"purple", "macOS workspace"},
}

// invariant: the presenter is pure: it folds what `activity.show` answered into the document of the page, in the shape
// the desktop's Activity page draws, and says nothing the answer did not give. What was not read reads as words,
// never a zero; a series is drawn from two samples read, the gaps left out; and what no meter reads yet (the network,
// the busiest processes) is said so.
func Activity(answer json.RawMessage) (extension.Document, error) {
	var read contract.Activity
	if err := json.Unmarshal(answer, &read); err != nil {
		return extension.Document{}, err
	}
	picked := spans[0]
	for _, span := range spans {
		if span.ID == read.Span {
			picked = span
		}
	}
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
	var busy, memory, disk []float64
	for _, sample := range read.Samples {
		if sample.Busy != nil && sample.Memory != nil && sample.Disk != nil {
			busy = append(busy, float64(*sample.Busy))
			memory = append(memory, gigabytes(sample.Memory.Used))
			disk = append(disk, gigabytes(sample.Disk.Used))
		}
	}
	notRead := extension.Said{Words: "Not read"}
	cpu, mem, used := extension.Tile{Title: "CPU", Reads: notRead}, extension.Tile{Title: "Memory", Reads: notRead}, extension.Tile{Title: "Disk", Reads: notRead}
	kind := kinds[read.System]
	row := []extension.Cell{
		extension.Named{Label: read.Machine, Mark: kind.mark, Nested: true},
		extension.Text{Quiet: true, Text: kind.says},
		extension.Text{Quiet: true, Text: "no point"},
		extension.Text{Quiet: true, Text: "not read"},
		extension.Badge{Tone: extension.Warn, Text: "Not read"},
	}
	if read.Now != nil && read.Memory != nil && read.Disk != nil {
		cpu.Reads = extension.Measured{Amount: percent(*read.Now)}
		cpu.Series = drawn(100, 1, busy)
		mem.Reads = extension.Measured{Amount: of(read.Memory, "")}
		mem.Series = drawn(gigabytes(read.Memory.Total), 2, memory)
		used.Reads = extension.Measured{Amount: of(read.Disk, "used")}
		used.Series = drawn(gigabytes(read.Disk.Total), 3, disk)
		row[2] = extension.Amount{Amount: percent(*read.Now)}
		if len(busy) > 1 {
			row[2] = extension.Spark{Amount: percent(*read.Now), Series: extension.Series{Ceiling: 100, Measure: 1, Points: busy}}
		}
		row[3] = extension.Meter{Amount: of(read.Memory, ""), Measure: 2}
	}
	if last := read.Samples[len(read.Samples)-1]; last.Busy != nil {
		row[4] = extension.Badge{Tone: extension.OK, Text: "Running"}
	}
	document.Blocks = []extension.Block{
		extension.Tiles{Tiles: []extension.Tile{cpu, mem, used, {Title: "Network", Reads: notRead}}},
		extension.Table{Title: "By machine", Columns: []string{"Machine", "Kind", "CPU", "Memory", "State"}, None: "No Mac is listed.", Rows: [][]extension.Cell{row}},
		extension.Table{Title: "Busiest", Columns: []string{"Process", "Machine", "CPU", "Memory"}, None: "No process is listed.", Rows: [][]extension.Cell{}},
	}
	return document, nil
}

func percent(value int) extension.Quantity {
	return extension.Quantity{Unit: extension.Percent, Value: float64(value)}
}

// invariant: a size is said in gigabytes of 2^30 bytes, as a Mac says its memory, to a tenth.
func gigabytes(bytes int64) float64 {
	return math.Round(float64(bytes)/(1<<30)*10) / 10
}

func of(size *contract.Size, note string) extension.Quantity {
	whole := gigabytes(size.Total)
	return extension.Quantity{Unit: extension.Gigabytes, Value: gigabytes(size.Used), Of: &whole, Note: note}
}

// invariant: a series is drawn from two points or more; one point is no line.
func drawn(ceiling float64, measure int, points []float64) *extension.Series {
	if len(points) < 2 {
		return nil
	}
	return &extension.Series{Ceiling: ceiling, Measure: measure, Points: points}
}
