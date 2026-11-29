package specs_test

import (
	"encoding/json"
	"slices"
	"testing"

	"spwn.sh/apps/spwn"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/generator"
	"spwn.sh/core/machine/engine"
)

// value: what the core puts on the wire with a given list of extensions: the declaration of every call that is not
// an extension's, and the types of their documents as a host reads them.
func wire(t *testing.T, extensions []extension.Extension) (string, string) {
	t.Helper()
	composed, err := spwn.Over(engine.World{}, extensions...)
	if err != nil {
		t.Fatal(err)
	}
	var core []call.Meta
	for _, handler := range composed.Calls {
		meta := handler.Meta()
		if !slices.ContainsFunc(extensions, func(e extension.Extension) bool { return e.Name == meta.Brick() }) {
			core = append(core, meta)
		}
	}
	declared, err := json.Marshal(core)
	if err != nil {
		t.Fatal(err)
	}
	return string(declared), generator.Types(core)
}

// invariant: the wire of the core is the same bytes with no extension and with every extension the program lists:
// an extension adds calls of its own, and changes no document of the core.
func TestTheWireOfTheCoreIsTheSameWithAndWithoutExtensions(t *testing.T) {
	bare, bareTypes := wire(t, nil)
	full, fullTypes := wire(t, spwn.Extensions)
	if bare != full {
		t.Errorf("the declarations of the core's calls differ:\n none: %s\n  all: %s", bare, full)
	}
	if bareTypes != fullTypes {
		t.Errorf("the documents of the core differ:\n none: %s\n  all: %s", bareTypes, fullTypes)
	}
	if len(bare) < 100 {
		t.Errorf("the core declares almost nothing: %s", bare)
	}
}

// invariant: the proof above bites: a call added under a core noun is seen.
func TestTheWireProofSeesACallAddedToTheCore(t *testing.T) {
	intruder := extension.Extension{Name: "intruder", Summary: "It adds to the wire.", Calls: []extension.Call{
		extension.Bind(extension.Declaration[struct{}, struct{}]{Name: "intruder.add", Summary: "Add.", Example: "intruder add dev"},
			nil),
	}}
	bare, _ := wire(t, nil)
	composed, err := spwn.Over(engine.World{}, intruder)
	if err != nil {
		t.Fatal(err)
	}
	var all []call.Meta
	for _, handler := range composed.Calls {
		all = append(all, handler.Meta())
	}
	with, _ := json.Marshal(all)
	if bare == string(with) {
		t.Error("a call added to the program left the wire unchanged")
	}
}
