package specs_test

import (
	"bytes"
	"context"
	"testing"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/kernel/command"
	"spwn.sh/extensions/example"
)

// invariant: the engine composes with no space: handed no brick of the Machine, the Agent or the OS space, it holds
// its own parts and the extensions, answers its own calls, and says of any machine that it is not there.
func TestTheEngineComposesWithNoSpace(t *testing.T) {
	composed, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir()}, engine.Spaces{}, example.Extension())
	if err != nil {
		t.Fatal(err)
	}
	var names []string
	for _, part := range composed.Parts {
		names = append(names, part.Name)
	}
	if len(names) != 2 || names[0] != "permissions" || names[1] != "example" {
		t.Errorf("with no space, the parts are %v: the engine's own, then the extension", names)
	}
	for _, c := range []struct {
		does string
		args []string
		exit int
		says string
	}{
		{"it says what it holds", []string{"extensions", "list"}, 0, ""},
		{"it says how it runs", []string{"configuration", "show"}, 0, ""},
		{"no machine is there", []string{"engine", "beat", "dev"}, 2, "this host has no machine of that name: dev\n"},
		{"and none for a part either", []string{"permissions", "list", "dev"}, 2, "this host has no machine of that name: dev\n"},
	} {
		var stdout, stderr bytes.Buffer
		program := command.Program{Name: "spwn", Calls: composed.Calls, Out: &stdout, Err: &stderr}
		exit := int(program.Run(context.Background(), c.args))
		if exit != c.exit || !bytes.HasPrefix(stderr.Bytes(), []byte(c.says)) {
			t.Errorf("%s: exit %d, stderr %q", c.does, exit, stderr.String())
		}
	}
}
