package files_test

import (
	"strings"
	"testing"

	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/machine/setting/internal/application/gateway"
	"spwn.sh/core/machine/setting/internal/domain"
	"spwn.sh/core/machine/setting/internal/infrastructure/files"
	"spwn.sh/core/machine/setting/specs/gatewaytest"
)

func TestTheFilesAreAShelfAndItsValues(t *testing.T) {
	gatewaytest.Contract(t, func(t *testing.T, declared ...domain.Declared) (gateway.Shelf, gateway.Values) {
		project := systemfake.NewFiles()
		for _, setting := range declared {
			entry := "kind: plugin\nname: " + setting.Name + "\nsettings:\n    - name: " + setting.Name + "\n      values: [" + strings.Join(setting.Values, ", ") + "]\n"
			project.Lay("store/plugins/"+setting.Name+"/entry.yaml", []byte(entry), 0o644)
		}
		store := files.Store{Files: project}
		return store, store
	})
}
