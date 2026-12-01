package extensiontest_test

import (
	"context"
	"strings"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/confirmation"
)

type lampInput struct{}

type lampState struct {
	Lit bool `json:"lit"`
}

var (
	lampLook  = extension.Declaration[lampInput, lampState]{Name: "lamp.look", Summary: "Look at the lamp.", Example: "lamp look"}
	lampLight = extension.Declaration[lampInput, lampState]{Name: "lamp.light", Summary: "Light the lamp.", Example: "lamp light"}
	lampBreak = extension.Declaration[lampInput, lampState]{Name: "lamp.break", Summary: "Break the lamp.", Example: "lamp break --yes",
		Confirm: func(lampInput) confirmation.Action { return confirmation.Action{Consequence: "the lamp"} }}
	lampWire = extension.Declaration[lampInput, lampState]{Name: "lamp.wire", Summary: "Wire the lamp.", Example: "lamp wire", Acts: true}
)

// value: an extension of the proofs with a call that reads, one whose command plans, one that asks a word, and one
// whose declaration alone says it acts, as a part of the core says it, each counting its runs.
func lamp(ran *int) extension.Extension {
	run := func(context.Context, extension.Machine, lampInput) (lampState, error) {
		*ran++
		return lampState{Lit: true}, nil
	}
	return extension.Extension{
		Name:    "lamp",
		Summary: "A lamp.",
		Calls:   []extension.Call{extension.Bind(lampLook, run), extension.Bind(lampLight, run), extension.Bind(lampBreak, run), extension.Bind(lampWire, run)},
		Commands: []extension.Command{
			{Call: lampLook.Name, On: extension.OnMachine, Refuses: []string{}},
			{Call: lampLight.Name, On: extension.OnMachine, Plans: true, Refuses: []string{}},
			{Call: lampBreak.Name, On: extension.OnMachine, Confirms: true, Refuses: []string{}},
			{Call: lampWire.Name, On: extension.OnMachine, Refuses: []string{}},
		},
	}
}

// invariant: a call that acts on a machine the released Spwn still holds, This Mac or a machine it runs, is refused
// before its handler runs, in one sentence for every extension; a call that reads is answered, and a machine it does
// not hold, one the engine made, is acted on.
func TestACallThatActsOnAMachineTheReleasedSpwnHoldsIsRefused(t *testing.T) {
	for _, words := range [][]string{{"lamp", "light"}, {"lamp", "break", "--yes"}, {"lamp", "wire"}} {
		ran := 0
		exit, answered, refused := extensiontest.NewMachine(extension.ThisMac, lamp(&ran)).Releasing().Command(words...)
		if exit == 0 || answered != "" || refused != "extension.released: lamp."+words[1] || ran != 0 {
			t.Errorf("%s beside the released Spwn: exit %d, answered %q, refused %q, ran %d; want refused before it ran", strings.Join(words, " "), exit, answered, refused, ran)
		}
	}
	ran := 0
	if exit, answered, refused := extensiontest.NewMachine(extension.ThisMac, lamp(&ran)).Releasing().Command("lamp", "look"); exit != 0 || refused != "" || !strings.Contains(answered, `"lit":true`) {
		t.Errorf("a call that reads beside the released Spwn: exit %d, answered %q, refused %q", exit, answered, refused)
	}
	before := ran
	if exit, _, refused := extensiontest.NewMachine("dev", lamp(&ran)).Hosted().Releasing().Command("lamp", "light", "--on", "dev"); exit == 0 || refused != "extension.released: lamp.light" || ran != before {
		t.Errorf("a call that acts on a machine the released Spwn runs: exit %d, refused %q, ran %d; want refused before it ran", exit, refused, ran-before)
	}
	if exit, _, refused := extensiontest.NewMachine("made", lamp(&ran)).Hosted().Command("lamp", "light", "--on", "made"); exit != 0 || refused != "" {
		t.Errorf("a call that acts on a machine the engine made: exit %d, refused %q", exit, refused)
	}
	if exit, _, refused := extensiontest.NewMachine(extension.ThisMac, lamp(&ran)).Command("lamp", "light"); exit != 0 || refused != "" {
		t.Errorf("a call that acts on This Mac of an engine with machines of its own: exit %d, refused %q", exit, refused)
	}
}
