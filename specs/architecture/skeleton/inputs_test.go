package skeleton_test

import (
	"os"
	"slices"
	"testing"

	"spwn.sh/app"
	"spwn.sh/specs/architecture/skeleton"
)

// invariant: a call that is written reads what its declaration says it takes, name for name and place for place:
// what the declaration adds is marked as owed, and nothing the call reads is left unsaid. The machine a call is
// answered for is no input: it is what the call acts on, read before the call hears of it.
func TestAWrittenCallReadsWhatItIsDeclaredToTake(t *testing.T) {
	tree, err := skeleton.Load(os.DirFS(root))
	if err != nil {
		t.Fatal(err)
	}
	composed, err := app.Compose()
	if err != nil {
		t.Fatal(err)
	}
	for _, handler := range composed.Calls {
		meta := handler.Meta()
		if tree.OwnerOf(meta.Name) == "" {
			continue
		}
		var declared, read []string
		machine := false
		for _, in := range tree.InputsOf(meta.Name) {
			if !in.Owed {
				declared = append(declared, in.As+" "+in.Name)
				machine = machine || in.Name == "machine"
			}
		}
		for _, in := range meta.Inputs {
			place := "option"
			if in.Argument {
				place = "argument"
			}
			if in.Name != "machine" || machine {
				read = append(read, place+" "+in.Name)
			}
		}
		if !slices.Equal(declared, read) {
			t.Errorf("%s: is declared to take %q and reads %q: say what it reads, and mark as owed what it does not read yet", meta.Name, declared, read)
		}
	}
}
