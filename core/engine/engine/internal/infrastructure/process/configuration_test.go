package process_test

import (
	"os"
	"path/filepath"
	"testing"

	"spwn.sh/core/engine/engine/internal/application/gateway"
	"spwn.sh/core/engine/engine/internal/infrastructure/process"
	"spwn.sh/core/engine/engine/specs/gatewaytest"
	"spwn.sh/core/engine/system"
)

func TestTheProcessReadsItsConfiguration(t *testing.T) {
	t.Setenv("SPWN_SUITE_KEY", "value")
	gatewaytest.Configuration(t, func(t *testing.T, written bool) gateway.Configuration {
		root := t.TempDir()
		if written {
			if err := os.WriteFile(filepath.Join(root, process.File), []byte("engine:\n    hypervisor: stub\n"), 0o644); err != nil {
				t.Fatal(err)
			}
		}
		folder, err := system.Folder(root)
		if err != nil {
			t.Fatal(err)
		}
		return process.Configuration{Files: folder}
	})
}
