package files_test

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"spwn.sh/core/machine/setting/internal/application/gateway"
	"spwn.sh/core/machine/setting/internal/domain"
	"spwn.sh/core/machine/setting/internal/infrastructure/files"
	"spwn.sh/core/machine/setting/specs/gatewaytest"
)

func TestTheFilesAreAShelfAndItsValues(t *testing.T) {
	gatewaytest.Contract(t, func(t *testing.T, declared ...domain.Declared) (gateway.Shelf, gateway.Values) {
		root := t.TempDir()
		for _, setting := range declared {
			folder := filepath.Join(root, "store", "plugins", setting.Name)
			if err := os.MkdirAll(folder, 0o755); err != nil {
				t.Fatal(err)
			}
			entry := "kind: plugin\nname: " + setting.Name + "\nsettings:\n    - name: " + setting.Name + "\n      values: [" + strings.Join(setting.Values, ", ") + "]\n"
			if err := os.WriteFile(filepath.Join(folder, "entry.yaml"), []byte(entry), 0o644); err != nil {
				t.Fatal(err)
			}
		}
		store := files.Store{Root: root}
		return store, store
	})
}
