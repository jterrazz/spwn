package process_test

import (
	"os"
	"path/filepath"
	"testing"

	"spwn.sh/core/machine/engine/internal/application/ports"
	"spwn.sh/core/machine/engine/internal/application/ports/portstest"
	"spwn.sh/core/machine/engine/internal/infrastructure/process"
)

func TestTheProcessReadsItsConfiguration(t *testing.T) {
	t.Setenv("SPWN_SUITE_KEY", "value")
	portstest.Configuration(t, func(t *testing.T, written bool) ports.Configuration {
		root := t.TempDir()
		if written {
			if err := os.WriteFile(filepath.Join(root, process.File), []byte("engine:\n    hypervisor: stub\n"), 0o644); err != nil {
				t.Fatal(err)
			}
		}
		return process.Configuration{Root: root}
	})
}
