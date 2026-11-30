package specs_test

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"testing"

	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/hypervisor/internal/infrastructure/tart"
)

// invariant: the engine's own `tart` is run only when its bytes are the ones summed at install: a sum never recorded,
// one that is not a sum, or bytes of another sum, are refused as untrusted before anything runs.
func TestTheEnginesOwnTartIsRunOnlyWhenItsSumWasRecordedAtInstall(t *testing.T) {
	for _, c := range []struct {
		name  string
		files func() *systemfake.Files
		want  string
	}{
		{"the sum recorded at install", func() *systemfake.Files { return sealed(macho) }, ""},
		{"no sum recorded", func() *systemfake.Files {
			files := systemfake.NewFiles()
			files.Lay(program, macho, 0o755)
			return files
		}, string(contract.TartUntrusted.Code)},
		{"a sum that is not one", func() *systemfake.Files {
			files := sealed(macho)
			files.Lay(sumName, []byte("not a sum"), 0o600)
			return files
		}, string(contract.TartUntrusted.Code)},
		{"bytes of another sum", func() *systemfake.Files {
			files := sealed(macho)
			files.Lay(program, append(macho, 0x01), 0o755)
			return files
		}, string(contract.TartUntrusted.Code)},
	} {
		runner := &systemfake.Runner{Programs: map[string]systemfake.Program{binary: {Says: "[]"}}}
		_, err := tart.Own(context.Background(), runner, owned(), c.files(), data)
		if codeOf(err) != c.want || (c.want == "" && err != nil) {
			t.Errorf("%s: Own = %v; want %q", c.name, err, c.want)
		}
		if len(runner.Asked()) != 0 {
			t.Errorf("%s: ran %v; want nothing run before the sum is held", c.name, systemfake.Words(runner.Asked()))
		}
	}
}

// invariant: an install records the sum of the program it placed, beside it, so the program is held to that sum
// whenever it is run.
func TestAnInstallRecordsTheSumOfTheProgramItPlaced(t *testing.T) {
	archive := archived(t, macho)
	summed := sha256.Sum256(archive)
	release := tart.Release{URL: "https://example.test/tart.tar.gz", Sum: hex.EncodeToString(summed[:])}
	runner := &systemfake.Runner{Programs: map[string]systemfake.Program{"/usr/bin/curl": {Says: string(archive)}}}
	files := systemfake.NewFiles()
	if err := tart.Install(context.Background(), runner, files, release); err != nil {
		t.Fatal(err)
	}
	want := sha256.Sum256(macho)
	recorded, mode, there, _ := files.Holds(sumName)
	if !there || string(recorded) != hex.EncodeToString(want[:]) || mode&0o022 != 0 {
		t.Errorf("the sum recorded = %q, mode %o, there %v; want %s, written by its owner alone", recorded, mode, there, hex.EncodeToString(want[:]))
	}
}
