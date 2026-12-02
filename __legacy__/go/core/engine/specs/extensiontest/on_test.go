package extensiontest_test

import (
	"context"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/host"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/example"
)

type aimed struct {
	Target string `json:"target" call:"on"`
}

type nothing struct{}

// invariant: the machine a call of an extension acts on is the host's to read, from `--on`, before the call runs: a
// call that declares one itself is refused when the program is composed.
func TestAnExtensionDeclaresNoMachineItActsOn(t *testing.T) {
	e := example.Extension()
	e.Calls = append(slices.Clone(e.Calls), extension.Bind(extension.Declaration[aimed, nothing]{Name: "example.aim", Summary: "Aim.", Example: "example aim --on dev"}, func(context.Context, extension.Machine, aimed) (nothing, error) {
		return nothing{}, nil
	}))
	if err := host.Validate(e); err == nil || !strings.Contains(err.Error(), "the call example.aim reads an input named machine, or the machine it acts on") {
		t.Errorf("a call that declares the machine it acts on: got %v, want it refused", err)
	}
}
