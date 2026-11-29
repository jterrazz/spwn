package presenter

import (
	"spwn.sh/app/cli/presentation/ui"
	machinefile "spwn.sh/core/machine/machinefile/contract"
)

func where(machine, file string) ui.Fields {
	return ui.Fields{Fields: []ui.Field{
		{Label: "machine", Value: ui.Cell{Text: machine, Tone: ui.Strong}},
		{Label: "file", Value: ui.Plain(file)},
	}}
}

func plan(document any) (ui.View, bool) {
	planned, is := document.(machinefile.Plan)
	if !is {
		return ui.View{}, false
	}
	rows := make([][]ui.Cell, 0, cap(planned.Steps))
	for _, step := range planned.Steps {
		rows = append(rows, []ui.Cell{{Text: step.Key, Tone: ui.Strong}, ui.Plain(step.Does), {Text: step.Run, Tone: ui.Muted}})
	}
	return ui.View{Blocks: []ui.Block{where(planned.Machine, planned.File), ui.Table{Columns: []string{"key", "does", "runs"}, Rows: rows}}}, true
}

func applied(document any) (ui.View, bool) {
	done, is := document.(machinefile.Applied)
	if !is {
		return ui.View{}, false
	}
	rows := make([][]ui.Cell, 0, cap(done.Steps))
	for _, step := range done.Steps {
		rows = append(rows, []ui.Cell{{Text: step.Key, Tone: ui.Strong, Mark: ui.Fine}, ui.Plain(step.Does), {Text: step.Output, Tone: ui.Muted}})
	}
	return ui.View{Blocks: []ui.Block{where(done.Machine, done.File), ui.Table{Columns: []string{"key", "done", "said"}, Rows: rows}}}, true
}
