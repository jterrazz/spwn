package files_test

import (
	"testing"

	"spwn.sh/core/machine/engine/internal/application/ports"
	"spwn.sh/core/machine/engine/internal/application/ports/portstest"
	"spwn.sh/core/machine/engine/internal/infrastructure/files"
)

func TestAFolderKeepsHistories(t *testing.T) {
	portstest.Histories(t, func(t *testing.T) ports.Histories {
		return files.Histories{Root: t.TempDir()}
	})
}
