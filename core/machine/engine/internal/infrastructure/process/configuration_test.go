package process_test

import (
	"os"
	"path/filepath"
	"testing"

	"spwn.sh/core/machine/engine/internal/application/contract"
	"spwn.sh/core/machine/engine/internal/application/contract/contracttest"
	"spwn.sh/core/machine/engine/internal/infrastructure/process"
)

func TestTheProcessReadsItsConfiguration(t *testing.T) {
	t.Setenv("SPWN_SUITE_KEY", "value")
	contracttest.Configuration(t, func(t *testing.T, written bool) contract.Configuration {
		root := t.TempDir()
		if written {
			if err := os.WriteFile(filepath.Join(root, process.File), []byte("engine:\n    hypervisor: stub\n"), 0o644); err != nil {
				t.Fatal(err)
			}
		}
		return process.Configuration{Root: root}
	})
}
