package specs_test

import (
	"testing"
)

// invariant: while the released Spwn still holds a machine, nothing installed there is updated or moved: each is
// refused before its handler runs, in the one sentence of every call that acts, so root is never asked and no program
// runs; `plugins list` still answers.
func TestAPluginIsNeitherUpdatedNorMovedOnAMachineTheReleasedSpwnHolds(t *testing.T) {
	dev, _, port := bench(t)
	if exit, _, refused := dev.Command("plugins", "install", "--on", "dev", "tool", "--confirm", "tool"); exit != 0 {
		t.Fatalf("install on a machine the engine made: %d %s", exit, refused)
	}
	asked := len(port.asked)
	dev.Hosted().Releasing()
	dev.Ran = nil
	for _, words := range [][]string{
		{"plugins", "update", "--on", "dev", "tool"},
		{"plugins", "move", "--on", "dev", "tool", "--to", "script"},
	} {
		exit, answered, refused := dev.Command(words...)
		if exit != 2 || answered != "" || refused != "extension.released: plugins."+words[1] || len(dev.Ran) != 0 || len(port.asked) != asked {
			t.Errorf("%v beside the released Spwn: exit %d, answered %q, refused %q, ran %q, root asked %d more; want extension.released and nothing run", words, exit, answered, refused, dev.Ran, len(port.asked)-asked)
		}
	}
	if exit, _, refused := dev.Command("plugins", "list", "--on", "dev"); exit != 0 {
		t.Errorf("plugins list beside the released Spwn: exit %d, refused %q; want it answered", exit, refused)
	}
}
