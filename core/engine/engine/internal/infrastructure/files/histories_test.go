package files_test

import (
	"testing"

	"spwn.sh/core/engine/engine/internal/application/gateway"
	"spwn.sh/core/engine/engine/internal/infrastructure/files"
	"spwn.sh/core/engine/engine/specs/gatewaytest"
)

func TestAFolderKeepsHistories(t *testing.T) {
	gatewaytest.Histories(t, func(t *testing.T) gateway.Histories {
		return files.Histories{Root: t.TempDir()}
	})
}
