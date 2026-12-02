package presenter

import (
	"spwn.sh/app/cli/presentation/ui"
	journal "spwn.sh/primitives/journal/contract"
)

// value: the mark each outcome of an act is drawn with.
var outcomes = map[journal.Outcome]ui.Mark{journal.Done: ui.Fine, journal.RefusedThen: ui.Degraded, journal.FailedThen: ui.Broken}

func shown(document any) (ui.View, bool) {
	answered, is := document.(journal.Shown)
	if !is {
		return ui.View{}, false
	}
	var lines, damaged [][]ui.Cell
	for _, line := range answered.Lines {
		lines = append(lines, []ui.Cell{
			ui.Plain(line.At),
			{Text: line.Call, Tone: ui.Strong},
			{Text: string(line.Outcome), Mark: outcomes[line.Outcome]},
			ui.Plain(line.Failure),
		})
	}
	for _, key := range answered.Damaged {
		damaged = append(damaged, []ui.Cell{{Text: key, Mark: ui.Broken}})
	}
	return ui.View{Blocks: []ui.Block{
		ui.Table{Columns: []string{"at", "call", "outcome", "failure"}, Rows: lines},
		ui.Table{Columns: []string{"damaged"}, Rows: damaged},
	}}, true
}
