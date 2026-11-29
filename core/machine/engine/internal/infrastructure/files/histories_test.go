package files_test

import (
	"testing"

	"spwn.sh/core/machine/engine/internal/application/contract"
	"spwn.sh/core/machine/engine/internal/application/contract/contracttest"
	"spwn.sh/core/machine/engine/internal/infrastructure/files"
)

func TestAFolderKeepsHistories(t *testing.T) {
	contracttest.Histories(t, func(t *testing.T) contract.Histories {
		return files.Histories{Root: t.TempDir()}
	})
}
