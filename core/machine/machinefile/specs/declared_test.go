package specs_test

import (
	"context"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/machinefile"
	"spwn.sh/core/machine/machinefile/contract"
)

// invariant: what a machine declares under a key is read from the real file it follows, under a key the brick has
// never heard of; a machine that follows none declares nothing, and a file it follows that is gone, or that the
// folder of the project does not give, is refused.
func TestWhatTheFileAMachineFollowsDeclaresUnderAKey(t *testing.T) {
	project := systemfake.NewFiles()
	project.Lay("Machinefile", []byte("greeting: hello\nswitches:\n    example: off\n"), 0o644)
	part := machinefile.Compose(project, nil, nil)
	machines := map[string]*extensiontest.Machine{
		"dev":   extensiontest.NewMachine("dev", part),
		"lab":   extensiontest.NewMachine("lab", part),
		"moor":  extensiontest.NewMachine("moor", part),
		"fen":   extensiontest.NewMachine("fen", part),
		"heath": extensiontest.NewMachine("heath", part),
	}
	for name, file := range map[string]string{"lab": "Machinefile", "moor": "gone.yaml", "fen": "../Machinefile", "heath": ""} {
		if err := extension.Remember(context.Background(), machines[name], contract.Follows, contract.Followed{File: file}); err != nil {
			t.Fatal(err)
		}
	}
	read := machinefile.Declared(project, func(_ context.Context, name string) (extension.Machine, error) { return machines[name], nil })
	for _, c := range []struct {
		machine, key, file, wanted string
		follows                    bool
		refused                    string
	}{
		{"dev", "switches", "", "", false, ""},
		{"heath", "switches", "", "", false, ""},
		{"lab", "switches", "Machinefile", `{"example":"off"}`, true, ""},
		{"lab", "absent", "Machinefile", "", true, ""},
		{"moor", "switches", "gone.yaml", "", true, "machinefile.no-file: gone.yaml"},
		{"fen", "switches", "../Machinefile", "", true, "machinefile.unreadable: system.outside: ../Machinefile"},
	} {
		file, wanted, follows, err := read(context.Background(), c.machine, c.key)
		said := ""
		if err != nil {
			said = err.Error()
		}
		if file != c.file || string(wanted) != c.wanted || follows != c.follows || said != c.refused {
			t.Errorf("%s under %s: file %q, wanted %s, follows %v, refused %q", c.machine, c.key, file, wanted, follows, said)
		}
	}
}
