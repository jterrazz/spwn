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
	columns := []string{"name", "state"}
	if answered.Refused {
		columns = append(columns, "note")
	}
	var rows [][]ui.Cell
	for _, m := range answered.Machines {
		row := []ui.Cell{{Text: m.Name, Tone: ui.Strong}, state(m.State)}
		if answered.Refused {
			row = append(row, ui.Cell{Text: m.Refused})
		}
		rows = append(rows, row)
	}
	return ui.View{Blocks: []ui.Block{ui.Table{Columns: columns, Rows: rows}}}, true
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
