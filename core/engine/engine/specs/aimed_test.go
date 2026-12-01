package specs_test

import (
	"context"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/host"
	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/command"
)

// value: what a strike answers: the machine it was made on.
type struck struct {
	Machine string `json:"machine"`
}

var strike = extension.Declaration[struct{}, struck]{Name: "aimed.strike", Summary: "Strike the machine named.", Example: "aimed strike --on dev --confirm dev", Confirm: func(struct{}) extension.Action {
	return extension.Action{Consequence: "the machine struck"}
}}

// value: a part of the proofs whose one call is confirmed by the name of the machine it acts on.
func aimed() extension.Extension {
	return extension.Extension{
		Name:    "aimed",
		Summary: "A part of the proofs that strikes the machine named.",
		Space:   extension.MachineSpace,
		Calls: []extension.Call{extension.Bind(strike, func(_ context.Context, machine extension.Machine, _ struct{}) (struck, error) {
			return struck{Machine: machine.Name()}, nil
		})},
		Commands: []extension.Command{{Call: strike.Name, On: extension.OnMachine, Plans: true, Names: true, Refuses: []string{}, Question: extension.Question{Title: "Strike the machine?", Detail: "The machine is struck.", Loses: "Nothing."}}},
	}
}

// value: one connection as the engine serves it: the line asked, and every line written back.
type line struct {
	asked *strings.Reader
	told  strings.Builder
}

func (l *line) Read(b []byte) (int, error)  { return l.asked.Read(b) }
func (l *line) Write(b []byte) (int, error) { return l.told.Write(b) }

// invariant: the machine an extension's call acts on is read from its input as the name typed is matched against it,
// so the machine opened is the machine whose name was typed: a line that names the machine twice, in one case or in
// two, is refused before any machine is opened, and a key written in another case names the machine it holds.
func TestTheMachineAHostOpensIsTheOneTheNameTypedMatched(t *testing.T) {
	var opened []string
	open := func(_ context.Context, name string) (extension.Machine, error) {
		opened = append(opened, name)
		return extensiontest.NewMachine(name, aimed()), nil
	}
	here := func(context.Context) (string, bool, error) { return "macbook", true, nil }
	handlers := host.Calls(aimed(), open, here)
	for asked, want := range map[string]struct {
		told   string
		opened []string
	}{
		`{"call":"aimed.strike","input":{"machine":"dev","machine":null},"typed":"dev"}`:   {`"code":"call.bad-input"`, nil},
		`{"call":"aimed.strike","input":{"machine":"prod","Machine":"dev"},"typed":"dev"}`: {`"code":"call.bad-input"`, nil},
		`{"call":"aimed.strike","input":{"Machine":"dev"},"typed":"dev"}`:                  {`{"answer":{"machine":"dev"}}`, []string{"dev"}},
		`{"call":"aimed.strike","input":{"machine":"dev"},"typed":"dev"}`:                  {`{"answer":{"machine":"dev"}}`, []string{"dev"}},
	} {
		opened = nil
		conn := &line{asked: strings.NewReader(asked + "\n")}
		if err := command.Serve(context.Background(), conn, handlers); err != nil {
			t.Fatalf("%s: %v", asked, err)
		}
		if told := conn.told.String(); !strings.Contains(told, want.told) || !slices.Equal(opened, want.opened) {
			t.Errorf("%s:\n told %s opened %q\n want %s opened %q", asked, told, opened, want.told, want.opened)
		}
	}
}
