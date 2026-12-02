package fake_test

import (
	"path"
	"testing"

	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/specs/contracttest"
	"spwn.sh/core/engine/system/specs/fake"
)

// invariant: the fake passes the suites the real door passes, so it may stand for the computer in every proof.
func TestTheFakeRunsAsTheComputerDoes(t *testing.T) {
	contracttest.Runner(t, func(t *testing.T, installed contracttest.Installed) (contract.Runner, string) {
		place := "/fake"
		programs := map[string]fake.Program{}
		for at, program := range installed {
			programs[path.Join(place, at)] = program
		}
		return &fake.Runner{Programs: programs}, place
	})
}

func TestTheFakeHoldsFilesAsAFolderDoes(t *testing.T) {
	contracttest.Files(t, func(t *testing.T) (contract.Files, contracttest.Ground) {
		files := fake.NewFiles()
		return files, files
	})
}
