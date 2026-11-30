package page

import (
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/machine/contract"
)

// value: the two states of a machine a gesture of its place is offered in, as `machines.show` answers them.
const (
	running = "running"
	stopped = "stopped"
)

// invariant: the presenter is pure: it folds what `machines.show` answered into the page of the machine's place, and
// says nothing the answer did not give. Its head offers the gestures of the machine's life the command line has, each
// made on the machine it was read for and asking what its declaration asks: Start on a machine that is stopped,
// asking nothing; Stop on one that runs, asking a yes; Delete on any, asking its name typed again. The engine judges
// each when it is made: what it refuses, a machine the released Spwn still runs among them, is said in its words.
func Place(detail contract.Detail) extension.Document {
	var actions []extension.Button
	switch detail.State {
	case stopped:
		actions = append(actions, extension.Ask{Call: contract.Start.Name, Label: "Start", Target: detail.Name, Asks: extension.Asks{Kind: extension.AsksNothing}, Weight: "primary"})
	case running:
		actions = append(actions, extension.Ask{Call: contract.Stop.Name, Label: "Stop", Target: detail.Name, Asks: extension.Asks{Kind: extension.AsksYes}, Weight: "plain"})
	}
	actions = append(actions, extension.Ask{Call: contract.Delete.Name, Label: "Delete", Target: detail.Name, Asks: extension.Asks{Kind: extension.AsksName, Input: contract.Delete.Names}, Weight: "danger"})
	return extension.Document{
		Says:    detail.Name + " · " + detail.State,
		Actions: actions,
		Blocks:  []extension.Block{extension.Facts{Title: "Machine", Facts: []extension.Fact{{Label: "Name", Value: extension.Text{Text: detail.Name}}, {Label: "State", Value: extension.Text{Text: detail.State}}}}},
	}
}
