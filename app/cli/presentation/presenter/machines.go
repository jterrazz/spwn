package presenter

import (
	"spwn.sh/app/cli/presentation/ui"
	machines "spwn.sh/core/machine/machine/contract"
)

// value: the mark each state of a machine is drawn with, as the engine says it.
var states = map[string]ui.Mark{"running": ui.Fine, "stopped": ui.Absent}

func state(said string) ui.Cell { return ui.Cell{Text: said, Mark: states[said]} }

func fleet(document any) (ui.View, bool) {
	answered, is := document.(machines.Fleet)
	if !is {
		return ui.View{}, false
	}
	rows := make([][]ui.Cell, 0, cap(answered.Machines))
	for _, m := range answered.Machines {
		rows = append(rows, []ui.Cell{{Text: m.Name, Tone: ui.Strong}, state(m.State)})
	}
	return ui.View{Blocks: []ui.Block{ui.Table{Columns: []string{"name", "state"}, Rows: rows}}}, true
}

func machine(document any) (ui.View, bool) {
	answered, is := document.(machines.Machine)
	if !is {
		return ui.View{}, false
	}
	return ui.View{Blocks: []ui.Block{ui.Fields{Fields: []ui.Field{
		{Label: "name", Value: ui.Cell{Text: answered.Name, Tone: ui.Strong}},
		{Label: "state", Value: state(answered.State)},
	}}}}, true
}
