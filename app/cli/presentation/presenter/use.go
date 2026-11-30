package presenter

import (
	"spwn.sh/app/cli/presentation/ui"
	life "spwn.sh/core/engine/engine/contract"
)

// invariant: `use` says the machine this terminal runs on, This Mac when it chose none, then the one before, when it
// was chosen, which a terminal that chose none leaves empty, and the terminal.
func used(document any) (ui.View, bool) {
	answered, is := document.(life.Used)
	if !is {
		return ui.View{}, false
	}
	machine := answered.Machine
	if machine == "" {
		machine = life.Here
	}
	return ui.View{Blocks: []ui.Block{
		ui.Table{Columns: []string{"machine", "before", "since", "terminal"}, Rows: [][]ui.Cell{{{Text: machine, Tone: ui.Strong}, ui.Plain(answered.Before), ui.Plain(answered.Since), ui.Plain(answered.Terminal)}}},
	}}, true
}
