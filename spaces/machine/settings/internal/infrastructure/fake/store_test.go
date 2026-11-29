package fake_test

import (
	"testing"

	"spwn.sh/spaces/machine/settings/internal/application/ports"
	"spwn.sh/spaces/machine/settings/internal/application/ports/portstest"
	"spwn.sh/spaces/machine/settings/internal/domain"
	"spwn.sh/spaces/machine/settings/internal/infrastructure/fake"
)

func TestTheFakeIsAShelfAndItsValues(t *testing.T) {
	portstest.Ports(t, func(_ *testing.T, declared ...domain.Declared) (ports.Shelf, ports.Values) {
		store := fake.New(declared...)
		return store, store
	})
}
