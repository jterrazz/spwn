package files_test

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"spwn.sh/spaces/machine/settings/internal/application/ports"
	"spwn.sh/spaces/machine/settings/internal/application/ports/portstest"
	"spwn.sh/spaces/machine/settings/internal/domain"
	"spwn.sh/spaces/machine/settings/internal/infrastructure/files"
)

func TestTheAdapterIsAShelfAndItsValues(t *testing.T) {
	portstest.Ports(t, func(t *testing.T, declared ...domain.Declared) (ports.Shelf, ports.Values) {
		root := t.TempDir()
		for _, setting := range declared {
			folder := filepath.Join(root, "store", "setting", setting.Name)
			if err := os.MkdirAll(folder, 0o755); err != nil {
				t.Fatal(err)
			}
			entry := "kind: setting\nname: " + setting.Name + "\nvalues: [" + strings.Join(setting.Values, ", ") + "]\n"
			if err := os.WriteFile(filepath.Join(folder, "entry.yaml"), []byte(entry), 0o644); err != nil {
				t.Fatal(err)
			}
		}
		store := files.Store{Root: root}
		return store, store
	})
}
