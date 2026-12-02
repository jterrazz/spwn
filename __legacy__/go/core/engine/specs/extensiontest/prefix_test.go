package extensiontest_test

import (
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/host"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/example"
)

// invariant: an extension commands its own noun alone: a command of a call under another noun, or of a word with no
// verb, is refused when the program is composed, written or owed alike, and its own noun is held.
func TestAnExtensionCommandsItsOwnNounAlone(t *testing.T) {
	if err := host.Validate(example.Extension()); err != nil {
		t.Fatalf("the example, as it is: %v", err)
	}
	for _, call := range []string{"machines.wake", "examples.read", "example", "example."} {
		e := example.Extension()
		e.Commands = append(slices.Clone(e.Commands), extension.Command{Call: call})
		err := host.Validate(e)
		if err == nil || !strings.Contains(err.Error(), "an extension commands its own noun alone") {
			t.Errorf("a command of %q: got %v, want it refused", call, err)
		}
	}
	e := example.Extension()
	e.Commands = append(slices.Clone(e.Commands), extension.Command{Call: "example.owed"})
	if err := host.Validate(e); err != nil {
		t.Errorf("a command of its own noun: %v", err)
	}
}
