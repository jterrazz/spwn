package files_test

import (
	"testing"

	"spwn.sh/core/engine/engine/internal/application/gateway"
	"spwn.sh/core/engine/engine/internal/infrastructure/files"
	"spwn.sh/core/engine/engine/specs/gatewaytest"
	"spwn.sh/core/engine/system"
)

func TestAFolderKeepsHistories(t *testing.T) {
	gatewaytest.Histories(t, func(t *testing.T) gateway.Histories {
		folder, err := system.Folder(t.TempDir())
		if err != nil {
			t.Fatal(err)
		}
		return files.Histories{Files: folder, Folder: ".spwn/histories"}
	})
}
