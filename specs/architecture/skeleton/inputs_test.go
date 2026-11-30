package skeleton_test

import (
	"os"
	"slices"
	"strings"
	"testing"

	"spwn.sh/app"
	"spwn.sh/core/engine/host"
	"spwn.sh/specs/architecture/skeleton"
)

// invariant: a call that is written reads what its declaration says it takes, name for name, place for place and
// letter for letter:
// what the declaration adds is marked as owed, and nothing the call reads is left unsaid. The machine a call is
// answered for is no input: it is what the call acts on, read before the call hears of it; nor is `--all-machines`,
// which the mark `fans` offers.
// value: the prefix of the failures the holder of an extension gives every call it binds: they are no call's own.
const given = "extension."

func TestAWrittenCallReadsWhatItIsDeclaredToTake(t *testing.T) {
	tree, err := skeleton.Load(os.DirFS(root))
	if err != nil {
		t.Fatal(err)
	}
	composed, err := app.Compose(nil, nil, "", "")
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
				declared = append(declared, strings.TrimSpace(in.As+" "+in.Name+" "+in.Short))
				machine = machine || in.Name == "machine"
			}
		}
		for _, in := range meta.Inputs {
			place := "option"
			switch {
			case in.Argument:
				place = "argument"
			case in.Switch:
				place = "switch"
			}
			if (in.Name != "machine" || machine) && in.Name != host.All {
				read = append(read, strings.TrimSpace(place+" "+in.Name+" "+in.Short))
			}
		}
		if !slices.Equal(declared, read) {
			t.Errorf("%s: is declared to take %q and reads %q: say what it reads, and mark as owed what it does not read yet", meta.Name, declared, read)
		}
		var gives []string
		for _, mode := range meta.Errors {
			if !strings.HasPrefix(string(mode.Code), given) {
				gives = append(gives, string(mode.Code))
			}
		}
		refuses := slices.DeleteFunc(slices.Clone(tree.RefusesOf(meta.Name)), func(code string) bool { return strings.HasPrefix(code, given) })
		if !slices.Equal(refuses, gives) {
			t.Errorf("%s: is declared to refuse with %q and refuses with %q: a failure belongs to the call that gives it", meta.Name, refuses, gives)
		}
	}
}
